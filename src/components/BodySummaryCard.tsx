import { targetProgress, type bodyComposition, type MuscleEstimate } from '../lib/body';
import { fmtMuscle, round, toDisplay } from '../lib/stats';
import type { BodyLogRow, SettingsRow } from '../types';
import { Card, cx } from './ui';

type Comp = NonNullable<ReturnType<typeof bodyComposition>>;

/** Home "Your body" summary: weight trend hero + sparkline, then calories / muscle / fat tiles. */
export function BodySummaryCard({
  comp,
  muscle,
  weekKcal,
  bodyLogs,
  settings,
  onOpen,
}: {
  comp: Comp | null;
  muscle: MuscleEstimate;
  weekKcal: number;
  bodyLogs: BodyLogRow[];
  settings: SettingsRow;
  onOpen: () => void;
}) {
  const unit = settings.unit;
  const disp = (kg: number, d = 1) => round(toDisplay(kg, unit)!, d);
  const goal = settings.nutrition_goal ?? 'cut';
  const target = comp ? targetProgress(comp.trend, settings) : null;

  const trend = comp?.trend ?? [];
  const current = comp?.current.weight ?? trend.at(-1)?.trend ?? null;
  const change = comp?.weightChange ?? 0;
  // colour the weight change by the user's goal: losing is good on a cut, gaining on a bulk
  const changeGood = Math.abs(change) < 0.05 ? null : goal === 'bulk' ? change > 0 : goal === 'cut' ? change < 0 : null;

  const lastWeighIn = [...bodyLogs].reverse().find((l) => l.weight_kg != null);
  const daysSinceWeighIn = lastWeighIn ? Math.floor((Date.now() - new Date(lastWeighIn.date).getTime()) / 864e5) : null;

  const fatLost = comp?.fatLost ?? null;

  return (
    <Card onClick={onOpen} className="relative overflow-hidden p-4">
      {/* ambient glow */}
      <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-sky-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-accent/10 blur-3xl" />

      <div className="relative flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-muted">Weight trend</div>
          <div className="mt-0.5 text-3xl font-extrabold leading-none tabular-nums">
            {current != null ? disp(current) : '—'}
            <span className="ml-1 text-sm font-semibold text-muted">{unit}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            {Math.abs(change) >= 0.05 && (
              <span
                className={cx(
                  'rounded-full px-2 py-0.5 font-semibold tabular-nums',
                  changeGood === true ? 'bg-accent/15 text-accent' : changeGood === false ? 'bg-orange-500/15 text-orange-300' : 'bg-card2 text-white/80',
                )}
              >
                {change < 0 ? '▼' : '▲'} {disp(Math.abs(change))} {unit} since start
              </span>
            )}
            {comp && <span className="text-muted">{comp.current.bf.toFixed(1)}% body fat</span>}
          </div>
        </div>
        {trend.length >= 2 && <Sparkline values={trend.slice(-30).map((p) => p.trend)} />}
      </div>

      <div className="relative mt-4 grid grid-cols-3 gap-2">
        <Tile emoji="🔥" tint="bg-orange-500/15" value={Math.round(weekKcal).toLocaleString()} label="kcal this week" />
        <Tile
          emoji="💪"
          tint="bg-accent/15"
          value={fmtMuscle(muscle.total, unit, true)}
          valueClass={muscle.total >= 0.005 ? 'text-accent' : undefined}
          label={`muscle (${muscle.tier === 4 ? 'measured' : 'est.'})`}
        />
        <Tile
          emoji="📉"
          tint="bg-sky-500/15"
          value={fatLost == null ? '—' : `${fatLost >= 0 ? '−' : '+'}${disp(Math.abs(fatLost))}`}
          valueClass={fatLost != null && fatLost > 0 ? 'text-sky-300' : undefined}
          label={`${unit} fat (est.)`}
        />
      </div>

      {target && target.status !== 'no_data' && (
        <div className="relative mt-3 flex items-center justify-between gap-2 rounded-xl border border-line/60 bg-bg/40 px-3 py-2 text-xs">
          <span className="truncate">
            🎯 {disp(target.targetKg)} {unit}
            <span className="text-muted">
              {target.status === 'reached' ? '' : ` · ${target.remainingKg < 0 ? '−' : '+'}${disp(Math.abs(target.remainingKg))} ${unit} to go`}
            </span>
          </span>
          <span className={cx('shrink-0 font-semibold', target.status === 'reached' || target.status === 'on_track' ? 'text-accent' : 'text-orange-300')}>
            {{ reached: 'Reached 🎉', on_track: 'On track ✓', behind: 'Behind pace', wrong_way: 'Off course', unsafe: 'Pace too fast', no_data: '' }[target.status]}
          </span>
        </div>
      )}

      {daysSinceWeighIn != null && daysSinceWeighIn >= 7 && (
        <div className="relative mt-3 flex items-center justify-between rounded-xl border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-xs">
          <span className="text-sky-200">⚖️ Last weigh-in {daysSinceWeighIn} days ago</span>
          <span className="font-semibold text-sky-300">Weigh in →</span>
        </div>
      )}
    </Card>
  );
}

function Tile({ emoji, tint, value, label, valueClass }: { emoji: string; tint: string; value: string; label: string; valueClass?: string }) {
  return (
    <div className="rounded-xl border border-line/60 bg-bg/40 px-2 py-2.5 text-center">
      <div className={cx('mx-auto flex h-7 w-7 items-center justify-center rounded-full text-sm', tint)}>{emoji}</div>
      <div className={cx('mt-1.5 text-base font-bold leading-none tabular-nums', valueClass)}>{value}</div>
      <div className="mt-1 text-[10px] leading-tight text-muted">{label}</div>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const w = 104;
  const h = 44;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.3, max - min);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 4 - ((v - min) / span) * (h - 8)] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `0,${h} ${line} ${w},${h}`;
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={w} height={h} className="shrink-0 overflow-visible">
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgb(56 189 248)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="rgb(56 189 248)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill="url(#spark-fill)" />
      <polyline points={line} fill="none" stroke="rgb(125 211 252)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="3.5" fill="rgb(186 230 253)" />
    </svg>
  );
}
