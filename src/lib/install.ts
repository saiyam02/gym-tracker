/**
 * Smart OS-aware PWA installation & in-app browser detection.
 *
 * - Captures Chrome/Edge/Samsung's `beforeinstallprompt` from app boot so Android users get
 *   a real 1-tap native install dialog without hunting in browser menus.
 * - Detects iOS/iPadOS Safari vs in-app browsers (Reddit, Instagram, WhatsApp, TikTok, etc.)
 *   where installing or Google OAuth may be blocked.
 * - Remembers dismissal for 7 days so the Home card is helpful, never nagging.
 */
import { useSyncExternalStore } from 'react';
import { track } from './telemetry';

export type PlatformOS = 'ios' | 'android' | 'desktop';
export type InAppBrowser =
  | 'Gmail'
  | 'Outlook'
  | 'Instagram'
  | 'Reddit'
  | 'WhatsApp'
  | 'Telegram'
  | 'Facebook'
  | 'TikTok'
  | 'LinkedIn'
  | 'X'
  | 'Snapchat'
  | 'Slack'
  | 'Discord'
  | 'this app'
  | null;

export interface PlatformInfo {
  os: PlatformOS;
  /** True when running as an installed standalone PWA OR marked installed on this device. */
  installed: boolean;
  /** True ONLY when currently running inside the installed standalone PWA window. */
  isStandalone: boolean;
  inAppBrowser: InAppBrowser;
  /** True only in strict embedded WebViews (Instagram/Facebook/TikTok/etc.) where Google OAuth returns 403. */
  blocksGoogleOAuth: boolean;
  isIosNonSafari: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'pwa:install_dismissed_at';
const INSTALLED_KEY = 'pwa:installed';
const INAPP_SESSION_KEY = 'pwa:inapp_browser';
const DISMISS_COOLDOWN_MS = 7 * 864e5; // 7 days

const ANDROID_BROWSERS = new Set([
  'com.android.chrome',
  'com.chrome.beta',
  'com.chrome.dev',
  'com.chrome.canary',
  'com.sec.android.app.sbrowser',
  'org.mozilla.firefox',
  'com.microsoft.emmx',
  'com.brave.browser',
  'com.opera.browser',
  'com.opera.mini.native',
  'com.duckduckgo.mobile.android',
  'com.vivaldi.browser',
]);

function detectInAppFromReferrer(referrer: string): InAppBrowser {
  if (!referrer) return null;
  const match = referrer.match(/^android-app:\/\/([^/]+)/i);
  if (!match) return null;
  const pkg = match[1].toLowerCase();
  if (ANDROID_BROWSERS.has(pkg)) return null;
  if (pkg.includes('google.android.gm')) return 'Gmail';
  if (pkg.includes('outlook')) return 'Outlook';
  if (pkg.includes('whatsapp')) return 'WhatsApp';
  if (pkg.includes('reddit')) return 'Reddit';
  if (pkg.includes('instagram')) return 'Instagram';
  if (pkg.includes('telegram')) return 'Telegram';
  if (pkg.includes('facebook') || pkg.includes('orca')) return 'Facebook';
  if (pkg.includes('tiktok') || pkg.includes('musically')) return 'TikTok';
  if (pkg.includes('linkedin')) return 'LinkedIn';
  if (pkg.includes('twitter')) return 'X';
  if (pkg.includes('snapchat')) return 'Snapchat';
  if (pkg.includes('slack')) return 'Slack';
  if (pkg.includes('discord')) return 'Discord';
  return 'this app';
}

/** Pure, unit-testable platform detector. */
export function detectPlatform(
  ua: string,
  isStandalone: boolean,
  maxTouchPoints = 0,
  referrer = '',
): PlatformInfo {
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  const isAndroid = !isIos && /Android/i.test(ua);
  const os: PlatformOS = isIos ? 'ios' : isAndroid ? 'android' : 'desktop';

  let inAppBrowser: InAppBrowser = null;
  let blocksGoogleOAuth = false;
  if (/Gmail|GSA\//i.test(ua)) inAppBrowser = 'Gmail';
  else if (/Instagram/i.test(ua)) {
    inAppBrowser = 'Instagram';
    blocksGoogleOAuth = true;
  } else if (/Reddit/i.test(ua)) {
    inAppBrowser = 'Reddit';
    blocksGoogleOAuth = true;
  } else if (/WhatsApp/i.test(ua)) inAppBrowser = 'WhatsApp';
  else if (/FBAN|FBAV|FB_IAB/i.test(ua)) {
    inAppBrowser = 'Facebook';
    blocksGoogleOAuth = true;
  } else if (/BytedanceWebview|TikTok|musical_ly/i.test(ua)) {
    inAppBrowser = 'TikTok';
    blocksGoogleOAuth = true;
  } else if (/LinkedInApp/i.test(ua)) {
    inAppBrowser = 'LinkedIn';
    blocksGoogleOAuth = true;
  } else if (/Twitter/i.test(ua)) {
    inAppBrowser = 'X';
    blocksGoogleOAuth = true;
  } else if (/Snapchat/i.test(ua)) {
    inAppBrowser = 'Snapchat';
    blocksGoogleOAuth = true;
  } else {
    inAppBrowser = detectInAppFromReferrer(referrer);
  }

  const isIosNonSafari = isIos && !inAppBrowser && /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return { os, installed: isStandalone, isStandalone, inAppBrowser, blocksGoogleOAuth, isIosNonSafari };
}

function readSessionInApp(): InAppBrowser {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return (sessionStorage.getItem(INAPP_SESSION_KEY) as InAppBrowser) || null;
  } catch {
    return null;
  }
}

function saveSessionInApp(app: InAppBrowser): void {
  try {
    if (typeof sessionStorage !== 'undefined' && app) {
      sessionStorage.setItem(INAPP_SESSION_KEY, app);
    }
  } catch {
    /* ignore */
  }
}

function readBrowserPlatform(): PlatformInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      os: 'desktop',
      installed: false,
      isStandalone: false,
      inAppBrowser: null,
      blocksGoogleOAuth: false,
      isIosNonSafari: false,
    };
  }
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const referrer = typeof document !== 'undefined' ? document.referrer ?? '' : '';
  const detected = detectPlatform(navigator.userAgent ?? '', standalone, navigator.maxTouchPoints ?? 0, referrer);
  if (detected.inAppBrowser) {
    saveSessionInApp(detected.inAppBrowser);
    return detected;
  }
  // Preserve Android Custom Tab detection across internal redirects/reloads within the same tab session
  const cached = !standalone ? readSessionInApp() : null;
  return cached ? { ...detected, inAppBrowser: cached } : detected;
}

