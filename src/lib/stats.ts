import type { Exercise, Unit, WorkoutRow, WorkoutSet } from '../types';
import { fmtDistKm, fmtDistM, fmtHeight, fmtSpeed } from './exerciseFields';

// ---------------- units ----------------
const LB = 2.20462;
export const toDisplay = (kg: number | null, unit: Unit) =>
  kg == null ? null : unit === 'kg' ? round(kg, 2) : round(kg * LB, 1);
export const toKg = (val: number | null, unit: Unit) => (val == null ? null : unit === 'kg' ? val : val / LB);
export const weightStep = (unit: Unit) => (unit === 'kg' ? 2.5 : 5);
export const fmtW = (kg: number | null, unit: Unit) => (kg == null ? '–' : `${trim(toDisplay(kg, unit)!)}${unit}`);
/** Formats small muscle gains in grams (e.g. "180 g") and ≥1 kg in kg (e.g. "1.24 kg"). */
export function fmtMuscle(kg: number, unit: Unit, signed = false): string {
  const abs = Math.abs(kg);
  const sign = signed && abs >= 0.005 ? (kg > 0 ? '+' : '−') : '';
  if (unit === 'lb') {
    const lb = abs * LB;
    if (lb < 0.01) return '0 lb';
    if (lb < 1) return `${sign}${Math.round(lb * 16)} oz`;
    return `${sign}${round(lb, 2)} lb`;
  }
  if (abs < 0.005) return '0 g';
  if (abs < 1) return `${sign}${Math.round(abs * 1000)} g`;
  return `${sign}${round(abs, 2)} kg`;
}
export const round = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;
export const trim = (n: number) => String(round(n, 2));
export const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export const fmtDuration = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h) return `${h}h ${m}m`;
  if (m) return s ? `${m}m ${s}s` : `${m}m`;
  return `${s}s`;
};
export const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
export const fmtVolume = (kg: number, unit: Unit) => {
  const v = unit === 'kg' ? kg : kg * LB;
  return v >= 10000 ? `${round(v / 1000, 1)}k ${unit}` : `${Math.round(v).toLocaleString()} ${unit}`;
};

// ---------------- sets & sessions ----------------
/** Estimated 1-rep max (Epley). */
export const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30));

export const isWorking = (s: WorkoutSet) => s.done && !s.warmup;

export const setVolume = (s: WorkoutSet, type?: Exercise['type']) => {
  if (!isWorking(s)) return 0;
  if (type === 'assisted') return 0;
  if (type === 'weight_distance' || (!s.reps && s.distance)) return s.weight && s.distance ? s.weight * (s.distance / 10) : 0;
  return s.weight && s.reps ? s.weight * s.reps : 0;
};

export const workoutVolume = (w: { exercises: { exerciseId?: string; sets: WorkoutSet[] }[] }) =>
  w.exercises.reduce((t, e) => t + e.sets.reduce((a, s) => a + setVolume(s), 0), 0);

export const workoutSetCount = (w: { exercises: { sets: WorkoutSet[] }[] }) =>
  w.exercises.reduce((t, e) => t + e.sets.filter(isWorking).length, 0);

export interface Session {
  workoutId: string;
  date: string;
  sets: WorkoutSet[];
}

/** All sessions of one exercise, newest first. `workouts` should be sorted newest first. */
export function exerciseHistory(workouts: WorkoutRow[], exerciseId: string): Session[] {
  const out: Session[] = [];
  for (const w of workouts) {
    for (const e of w.exercises) {
      if (e.exerciseId === exerciseId && e.sets.some((s) => s.done)) {
        out.push({ workoutId: w.id, date: w.started_at, sets: e.sets.filter((s) => s.done) });
      }
    }
  }
  return out;
}

export const lastSession = (workouts: WorkoutRow[], exerciseId: string) => exerciseHistory(workouts, exerciseId)[0] ?? null;

