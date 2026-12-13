/**
 * Ultra-lightweight, zero-bloat product & crash telemetry.
 *
 * Designed for 0 UI latency and near-zero Supabase free-tier usage:
 *  - Batches events in memory and flushes every 60s or when the tab hides (1 tiny HTTP POST per batch).
 *  - Uses `Prefer: return=minimal` (0-byte response egress).
 *  - Hard caps: max 5 unique errors & 60 total events per session so a loop can never spam Supabase.
 *  - Automatically skipped in automated tests, offline mode, and local dev (localhost/127.0.0.1).
 */
import { detectPlatform, type PlatformInfo } from './install';

export type AppMode = 'pwa' | 'web' | 'in_app';

export interface TelemetryEvent {
  device_id: string;
  user_id: string | null;
  event: string;
  screen: string | null;
  os: 'android' | 'ios' | 'desktop';
  mode: AppMode;
  props: Record<string, unknown>;
}

const DEVICE_KEY = 'pwa:device_id';
const SESSION_PING_KEY = 'pwa:telemetry_session_ping';
const FLUSH_INTERVAL_MS = 60_000;
const ERROR_FLUSH_DELAY_MS = 1_500;
const MAX_BATCH_SIZE = 12;
const MAX_EVENTS_PER_SESSION = 60;
const MAX_ERRORS_PER_SESSION = 5;

let queue: TelemetryEvent[] = [];
let sessionEvents = 0;
let sessionErrors = 0;
const seenErrors = new Set<string>();
const seenScreens = new Set<string>();
let currentUserId: string | null = null;
let currentAccessToken: string | null = null;
let initialized = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/** Pure helper: maps platform state to 'pwa' (installed standalone), 'in_app', or 'web'. */
export function resolveAppMode(platform: Pick<PlatformInfo, 'isStandalone' | 'inAppBrowser'>): AppMode {
  if (platform.isStandalone) return 'pwa';
  if (platform.inAppBrowser) return 'in_app';
  return 'web';
}

/** Pure helper: strips dynamic IDs/slugs so screen metrics stay clean & private. */
export function normalizeScreen(pathname: string): string {
  const clean = (pathname || '/').split('?')[0].split('#')[0] || '/';
  if (clean === '/p/demo') return '/p/demo';
  if (/^\/p\/[^/]+$/.test(clean)) return '/p/:slug';
  if (/^\/history\/[^/]+$/.test(clean)) return '/history/:id';
  if (/^\/routines\/[^/]+$/.test(clean)) return '/routines/:id';
  if (/^\/exercises\/[^/]+$/.test(clean)) return '/exercises/:id';
  return clean.slice(0, 64);
}

/** Pure helper: truncates and strips emails/JWTs from error strings. */
export function sanitizeErrorText(text: unknown, maxLen: number): string {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  return raw
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, '[token]')
    .slice(0, maxLen);
}

function getDeviceId(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(DEVICE_KEY);
      if (existing) return existing;
      const fresh =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_KEY, fresh);
      return fresh;
    }
  } catch {
    /* ignore */
  }
  return 'ephemeral';
}

function readRuntimePlatform(): PlatformInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { os: 'desktop', installed: false, isStandalone: false, inAppBrowser: null, blocksGoogleOAuth: false, isIosNonSafari: false };
  }
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const referrer = typeof document !== 'undefined' ? document.referrer ?? '' : '';
  return detectPlatform(navigator.userAgent ?? '', standalone, navigator.maxTouchPoints ?? 0, referrer);
}

function isTelemetryEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (import.meta.env.MODE === 'test') return false;
  const host = window.location?.hostname ?? '';
  if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') return false;
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return Boolean(url && key);
}

/** Called by AuthProvider when auth session changes (avoids async getSession calls during flush). */
export function setTelemetryUser(userId: string | null, accessToken: string | null): void {
  currentUserId = userId;
  currentAccessToken = accessToken;
}

/** Queue a lightweight product/install event. Completely synchronous & non-blocking. */
export function track(event: string, props: Record<string, unknown> = {}, screen?: string): void {
  if (!event || sessionEvents >= MAX_EVENTS_PER_SESSION) return;
  sessionEvents += 1;

  const platform = readRuntimePlatform();
  const path = screen ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  queue.push({
    device_id: getDeviceId(),
    user_id: currentUserId,
    event: event.slice(0, 64),
    screen: normalizeScreen(path),
    os: platform.os,
    mode: resolveAppMode(platform),
    props,
  });

  if (queue.length >= MAX_BATCH_SIZE) {
    void flushTelemetry();
  }
}

