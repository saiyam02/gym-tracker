import { dayKey, weekStart } from '../lib/stats';
import { isCompleteFoodDay } from '../lib/nutrition';
import { pausedWeeks } from '../lib/checkins';
import type { FoodDayRow, WorkoutRow } from '../types';
import { cx } from './ui';

const WEEK_MS = 7 * 864e5;
/** Monday of the week before `k` — DST-safe (a fixed 7-day ms step drifts by 1h across clock changes). */
const prevWeek = (k: number) => weekStart(new Date(k - 4 * 864e5)).getTime();
/** Food: the ring closes at 7/7 (a perfect week), but 5+ logged days keeps the streak alive. */
export const FOOD_PERFECT_WEEK = 7;
export const FOOD_STREAK_MIN = 5;
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

interface Habit {
  key: 'workouts' | 'food';
  emoji: string;
  label: string;
  unit: string;
  goal: number; // closes the ring
  streakMin: number; // keeps the streak alive
  days: Set<string>; // dayKeys with activity
  counts: Map<number, number>; // weekStart ms -> active days
}

/**
 * "Close your rings" weekly consistency: a big ring per habit for THIS week (fills toward your
 * own goal — rest days never count against you), day dots, and a mini-ring history of past weeks.
 */
export function Consistency({
  workouts,
  foodDays = [],
  workoutGoal,
  weeks = 8,
  pausedDays,
}: {
  workouts: WorkoutRow[];
  foodDays?: FoodDayRow[];
  workoutGoal: number;
  weeks?: number;
  /** days tagged ill / travelling / injured — weeks with 3+ of them never break a streak */
  pausedDays?: Set<string>;
}) {
  const thisWeek = weekStart(new Date()).getTime();
  const weekKeys = [thisWeek];
  while (weekKeys.length < weeks) weekKeys.unshift(prevWeek(weekKeys[0]));
  const wGoal = Math.max(1, Math.min(7, workoutGoal));
  const paused = pausedDays ? pausedWeeks(pausedDays) : new Set<number>();
  const pausedNow = !!pausedDays?.has(dayKey(new Date()));

  const habits: Habit[] = [
    build('workouts', '🏋️', 'Workouts', 'session', wGoal, wGoal, workouts.map((w) => dayKey(w.started_at))),
    build('food', '🍽️', 'Food log', 'day', FOOD_PERFECT_WEEK, FOOD_STREAK_MIN, foodDays.filter(isCompleteFoodDay).map((f) => f.id)),
  ];

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(thisWeek);
    d.setDate(d.getDate() + i);
    return dayKey(d);
  });
  const today = dayKey(new Date());
  const isFresh = habits.every((h) => h.days.size === 0);

  return (
    <div>
      {isFresh && (
        <div className="mb-3 rounded-xl bg-card2/70 px-3 py-2 text-center text-[11px] leading-snug text-white/80">
          <b className="text-accent">Close your rings every week</b> to build a 🔥 streak.
          <br />
          Rest days never count against you — just hit your weekly goal.
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {habits.map((h) => {
          const n = h.counts.get(thisWeek) ?? 0;
          const closed = n >= h.goal;
          const safe = n >= h.streakMin;
          const streak = weekStreak(h.counts, h.streakMin, thisWeek, paused);
          return (
            <div key={h.key} className="flex flex-col items-center text-center">
              <Ring value={n} goal={h.goal} marker={h.streakMin < h.goal ? h.streakMin : undefined} size={92} stroke={9}>
                {closed ? (
                  <>
                    <div className="text-2xl leading-none">🎉</div>
                    <div className="mt-1 text-[11px] font-bold text-accent tabular-nums">{n}/{h.goal}</div>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-extrabold leading-none tabular-nums">
                      {n}<span className="text-sm font-semibold text-muted">/{h.goal}</span>
                    </div>
                    <div className="mt-1 text-[10px] text-muted">{safe ? '🔒 streak safe' : `${h.unit}s`}</div>
                  </>
                )}
              </Ring>
              <div className="mt-2 text-sm font-semibold">{h.emoji} {h.label}</div>
              <div className="mt-1.5 flex gap-1">
                {weekDays.map((dk, i) => {
                  const active = h.days.has(dk);
                  const future = dk > today;
                  return (
                    <div
                      key={dk}
                      className={cx(
                        'flex h-[18px] w-[18px] items-center justify-center rounded-full text-[9px] font-bold',
                        active ? 'bg-accent text-black' : future ? 'border border-dashed border-line text-muted/60' : 'bg-card2 text-muted',
                        dk === today && !active && 'ring-1 ring-white/50',
                      )}
                    >
                      {DAY_LETTERS[i]}
                    </div>
                  );
                })}
              </div>
              <div className={cx('mt-1.5 text-[11px] leading-tight', closed || safe ? 'font-semibold text-accent' : 'text-muted')}>
                {ringMessage(h, n, streak, pausedNow)}
              </div>
            </div>
          );
        })}
      </div>

      {/* history row only once there's at least one past week of data */}
      {habits.some((h) => [...h.counts.keys()].some((k) => k < thisWeek)) && (
      <div className="mt-4 space-y-2.5 border-t border-line/70 pt-3">
        {habits.map((h) => {
          const streak = weekStreak(h.counts, h.streakMin, thisWeek, paused);
          const best = bestStreak(h.counts, h.streakMin);
          const firstActive = Math.min(...[...h.counts.keys()], thisWeek);
          return (
            <div key={h.key} className="flex items-center gap-2">
              <span className="w-5 shrink-0 text-center text-sm">{h.emoji}</span>
              <div className="flex flex-1 justify-between">
                {weekKeys.map((k) => {
                  const c = h.counts.get(k) ?? 0;
                  // weeks before this habit was ever started aren't "misses" → faint dot, not an empty ring
                  if (k < firstActive) {
                    return (
                      <div key={k} className="flex h-[22px] w-[22px] items-center justify-center">
                        <span className="h-1 w-1 rounded-full bg-line" />
                      </div>
                    );
                  }
                  return (
                    <Ring key={k} value={c} goal={h.goal} size={22} stroke={3} dimmed={k !== thisWeek}>
                      {c >= h.goal ? (
                        <span className="text-[10px] font-black text-accent">✓</span>
                      ) : c >= h.streakMin ? (
                        <span className="text-[10px] font-black text-accent/60">✓</span>
                      ) : paused.has(k) ? (
                        <span className="text-[8px] text-muted">⏸</span>
                      ) : null}
                    </Ring>
                  );
                })}
              </div>
              <StreakBadge streak={streak} best={best} />
            </div>
          );
        })}
        <div className="flex justify-between pl-7 pr-[5.5rem] text-[10px] text-muted">
          <span>{weeks} wks ago</span>
          <span>Now</span>
        </div>
      </div>
      )}
    </div>
  );
}

function ringMessage(h: Habit, n: number, streak: number, pausedNow = false): string {
  const s = (x: number) => `${x} more ${h.unit}${x === 1 ? '' : 's'}`;
  // days left this week including today (Mon = 7 … Sun = 1)
  const daysLeft = 7 - ((new Date().getDay() + 6) % 7);
  if (n >= h.goal) {
    if (h.key === 'food') return 'Perfect week! 🎉';
    return n > h.goal ? `Ring closed +${n - h.goal} bonus 💪` : 'Ring closed! 🎉';
  }
  if (n >= h.streakMin) {
    return h.goal - n <= daysLeft ? `Streak safe · ${s(h.goal - n)} for a perfect week` : 'Streak safe for this week 🔒';
  }
  if (pausedNow) return streak > 0 ? 'Streak paused ⏸️ · look after yourself' : 'Paused ⏸️ · look after yourself';
  if (h.key === 'food' && h.days.size === 0) return 'Log a full day of food to kick off your streak';
  const left = h.streakMin - n;
  // not enough days left to hit the goal → don't show an impossible target
  if (left > daysLeft) {
    // goal no longer reachable this week → never say so; nudge the very next small win instead
    const doneToday = h.days.has(dayKey(new Date()));
    if (h.key === 'food') return doneToday ? 'Logged today ✓ · keep it going tomorrow' : `Log today → ${n + 1}/${h.goal} this week`;
    return doneToday ? `Nice work today 💪 · ${n} this week` : `Train today → ${n + 1} this week 💪`;
  }
  return streak > 0 ? `${s(left)} to keep your 🔥 alive` : `${s(left)} to start a streak 🔥`;
}

function StreakBadge({ streak, best }: { streak: number; best: number }) {
  if (streak > 0) {
    return (
      <span className="w-20 shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-center text-[11px] font-bold text-accent">
        🔥 {streak} wk{streak === 1 ? '' : 's'}
      </span>
    );
  }
  return (
    <span className="w-20 shrink-0 text-center text-[11px] font-medium text-muted">
      {best > 0 ? `Best: ${best} wk${best === 1 ? '' : 's'}` : <><span className="opacity-50 grayscale">🔥</span> 0 wks</>}
    </span>
  );
}

function build(key: Habit['key'], emoji: string, label: string, unit: string, goal: number, streakMin: number, dayKeys: string[]): Habit {
  const days = new Set(dayKeys);
  const counts = new Map<number, number>();
  for (const dk of days) {
    const k = weekStart(dk + 'T12:00:00').getTime();
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return { key, emoji, label, unit, goal, streakMin, days, counts };
}

function Ring({
  value, goal, marker, size, stroke, dimmed, children,
}: {
  value: number;
  goal: number;
  /** draws a small notch on the ring at this value (e.g. the streak-safe threshold) */
  marker?: number;
  size: number;
  stroke: number;
  dimmed?: boolean;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, value / goal);
  const closed = value >= goal;
  const mAngle = marker != null ? (2 * Math.PI * marker) / goal : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className={cx('-rotate-90', closed && !dimmed && size > 40 && 'drop-shadow-[0_0_8px_rgba(198,244,50,0.45)]')}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-card2" />
        {value > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            className={cx('transition-[stroke-dashoffset] duration-700 ease-out', closed ? 'text-accent' : dimmed ? 'text-accent/45' : 'text-accent/85')}
          />
        )}
        {marker != null && !closed && (
          <circle
            cx={size / 2 + r * Math.cos(mAngle)}
            cy={size / 2 + r * Math.sin(mAngle)}
            r={stroke / 3}
            className={value >= marker ? 'fill-black/60' : 'fill-white/70'}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/** Consecutive weeks at/above `min`; the in-progress week only adds to it, never breaks it. Paused weeks are skipped. */
function weekStreak(counts: Map<number, number>, min: number, thisWeek: number, paused: Set<number> = new Set()) {
  let streak = (counts.get(thisWeek) ?? 0) >= min ? 1 : 0;
  for (let k = prevWeek(thisWeek); ; k = prevWeek(k)) {
    if ((counts.get(k) ?? 0) >= min) streak++;
    else if (!paused.has(k)) break;
  }
  return streak;
}

function bestStreak(counts: Map<number, number>, min: number) {
  const ok = [...counts.entries()].filter(([, c]) => c >= min).map(([k]) => k).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const k of ok) {
    run = prev != null && Math.round((k - prev) / WEEK_MS) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}
