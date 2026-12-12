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

export type PlatformOS = 'ios' | 'android' | 'desktop';
export type InAppBrowser = 'Instagram' | 'Reddit' | 'WhatsApp' | 'Facebook' | 'TikTok' | 'LinkedIn' | 'X' | 'Snapchat' | null;

export interface PlatformInfo {
  os: PlatformOS;
  installed: boolean;
  inAppBrowser: InAppBrowser;
  isIosNonSafari: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'korsen:install_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 864e5; // 7 days

/** Pure, unit-testable platform detector. */
export function detectPlatform(
  ua: string,
  isStandalone: boolean,
  maxTouchPoints = 0,
): PlatformInfo {
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  const isAndroid = !isIos && /Android/i.test(ua);
  const os: PlatformOS = isIos ? 'ios' : isAndroid ? 'android' : 'desktop';

  let inAppBrowser: InAppBrowser = null;
  if (/Instagram/i.test(ua)) inAppBrowser = 'Instagram';
  else if (/Reddit/i.test(ua)) inAppBrowser = 'Reddit';
  else if (/WhatsApp/i.test(ua)) inAppBrowser = 'WhatsApp';
  else if (/FBAN|FBAV|FB_IAB/i.test(ua)) inAppBrowser = 'Facebook';
  else if (/BytedanceWebview|TikTok|musical_ly/i.test(ua)) inAppBrowser = 'TikTok';
  else if (/LinkedInApp/i.test(ua)) inAppBrowser = 'LinkedIn';
  else if (/Twitter/i.test(ua)) inAppBrowser = 'X';
  else if (/Snapchat/i.test(ua)) inAppBrowser = 'Snapchat';

  const isIosNonSafari = isIos && !inAppBrowser && /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return { os, installed: isStandalone, inAppBrowser, isIosNonSafari };
}

function readBrowserPlatform(): PlatformInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { os: 'desktop', installed: false, inAppBrowser: null, isIosNonSafari: false };
  }
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return detectPlatform(navigator.userAgent ?? '', standalone, navigator.maxTouchPoints ?? 0);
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
  return {
    platform: installedOverride ? { ...base, installed: true } : base,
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
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedOverride = true;
    emit();
  });
}

// Auto-initialize immediately when imported in browser
initInstallListener();

export async function triggerNativeInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const prompt = deferredPrompt;
  deferredPrompt = null;
  emit();
  try {
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') installedOverride = true;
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