/** Deduplicated screen view tracker (at most once per unique normalized screen per tab session). */
export function trackScreen(pathname: string): void {
  const norm = normalizeScreen(pathname);
  if (seenScreens.has(norm)) return;
  seenScreens.add(norm);
  track('screen_view', {}, norm);
}

/** Capture crashes, unhandled rejections, or fatal boundary errors (capped at 5 unique per session). */
export function trackError(source: 'window' | 'promise' | 'react' | 'api', err: unknown, extra: Record<string, unknown> = {}): void {
  if (sessionErrors >= MAX_ERRORS_PER_SESSION) return;
  const msgRaw = err instanceof Error ? err.message : typeof err === 'string' ? err : JSON.stringify(err ?? 'Unknown error');
  const message = sanitizeErrorText(msgRaw, 200) || 'Unknown error';
  const key = `${source}:${message}`;
  if (seenErrors.has(key)) return;
  seenErrors.add(key);
  sessionErrors += 1;

  const stack = err instanceof Error && err.stack ? sanitizeErrorText(err.stack, 500) : undefined;
  const extraClean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(extra)) {
    extraClean[k] = typeof v === 'string' ? sanitizeErrorText(v, 300) : v;
  }

  track('error', { source, message, ...(stack ? { stack } : {}), ...extraClean });

  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushTelemetry();
  }, ERROR_FLUSH_DELAY_MS);
}

/** Flushes queued events in a single minimal-egress POST request. Never throws. */
export async function flushTelemetry(useKeepalive = false): Promise<number> {
  if (!queue.length) return 0;
  if (!isTelemetryEnabled()) {
    // Keep queue bounded when disabled in dev/test
    if (queue.length > MAX_EVENTS_PER_SESSION) queue = queue.slice(-MAX_EVENTS_PER_SESSION);
    return 0;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;

  const batch = queue.splice(0, MAX_BATCH_SIZE * 2);
  const url = import.meta.env.VITE_SUPABASE_URL as string;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  // Use the user's JWT when present so RLS `user_id = auth.uid()` passes; strip user_id if anon
  const hasToken = Boolean(currentAccessToken && currentUserId);
  const payload = batch.map((ev) => ({
    ...ev,
    user_id: hasToken ? ev.user_id : null,
  }));

  try {
    const res = await fetch(`${url}/rest/v1/app_events`, {
      method: 'POST',
      keepalive: useKeepalive,
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${hasToken ? currentAccessToken! : anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return 0;
    return batch.length;
  } catch {
    // Telemetry must never disrupt the app or retry infinitely
    return 0;
  }
}

/** Initializes global error listeners, periodic batching, and the once-per-session device ping. */
export function initTelemetry(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // Record 1 session_start ping per tab session (tracks PWA vs Web vs In-App installs & OS)
  try {
    const alreadyPinged = typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_PING_KEY) === '1';
    if (!alreadyPinged) {
      if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(SESSION_PING_KEY, '1');
      const platform = readRuntimePlatform();
      const ref = new URLSearchParams(window.location.search).get('ref')?.slice(0, 40) || undefined;
      track('session_start', {
        ...(platform.inAppBrowser ? { inAppBrowser: platform.inAppBrowser } : {}),
        ...(ref ? { ref } : {}),
      });
    }
  } catch {
    /* ignore */
  }

  window.addEventListener('error', (e) => {
    trackError('window', e.error ?? e.message, {
      file: e.filename ? e.filename.split('/').pop() : undefined,
      line: e.lineno || undefined,
    });
  });

  window.addEventListener('unhandledrejection', (e) => {
    trackError('promise', e.reason);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushTelemetry(true);
  });

  window.addEventListener('pagehide', () => {
    void flushTelemetry(true);
  });

  setInterval(() => {
    if (queue.length > 0 && document.visibilityState === 'visible') {
      void flushTelemetry();
    }
  }, FLUSH_INTERVAL_MS);
}

/** Test-only helper to inspect & reset internal state cleanly. */
export function __getTelemetryStateForTest() {
  return { queue: [...queue], sessionEvents, sessionErrors };
}
export function __resetTelemetryForTest() {
  queue = [];
  sessionEvents = 0;
  sessionErrors = 0;
  seenErrors.clear();
  seenScreens.clear();
  currentUserId = null;
  currentAccessToken = null;
}