/** Appends `?install=1` to a URL so pasting/opening it in the user's main browser prioritizes the install card. */
export function buildInstallUrl(href: string): string {
  try {
    const u = new URL(href);
    u.searchParams.set('install', '1');
    return u.toString();
  } catch {
    return href;
  }
}

export function hasInstallIntentParam(search = typeof window !== 'undefined' ? window.location.search : ''): boolean {
  try {
    return new URLSearchParams(search).get('install') === '1';
  } catch {
    return false;
  }
}

export function isInstallDismissed(nowMs = Date.now()): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && nowMs - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function dismissInstallCard(nowMs = Date.now()): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(DISMISS_KEY, String(nowMs));
  } catch {
    /* ignore */
  }
  emit();
}

export function isMarkedInstalled(): boolean {
  try {
    // Clean up legacy permanent localStorage key so uninstalled users are never stuck without Install
    if (typeof localStorage !== 'undefined' && localStorage.getItem(INSTALLED_KEY)) {
      localStorage.removeItem(INSTALLED_KEY);
    }
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(INSTALLED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMarkedInstalled(installed: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(INSTALLED_KEY);
    if (typeof sessionStorage !== 'undefined') {
      if (installed) sessionStorage.setItem(INSTALLED_KEY, '1');
      else sessionStorage.removeItem(INSTALLED_KEY);
    }
  } catch {
    /* ignore */
  }
}

export function clearMarkedInstalled(): void {
  installedOverride = false;
  setMarkedInstalled(false);
  emit();
}

// ---------------- Global external store for beforeinstallprompt ----------------

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedOverride = false;
let initialized = false;

interface InstallSnapshot {
  platform: PlatformInfo;
  canNativeInstall: boolean;
  dismissed: boolean;
}

const listeners = new Set<() => void>();
let snapshot: InstallSnapshot = buildSnapshot();

function buildSnapshot(): InstallSnapshot {
  const base = readBrowserPlatform();
  // Chrome only fires beforeinstallprompt when the app is NOT installed, so deferredPrompt beats stale flag
  const installed = base.installed || installedOverride || (!deferredPrompt && isMarkedInstalled());
  return {
    platform: installed ? { ...base, installed: true } : base,
    canNativeInstall: deferredPrompt !== null,
    dismissed: isInstallDismissed(),
  };
}

function emit() {
  snapshot = buildSnapshot();
  listeners.forEach((fn) => fn());
}

/** Registers global install listeners once (safe to call on app boot). */
export function initInstallListener() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    // If Chrome fires this, the app is definitely not currently installed (e.g. user uninstalled it)
    installedOverride = false;
    setMarkedInstalled(false);
    deferredPrompt = e as BeforeInstallPromptEvent;
    track('install_prompt_available');
    emit();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedOverride = true;
    setMarkedInstalled(true);
    track('app_installed');
    emit();
  });
}

// Auto-initialize immediately when imported in browser
initInstallListener();

export async function triggerNativeInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const prompt = deferredPrompt;
  deferredPrompt = null;
  try {
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') {
      installedOverride = true;
      setMarkedInstalled(true);
      track('install_accepted');
    } else {
      track('install_dismissed');
    }
    emit();
    return outcome;
  } catch {
    emit();
    return 'unavailable';
  }
}

export function useInstallPrompt(): InstallSnapshot {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => snapshot,
  );
}