export const fmtSet = (s: WorkoutSet, unit: Unit, type: Exercise['type']) => {
  switch (type) {
    case 'time':
      return fmtDuration(s.duration ?? 0);
    case 'bodyweight':
    case 'band_reps':
      return s.weight ? `+${fmtW(s.weight, unit)} × ${s.reps ?? 0}` : `${s.reps ?? 0} reps`;
    case 'assisted':
      return s.weight ? `−${fmtW(s.weight, unit)} × ${s.reps ?? 0}` : `${s.reps ?? 0} reps`;
    case 'weight_time':
      return `${fmtW(s.weight, unit)} × ${fmtDuration(s.duration ?? 0)}`;
    case 'weight_distance': {
      const parts = [fmtW(s.weight, unit)];
      if (s.distance != null) parts.push(fmtDistM(s.distance, unit));
      if (s.duration != null) parts.push(fmtDuration(s.duration));
      return parts.join(' × ');
    }
    case 'jump_height':
      return s.height ? `${fmtHeight(s.height, unit)} × ${s.reps ?? 0}` : `${s.reps ?? 0} reps`;
    case 'treadmill': {
      const parts = [fmtDuration(s.duration ?? 0)];
      if (s.speed != null) parts.push(fmtSpeed(s.speed, unit));
      if (s.incline != null) parts.push(`${trim(s.incline)}% incl`);
      return parts.join(' · ');
    }
    case 'cardio_machine': {
      const parts = [fmtDuration(s.duration ?? 0)];
      if (s.resistance != null) parts.push(`lvl ${s.resistance}`);
      if (s.distance != null) parts.push(fmtDistKm(s.distance, unit));
      return parts.join(' · ');
    }
    case 'stairs': {
      const parts = [fmtDuration(s.duration ?? 0)];
      if (s.resistance != null) parts.push(`lvl ${s.resistance}`);
      if (s.reps != null) parts.push(`${s.reps} flr`);
      return parts.join(' · ');
    }
    case 'rowing': {
      const parts = [fmtDuration(s.duration ?? 0)];
      if (s.distance != null) parts.push(`${Math.round(s.distance)}m`);
      if (s.resistance != null) parts.push(`damper ${s.resistance}`);
      return parts.join(' · ');
    }
    case 'jump_rope': {
      const parts = [fmtDuration(s.duration ?? 0)];
      if (s.reps != null) parts.push(`${s.reps} jumps`);
      return parts.join(' · ');
    }
    case 'cardio_distance': {
      const parts = [fmtDuration(s.duration ?? 0)];
      if (s.distance != null) parts.push(fmtDistKm(s.distance, unit));
      if (s.speed != null) parts.push(fmtSpeed(s.speed, unit));
      return parts.join(' · ');
    }
    case 'weight':
    default:
      return `${trim(toDisplay(s.weight ?? 0, unit)!)} × ${s.reps ?? 0}`;
  }
};

export const fmtSession = (sess: Session, unit: Unit, type: Exercise['type']) => {
  const working = sess.sets.filter((s) => !s.warmup);
  if (!working.length) return '';
  if (type === 'weight') {
    const sameWeight = working.every((s) => s.weight === working[0].weight);
    if (sameWeight) return `${fmtW(working[0].weight, unit)} × ${working.map((s) => s.reps ?? 0).join(', ')}`;
  }
  return working.map((s) => fmtSet(s, unit, type)).join(', ');
};

// ---------------- personal records ----------------
export type PRKind = 'weight' | 'e1rm' | 'reps' | 'duration' | 'distance' | 'speed' | 'height';
export interface PR {
  exerciseId: string;
  kind: PRKind;
  value: number;
}
export const PR_LABEL: Record<PRKind, string> = {
  weight: 'Heaviest weight',
  e1rm: 'Best est. 1RM',
  reps: 'Most reps',
  duration: 'Longest time',
  distance: 'Longest distance',
  speed: 'Fastest speed',
  height: 'Highest box/jump',
};

export function fmtPR(kind: PRKind, val: number, unit: Unit, type?: Exercise['type']) {
  if (kind === 'weight' || kind === 'e1rm') return fmtW(val, unit);
  if (kind === 'duration') return fmtDuration(val);
  if (kind === 'speed') return fmtSpeed(val, unit);
  if (kind === 'height') return fmtHeight(val, unit);
  if (kind === 'distance') {
    if (type === 'rowing') return `${Math.round(val)} m`;
    if (type === 'weight_distance') return fmtDistM(val, unit);
    return fmtDistKm(val, unit);
  }
  if (type === 'stairs') return `${val} floors`;
  if (type === 'jump_rope') return `${val} jumps`;
  return `${val} reps`;
}

