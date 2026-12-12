import { describe, expect, it } from 'vitest';
import type { BodyLogRow, LifeEventRow } from '../../types';
import { cleanBodyLogs, detectWeightJump, pausedDays, pausedWeeks } from '../checkins';
import { daysAgoDate, daysAgoKey } from './fixtures';

const log = (daysAgo: number, weight_kg: number): BodyLogRow => ({
  id: `b-${daysAgo}`,
  date: daysAgoDate(daysAgo, 8).toISOString(),
  weight_kg,
  waist_cm: null, neck_cm: null, hip_cm: null, body_fat: null, body_fat_source: null,
  photo_path: null, notes: null, deleted: false, updated_at: '',
});

describe('check-ins, water-weight exclusion & streak pauses', () => {
  it('excludes salty meal / travel water-weight days without dropping body-fat readings', () => {
    const logs: BodyLogRow[] = [
      log(10, 76.0),
      { ...log(5, 78.1), body_fat: 16.2, body_fat_source: 'tape' }, // salty meal spike day
      log(1, 75.8),
    ];
    const events: LifeEventRow[] = [
      { id: 'e1', date: daysAgoKey(5), end_date: null, type: 'salty_meal', note: 'Pizza', deleted: false, updated_at: '' },
    ];
    const cleaned = cleanBodyLogs(logs, events);
    expect(cleaned.excludedCount).toBe(1);
    expect(cleaned.logs[1].weight_kg).toBeNull();
    expect(cleaned.logs[1].body_fat).toBe(16.2); // tape reading preserved!
  });

  it('subtracts ~1 kg creatine water ramp over 21 days', () => {
    const logs = [log(30, 75.0), log(25, 75.0), log(0, 76.0)];
    const events: LifeEventRow[] = [
      { id: 'cr', date: daysAgoKey(25), end_date: null, type: 'creatine_start', note: null, deleted: false, updated_at: '' },
    ];
    const cleaned = cleanBodyLogs(logs, events);
    expect(cleaned.creatineAdjusted).toBe(true);
    expect(cleaned.logs[2].weight_kg).toBeCloseTo(75.0, 1);
  });

  it('pauses a week when 3+ travel/ill/injury days fall in it', () => {
    const events: LifeEventRow[] = [
      { id: 't1', date: daysAgoKey(24), end_date: daysAgoKey(19), type: 'travel', note: 'Work trip', deleted: false, updated_at: '' },
    ];
    const pDays = pausedDays(events);
    expect(pDays.size).toBe(6);
    expect(pausedWeeks(pDays).size).toBeGreaterThanOrEqual(1);
  });

  it('detects sudden >= 1.5 kg jumps within 3 days and suppresses when explained by a life event', () => {
    const logs = [log(2, 75.0), log(0, 76.8)];
    expect(detectWeightJump(logs, [])).not.toBeNull();

    const explained: LifeEventRow[] = [
      { id: 's1', date: daysAgoKey(1), end_date: null, type: 'salty_meal', note: null, deleted: false, updated_at: '' },
    ];
    expect(detectWeightJump(logs, explained)).toBeNull();
  });
});
