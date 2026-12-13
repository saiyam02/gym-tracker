import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Link2,
  Loader2,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../lib/auth';
import {
  buildShareSnapshot,
  deleteMyShare,
  fetchMyShare,
  setShareActive,
  shareUrl,
  upsertMyShare,
  type PublicShareRecord,
  type SharePrivacy,
  type ShareTimeframe,
  type StatsData,
} from '../lib/share';
import { renderStoryCard } from '../lib/shareCard';
import { fmtMuscle, round, toDisplay } from '../lib/stats';
import { cloudEnabled } from '../lib/supabase';
import { track } from '../lib/telemetry';
import { Button, Chip, Sheet, cx } from './ui';

const TIMEFRAMES: { id: ShareTimeframe; label: string }[] = [
  { id: '30d', label: '30 days' },
  { id: '90d', label: '90 days' },
  { id: 'all', label: 'All time' },
];

export function ShareProgressSheet({
  open,
  onClose,
  stats,
}: {
  open: boolean;
  onClose: () => void;
  stats: StatsData;
}) {
  const { session } = useAuth();
  const user = session?.user ?? null;
  const defaultName =
    (user?.user_metadata?.full_name as string | undefined)?.split(' ')[0] ??
    (user?.user_metadata?.name as string | undefined)?.split(' ')[0] ??
    '';

  const [timeframe, setTimeframe] = useState<ShareTimeframe>('90d');
  const [privacy, setPrivacy] = useState<SharePrivacy>(() => ({
    displayName: defaultName,
    showWorkouts: true,
    showStrength: true,
    showNutrition: true,
    showCalories: false,
    showBodyDelta: true,
    showBadges: true,
  }));
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const [existing, setExisting] = useState<PublicShareRecord | null>(null);
  const [busyAction, setBusyAction] = useState<null | 'share' | 'link' | 'copyImg' | 'save' | 'manage'>(null);
  const [doneBadge, setDoneBadge] = useState<null | 'link' | 'copyImg' | 'save'>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [cardAsset, setCardAsset] = useState<{ blob: Blob; dataUrl: string } | null>(null);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (defaultName && !privacy.displayName) {
      setPrivacy((p) => ({ ...p, displayName: defaultName }));
    }
  }, [defaultName]);

  // Load existing public share silently when sheet opens
  useEffect(() => {
    if (open) track('share_opened');
    if (!open || !user || !cloudEnabled) return;
    let alive = true;
    setErr(null);
    setToast(null);
    fetchMyShare(user.id)
      .then((rec) => {
        if (!alive) return;
        setExisting(rec);
        if (rec?.snapshot) {
          setTimeframe(rec.snapshot.timeframe);
          setPrivacy((p) => ({
            ...p,
            displayName: rec.snapshot.displayName === 'Korsen Athlete' ? p.displayName : rec.snapshot.displayName,
            showWorkouts: !!rec.snapshot.workouts,
            showStrength: !!rec.snapshot.strength,
            showNutrition: !!rec.snapshot.nutrition,
            showCalories: rec.snapshot.nutrition?.avgKcal != null,
            showBodyDelta: !!rec.snapshot.body || p.showBodyDelta,
            showBadges: !!rec.snapshot.badges || p.showBadges,
          }));
        }
      })
      .catch(() => {
        /* silently ignore until user publishes */
      });
    return () => {
      alive = false;
    };
  }, [open, user]);

  const snapshot = useMemo(
    () => buildShareSnapshot(stats, timeframe, privacy),
    [stats, timeframe, privacy],
  );

  const hasAnySection =
    privacy.showWorkouts || privacy.showStrength || privacy.showNutrition || privacy.showBodyDelta || privacy.showBadges;

  const shownCount = [
    privacy.showWorkouts,
    privacy.showStrength,
    privacy.showNutrition,
    privacy.showBodyDelta,
    privacy.showBadges,
  ].filter(Boolean).length;

  const liveUrl = existing?.slug ? shareUrl(existing.slug) : null;
  const linkShort = liveUrl ? liveUrl.replace(/^https?:\/\//, '') : `${window.location.host}`;

  // Automatically render live 9:16 Story Card preview whenever sheet is open or settings change
  useEffect(() => {
    if (!open || !hasAnySection) {
      setCardAsset(null);
      return;
    }
    let alive = true;
    setRendering(true);
    const t = setTimeout(() => {
      renderStoryCard(snapshot, linkShort)
        .then((res) => {
          if (alive) setCardAsset(res);
        })
        .catch(() => {
          if (alive) setCardAsset(null);
        })
        .finally(() => {
          if (alive) setRendering(false);
        });
    }, 80);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [open, snapshot, linkShort, hasAnySection]);

  const flashDone = (kind: 'link' | 'copyImg' | 'save', msg: string) => {
    setDoneBadge(kind);
    setToast(msg);
    setTimeout(() => setDoneBadge((cur) => (cur === kind ? null : cur)), 2200);
  };

  /** Silently creates or updates the user's live /p/<slug> link in Supabase. */
  const ensureLiveLink = async (): Promise<PublicShareRecord | null> => {
    if (!cloudEnabled || !user) return null;
    const rec = await upsertMyShare(user.id, snapshot, existing?.slug);
    setExisting(rec);
    return rec;
  };

  const toggle = (k: keyof Omit<SharePrivacy, 'displayName'>) =>
    setPrivacy((p) => {
      const next = { ...p, [k]: !p[k] };
      if (k === 'showNutrition' && !next.showNutrition) next.showCalories = false;
      return next;
    });

  const copyBlobToClipboard = async (blob: Blob): Promise<boolean> => {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    } catch {
      return false;
    }
  };

  const triggerDownload = (dataUrl: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'korsen-progress.png';
    a.click();
  };

  /** Primary Share action: auto-syncs live link, renders crisp card, opens native Share Sheet (mobile) or copies image (desktop). */
  const handlePrimaryShare = async () => {
    if (!hasAnySection) return;
    setBusyAction('share');
    setErr(null);
    setToast(null);
    try {
      let rec = existing;
      try {
        rec = await ensureLiveLink();
      } catch {
        // Still allow sharing the image even if offline or SQL migration not run yet
      }
      const url = rec?.slug ? shareUrl(rec.slug) : undefined;
      const urlText = url ? url.replace(/^https?:\/\//, '') : linkShort;
      const asset = await renderStoryCard(snapshot, urlText);
      setCardAsset(asset);

      const file = new File([asset.blob], 'korsen-progress.png', { type: 'image/png' });
      const caption = url
        ? `My ${snapshot.timeframeLabel.toLowerCase()} progress on Korsen 💪 ${url}`
        : `My ${snapshot.timeframeLabel.toLowerCase()} progress on Korsen 💪`;

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `${snapshot.displayName}'s Korsen Progress`,
            text: caption,
          });
          track('share_action', { action: 'native', timeframe });
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') return;
        }
      }

      // Desktop fallback: try direct clipboard image copy (Cmd+V into Reddit / WhatsApp Web / X!)
      const copiedImg = await copyBlobToClipboard(asset.blob);
      if (copiedImg) {
        track('share_action', { action: 'copy_image', timeframe });
        flashDone('copyImg', 'Image copied! Paste directly into WhatsApp Web, Reddit, or X.');
      } else {
        track('share_action', { action: 'download', timeframe });
        triggerDownload(asset.dataUrl);
        flashDone('save', 'Story card saved — ready to post!');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not share right now.');
    } finally {
      setBusyAction(null);
    }
  };

  /** 1-tap Copy Link: silently publishes/updates the live /p/<slug> page & copies URL. */
  const handleCopyLink = async () => {
    if (!hasAnySection) return;
    setBusyAction('link');
    setErr(null);
    setToast(null);
    try {
      const rec = await ensureLiveLink();
      if (!rec) throw new Error('Sign in with cloud sync to create a shareable link.');
      const url = shareUrl(rec.slug);
      await navigator.clipboard.writeText(url);
      track('share_action', { action: 'copy_link', timeframe });
      flashDone('link', 'Progress link copied! Anyone can open it without signing in.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not copy progress link.');
    } finally {
      setBusyAction(null);
    }
  };

  /** 1-tap Copy Image: copies PNG straight to clipboard (no file download!). */
  const handleCopyImage = async () => {
    if (!hasAnySection) return;
    setBusyAction('copyImg');
    setErr(null);
    setToast(null);
    try {
      const asset = cardAsset ?? (await renderStoryCard(snapshot, linkShort));
      setCardAsset(asset);
      const ok = await copyBlobToClipboard(asset.blob);
      if (ok) {
        flashDone('copyImg', 'Image copied — paste directly into WhatsApp, Reddit, or X!');
      } else {
        triggerDownload(asset.dataUrl);
        flashDone('save', 'Clipboard image not supported here — saved PNG instead.');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not copy image.');
    } finally {
      setBusyAction(null);
    }
  };

  /** Save PNG to Camera Roll / Downloads (useful for iOS IG Stories). */
  const handleSavePng = async () => {
    if (!hasAnySection) return;
    setBusyAction('save');
    setErr(null);
    setToast(null);
    try {
      const asset = cardAsset ?? (await renderStoryCard(snapshot, linkShort));
      setCardAsset(asset);
      triggerDownload(asset.dataUrl);
      flashDone('save', 'Saved korsen-progress.png!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save image.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleActive = async () => {
    if (!user || !existing) return;
    setBusyAction('manage');
    setErr(null);
    try {
      const next = !existing.active;
      await setShareActive(user.id, next);
      setExisting({ ...existing, active: next });
      setToast(next ? 'Public link resumed.' : 'Public link paused — visitors can no longer view it.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update link status.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    if (!user || !existing) return;
    if (!window.confirm('Remove your public progress link? Anyone with the old URL will no longer see your stats.')) return;
    setBusyAction('manage');
    setErr(null);
    try {
      await deleteMyShare(user.id);
      setExisting(null);
      setToast('Public link removed.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not delete link.');
    } finally {
      setBusyAction(null);
    }
  };

  const bodyWeightSub = useMemo(() => {
    if (!snapshot.body) return 'No weight/muscle trend yet in this window';
    const parts: string[] = [];
    if (snapshot.body.weightDeltaKg != null) {
      const v = toDisplay(Math.abs(snapshot.body.weightDeltaKg), snapshot.unit) ?? 0;
      const sign = snapshot.body.weightDeltaKg > 0.05 ? '+' : snapshot.body.weightDeltaKg < -0.05 ? '−' : '';
      parts.push(`${sign}${round(v, 1)} ${snapshot.unit}`);
    }
    if (snapshot.body.muscleGainKg != null) {
      parts.push(`${fmtMuscle(snapshot.body.muscleGainKg, snapshot.unit, true)} muscle`);
    }
    return parts.join(' · ') || 'Exact weight stays private';
  }, [snapshot.body, snapshot.unit]);

  return (
    <Sheet open={open} onClose={onClose} title="Share progress" tall>
      <div className="space-y-4">
        {/* 1. Timeframe pills */}
        <div className="flex items-center justify-center gap-2">
          {TIMEFRAMES.map((t) => (
            <Chip key={t.id} active={timeframe === t.id} onClick={() => setTimeframe(t.id)}>
              {t.label}
            </Chip>
          ))}
        </div>

        {/* 2. Card-First Live 9:16 Story Preview */}
        <div className="flex flex-col items-center">
          <div className="relative flex h-[330px] w-[186px] items-center justify-center overflow-hidden rounded-2xl border border-line bg-bg shadow-[0_18px_50px_rgba(0,0,0,0.65)]">
            {!hasAnySection ? (
              <div className="px-4 text-center text-xs text-muted">
                Turn on at least one section under Customize below.
              </div>
            ) : cardAsset ? (
              <img
                src={cardAsset.dataUrl}
                alt="Your Korsen progress card"
                className={cx('h-full w-full object-cover transition-opacity', rendering && 'opacity-70')}
              />
            ) : (
              <Loader2 size={22} className="animate-spin text-accent" />
            )}
          </div>
        </div>

        {/* Feedback / Error banners */}
        {err && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-center text-xs text-red-300">
            {err}
          </div>
        )}
        {toast && (
          <div className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-center text-xs font-medium text-accent">
            {toast}
          </div>
        )}

        {/* 3. Consumer-Grade Action Buttons (Zero "Create link" jargon!) */}
        <div className="space-y-2">
          <Button
            size="lg"
            className="w-full shadow-[0_0_26px_rgba(198,244,50,0.28)]"
            onClick={handlePrimaryShare}
            disabled={busyAction !== null || !hasAnySection}
          >
            {busyAction === 'share' ? <Loader2 size={18} className="animate-spin" /> : <Share2 size={18} />}
            Share to WhatsApp, IG &amp; more
          </Button>

          <div className="grid grid-cols-3 gap-2">
            {cloudEnabled && user && (
              <button
                type="button"
                onClick={handleCopyLink}
                disabled={busyAction !== null || !hasAnySection}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-card2/70 px-2 py-2.5 text-[11px] font-semibold text-white transition active:scale-95 disabled:opacity-40"
              >
                {busyAction === 'link' ? (
                  <Loader2 size={16} className="animate-spin text-accent" />
                ) : doneBadge === 'link' ? (
                  <Check size={16} className="text-accent" />
                ) : (
                  <Link2 size={16} className="text-accent" />
                )}
                {doneBadge === 'link' ? 'Copied!' : 'Copy link'}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyImage}
              disabled={busyAction !== null || !hasAnySection}
              className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-card2/70 px-2 py-2.5 text-[11px] font-semibold text-white transition active:scale-95 disabled:opacity-40"
            >
              {busyAction === 'copyImg' ? (
                <Loader2 size={16} className="animate-spin text-accent" />
              ) : doneBadge === 'copyImg' ? (
                <Check size={16} className="text-accent" />
              ) : (
                <Copy size={16} className="text-accent" />
              )}
              {doneBadge === 'copyImg' ? 'Copied!' : 'Copy image'}
            </button>
            <button
              type="button"
              onClick={handleSavePng}
              disabled={busyAction !== null || !hasAnySection}
              className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-card2/70 px-2 py-2.5 text-[11px] font-semibold text-white transition active:scale-95 disabled:opacity-40"
            >
              {busyAction === 'save' ? (
                <Loader2 size={16} className="animate-spin text-accent" />
              ) : doneBadge === 'save' ? (
                <Check size={16} className="text-accent" />
              ) : (
                <Download size={16} className="text-accent" />
              )}
              {doneBadge === 'save' ? 'Saved!' : 'Save PNG'}
            </button>
          </div>
        </div>

        {/* 4. Collapsible Customize & Privacy drawer */}
        <div className="overflow-hidden rounded-2xl border border-line bg-card2/40">
          <button
            type="button"
            onClick={() => setCustomizeOpen((o) => !o)}
            className="flex w-full items-center justify-between px-3.5 py-3 text-left"
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={15} className="text-accent" />
              <span className="text-sm font-semibold">Customize &amp; privacy</span>
              <span className="rounded-full bg-card2 px-2 py-0.5 text-[10px] font-medium text-muted">
                {shownCount}/5 shown
              </span>
            </div>
            {customizeOpen ? <ChevronUp size={16} className="text-muted" /> : <ChevronDown size={16} className="text-muted" />}
          </button>

          {customizeOpen && (
            <div className="space-y-3 border-t border-line/70 px-3.5 pb-3.5 pt-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Display name (optional)
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={privacy.displayName}
                  onChange={(e) => setPrivacy((p) => ({ ...p, displayName: e.target.value }))}
                  placeholder="Leave blank for “Korsen Athlete”"
                  className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-white placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-accent">
                <ShieldCheck size={13} /> Unchecked data is never uploaded or shown
              </div>

              <div className="divide-y divide-line/60 overflow-hidden rounded-xl border border-line/70 bg-bg/50">
                <ToggleRow
                  checked={privacy.showWorkouts}
                  onChange={() => toggle('showWorkouts')}
                  title="Workouts & weekly rings"
                  sub="Sessions logged, streak & weekly rings"
                />
                <ToggleRow
                  checked={privacy.showStrength}
                  onChange={() => toggle('showStrength')}
                  title="Top lifts & volume"
                  sub="Total weight lifted & top 3 PRs"
                />
                <ToggleRow
                  checked={privacy.showNutrition}
                  onChange={() => toggle('showNutrition')}
                  title="Food log & protein"
                  sub="Days tracked, rings & avg daily protein"
                />
                {privacy.showNutrition && (
                  <ToggleRow
                    checked={privacy.showCalories}
                    onChange={() => toggle('showCalories')}
                    title="Show average daily calories"
                    sub="Off by default — hides exact kcal intake"
                    indent
                  />
                )}
                <ToggleRow
                  checked={privacy.showBodyDelta}
                  onChange={() => toggle('showBodyDelta')}
                  title="Body recomp (weight & muscle)"
                  sub={`${bodyWeightSub} · Exact weight & photos stay private`}
                />
                <ToggleRow
                  checked={privacy.showBadges}
                  onChange={() => toggle('showBadges')}
                  title="Earned badges"
                  sub="Unlocked Korsen milestones"
                />
              </div>
            </div>
          )}
        </div>

        {/* 5. Quiet live-link management strip (only shown once a link has been created) */}
        {existing && liveUrl && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line/70 bg-bg/60 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span
                className={cx(
                  'h-2 w-2 rounded-full',
                  existing.active ? 'bg-accent shadow-[0_0_8px_rgba(198,244,50,0.7)]' : 'bg-muted',
                )}
              />
              <span className="font-medium text-white/90">{existing.active ? 'Public link active' : 'Link paused'}</span>
              {existing.views > 0 && <span className="text-muted">· 👀 {existing.views}</span>}
            </div>
            <div className="flex items-center gap-3">
              <a
                href={`/p/${existing.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                Open <ExternalLink size={11} />
              </a>
              <button
                type="button"
                onClick={handleToggleActive}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1 text-muted hover:text-white"
              >
                {existing.active ? <><EyeOff size={12} /> Pause</> : <><Eye size={12} /> Resume</>}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1 text-red-400 hover:text-red-300"
              >
                <Trash2 size={12} /> Remove
              </button>
            </div>
          </div>
        )}

        {/* Quiet hint about mobile direct share vs image icon usage */}
        <div className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted">
          <ImageIcon size={12} />
          <span>Copy link auto-updates your public page with your current choices.</span>
        </div>
      </div>
    </Sheet>
  );
}

function ToggleRow({
  checked,
  onChange,
  title,
  sub,
  indent,
}: {
  checked: boolean;
  onChange: () => void;
  title: string;
  sub: string;
  indent?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={cx(
        'flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition active:bg-card2',
        indent && 'bg-black/25 pl-6',
      )}
    >
      <div className="min-w-0">
        <div className="text-xs font-semibold text-white">{title}</div>
        <div className="text-[10px] leading-snug text-muted">{sub}</div>
      </div>
      <div
        className={cx(
          'relative h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-accent' : 'bg-line',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-4 w-4 rounded-full transition-transform',
            checked ? 'translate-x-4 bg-black' : 'translate-x-0.5 bg-white/80',
          )}
        />
      </div>
    </button>
  );
}
