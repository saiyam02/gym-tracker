import './setup';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  __getTelemetryStateForTest,
  __resetTelemetryForTest,
  normalizeScreen,
  resolveAppMode,
  sanitizeErrorText,
  track,
  trackError,
  trackScreen,
} from '../telemetry';

describe('lightweight batched telemetry & crash reporting', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    __resetTelemetryForTest();
  });

  it('classifies installed PWA vs in-app browser vs regular website cleanly', () => {
    expect(resolveAppMode({ isStandalone: true, inAppBrowser: null })).toBe('pwa');
    expect(resolveAppMode({ isStandalone: false, inAppBrowser: 'Instagram' })).toBe('in_app');
    expect(resolveAppMode({ isStandalone: false, inAppBrowser: 'Gmail' })).toBe('in_app');
    expect(resolveAppMode({ isStandalone: false, inAppBrowser: null })).toBe('web');
  });

  it('normalizes dynamic routes so personal IDs/slugs are never stored', () => {
    expect(normalizeScreen('/p/demo')).toBe('/p/demo');
    expect(normalizeScreen('/p/john-doe-90d')).toBe('/p/:slug');
    expect(normalizeScreen('/history/abc-123-uuid')).toBe('/history/:id');
    expect(normalizeScreen('/routines/r-42')).toBe('/routines/:id');
    expect(normalizeScreen('/exercises/bench-press')).toBe('/exercises/:id');
    expect(normalizeScreen('/food?open=1#top')).toBe('/food');
  });

  it('redacts emails and JWT tokens and truncates long error strings', () => {
    const dirty = 'Auth failed for alice@example.com with token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig12345';
    const clean = sanitizeErrorText(dirty, 200);
    expect(clean).not.toContain('alice@example.com');
    expect(clean).not.toContain('eyJhbGci');
    expect(clean).toContain('[email]');
    expect(clean).toContain('[token]');
    expect(sanitizeErrorText('x'.repeat(500), 100).length).toBe(100);
  });

  it('deduplicates screen_view events within a session', () => {
    trackScreen('/food');
    trackScreen('/food');
    trackScreen('/workout');
    trackScreen('/history/w1');
    trackScreen('/history/w2');
    const { queue } = __getTelemetryStateForTest();
    expect(queue.map((e) => e.screen)).toEqual(['/food', '/workout', '/history/:id']);
  });

  it('deduplicates identical errors and hard-caps at 5 unique errors per session', () => {
    trackError('window', new Error('Boom 1'));
    trackError('window', new Error('Boom 1')); // duplicate -> ignored
    for (let i = 2; i <= 10; i++) {
      trackError('window', new Error(`Boom ${i}`));
    }
    const { queue, sessionErrors } = __getTelemetryStateForTest();
    expect(sessionErrors).toBe(5);
    expect(queue.filter((e) => e.event === 'error').length).toBe(5);
  });

  it('enforces the 60-event session cap so runaway bugs can never spam Supabase', () => {
    for (let i = 0; i < 100; i++) {
      track('food_logged', { i });
    }
    const { sessionEvents, queue } = __getTelemetryStateForTest();
    expect(sessionEvents).toBe(60);
    expect(queue.length).toBe(60);
  });
});