export interface Bests {
  weight: number;
  e1rm: number;
  reps: number;
  duration: number;
  distance: number;
  speed: number;
  height: number;
}
const emptyBests = (): Bests => ({ weight: 0, e1rm: 0, reps: 0, duration: 0, distance: 0, speed: 0, height: 0 });

function setBests(s: WorkoutSet): Bests {
  return {
    weight: s.weight ?? 0,
    e1rm: s.weight && s.reps ? e1rm(s.weight, s.reps) : 0,
    reps: s.reps ?? 0,
    duration: s.duration ?? 0,
    distance: s.distance ?? 0,
    speed: s.speed ?? 0,
    height: s.height ?? 0,
  };
}

/** A heavier weight usually also means a higher e1RM — only report e1RM when it's the sole improvement. */
const dedupe = (prs: PR[]) =>
  prs.filter((p) => p.kind !== 'e1rm' || !prs.some((q) => q.exerciseId === p.exerciseId && q.kind === 'weight'));

const relevantKinds = (type: Exercise['type']): PRKind[] => {
  switch (type) {
    case 'weight': return ['weight', 'e1rm'];
    case 'bodyweight':
    case 'band_reps':
    case 'assisted': return ['reps'];
    case 'time': return ['duration'];
    case 'weight_time': return ['weight', 'duration'];
    case 'weight_distance': return ['weight', 'distance'];
    case 'jump_height': return ['height', 'reps'];
    case 'treadmill': return ['duration', 'speed'];
    case 'cardio_machine':
    case 'rowing': return ['duration', 'distance'];
    case 'cardio_distance': return ['distance', 'speed'];
    case 'stairs':
    case 'jump_rope': return ['duration', 'reps'];
  }
};

export function bestsFor(workouts: WorkoutRow[], exerciseId: string): Bests & { dates: Partial<Record<PRKind, string>> } {
  const b = { ...emptyBests(), dates: {} as Partial<Record<PRKind, string>> };
  for (const w of workouts) {
    for (const e of w.exercises) {
      if (e.exerciseId !== exerciseId) continue;
      for (const s of e.sets.filter(isWorking)) {
        const sb = setBests(s);
        (Object.keys(sb) as PRKind[]).forEach((k) => {
          if (sb[k] > b[k]) {
            b[k] = sb[k];
            b.dates[k] = w.started_at;
          }
        });
      }
    }
  }
  return b;
}

/**
 * Walk all workouts oldest → newest and record which PRs each one set.
 * The very first time you do an exercise doesn't count as a PR (nothing to beat).
 */
export function computePRsByWorkout(workoutsNewestFirst: WorkoutRow[], typeOf: (id: string) => Exercise['type']) {
  const best = new Map<string, Bests>();
  const result = new Map<string, PR[]>();
  const asc = [...workoutsNewestFirst].reverse();
  for (const w of asc) {
    const prs: PR[] = [];
    for (const e of w.exercises) {
      const working = e.sets.filter(isWorking);
      if (!working.length) continue;
      const prev = best.get(e.exerciseId);
      const cur = prev ? { ...prev } : emptyBests();
      for (const s of working) {
        const sb = setBests(s);
        (Object.keys(sb) as PRKind[]).forEach((k) => (cur[k] = Math.max(cur[k], sb[k])));
      }
      if (prev) {
        for (const k of relevantKinds(typeOf(e.exerciseId))) {
          if (cur[k] > prev[k] + 1e-9) prs.push({ exerciseId: e.exerciseId, kind: k, value: cur[k] });
        }
      }
      best.set(e.exerciseId, cur);
    }
    result.set(w.id, dedupe(prs));
  }
  return result;
}

