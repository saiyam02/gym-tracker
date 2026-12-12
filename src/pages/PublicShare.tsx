import {
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  Download,
  Dumbbell,
  Flame,
  Lock,
  Sparkles,
  TrendingUp,
  Trophy,
  Utensils,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { getDemoShareRecord } from '../lib/demoShare';
import { fetchPublicShare, type PublicShareRecord, type PublicShareSnapshot } from '../lib/share';
import { renderStoryCard } from '../lib/shareCard';
import { fmtDuration, fmtMuscle, fmtVolume, round, toDisplay } from '../lib/stats';
import { Button, cx } from '../components/ui';

function fmtSignedWeight(kg: number, unit: 'kg' | 'lb') {
  const v = toDisplay(Math.abs(kg), unit) ?? 0;
  const sign = kg > 0.05 ? '+' : kg < -0.05 ? '−' : '';
  return `${sign}${round(v, 1)} ${unit}`;
}

function MiniRing({ value, goal, paused }: { value: number; goal: number; paused?: boolean }) {
  const size = 34;
  const stroke = 3.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = Math.min(1, value / Math.max(1, goal));
  const done = ratio >= 1;
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#24242c" strokeWidth={stroke} />
        {!paused && ratio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={done ? '#c6f432' : '#95ba26'}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - ratio)}
          />
        )}
      </svg>
      <span className="absolute text-[10px] font-bold tabular-nums">
        {paused ? '⏸' : done ? <span className="text-accent">✓</span> : value > 0 ? value : <span className="text-muted/50">·</span>}
      </span>
    </div>
  );
}

function DeltaSparkline({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const w = 260;
  const h = 68;
  const pad = 8;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(0.2, max - min);
  const coords = points.map((v, i) => ({
    x: pad + (i / (points.length - 1)) * (w - pad * 2),
    y: pad + (1 - (v - min) / span) * (h - pad * 2),
  }));
  const d = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area = `${d} L ${coords[coords.length - 1].x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`;
  const last = coords[coords.length - 1];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="korsenDeltaFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c6f432" stopOpacity="0.30" />
          <stop offset="100%" stopColor="#c6f432" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#korsenDeltaFill)" />
      <path d={d} fill="none" stroke="#c6f432" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="4.5" fill="#c6f432" />
      <circle cx={last.x} cy={last.y} r="8" fill="#c6f432" opacity="0.22" />
    </svg>
  );
}

function KorsenLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-accent/40 bg-accent/15 shadow-[0_0_20px_rgba(198,244,50,0.22)]">
        <svg viewBox="0 0 512 512" className="h-5 w-5" aria-hidden>
          <g fill="#c6f432">
            <rect x="96" y="236" width="320" height="40" rx="10" />
            <rect x="116" y="156" width="54" height="200" rx="16" />
            <rect x="342" y="156" width="54" height="200" rx="16" />
            <rect x="64" y="192" width="42" height="128" rx="14" />
            <rect x="406" y="192" width="42" height="128" rx="14" />
          </g>
        </svg>
      </div>
      <div>
        <div className="text-base font-extrabold leading-none tracking-tight">
          Korsen<span className="text-accent">.</span>
        </div>
        <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">
          Lift · Fuel · Transform
        </div>
      </div>
    </div>
  );
}

