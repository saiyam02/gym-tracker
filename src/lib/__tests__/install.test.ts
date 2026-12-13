import './setup';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildAndroidChromeIntentUrl,
  detectPlatform,
  dismissInstallCard,
  isInstallDismissed,
  isMarkedInstalled,
  setMarkedInstalled,
} from '../install';

describe('smart OS-aware PWA install & in-app browser detection', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('detects iPhone Safari, iPadOS Safari, and iOS Chrome accurately', () => {
    const iphoneSafari = detectPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      false,
      5,
    );
    expect(iphoneSafari).toEqual({ os: 'ios', installed: false, isStandalone: false, inAppBrowser: null, isIosNonSafari: false });

    const ipadDesktopUa = detectPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      false,
      5,
    );
    expect(ipadDesktopUa.os).toBe('ios');

    const iosChrome = detectPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1',
      false,
      5,
    );
    expect(iosChrome.os).toBe('ios');
    expect(iosChrome.isIosNonSafari).toBe(true);
    expect(iosChrome.inAppBrowser).toBeNull();
  });

  it('detects Android Chrome and standalone installed state', () => {
    const androidChrome = detectPlatform(
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      false,
      5,
    );
    expect(androidChrome).toEqual({ os: 'android', installed: false, isStandalone: false, inAppBrowser: null, isIosNonSafari: false });

    const installedPwa = detectPlatform(
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      true,
      5,
    );
    expect(installedPwa.installed).toBe(true);
    expect(installedPwa.isStandalone).toBe(true);
  });

  it('detects Gmail, Reddit, Instagram, WhatsApp, TikTok, Facebook & LinkedIn in-app browsers (UA + Android Custom Tab referrer)', () => {
    const chromeUa =
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    expect(detectPlatform(chromeUa, false, 5, 'android-app://com.google.android.gm/').inAppBrowser).toBe('Gmail');
    expect(detectPlatform(chromeUa, false, 5, 'android-app://com.whatsapp/').inAppBrowser).toBe('WhatsApp');
    expect(detectPlatform(chromeUa, false, 5, 'android-app://com.reddit.frontpage/').inAppBrowser).toBe('Reddit');
    expect(detectPlatform(chromeUa, false, 5, 'android-app://org.telegram.messenger/').inAppBrowser).toBe('Telegram');
    expect(detectPlatform(chromeUa, false, 5, 'android-app://com.android.chrome/').inAppBrowser).toBeNull();

    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) GSA/340.0', false, 5).inAppBrowser).toBe('Gmail');
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Reddit/Version 2026.4', false, 5).inAppBrowser).toBe('Reddit');
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Instagram 350.0.0', false, 5).inAppBrowser).toBe('Instagram');
    expect(detectPlatform('Mozilla/5.0 (Linux; Android 14) WhatsApp/2.24.20', false, 5).inAppBrowser).toBe('WhatsApp');
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) BytedanceWebview/d8a21c6', false, 5).inAppBrowser).toBe('TikTok');
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) [FBAN/FBIOS;FBAV/480.0]', false, 5).inAppBrowser).toBe('Facebook');
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) LinkedInApp/9.29', false, 5).inAppBrowser).toBe('LinkedIn');
  });

  it('builds a valid Android Chrome intent URL with fallback for escaping Gmail/in-app tabs', () => {
    const url = buildAndroidChromeIntentUrl('https://korsen.vercel.app/p/demo?ref=saiyam');
    expect(url).toBe(
      'intent://korsen.vercel.app/p/demo?ref=saiyam#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fkorsen.vercel.app%2Fp%2Fdemo%3Fref%3Dsaiyam;end',
    );
    expect(buildAndroidChromeIntentUrl('javascript:alert(1)')).toBeNull();
  });

  it('respects the 7-day dismiss cooldown without nagging', () => {
    const t0 = 1_700_000_000_000;
    expect(isInstallDismissed(t0)).toBe(false);
    dismissInstallCard(t0);
    expect(isInstallDismissed(t0 + 3 * 864e5)).toBe(true);
    expect(isInstallDismissed(t0 + 8 * 864e5)).toBe(false);
  });

  it('persists installed state across reloads/back-nav and clears cleanly on uninstall', () => {
    expect(isMarkedInstalled()).toBe(false);
    setMarkedInstalled(true);
    expect(isMarkedInstalled()).toBe(true);
    setMarkedInstalled(false);
    expect(isMarkedInstalled()).toBe(false);
  });
});