/** PRs a not-yet-saved workout would set compared to history. */
export function detectPRs(
  history: WorkoutRow[],
  exercises: { exerciseId: string; sets: WorkoutSet[] }[],
  typeOf: (id: string) => Exercise['type'],
): PR[] {
  const prs: PR[] = [];
  for (const e of exercises) {
    const working = e.sets.filter(isWorking);
    if (!working.length) continue;
    const prev = bestsFor(history, e.exerciseId);
    const hasHistory = exerciseHistory(history, e.exerciseId).length > 0;
    if (!hasHistory) continue;
    const cur = emptyBests();
    for (const s of working) {
      const sb = setBests(s);
      (Object.keys(sb) as PRKind[]).forEach((k) => (cur[k] = Math.max(cur[k], sb[k])));
    }
    for (const k of relevantKinds(typeOf(e.exerciseId))) {
      if (cur[k] > prev[k] + 1e-9) prs.push({ exerciseId: e.exerciseId, kind: k, value: cur[k] });
    }
  }
  return dedupe(prs);
}

// ---------------- dates, streaks, consistency ----------------
export const dayKey = (d: Date | string) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/** Monday 00:00 of the week containing `d`. */
export function weekStart(d: Date | string) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = (x.getDay() + 6) % 7; // Mon = 0
  x.setDate(x.getDate() - day);
  return x;
}

export function workoutDaysByWeek(workouts: WorkoutRow[]) {
  const m = new Map<number, Set<string>>();
  for (const w of workouts) {
    const k = weekStart(w.started_at).getTime();
    if (!m.has(k)) m.set(k, new Set());
    m.get(k)!.add(dayKey(w.started_at));
  }
  return m;
}

/**
 * Weekly streak: consecutive weeks hitting the goal (counted as distinct workout days).
 * The current week only adds to the streak once the goal is hit; it never breaks it.
 */
export function weeklyStreak(workouts: WorkoutRow[], goal: number) {
  const byWeek = workoutDaysByWeek(workouts);
  const thisWeek = weekStart(new Date());
  const thisCount = byWeek.get(thisWeek.getTime())?.size ?? 0;
  let streak = thisCount >= goal ? 1 : 0;
  const cursor = new Date(thisWeek);
  for (;;) {
    cursor.setDate(cursor.getDate() - 7);
    if ((byWeek.get(cursor.getTime())?.size ?? 0) >= goal) streak++;
    else break;
  }
  // best streak ever
  const weeks = [...byWeek.keys()].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const k of weeks) {
    const ok = (byWeek.get(k)?.size ?? 0) >= goal;
    const consecutive = prev != null && Math.round((k - prev) / (7 * 864e5)) === 1;
    run = ok ? (consecutive ? run + 1 : 1) : 0;
    if (!ok) prev = null;
    else prev = k;
    best = Math.max(best, run);
  }
  return { streak, thisWeekCount: thisCount, best: Math.max(best, streak) };
}

export const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);

