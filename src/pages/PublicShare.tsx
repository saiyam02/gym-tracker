import { ArrowRight, Flame, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { getDemoShareRecord } from '../lib/demoShare';
import { fetchPublicShare, type PublicShareRecord, type PublicShareSnapshot } from '../lib/share';
import { fmtMuscle, fmtVolume, round, toDisplay } from '../lib/stats';
import { InAppBrowserBanner, InstallAppCard, InstallLoginButton } from '../components/InstallPrompt';
import { hasInstallIntentParam } from '../lib/install';
import { track } from '../lib/telemetry';
import { Button, cx } from '../components/ui';

function fmtSignedWeight(kg: number, unit: 'kg' | 'lb') {
  const v = toDisplay(Math.abs(kg), unit) ?? 0;
  const sign = kg > 0.05 ? '+' : kg < -0.05 ? '−' : '';
  return `${sign}${round(v, 1)} ${unit}`;
}

function MiniRing({ value, goal, paused }: { value: number; goal: number; paused?: boolean }) {
  const size = 30;
  const stroke = 3;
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
      <span className="absolute text-[9px] font-bold tabular-nums">
        {paused ? '⏸' : done ? <span className="text-accent">✓</span> : value > 0 ? value : <span className="text-muted/40">·</span>}
      </span>
    </div>
  );
}

function WeightTrendChart({ points, endLabel }: { points: number[]; endLabel: string }) {
  if (points.length < 2) return null;
  const w = 320;
  const h = 64;
  const padX = 6;
  const padY = 10;
  const min = Math.min(0, ...points);
  const max = Math.max(0, ...points);
  const span = Math.max(0.4, max - min);
  const toY = (v: number) => padY + (1 - (v - min) / span) * (h - padY * 2);
  const coords = points.map((v, i) => ({
    x: padX + (i / (points.length - 1)) * (w - padX * 2),
    y: toY(v),
  }));
  const zeroY = toY(0);
  const d = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area = `${d} L ${coords[coords.length - 1].x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`;
  const last = coords[coords.length - 1];

  return (
    <div className="mt-3 pt-2.5 border-t border-line/60">
      <div className="mb-1 flex items-center justify-between text-[10px] text-muted">
        <span>Weight trend from Day 1</span>
        <span className="font-semibold text-accent">{endLabel}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id="korsenDeltaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c6f432" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#c6f432" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Dashed Day 1 baseline (0 change) */}
        <line x1={padX} y1={zeroY} x2={w - padX} y2={zeroY} stroke="#3a3a46" strokeWidth="1" strokeDasharray="3 3" />
        <path d={area} fill="url(#korsenDeltaFill)" />
        <path d={d} fill="none" stroke="#c6f432" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={coords[0].x} cy={coords[0].y} r="3" fill="#8e8e9a" />
        <circle cx={last.x} cy={last.y} r="4.5" fill="#c6f432" />
      </svg>
      <div className="mt-0.5 flex justify-between text-[10px] text-muted/80">
        <span>Day 1</span>
        <span>Today</span>
      </div>
    </div>
  );
}

