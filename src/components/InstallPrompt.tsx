import { Check, CheckCircle2, Copy, Download, ExternalLink, MoreVertical, PlusSquare, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import {
  buildInstallUrl,
  clearMarkedInstalled,
  dismissInstallCard,
  hasInstallIntentParam,
  triggerNativeInstall,
  useInstallPrompt,
  type InAppBrowser,
} from '../lib/install';
import { track } from '../lib/telemetry';
import { Button, Sheet, cx } from './ui';

/**
 * Shown ONLY in strict embedded WebViews (Instagram, Facebook, TikTok, LinkedIn, Reddit, X, Snapchat)
 * where Google Sign-In itself is blocked with `403 disallowed_useragent`.
 * Never shown in Gmail/WhatsApp Chrome Custom Tabs where Google Sign-In works fine.
 */
export function InAppBrowserBanner({ className }: { className?: string }) {
  const { platform } = useInstallPrompt();
  const [hidden, setHidden] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!platform.blocksGoogleOAuth || !platform.inAppBrowser || platform.isStandalone || hidden) return null;

  const menuSymbol = platform.os === 'android' ? '⋮' : '⋯';
  const browserLabel = platform.os === 'ios' ? 'Safari' : 'your browser';

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(buildInstallUrl(window.location.href));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      className={cx(
        'flex items-start gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-100',
        className,
      )}
    >
      <ExternalLink size={16} className="mt-0.5 shrink-0 text-amber-300" />
      <div className="min-w-0 flex-1 leading-snug">
        <span className="font-bold text-white">Opened in {platform.inAppBrowser}</span>
        {' — '}tap <span className="font-bold text-white">{menuSymbol}</span> →{' '}
        <span className="font-bold text-white">Open in {browserLabel}</span> so Google Sign-In &amp; app install work smoothly.
        <div className="mt-1.5 flex items-center gap-2">
          <button
            type="button"
            onClick={copyUrl}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold text-white active:scale-95"
          >
            {copied ? <><Check size={11} className="text-accent" /> Link copied</> : <><Copy size={11} /> Copy link</>}
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setHidden(true)}
        className="rounded-full p-1 text-amber-200/70 hover:text-white"
        aria-label="Dismiss"
      >
        <X size={14} />
      </button>
    </div>
  );
}

/**
 * Smart OS-aware install card:
 *  - Always presents a friendly "Install" CTA (never "How" or "Open in Chrome").
 *  - Android/Desktop normal browser: real 1-tap native install prompt.
 *  - In-app browser (Gmail, WhatsApp, Reddit, etc.) or iOS: crisp 2-step guide sheet.
 *  - Already installed: hidden on Home, shows "Installed" confirmation in Settings.
 */
export function InstallAppCard({ placement = 'home' }: { placement?: 'home' | 'settings' }) {
  const { platform, canNativeInstall, dismissed } = useInstallPrompt();
  const [guideOpen, setGuideOpen] = useState(false);
  const [installing, setInstalling] = useState(false);
  const forceShow = hasInstallIntentParam();

  if (platform.installed) {
    if (placement === 'home') return null;
    return (
      <div className="flex items-center gap-2.5 rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm">
        <CheckCircle2 size={18} className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-white">Korsen is installed on this device</div>
          <div className="text-xs text-muted">Runs fullscreen &amp; offline like a native app</div>
        </div>
        {!platform.isStandalone && (
          <button
            type="button"
            onClick={() => clearMarkedInstalled()}
            className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/15"
          >
            Reinstall
          </button>
        )}
      </div>
    );
  }

  // On Home, respect 7-day dismiss cooldown (unless arrived via ?install=1), and stay hidden on desktop without native prompt
  if (placement === 'home') {
    if (dismissed && !forceShow) return null;
    if (platform.os === 'desktop' && !canNativeInstall) return null;
  }

  const handleInstall = async () => {
    track('install_clicked', { placement, native: canNativeInstall });
    if (canNativeInstall) {
      setInstalling(true);
      const outcome = await triggerNativeInstall();
      setInstalling(false);
      if (outcome === 'dismissed' && placement === 'home') dismissInstallCard();
      else if (outcome === 'unavailable') {
        track('install_guide_opened', { placement, inAppBrowser: platform.inAppBrowser });
        setGuideOpen(true);
      }
      return;
    }
    track('install_guide_opened', { placement, inAppBrowser: platform.inAppBrowser });
    setGuideOpen(true);
  };

  const subtitle = canNativeInstall
    ? '1 tap · Adds Korsen straight to your apps & works offline'
    : platform.os === 'ios'
      ? '5 sec · Fullscreen app icon on your iPhone & works offline'
      : 'Fullscreen app icon on your phone & works offline';

  return (
    <>
      <div
        className={cx(
          'relative flex items-center gap-3 rounded-2xl border border-accent/30 bg-gradient-to-r from-accent/12 via-card to-card p-3.5',
          placement === 'home' && 'mt-4',
        )}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/40 bg-accent/15 text-accent">
          <Smartphone size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-white">Install Korsen App</div>
          <div className="mt-0.5 text-[11px] leading-snug text-muted">{subtitle}</div>
        </div>
        <button
          type="button"
          onClick={handleInstall}
          disabled={installing}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-accent px-3 py-2 text-xs font-extrabold text-black active:scale-95 disabled:opacity-60"
        >
          <Download size={13} />
          Install
        </button>
        {placement === 'home' && (
          <button
            type="button"
            onClick={() => dismissInstallCard()}
            className="ml-0.5 rounded-full p-1 text-muted hover:text-white"
            aria-label="Dismiss install prompt"
          >
            <X size={15} />
          </button>
        )}
      </div>

      <InstallGuideSheet
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        os={platform.os}
        inAppBrowser={platform.inAppBrowser}
        isIosNonSafari={platform.isIosNonSafari}
      />
    </>
  );
}