export default function PublicShare() {
  const { slug } = useParams<{ slug: string }>();
  const nav = useNavigate();
  const { session } = useAuth();
  const isDemo = slug?.toLowerCase() === 'demo';
  const [record, setRecord] = useState<PublicShareRecord | null>(() => (isDemo ? getDemoShareRecord() : null));
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>(() => (isDemo ? 'ready' : 'loading'));
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!slug) {
      setState('missing');
      return;
    }
    if (slug.toLowerCase() === 'demo') {
      setRecord(getDemoShareRecord());
      setState('ready');
      return;
    }
    let alive = true;
    setState('loading');
    fetchPublicShare(slug)
      .then((rec) => {
        if (!alive) return;
        if (!rec) setState('missing');
        else {
          setRecord(rec);
          setState('ready');
        }
      })
      .catch(() => {
        if (alive) setState('missing');
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const downloadDemoCard = async () => {
    if (!record) return;
    setExporting(true);
    try {
      const linkDisplay = `${window.location.host}/p/${record.slug}`;
      const { dataUrl } = await renderStoryCard(record.snapshot, linkDisplay);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `korsen-${record.slug}-story.png`;
      a.click();
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (record?.snapshot) {
      document.title = `${record.snapshot.displayName}'s Progress — Korsen`;
    }
    return () => {
      document.title = 'Korsen — Lift · Fuel · Transform';
    };
  }, [record]);

  const joinApp = (refName?: string) => {
    if (session) {
      nav('/');
      return;
    }
    if (refName) sessionStorage.setItem('korsen:ref_name', refName);
    nav(refName ? `/?ref=${encodeURIComponent(refName)}` : '/');
  };

  if (state === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg text-white">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        <div className="text-xs text-muted">Loading progress log…</div>
      </div>
    );
  }

  if (state === 'missing' || !record) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-bg px-6 text-center text-white">
        <div className="pointer-events-none absolute -top-24 h-72 w-72 rounded-full bg-accent/15 blur-[100px]" />
        <KorsenLogo />
        <h1 className="mt-8 text-2xl font-extrabold tracking-tight">This progress link isn&apos;t active</h1>
        <p className="mt-2 max-w-xs text-sm text-muted">
          The owner may have paused or removed it — or you can start tracking your own workouts, nutrition, and body progress free on Korsen.
        </p>
        <Button size="lg" className="mt-6 shadow-[0_0_28px_rgba(198,244,50,0.3)]" onClick={() => joinApp()}>
          {session ? 'Open Korsen' : 'Start tracking free'} <ArrowRight size={18} />
        </Button>
      </div>
    );
  }

  const snap: PublicShareSnapshot = record.snapshot;
  const heroTiles: { label: string; value: string; sub?: string; accent?: boolean }[] = [];

  if (snap.workouts) {
    heroTiles.push({
      label: 'Workouts',
      value: String(snap.workouts.count),
      sub: snap.workouts.totalMinutes > 0 ? `${fmtDuration(snap.workouts.totalMinutes * 60)} trained` : 'sessions logged',
      accent: true,
    });
    if (snap.workouts.streakWeeks > 0 || snap.workouts.bestStreakWeeks > 0) {
      const w = snap.workouts.streakWeeks || snap.workouts.bestStreakWeeks;
      heroTiles.push({
        label: 'Week streak',
        value: `🔥 ${w}w`,
        sub: snap.workouts.streakWeeks > 0 ? `Best: ${snap.workouts.bestStreakWeeks} wks` : 'Best streak',
      });
    }
  }
  if (snap.nutrition) {
    heroTiles.push({
      label: 'Food logged',
      value: `${snap.nutrition.totalTrackedDays}d`,
      sub: snap.nutrition.avgProteinG != null ? `${snap.nutrition.avgProteinG}g avg protein` : `${snap.nutrition.completeDays} full days`,
    });
  }
  if (snap.strength && snap.strength.totalPRs > 0) {
    heroTiles.push({
      label: 'PRs hit',
      value: `🏆 ${snap.strength.totalPRs}`,
      sub: snap.strength.totalVolumeKg > 0 ? `${fmtVolume(snap.strength.totalVolumeKg, snap.unit)} lifted` : 'personal bests',
    });
  } else if (snap.strength && snap.strength.totalVolumeKg > 0 && heroTiles.length < 4) {
    heroTiles.push({
      label: 'Total volume',
      value: fmtVolume(snap.strength.totalVolumeKg, snap.unit),
      sub: 'weight moved',
    });
  }
  if (snap.body?.muscleGainKg != null && heroTiles.length < 4) {
    heroTiles.push({
      label: 'Est. muscle',
      value: fmtMuscle(snap.body.muscleGainKg, snap.unit, true),
      sub: 'science model',
    });
  }
  if (snap.body?.weightDeltaKg != null && heroTiles.length < 4) {
    heroTiles.push({
      label: 'Weight change',
      value: fmtSignedWeight(snap.body.weightDeltaKg, snap.unit),
      sub: 'smoothed trend',
    });
  }

  const hasWorkoutRings = !!snap.workouts?.weeks.length;
  const hasFoodRings = !!snap.nutrition?.weeks.length && snap.nutrition.totalTrackedDays > 0;

  return (
    <div className="relative min-h-screen overflow-hidden bg-bg text-white">
      {/* Ambient background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 h-80 w-96 -translate-x-1/2 rounded-full bg-accent/18 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-accent/10 blur-[110px]" />
      </div>

      <div className={cx('relative mx-auto max-w-lg px-4 pt-safe', !session ? 'pb-32' : 'pb-16')}>
        {/* Top bar */}
        <header className="flex items-center justify-between py-4">
          <button type="button" onClick={() => joinApp(snap.displayName)} className="text-left">
            <KorsenLogo />
          </button>
          <button
            type="button"
            onClick={() => joinApp(snap.displayName)}
            className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-xs font-bold text-black shadow-[0_0_20px_rgba(198,244,50,0.3)] active:scale-95"
          >
            {session ? 'Open app' : 'Start free'} <ArrowRight size={13} />
          </button>
        </header>

        {/* Hero Proof Card */}
        <section className="relative overflow-hidden rounded-3xl border border-accent/30 bg-gradient-to-b from-card via-card to-bg p-5 shadow-[0_0_40px_rgba(198,244,50,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-accent">
              <CheckCircle2 size={12} /> {isDemo ? 'Live Demo · Sample 90-Day Log' : 'Verified Korsen Log'}
            </span>
            <span className="text-[11px] font-medium text-muted">{snap.dateRange}</span>
          </div>

          <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
            {snap.displayName}&apos;s <span className="text-accent">Progress</span>
          </h1>
          <p className="mt-1 text-xs text-muted">
            {isDemo
              ? 'Interactive sample showing what 90 days of consistent lifting & food tracking looks like on Korsen.'
              : `${snap.timeframeLabel} of real logged consistency — no guesswork.`}
          </p>
          {isDemo && (
            <button
              type="button"
              onClick={downloadDemoCard}
              disabled={exporting}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-line bg-card2 px-3 py-1.5 text-[11px] font-semibold text-white/90 hover:border-accent/40 active:scale-95"
            >
              <Download size={12} className="text-accent" />
              {exporting ? 'Generating 9:16 PNG…' : 'Save 9:16 Story Card PNG'}
            </button>
          )}

          {heroTiles.length > 0 && (
            <div className={cx('mt-4 grid gap-2.5', heroTiles.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
              {heroTiles.slice(0, 4).map((t) => (
                <div
                  key={t.label}
                  className={cx(
                    'rounded-2xl border p-3.5',
                    t.accent ? 'border-accent/40 bg-accent/10' : 'border-line bg-card2/70',
                  )}
                >
                  <div className={cx('text-[10px] font-bold uppercase tracking-wider', t.accent ? 'text-accent' : 'text-muted')}>
                    {t.label}
                  </div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums">{t.value}</div>
                  {t.sub && <div className="mt-0.5 text-[11px] text-muted">{t.sub}</div>}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Weekly Consistency Rings */}
        {(hasWorkoutRings || hasFoodRings) && (
          <section className="mt-4 rounded-3xl border border-line bg-card p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                <Flame size={14} className="text-accent" /> Weekly Consistency Rings
              </div>
              <span className="text-[10px] text-muted">Rest days never break streaks</span>
            </div>

            <div className="mt-3.5 space-y-4">
              {hasWorkoutRings && snap.workouts && (
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold">🏋️ Workouts</span>
                    <span className="text-muted">Goal: {snap.workouts.weeklyGoal}× / week</span>
                  </div>
                  <div className="flex justify-between gap-1">
                    {snap.workouts.weeks.map((wk, i) => (
                      <div key={`${wk.label}-${i}`} className="flex flex-col items-center gap-1">
                        <MiniRing value={wk.count} goal={snap.workouts!.weeklyGoal} paused={wk.paused} />
                        <span className="text-[9px] text-muted">{wk.label.split(' ')[0]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {hasFoodRings && snap.nutrition && (
                <div className={cx(hasWorkoutRings && 'border-t border-line/70 pt-3.5')}>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold">🍽️ Food log</span>
                    <span className="text-muted">5+ days keeps streak alive</span>
                  </div>
                  <div className="flex justify-between gap-1">
                    {snap.nutrition.weeks.map((wk, i) => (
                      <div key={`${wk.label}-${i}`} className="flex flex-col items-center gap-1">
                        <MiniRing value={wk.count} goal={7} paused={wk.paused} />
                        <span className="text-[9px] text-muted">{wk.label.split(' ')[0]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Body Progress (Delta Only) */}
        {snap.body && (snap.body.weightDeltaKg != null || snap.body.muscleGainKg != null || snap.body.fatLostKg != null) && (
          <section className="mt-4 rounded-3xl border border-line bg-card p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                <TrendingUp size={14} className="text-accent" /> Body Progress
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                <Lock size={10} /> Change only
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {snap.body.weightDeltaKg != null && (
                <div className="rounded-2xl bg-card2/70 p-3">
                  <div className="text-[11px] text-muted">Weight change</div>
                  <div className="mt-0.5 text-xl font-extrabold tabular-nums">
                    {fmtSignedWeight(snap.body.weightDeltaKg, snap.unit)}
                  </div>
                </div>
              )}
              {snap.body.muscleGainKg != null && (
                <div className="rounded-2xl bg-accent/10 p-3">
                  <div className="text-[11px] text-accent">Est. muscle gained</div>
                  <div className="mt-0.5 text-xl font-extrabold text-accent tabular-nums">
                    {fmtMuscle(snap.body.muscleGainKg, snap.unit, true)}
                  </div>
                </div>
              )}
              {snap.body.fatLostKg != null && snap.body.fatLostKg > 0.1 && (
                <div className="rounded-2xl bg-card2/70 p-3">
                  <div className="text-[11px] text-muted">Est. fat lost</div>
                  <div className="mt-0.5 text-xl font-extrabold tabular-nums">
                    {round(toDisplay(snap.body.fatLostKg, snap.unit) ?? 0, 1)} {snap.unit}
                  </div>
                </div>
              )}
            </div>

            {snap.body.deltaCurve.length >= 2 && (
              <div className="mt-3 rounded-2xl bg-bg/70 px-3 pt-2 pb-1">
                <DeltaSparkline points={snap.body.deltaCurve} />
                <div className="flex justify-between text-[10px] text-muted">
                  <span>Start</span>
                  <span>Smoothed weight trend (Δ)</span>
                  <span>Now</span>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Strength & PRs */}
        {snap.strength && (snap.strength.totalVolumeKg > 0 || snap.strength.topPRs.length > 0) && (
          <section className="mt-4 rounded-3xl border border-line bg-card p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
              <Trophy size={14} className="text-accent" /> Strength Highlights
            </div>

            {snap.strength.totalVolumeKg > 0 && (
              <div className="mt-3 rounded-2xl bg-card2/70 p-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-muted">Total weight lifted</span>
                  <span className="text-xl font-extrabold text-accent tabular-nums">
                    {fmtVolume(snap.strength.totalVolumeKg, snap.unit)}
                  </span>
                </div>
                {snap.strength.volumeFun && (
                  <div className="mt-1.5 text-xs text-white/85">{snap.strength.volumeFun}</div>
                )}
              </div>
            )}

            {snap.strength.topPRs.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="text-[11px] font-semibold text-muted">Standout PRs</div>
                {snap.strength.topPRs.map((pr) => (
                  <div
                    key={pr.exercise}
                    className="flex items-center justify-between rounded-xl border border-line/70 bg-bg/60 px-3 py-2.5"
                  >
                    <span className="truncate pr-2 text-sm font-semibold">{pr.exercise}</span>
                    <span className="shrink-0 rounded-lg bg-accent/15 px-2.5 py-0.5 text-xs font-bold text-accent tabular-nums">
                      {pr.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Nutrition Snapshot */}
        {snap.nutrition && snap.nutrition.totalTrackedDays > 0 && (
          <section className="mt-4 rounded-3xl border border-line bg-card p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
              <Utensils size={14} className="text-accent" /> Nutrition Consistency
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-card2/70 p-3">
                <div className="text-[11px] text-muted">Days tracked</div>
                <div className="mt-0.5 text-xl font-extrabold tabular-nums">{snap.nutrition.totalTrackedDays}</div>
                {snap.nutrition.foodStreakWeeks > 0 && (
                  <div className="text-[10px] text-accent">🔥 {snap.nutrition.foodStreakWeeks}w food streak</div>
                )}
              </div>
              {snap.nutrition.avgProteinG != null && (
                <div className="rounded-2xl bg-card2/70 p-3">
                  <div className="text-[11px] text-muted">Avg daily protein</div>
                  <div className="mt-0.5 text-xl font-extrabold text-accent tabular-nums">{snap.nutrition.avgProteinG} g</div>
                  <div className="text-[10px] text-muted">on full logged days</div>
                </div>
              )}
              {snap.nutrition.avgKcal != null && (
                <div className="col-span-2 rounded-2xl bg-card2/70 p-3">
                  <div className="text-[11px] text-muted">Avg daily intake</div>
                  <div className="mt-0.5 text-xl font-extrabold tabular-nums">{snap.nutrition.avgKcal.toLocaleString()} kcal</div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Earned Badges */}
        {snap.badges && snap.badges.length > 0 && (
          <section className="mt-4 rounded-3xl border border-line bg-card p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
              <Award size={14} className="text-accent" /> Badges Unlocked · {snap.badges.length}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {snap.badges.map((b) => (
                <span
                  key={b.name}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent/10 px-3 py-1.5 text-xs font-semibold"
                >
                  <span>{b.emoji}</span> {b.name}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Viral Acquisition / Join Korsen Section */}
        <section className="mt-6 overflow-hidden rounded-3xl border border-accent/40 bg-gradient-to-br from-accent/15 via-card to-card p-5 shadow-[0_0_40px_rgba(198,244,50,0.12)]">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-bold text-accent">
            <Sparkles size={12} /> {session ? 'Your turn' : 'Build your own proof'}
          </div>
          <h2 className="mt-2.5 text-2xl font-extrabold leading-tight tracking-tight">
            {session
              ? 'Ready to share your own Korsen card?'
              : `Track your workouts & food like ${snap.displayName}.`}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-white/75">
            One clean, free app that connects what you lift, what you eat, and how your body actually changes — without paywalls or bloat.
          </p>

          <div className="mt-4 space-y-2">
            <div className="flex items-center gap-2.5 rounded-2xl bg-black/35 px-3 py-2.5 text-xs">
              <Dumbbell size={16} className="shrink-0 text-accent" />
              <span><b className="text-white">1-tap gym logging</b> — remembers last weights, PRs &amp; rest timer</span>
            </div>
            <div className="flex items-center gap-2.5 rounded-2xl bg-black/35 px-3 py-2.5 text-xs">
              <Camera size={16} className="shrink-0 text-accent" />
              <span><b className="text-white">AI meal &amp; barcode scan</b> — type a meal or snap a plate in seconds</span>
            </div>
            <div className="flex items-center gap-2.5 rounded-2xl bg-black/35 px-3 py-2.5 text-xs">
              <Zap size={16} className="shrink-0 text-accent" />
              <span><b className="text-white">Honest muscle &amp; fat trends</b> — weekly rings, never fake numbers</span>
            </div>
          </div>

          <Button
            size="lg"
            className="mt-5 w-full shadow-[0_0_28px_rgba(198,244,50,0.35)]"
            onClick={() => (session ? nav('/progress') : joinApp(snap.displayName))}
          >
            {session ? 'Go to my Progress' : 'Start tracking free (45 sec)'} <ArrowRight size={18} />
          </Button>
          {!session && (
            <div className="mt-2.5 text-center text-[11px] text-muted">
              Free · Offline-first · Installs straight to your phone
            </div>
          )}
        </section>
      </div>

      {/* Sticky mobile bottom conversion bar for logged-out visitors */}
      {!session && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">Want your own Korsen log?</div>
              <div className="text-[11px] text-muted">Free · Workouts, food &amp; body science</div>
            </div>
            <button
              type="button"
              onClick={() => joinApp(snap.displayName)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-accent px-4 py-2.5 text-xs font-extrabold text-black shadow-[0_0_20px_rgba(198,244,50,0.3)] active:scale-95"
            >
              Join free <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