/** Workout stats for a week window. */
export function weekStats(workouts: WorkoutRow[], start: Date, prsByWorkout: Map<string, PR[]>) {
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const inWeek = workouts.filter((w) => {
    const t = new Date(w.started_at).getTime();
    return t >= start.getTime() && t < end.getTime();
  });
  return {
    workouts: inWeek.length,
    volume: inWeek.reduce((a, w) => a + workoutVolume(w), 0),
    sets: inWeek.reduce((a, w) => a + workoutSetCount(w), 0),
    prs: inWeek.reduce((a, w) => a + (prsByWorkout.get(w.id)?.length ?? 0), 0),
    minutes: inWeek.reduce((a, w) => a + (new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 60000, 0),
  };
}

// ---------------- coaching ----------------
/** Simple progressive-overload hint based on the last session. */
export function overloadHint(last: Session | null, unit: Unit, type: Exercise['type']): string | null {
  if (!last) return null;
  const working = last.sets.filter((s) => !s.warmup);
  if (!working.length) return null;
  if (type === 'weight') {
    const top = Math.max(...working.map((s) => s.weight ?? 0));
    const topSets = working.filter((s) => (s.weight ?? 0) === top);
    const minReps = Math.min(...topSets.map((s) => s.reps ?? 0));
    if (top > 0 && minReps >= 10) return `You hit ${minReps}+ reps on every set — try ${fmtW(top + toKg(weightStep(unit), unit)!, unit)} today 💪`;
    if (top > 0) return `Goal: beat ${fmtW(top, unit)} × ${Math.max(...topSets.map((s) => s.reps ?? 0))}, or add a rep to each set`;
  }
  if (type === 'bodyweight' || type === 'band_reps') {
    const best = Math.max(...working.map((s) => s.reps ?? 0));
    return `Goal: beat ${best} reps on your best set`;
  }
  if (type === 'assisted') {
    const minAssist = Math.min(...working.map((s) => s.weight ?? Infinity));
    const bestReps = Math.max(...working.map((s) => s.reps ?? 0));
    if (isFinite(minAssist) && bestReps >= 10) return `You hit ${bestReps} reps — try reducing assistance from −${fmtW(minAssist, unit)} 💪`;
    return `Goal: beat ${bestReps} reps or use less assistance`;
  }
  if (type === 'time') {
    const best = Math.max(...working.map((s) => s.duration ?? 0));
    return `Goal: hold longer than ${fmtDuration(best)}`;
  }
  if (type === 'weight_time') {
    const top = Math.max(...working.map((s) => s.weight ?? 0));
    const best = Math.max(...working.map((s) => s.duration ?? 0));
    return `Goal: hold ${fmtW(top, unit)} longer than ${fmtDuration(best)}`;
  }
  if (type === 'weight_distance') {
    const top = Math.max(...working.map((s) => s.weight ?? 0));
    const dist = Math.max(...working.map((s) => s.distance ?? 0));
    return `Goal: carry/push ${fmtW(top, unit)} past ${fmtDistM(dist, unit)} or add weight`;
  }
  if (type === 'jump_height') {
    const h = Math.max(...working.map((s) => s.height ?? 0));
    const r = Math.max(...working.map((s) => s.reps ?? 0));
    return h > 0 ? `Goal: beat ${fmtHeight(h, unit)} × ${r} reps` : `Goal: beat ${r} clean jumps`;
  }
  if (type === 'treadmill') {
    const s = working[0];
    if (s.speed != null) {
      const inc = s.incline != null ? ` at ${trim(s.incline)}% incline` : '';
      return `Last pace: ${fmtSpeed(s.speed, unit)}${inc} — bump speed +0.5 or incline +0.5% 🔥`;
    }
  }
  if (type === 'cardio_machine' || type === 'stairs') {
    const lvl = Math.max(...working.map((s) => s.resistance ?? 0));
    const dur = Math.max(...working.map((s) => s.duration ?? 0));
    return lvl > 0 ? `Last: ${fmtDuration(dur)} at level ${lvl} — try +1 level or +2 min` : `Goal: beat ${fmtDuration(dur)}`;
  }
  if (type === 'rowing') {
    const dist = Math.max(...working.map((s) => s.distance ?? 0));
    const dur = Math.max(...working.map((s) => s.duration ?? 0));
    return dist > 0 ? `Last: ${Math.round(dist)}m in ${fmtDuration(dur)} — aim further or faster` : `Goal: beat ${fmtDuration(dur)}`;
  }
  if (type === 'jump_rope') {
    const jumps = Math.max(...working.map((s) => s.reps ?? 0));
    const dur = Math.max(...working.map((s) => s.duration ?? 0));
    return jumps > 0 ? `Goal: beat ${jumps} jumps or go past ${fmtDuration(dur)}` : `Goal: skip longer than ${fmtDuration(dur)}`;
  }
  if (type === 'cardio_distance') {
    const dist = Math.max(...working.map((s) => s.distance ?? 0));
    return dist > 0 ? `Goal: beat ${fmtDistKm(dist, unit)} or improve your pace` : null;
  }
  return null;
}

/** Fun comparison for total volume lifted. */
export function volumeComparison(kg: number) {
  const things = [
    { kg: 150000, name: 'blue whale', emoji: '🐋' },
    { kg: 6000, name: 'elephant', emoji: '🐘' },
    { kg: 1500, name: 'car', emoji: '🚗' },
    { kg: 500, name: 'grand piano', emoji: '🎹' },
    { kg: 200, name: 'gorilla', emoji: '🦍' },
    { kg: 20, name: 'Olympic barbell', emoji: '🏋️' },
  ];
  for (const t of things) {
    if (kg >= t.kg) {
      const n = round(kg / t.kg, 1);
      return `${t.emoji} That's ${n} ${t.name}${n === 1 ? '' : 's'}!`;
    }
  }
  return '🏋️ Every kg counts. Keep going!';
}