/**
 * Prominent top-header "Install App" pill for Login (immediately visible above the fold).
 * Falls back to `fallback` (e.g. "Free & Offline-First") when already installed or on non-installable desktop.
 */
export function InstallHeaderPill({ fallback }: { fallback?: React.ReactNode }) {
  const { platform, canNativeInstall } = useInstallPrompt();
  const [guideOpen, setGuideOpen] = useState(false);

  if (platform.installed || (platform.os === 'desktop' && !canNativeInstall)) {
    return <>{fallback ?? null}</>;
  }

  const handleTap = async () => {
    track('install_clicked', { placement: 'header', native: canNativeInstall });
    if (canNativeInstall) {
      const outcome = await triggerNativeInstall();
      if (outcome === 'unavailable') {
        track('install_guide_opened', { placement: 'header', inAppBrowser: platform.inAppBrowser });
        setGuideOpen(true);
      }
      return;
    }
    track('install_guide_opened', { placement: 'header', inAppBrowser: platform.inAppBrowser });
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleTap}
        className="inline-flex items-center gap-1.5 rounded-full border border-accent/60 bg-accent px-3 py-1.5 text-xs font-extrabold text-black shadow-[0_0_20px_rgba(198,244,50,0.3)] transition active:scale-95"
      >
        <Download size={13} />
        Install App
      </button>
      <InstallGuideSheet
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        os={platform.os}
        inAppBrowser={platform.inAppBrowser}
        isIosNonSafari={platform.isIosNonSafari}
      />
    </>
  );
}

/**
 * Install CTA for Login (prominent card) and PublicShare (compact button).
 * Works cleanly on iPhone, Android browsers, AND in-app browsers like Gmail/WhatsApp.
 */
export function InstallLoginButton({ variant = 'card' }: { variant?: 'card' | 'compact' }) {
  const { platform, canNativeInstall } = useInstallPrompt();
  const [guideOpen, setGuideOpen] = useState(false);

  if (platform.installed) return null;
  if (platform.os === 'desktop' && !canNativeInstall) return null;

  const handleTap = async () => {
    const placement = variant === 'compact' ? 'share' : 'login';
    track('install_clicked', { placement, native: canNativeInstall });
    if (canNativeInstall) {
      const outcome = await triggerNativeInstall();
      if (outcome === 'unavailable') {
        track('install_guide_opened', { placement, inAppBrowser: platform.inAppBrowser });
        setGuideOpen(true);
      }
      return;
    }
    track('install_guide_opened', { placement, inAppBrowser: platform.inAppBrowser });
    setGuideOpen(true);
  };

  const subtitle =
    platform.os === 'ios'
      ? 'Sign in once inside the app · 5 sec setup'
      : canNativeInstall
        ? '1 tap · Fullscreen & works offline in the gym'
        : 'Fullscreen app icon & works offline in the gym';

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleTap}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-accent/35 bg-accent/10 px-3 py-2.5 text-xs font-bold text-accent transition active:scale-[0.98]"
        >
          <Download size={14} />
          {platform.os === 'ios'
            ? 'Install app first (sign in once inside the app)'
            : canNativeInstall
              ? 'Install Korsen app (1 tap)'
              : 'Install Korsen app'}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleTap}
          className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-accent/45 bg-gradient-to-r from-accent/16 via-card to-card p-3 text-left shadow-[0_0_24px_rgba(198,244,50,0.12)] transition active:scale-[0.98]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/45 bg-accent/20 text-accent">
            <Smartphone size={19} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold text-white">Install Korsen App</div>
            <div className="mt-0.5 text-[11px] leading-snug text-muted">{subtitle}</div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-extrabold text-black">
            <Download size={12} />
            Install
          </span>
        </button>
      )}
      <InstallGuideSheet
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        os={platform.os}
        inAppBrowser={platform.inAppBrowser}
        isIosNonSafari={platform.isIosNonSafari}
      />
    </>
  );
}

function IosShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 text-accent" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v12" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
    </svg>
  );
}

function InstallGuideSheet({
  open,
  onClose,
  os,
  inAppBrowser,
  isIosNonSafari,
}: {
  open: boolean;
  onClose: () => void;
  os: 'ios' | 'android' | 'desktop';
  inAppBrowser: InAppBrowser;
  isIosNonSafari: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const copyInstallLink = async () => {
    try {
      await navigator.clipboard.writeText(buildInstallUrl(window.location.href));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* ignore */
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Install Korsen">
      <div className="space-y-4">
        {inAppBrowser ? (
          <>
            <p className="text-xs leading-relaxed text-muted">
              {inAppBrowser}&rsquo;s mini-browser doesn&rsquo;t allow installing apps directly — open Korsen in{' '}
              {os === 'ios' ? 'Safari' : 'your browser'} and it installs in 1 tap:
            </p>

            {os === 'ios' ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3 rounded-2xl border border-line bg-card2/60 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                    <ExternalLink size={20} />
                  </div>
                  <div className="text-sm">
                    <div className="font-bold text-white">1. Open in Safari</div>
                    <div className="text-xs text-muted">Tap the compass icon or <b>⋯</b> → <b>Open in Safari</b></div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-line bg-card2/60 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                    <PlusSquare size={20} />
                  </div>
                  <div className="text-sm">
                    <div className="font-bold text-white">2. Tap Share → Add to Home Screen</div>
                    <div className="text-xs text-muted">Takes 5 seconds — no App Store download needed</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3 rounded-2xl border border-line bg-card2/60 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                    <MoreVertical size={20} />
                  </div>
                  <div className="text-sm">
                    <div className="font-bold text-white">1. Tap ⋮ → &ldquo;Open in browser&rdquo;</div>
                    <div className="text-xs text-muted">Top-right menu — opens in your default browser</div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-line bg-card2/60 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                    <Download size={20} />
                  </div>
                  <div className="text-sm">
                    <div className="font-bold text-white">2. Tap &ldquo;Install&rdquo;</div>
                    <div className="text-xs text-muted">Installs straight to your apps in 1 tap</div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={copyInstallLink}>
                {copied ? <><Check size={15} className="text-accent" /> Copied</> : <><Copy size={15} /> Copy link</>}
              </Button>
              <Button className="flex-1" onClick={onClose}>Got it</Button>
            </div>
          </>
        ) : os === 'ios' ? (
          <>
            <p className="text-xs leading-relaxed text-muted">
              No App Store download needed — add Korsen to your home screen in 5 seconds for fullscreen speed and offline gym logging.
            </p>
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 rounded-2xl border border-line bg-card2/60 p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15">
                  <IosShareIcon />
                </div>
                <div className="text-sm">
                  <div className="font-bold text-white">1. Tap the Share button</div>
                  <div className="text-xs text-muted">
                    {isIosNonSafari
                      ? 'At the top-right of your browser (or open in Safari for the cleanest experience)'
                      : 'At the bottom center of Safari'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-line bg-card2/60 p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                  <PlusSquare size={20} />
                </div>
                <div className="text-sm">
                  <div className="font-bold text-white">2. Tap &ldquo;Add to Home Screen&rdquo;</div>
                  <div className="text-xs text-muted">Scroll down slightly in the menu, then tap <b>Add</b></div>
                </div>
              </div>
            </div>
            <Button className="w-full" onClick={onClose}>Got it</Button>
          </>
        ) : (
          <>
            <p className="text-xs leading-relaxed text-muted">
              No App Store download needed — add Korsen to your home screen in 5 seconds for fullscreen speed and offline gym logging.
            </p>
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 rounded-2xl border border-line bg-card2/60 p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                  <MoreVertical size={20} />
                </div>
                <div className="text-sm">
                  <div className="font-bold text-white">1. Tap your browser menu (⋮)</div>
                  <div className="text-xs text-muted">Usually in the top-right corner of your browser</div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-line bg-card2/60 p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                  <Download size={20} />
                </div>
                <div className="text-sm">
                  <div className="font-bold text-white">2. Tap &ldquo;Install app&rdquo;</div>
                  <div className="text-xs text-muted">Or &ldquo;Add to Home screen&rdquo; — Korsen appears right in your apps</div>
                </div>
              </div>
            </div>
            <Button className="w-full" onClick={onClose}>Got it</Button>
          </>
        )}
      </div>
    </Sheet>
  );
}
