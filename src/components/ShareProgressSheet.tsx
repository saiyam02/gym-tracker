import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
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
import { fmtMuscle, fmtVolume, round, toDisplay } from '../lib/stats';
import { cloudEnabled } from '../lib/supabase';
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

  const [existing, setExisting] = useState<PublicShareRecord | null>(null);
  const [loadingShare, setLoadingShare] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState(false);

  // Sync default display name once user loads
  useEffect(() => {
    if (defaultName && !privacy.displayName) {
      setPrivacy((p) => ({ ...p, displayName: defaultName }));
    }
  }, [defaultName]);

  // Load existing public share record when sheet opens
  useEffect(() => {
    if (!open || !user || !cloudEnabled) return;
    let alive = true;
    setLoadingShare(true);
    setErr(null);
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
      .catch((e) => {
        if (alive) setErr(e instanceof Error ? e.message : 'Could not load share settings.');
      })
      .finally(() => {
        if (alive) setLoadingShare(false);
      });
    return () => {
      alive = false;
    };
  }, [open, user]);

  const snapshot = useMemo(
    () => buildShareSnapshot(stats, timeframe, privacy),
    [stats, timeframe, privacy],
  );

  // Invalidate cached story card preview when user edits timeframe/privacy/link
  useEffect(() => {
    setCardPreviewUrl(null);
  }, [snapshot, existing?.slug]);

  const liveUrl = existing?.slug ? shareUrl(existing.slug) : null;
  const linkShort = liveUrl ? liveUrl.replace(/^https?:\/\//, '') : undefined;

  const hasAnySection =
    privacy.showWorkouts || privacy.showStrength || privacy.showNutrition || privacy.showBodyDelta || privacy.showBadges;

  const toggle = (k: keyof Omit<SharePrivacy, 'displayName'>) =>
    setPrivacy((p) => {
      const next = { ...p, [k]: !p[k] };
      if (k === 'showNutrition' && !next.showNutrition) next.showCalories = false;
      return next;
    });

  const handlePublish = async () => {
    if (!user) return;
    setSaving(true);
    setErr(null);
    setStatusMsg(null);
    try {
      const rec = await upsertMyShare(user.id, snapshot, existing?.slug);
      setExisting(rec);
      setStatusMsg(existing ? 'Live link updated with your latest stats!' : 'Your public progress link is live!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save share link.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    if (!liveUrl) return;
    try {
      await navigator.clipboard.writeText(liveUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErr('Copy failed — tap the link text to copy manually.');
    }
  };

  const handleShareLink = async () => {
    if (!liveUrl) return;
    const text = `Check out my ${snapshot.timeframeLabel.toLowerCase()} training & nutrition progress on Korsen 💪`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${snapshot.displayName}'s Korsen Progress`, text, url: liveUrl });
        return;
      } catch {
        // user cancelled share sheet
      }
    }
    await handleCopy();
  };

  const handleToggleActive = async () => {
    if (!user || !existing) return;
    setSaving(true);
    setErr(null);
    try {
      const next = !existing.active;
      await setShareActive(user.id, next);
      setExisting({ ...existing, active: next });
      setStatusMsg(next ? 'Link is active again.' : 'Link paused — visitors can no longer view it.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update link status.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !existing) return;
    if (!window.confirm('Delete your public progress link? Anyone with the old URL will no longer see your stats.')) return;
    setSaving(true);
    setErr(null);
    try {
      await deleteMyShare(user.id);
      setExisting(null);
      setStatusMsg('Public link deleted.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not delete link.');
    } finally {
      setSaving(false);
    }
  };

  const handleStoryCard = async (mode: 'share' | 'download') => {
    setCardBusy(true);
    setErr(null);
    try {
      const { blob, dataUrl } = await renderStoryCard(snapshot, linkShort);
      setCardPreviewUrl(dataUrl);
      const file = new File([blob], 'korsen-progress.png', { type: 'image/png' });

      if (mode === 'share' && navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `${snapshot.displayName}'s Korsen Progress`,
            text: liveUrl
              ? `My ${snapshot.timeframeLabel.toLowerCase()} progress logged on Korsen 💪 ${liveUrl}`
              : `My ${snapshot.timeframeLabel.toLowerCase()} progress logged on Korsen 💪`,
          });
          return;
        } catch {
          // user dismissed native share; keep preview visible
          return;
        }
      }

      // Fallback / Download PNG
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'korsen-progress.png';
      a.click();
      setStatusMsg('Story card saved! Ready for Instagram Stories or WhatsApp Status.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create Story card.');
    } finally {
      setCardBusy(false);
    }
  };

  const bodyWeightSub = useMemo(() => {
    if (!snapshot.body) return 'No weight/muscle trend yet in this window';
    const parts: string[] = [];
    if (snapshot.body.weightDeltaKg != null) {
      const v = toDisplay(Math.abs(snapshot.body.weightDeltaKg), snapshot.unit) ?? 0;
      const sign = snapshot.body.weightDeltaKg > 0.05 ? '+' : snapshot.body.weightDeltaKg < -0.05 ? '−' : '';
      parts.push(`${sign}${round(v, 1)} ${snapshot.unit} change`);
    }
    if (snapshot.body.muscleGainKg != null) {
      parts.push(`${fmtMuscle(snapshot.body.muscleGainKg, snapshot.unit, true)} est. muscle`);
    }
    return parts.join(' · ') || 'Change only — exact weight hidden';
  }, [snapshot.body, snapshot.unit]);

  return (
    <Sheet open={open} onClose={onClose} title="Share my progress" tall>
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-muted">
          Show your real consistency on Instagram, WhatsApp, or LinkedIn. Visitors see your proof card and can join <b className="text-white">Korsen</b> free in 45 sec.
        </p>

        {/* Timeframe selector */}
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">Timeframe</div>
          <div className="flex gap-2">
            {TIMEFRAMES.map((t) => (
              <Chip key={t.id} active={timeframe === t.id} onClick={() => setTimeframe(t.id)}>
                {t.label}
              </Chip>
            ))}
          </div>
        </div>

        {/* Live summary preview card */}
        <div className="rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/10 via-card2/80 to-card p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-accent">
                {snapshot.timeframeLabel} · {snapshot.dateRange}
              </div>
              <div className="truncate text-base font-extrabold">{snapshot.displayName}&apos;s Log</div>
            </div>
            <span className="shrink-0 rounded-full border border-accent/30 bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
              Preview
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {snapshot.workouts && (
              <span className="rounded-lg bg-black/40 px-2.5 py-1 text-xs font-semibold">
                🏋️ {snapshot.workouts.count} workouts
              </span>
            )}
            {snapshot.workouts && (snapshot.workouts.streakWeeks > 0 || snapshot.workouts.bestStreakWeeks > 0) && (
              <span className="rounded-lg bg-black/40 px-2.5 py-1 text-xs font-semibold">
                🔥 {snapshot.workouts.streakWeeks || snapshot.workouts.bestStreakWeeks}w streak
              </span>
            )}
            {snapshot.nutrition && (
              <span className="rounded-lg bg-black/40 px-2.5 py-1 text-xs font-semibold">
                🍽️ {snapshot.nutrition.totalTrackedDays}d food
                {snapshot.nutrition.avgProteinG != null ? ` · ${snapshot.nutrition.avgProteinG}g protein` : ''}
                {snapshot.nutrition.avgKcal != null ? ` · ${snapshot.nutrition.avgKcal} kcal` : ''}
              </span>
            )}
            {snapshot.strength && snapshot.strength.totalVolumeKg > 0 && (
              <span className="rounded-lg bg-black/40 px-2.5 py-1 text-xs font-semibold">
                ⚡ {fmtVolume(snapshot.strength.totalVolumeKg, snapshot.unit)}
                {snapshot.strength.totalPRs > 0 ? ` · ${snapshot.strength.totalPRs} PRs` : ''}
              </span>
            )}
            {snapshot.body?.weightDeltaKg != null && (
              <span className="rounded-lg bg-black/40 px-2.5 py-1 text-xs font-semibold text-accent">
                📉 {snapshot.body.weightDeltaKg > 0 ? '+' : ''}{round(toDisplay(snapshot.body.weightDeltaKg, snapshot.unit) ?? 0, 1)} {snapshot.unit}
              </span>
            )}
            {snapshot.body?.muscleGainKg != null && (
              <span className="rounded-lg bg-black/40 px-2.5 py-1 text-xs font-semibold text-accent">
                💪 {fmtMuscle(snapshot.body.muscleGainKg, snapshot.unit, true)} muscle
              </span>
            )}
            {snapshot.badges && snapshot.badges.length > 0 && (
              <span className="rounded-lg bg-black/40 px-2.5 py-1 text-xs font-semibold">
                🏅 {snapshot.badges.length} badges
              </span>
            )}
            {!hasAnySection && (
              <span className="text-xs text-amber-300">Turn on at least one section below to share.</span>
            )}
          </div>
        </div>

        {/* Display name */}
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted">
            Name shown on your card (optional)
          </label>
          <input
            type="text"
            maxLength={32}
            value={privacy.displayName}
            onChange={(e) => setPrivacy((p) => ({ ...p, displayName: e.target.value }))}
            placeholder="Leave blank to show “Korsen Athlete”"
            className="w-full rounded-xl border border-line bg-card2 px-3 py-2.5 text-sm text-white placeholder:text-muted/70 focus:border-accent focus:outline-none"
          />
        </div>

        {/* Privacy toggles */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">What to include</span>
            <span className="inline-flex items-center gap-1 text-[10px] text-accent">
              <ShieldCheck size={12} /> Unchecked data is never shared
            </span>
          </div>
          <div className="divide-y divide-line/70 overflow-hidden rounded-2xl border border-line bg-card2/40">
            <ToggleRow
              checked={privacy.showWorkouts}
              onChange={() => toggle('showWorkouts')}
              title="Workouts & consistency rings"
              sub="Sessions logged, time trained, streak & weekly rings"
            />
            <ToggleRow
              checked={privacy.showStrength}
              onChange={() => toggle('showStrength')}
              title="Strength, volume & top PRs"
              sub="Total weight lifted, fun comparison & top 3 personal records"
            />
            <ToggleRow
              checked={privacy.showNutrition}
              onChange={() => toggle('showNutrition')}
              title="Food log & protein consistency"
              sub="Days tracked, weekly food rings & avg daily protein"
            />
            {privacy.showNutrition && (
              <ToggleRow
                checked={privacy.showCalories}
                onChange={() => toggle('showCalories')}
                title="Show average daily calories"
                sub="Optional — keep off if you prefer to hide exact kcal intake"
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
              sub="Showcase your unlocked Korsen milestones"
            />
          </div>
        </div>

        {err && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {err}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-accent">
            {statusMsg}
          </div>
        )}

        {/* Section 1: Public Progress Link */}
        {cloudEnabled && user && (
          <div className="rounded-2xl border border-line bg-card2/50 p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Link2 size={16} className="text-accent" />
                Live Progress Link
              </div>
              {existing && (
                <div className="flex items-center gap-2 text-[11px]">
                  <span className={cx('rounded-full px-2 py-0.5 font-semibold', existing.active ? 'bg-accent/15 text-accent' : 'bg-card2 text-muted')}>
                    {existing.active ? 'Live' : 'Paused'}
                  </span>
                  {existing.views > 0 && (
                    <span className="text-muted">👀 {existing.views}</span>
                  )}
                </div>
              )}
            </div>

            {loadingShare ? (
              <div className="mt-3 flex items-center gap-2 text-xs text-muted">
                <Loader2 size={14} className="animate-spin" /> Loading your share link…
              </div>
            ) : existing && liveUrl ? (
              <div className="mt-3 space-y-2.5">
                <div className="flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-white/90">{liveUrl}</span>
                  <button
                    onClick={handleCopy}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-xs font-bold text-black active:scale-95"
                  >
                    {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm" onClick={handleShareLink} disabled={!existing.active}>
                    <Share2 size={14} /> Share link
                  </Button>
                  <Button size="sm" variant="secondary" onClick={handlePublish} disabled={saving || !hasAnySection}>
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                    Update stats
                  </Button>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <a
                    href={`/p/${existing.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                  >
                    Preview live page <ExternalLink size={12} />
                  </a>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleToggleActive}
                      disabled={saving}
                      className="inline-flex items-center gap-1 text-muted hover:text-white"
                    >
                      {existing.active ? <><EyeOff size={12} /> Pause</> : <><Eye size={12} /> Resume</>}
                    </button>
                    <button
                      onClick={handleDelete}
                      disabled={saving}
                      className="inline-flex items-center gap-1 text-red-400 hover:text-red-300"
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2.5 space-y-2">
                <p className="text-xs text-muted">
                  Generates a clean page anyone can open without signing in — with a built-in invite to join Korsen.
                </p>
                <Button className="w-full" onClick={handlePublish} disabled={saving || !hasAnySection}>
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                  Create live progress link
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Section 2: 9:16 Story Card PNG */}
        <div className="rounded-2xl border border-line bg-card2/50 p-3.5">
          <div className="flex items-center gap-2 text-sm font-bold">
            <ImageIcon size={16} className="text-accent" />
            Instagram / WhatsApp Story Card (9:16)
          </div>
          <p className="mt-1 text-xs text-muted">
            Generates a crisp 1080×1920 image with your selected stats &amp; rings — ready to drop straight into Stories or Status.
          </p>

          {cardPreviewUrl && (
            <div className="mt-3 flex justify-center">
              <img
                src={cardPreviewUrl}
                alt="Story card preview"
                className="max-h-72 rounded-2xl border border-line shadow-lg"
              />
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              size="sm"
              variant={existing ? 'secondary' : 'primary'}
              onClick={() => handleStoryCard('share')}
              disabled={cardBusy || !hasAnySection}
            >
              {cardBusy ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />}
              Share image
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleStoryCard('download')}
              disabled={cardBusy || !hasAnySection}
            >
              <Download size={14} /> Save PNG
            </Button>
          </div>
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
        'flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition active:bg-card2',
        indent && 'bg-black/20 pl-7',
      )}
    >
      <div className="min-w-0">
        <div className="text-sm font-semibold text-white">{title}</div>
        <div className="text-[11px] leading-snug text-muted">{sub}</div>
      </div>
      <div
        className={cx(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors',
          checked ? 'bg-accent' : 'bg-line',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-5 w-5 rounded-full bg-black transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0.5 bg-white/80',
          )}
        />
      </div>
    </button>
  );
}
