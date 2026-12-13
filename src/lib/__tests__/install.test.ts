import './setup';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildInstallUrl,
  detectPlatform,
  dismissInstallCard,
  hasInstallIntentParam,
  isInstallDismissed,
  isMarkedInstalled,
  setMarkedInstalled,
} from '../install';

describe('smart OS-aware PWA install & in-app browser detection', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('detects iPhone Safari, iPadOS Safari, and iOS Chrome accurately', () => {
    const iphoneSafari = detectPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      false,
      5,
    );
    expect(iphoneSafari).toEqual({
      os: 'ios',
      installed: false,
      isStandalone: false,
      inAppBrowser: null,
      blocksGoogleOAuth: false,
      isIosNonSafari: false,
    });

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

  it('detects Android Chrome, Samsung Internet, Edge, Firefox, Desktop browsers, and standalone installed state', () => {
    const androidChrome = detectPlatform(
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      false,
      5,
    );
    expect(androidChrome).toEqual({
      os: 'android',
      installed: false,
      isStandalone: false,
      inAppBrowser: null,
      blocksGoogleOAuth: false,
      isIosNonSafari: false,
    });

    const samsung = detectPlatform(
      'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
      false,
      5,
    );
    expect(samsung.os).toBe('android');
    expect(samsung.inAppBrowser).toBeNull();

    const androidEdge = detectPlatform(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.2903.50',
      false,
      5,
    );
    expect(androidEdge.os).toBe('android');
    expect(androidEdge.inAppBrowser).toBeNull();

    const androidFirefox = detectPlatform(
      'Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0',
      false,
      5,
    );
    expect(androidFirefox.os).toBe('android');
    expect(androidFirefox.inAppBrowser).toBeNull();

    const desktopSafari = detectPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
      false,
      0,
    );
    expect(desktopSafari.os).toBe('desktop');
    expect(desktopSafari.inAppBrowser).toBeNull();

    const desktopFirefox = detectPlatform(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
      false,
      0,
    );
    expect(desktopFirefox.os).toBe('desktop');

    const installedPwa = detectPlatform(
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      true,
      5,
    );
    expect(installedPwa.installed).toBe(true);
    expect(installedPwa.isStandalone).toBe(true);
  });

  it('distinguishes Gmail/WhatsApp Custom Tabs (Google OAuth OK) from strict WebViews (Google OAuth blocked)', () => {
    const chromeUa =
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

    const gmail = detectPlatform(chromeUa, false, 5, 'android-app://com.google.android.gm/');
    expect(gmail.inAppBrowser).toBe('Gmail');
    expect(gmail.blocksGoogleOAuth).toBe(false);

    const whatsapp = detectPlatform(chromeUa, false, 5, 'android-app://com.whatsapp/');
    expect(whatsapp.inAppBrowser).toBe('WhatsApp');
    expect(whatsapp.blocksGoogleOAuth).toBe(false);

    expect(detectPlatform(chromeUa, false, 5, 'android-app://com.android.chrome/').inAppBrowser).toBeNull();

    const instagram = detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Instagram 350.0.0', false, 5);
    expect(instagram.inAppBrowser).toBe('Instagram');
    expect(instagram.blocksGoogleOAuth).toBe(true);

    const tiktok = detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) BytedanceWebview/d8a21c6', false, 5);
    expect(tiktok.inAppBrowser).toBe('TikTok');
    expect(tiktok.blocksGoogleOAuth).toBe(true);

    const fb = detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) [FBAN/FBIOS;FBAV/480.0]', false, 5);
    expect(fb.inAppBrowser).toBe('Facebook');
    expect(fb.blocksGoogleOAuth).toBe(true);

    const reddit = detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Reddit/Version 2026.4', false, 5);
    expect(reddit.inAppBrowser).toBe('Reddit');
    expect(reddit.blocksGoogleOAuth).toBe(true);
  });

  it('appends and reads ?install=1 for copied links', () => {
    const withParam = buildInstallUrl('https://korsen.vercel.app/p/demo?ref=saiyam');
    expect(withParam).toBe('https://korsen.vercel.app/p/demo?ref=saiyam&install=1');
    expect(hasInstallIntentParam('?ref=saiyam&install=1')).toBe(true);
    expect(hasInstallIntentParam('?ref=saiyam')).toBe(false);
  });

  it('respects the 7-day dismiss cooldown without nagging', () => {
    const t0 = 1_700_000_000_000;
    expect(isInstallDismissed(t0)).toBe(false);
    dismissInstallCard(t0);
    expect(isInstallDismissed(t0 + 3 * 864e5)).toBe(true);
    expect(isInstallDismissed(t0 + 8 * 864e5)).toBe(false);
  });

  it('persists installed state in sessionStorage (survives back-nav/reload) and clears legacy localStorage so uninstalls recover', () => {
    localStorage.setItem('pwa:installed', '1');
    expect(isMarkedInstalled()).toBe(false);
    expect(localStorage.getItem('pwa:installed')).toBeNull();
    setMarkedInstalled(true);
    expect(isMarkedInstalled()).toBe(true);
    setMarkedInstalled(false);
    expect(isMarkedInstalled()).toBe(false);
  });
});