function KorsenMark() {
  return (
    <div className="flex items-center gap-2">
      <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-accent/40 bg-accent/15">
        <svg viewBox="0 0 512 512" className="h-4 w-4" aria-hidden>
          <g fill="#c6f432">
            <rect x="96" y="236" width="320" height="40" rx="10" />
            <rect x="116" y="156" width="54" height="200" rx="16" />
            <rect x="342" y="156" width="54" height="200" rx="16" />
            <rect x="64" y="192" width="42" height="128" rx="14" />
            <rect x="406" y="192" width="42" height="128" rx="14" />
          </g>
        </svg>
      </div>
      <span className="text-base font-extrabold tracking-tight">
        Korsen<span className="text-accent">.</span>
      </span>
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

  useEffect(() => {
    if (record?.snapshot) {
      document.title = `${record.snapshot.displayName}'s Progress — Korsen`;
      track('share_page_viewed', { kind: isDemo ? 'demo' : 'user' });
    }
    return () => {
      document.title = 'Korsen — Lift · Fuel · Transform';
    };
  }, [record, isDemo]);

  const joinApp = (refName?: string, cta: 'header' | 'bottom' | 'missing' = 'header') => {
    if (session) {
      nav('/');
      return;
    }
    track('share_cta_clicked', { kind: isDemo ? 'demo' : 'user', cta });
    if (refName) sessionStorage.setItem('korsen:ref_name', refName);
    sessionStorage.setItem('korsen:ref_source', isDemo ? 'demo' : 'user');
    nav(refName ? `/?ref=${encodeURIComponent(refName)}` : '/');
  };

  if (state === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      </div>
    );
  }

  if (state === 'missing' || !record) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-bg px-6 text-center text-white">
        <KorsenMark />
        <h1 className="mt-6 text-xl font-bold">This progress link isn&apos;t active</h1>
        <p className="mt-1.5 max-w-xs text-sm text-muted">
          Track your own workouts, nutrition, and real body progress free on Korsen.
        </p>
        <Button className="mt-5" onClick={() => joinApp()}>
          {session ? 'Open Korsen' : 'Start tracking'} <ArrowRight size={16} />
        </Button>
      </div>
    );
  }

  const snap: PublicShareSnapshot = record.snapshot;

  // Build 3 crisp headline metrics (zero duplication below)
  const headlineStats: { value: string; label: string; accent?: boolean }[] = [];
  if (snap.workouts) {
    headlineStats.push({ value: String(snap.workouts.count), label: 'Workouts', accent: true });
    const wk = snap.workouts.streakWeeks || snap.workouts.bestStreakWeeks;
    if (wk > 0) headlineStats.push({ value: `${wk}w`, label: 'Streak 🔥' });
  }
  if (snap.nutrition && snap.nutrition.totalTrackedDays > 0) {
    headlineStats.push({ value: `${snap.nutrition.totalTrackedDays}d`, label: 'Food logged' });
  }
  if (headlineStats.length < 3 && snap.strength && snap.strength.totalPRs > 0) {
    headlineStats.push({ value: String(snap.strength.totalPRs), label: 'PRs hit 🏆' });
  }
  if (headlineStats.length < 3 && snap.body?.weightDeltaKg != null) {
    headlineStats.push({
      value: fmtSignedWeight(snap.body.weightDeltaKg, snap.unit),
      label: snap.body.weightDeltaKg < -0.05 ? 'Weight lost' : snap.body.weightDeltaKg > 0.05 ? 'Weight gained' : 'Weight',
    });
  }

  const hasWorkoutRings = !!snap.workouts?.weeks.length;
  const hasFoodRings = !!snap.nutrition?.weeks.length && snap.nutrition.totalTrackedDays > 0;
  const hasBody = !!snap.body && (snap.body.weightDeltaKg != null || snap.body.muscleGainKg != null);
  const hasPRs = !!snap.strength && snap.strength.topPRs.length > 0;
  const hasBadges = !!snap.badges && snap.badges.length > 0;

  return (
    <div className="relative min-h-screen overflow-hidden bg-bg text-white">
      {/* Soft top ambient glow */}
      <div className="pointer-events-none fixed inset-x-0 -top-28 mx-auto h-72 max-w-lg rounded-full bg-accent/14 blur-[110px]" />

      <div className="pt-safe pb-safe relative mx-auto max-w-md px-4 pb-12">
        {/* Minimal top bar */}
        <header className="flex items-center justify-between py-4">
          <button type="button" onClick={() => joinApp(snap.displayName)}>
            <KorsenMark />
          </button>
          <button
            type="button"
            onClick={() => joinApp(snap.displayName)}
            className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/12 px-3 py-1.5 text-xs font-bold text-accent active:scale-95"
          >
            {session ? 'My Home' : 'Start tracking'} <ArrowRight size={12} />
          </button>
        </header>

        <InAppBrowserBanner className="mb-3" />
        {hasInstallIntentParam() && (
          <div className="mb-3">
            <InstallAppCard placement="home" />
          </div>
        )}

        {/* 1. HERO PROGRESS CARD */}
        <section className="rounded-3xl border border-line bg-card/95 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.45)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
              {isDemo ? 'Sample 90-day log' : 'Progress log'}
            </span>
            <span className="text-[11px] text-muted">{snap.dateRange}</span>
          </div>

          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight">
            {snap.displayName}&apos;s {snap.timeframe === 'all' ? 'Journey' : snap.timeframeLabel.replace('Last ', '')}
          </h1>
          <p className="mt-0.5 text-xs text-muted">Workouts &amp; nutrition tracked on Korsen</p>

          {/* 3 clean headline stats */}
          {headlineStats.length > 0 && (
            <div className={cx('mt-5 grid gap-2', headlineStats.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
              {headlineStats.slice(0, 3).map((s) => (
                <div
                  key={s.label}
                  className={cx(
                    'rounded-2xl px-3 py-3 text-center',
                    s.accent ? 'bg-accent/12 ring-1 ring-accent/35' : 'bg-card2/75',
                  )}
                >
                  <div className={cx('text-2xl font-extrabold leading-none tabular-nums', s.accent && 'text-accent')}>
                    {s.value}
                  </div>
                  <div className="mt-1.5 text-[11px] font-medium text-muted">{s.label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Body Recomp strip with clear labels + Day 1 → Today weight trend */}
          {hasBody && snap.body && (
            <div className="mt-4 rounded-2xl border border-line/70 bg-bg/60 p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted">
                {snap.body.muscleGainKg != null && snap.body.weightDeltaKg != null ? 'Body Recomp' : 'Body Progress'}
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-3">
                {snap.body.weightDeltaKg != null && (
                  <div>
                    <div className="text-xl font-extrabold leading-none tabular-nums">
                      {fmtSignedWeight(snap.body.weightDeltaKg, snap.unit)}
                    </div>
                    <div className="mt-1 text-[11px] text-muted">
                      {snap.body.weightDeltaKg < -0.05
                        ? 'Body weight lost'
                        : snap.body.weightDeltaKg > 0.05
                          ? 'Body weight gained'
                          : 'Body weight maintained'}
                    </div>
                  </div>
                )}
                {snap.body.muscleGainKg != null && (
                  <div>
                    <div className="text-xl font-extrabold leading-none text-accent tabular-nums">
                      {fmtMuscle(snap.body.muscleGainKg, snap.unit, true)}
                    </div>
                    <div className="mt-1 text-[11px] text-muted">Est. lean muscle</div>
                  </div>
                )}
              </div>

              {snap.body.weightDeltaKg != null && snap.body.deltaCurve.length >= 2 && (
                <WeightTrendChart
                  points={snap.body.deltaCurve}
                  endLabel={fmtSignedWeight(snap.body.weightDeltaKg, snap.unit)}
                />
              )}
            </div>
          )}
        </section>

        {/* 2. CONSISTENCY & HIGHLIGHTS (one clean combined card) */}
        {(hasWorkoutRings || hasFoodRings || hasPRs || hasBadges) && (
          <section className="mt-3.5 space-y-4 rounded-3xl border border-line bg-card/95 p-5">
            {/* Weekly Rings */}
            {(hasWorkoutRings || hasFoodRings) && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                    <Flame size={14} className="text-accent" /> Weekly consistency
                  </span>
                  <span className="text-[10px] text-muted">Last {snap.workouts?.weeks.length ?? snap.nutrition?.weeks.length} weeks</span>
                </div>

                {hasWorkoutRings && snap.workouts && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-white/85">🏋️ Workouts</span>
                      <span className="text-muted">Goal {snap.workouts.weeklyGoal}×/wk</span>
                    </div>
                    <div className="flex justify-between">
                      {snap.workouts.weeks.map((wk, i) => (
                        <MiniRing key={`w-${i}`} value={wk.count} goal={snap.workouts!.weeklyGoal} paused={wk.paused} />
                      ))}
                    </div>
                  </div>
                )}

                {hasFoodRings && snap.nutrition && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-white/85">🍽️ Food log</span>
                      <span className="text-muted">
                        {snap.nutrition.avgProteinG != null ? `${snap.nutrition.avgProteinG}g avg protein` : 'Daily tracking'}
                        {snap.nutrition.avgKcal != null ? ` · ${snap.nutrition.avgKcal} kcal` : ''}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      {snap.nutrition.weeks.map((wk, i) => (
                        <MiniRing key={`f-${i}`} value={wk.count} goal={7} paused={wk.paused} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Standout PRs */}
            {hasPRs && snap.strength && (
              <div className={cx((hasWorkoutRings || hasFoodRings) && 'border-t border-line/70 pt-4')}>
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                    <Trophy size={14} className="text-accent" /> Top lifts
                  </span>
                  {snap.strength.totalVolumeKg > 0 && (
                    <span className="text-[11px] font-medium text-muted">
                      {fmtVolume(snap.strength.totalVolumeKg, snap.unit)} total
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  {snap.strength.topPRs.map((pr) => (
                    <div key={pr.exercise} className="flex items-center justify-between rounded-xl bg-card2/65 px-3 py-2 text-xs">
                      <span className="font-medium text-white/90">{pr.exercise}</span>
                      <span className="font-bold text-accent tabular-nums">{pr.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Compact earned badges row */}
            {hasBadges && snap.badges && (
              <div className={cx((hasWorkoutRings || hasFoodRings || hasPRs) && 'border-t border-line/70 pt-4')}>
                <div className="flex flex-wrap gap-1.5">
                  {snap.badges.slice(0, 6).map((b) => (
                    <span
                      key={b.name}
                      className="inline-flex items-center gap-1 rounded-full bg-card2 px-2.5 py-1 text-[11px] font-medium text-white/85"
                    >
                      <span>{b.emoji}</span> {b.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* 3. CLEAN, INTRIGUING JOIN CARD */}
        <section className="mt-4 rounded-3xl border border-accent/35 bg-gradient-to-b from-accent/12 to-card p-5 text-center">
          <div className="text-lg font-extrabold tracking-tight">
            {session ? 'Share your own Korsen card' : 'Start your own log.'}
          </div>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted">
            1-tap workout logging, AI meal scan &amp; body recomp trends. 100% free — no subscriptions or paywalls.
          </p>
          <Button
            size="lg"
            className="mt-4 w-full shadow-[0_0_26px_rgba(198,244,50,0.3)]"
            onClick={() => (session ? nav('/progress') : joinApp(snap.displayName, 'bottom'))}
          >
            {session ? 'Go to my Progress' : 'Start my Korsen log'} <ArrowRight size={17} />
          </Button>
          <InstallLoginButton variant="compact" />
          {!session && (
            <div className="mt-2 text-[11px] text-muted">45-sec setup · Offline-first · Private by default</div>
          )}
        </section>
      </div>
    </div>
  );
}
