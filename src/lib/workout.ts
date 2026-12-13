import { LIBRARY_MAP } from '../data/exercises';
import type { ActiveWorkout, Exercise, RoutineRow, WorkoutRow, WorkoutSet } from '../types';
import { db, getActive, saveRow, setActive, SYNC_TABLES, uid } from './db';
import { daysSince, detectPRs, lastSession, roundTo, type PR } from './stats';
import { track } from './telemetry';

/** Days off after which we suggest easing back in. */
export const WELCOME_BACK_DAYS = 10;
export const WELCOME_BACK_FACTOR = 0.85;

export const emptySet = (): WorkoutSet => ({
  weight: null, reps: null, duration: null, distance: null, speed: null, incline: null, resistance: null, height: null,
  warmup: false, done: false,
});

/** Pre-fill the next set's input row from the last logged set today, or from your previous workout (scaled down after a long break). */
export function prefillNextSet(
  exerciseId: string,
  loggedSets: WorkoutSet[],
  history: WorkoutRow[],
  type?: Exercise['type'],
): WorkoutSet {
  const prevWorkingToday = [...loggedSets].reverse().find((s) => !s.warmup) ?? loggedSets[loggedSets.length - 1];
  if (prevWorkingToday) {
    return {
      weight: prevWorkingToday.weight,
      reps: prevWorkingToday.reps,
      duration: prevWorkingToday.duration,
      distance: prevWorkingToday.distance ?? null,
      speed: prevWorkingToday.speed ?? null,
      incline: prevWorkingToday.incline ?? null,
      resistance: prevWorkingToday.resistance ?? null,
      height: prevWorkingToday.height ?? null,
      warmup: false,
      done: false,
    };
  }
  const last = lastSession(history, exerciseId);
  if (!last) return emptySet();
  const working = last.sets.filter((s) => !s.warmup);
  const src = working.length ? working : last.sets;
  const s = src[0];
  if (!s) return emptySet();
  const longBreak = history.length > 0 && daysSince(history[0].started_at) >= WELCOME_BACK_DAYS;
  const weight = s.weight != null && longBreak && type !== 'assisted' ? roundTo(s.weight * WELCOME_BACK_FACTOR, 1.25) : s.weight;
  return {
    weight,
    reps: s.reps,
    duration: s.duration,
    distance: s.distance ?? null,
    speed: s.speed ?? null,
    incline: s.incline ?? null,
    resistance: s.resistance ?? null,
    height: s.height ?? null,
    warmup: false,
    done: false,
  };
}

export async function startWorkout(opts: {
  routine?: RoutineRow;
  repeat?: WorkoutRow;
  history: WorkoutRow[];
  typeOf?: (id: string) => Exercise['type'];
}) {
  const existing = await getActive();
  if (existing) return existing;
  const { history, typeOf } = opts;
  const routine: RoutineRow | undefined = opts.routine ?? (opts.repeat && {
    id: '', name: opts.repeat.name, deleted: false, updated_at: '',
    exercises: opts.repeat.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: Math.max(1, e.sets.filter((s) => !s.warmup).length) })),
  });
  const now = new Date();
  const w: ActiveWorkout = {
    id: uid(),
    name: routine?.name ?? defaultName(now),
    routine_id: opts.routine?.id ?? opts.repeat?.routine_id ?? null,
    started_at: now.toISOString(),
    exercises: (routine?.exercises ?? []).map((re) => ({
      exerciseId: re.exerciseId,
      sets: [prefillNextSet(re.exerciseId, [], history, typeOf?.(re.exerciseId) ?? LIBRARY_MAP[re.exerciseId]?.type)],
      targetSets: re.sets,
    })),
  };
  await setActive(w);
  track('workout_started', { fromRoutine: Boolean(opts.routine), fromRepeat: Boolean(opts.repeat) });
  return w;
}

function defaultName(d: Date) {
  const h = d.getHours();
  const part = h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
  return `${part} Workout`;
}

/** Load a finished workout back into the editor (keeps its date & duration). */
export async function editWorkout(w: WorkoutRow) {
  if (await getActive()) return false;
  await setActive({
    id: w.id, name: w.name, routine_id: w.routine_id, started_at: w.started_at, editing_finished_at: w.finished_at,
    exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: true })) })),
  });
  return true;
}

export async function finishWorkout(
  active: ActiveWorkout,
  history: WorkoutRow[],
  typeOf: (id: string) => Exercise['type'],
): Promise<{ workout: WorkoutRow; prs: PR[] } | null> {
  const exercises = active.exercises
    .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
    .filter((e) => e.sets.length > 0);
  if (!exercises.length) return null;
  const others = history.filter((h) => h.id !== active.id && h.started_at < active.started_at);
  const prs = detectPRs(others, exercises, typeOf);
  const workout = await saveRow<WorkoutRow>('workouts', {
    id: active.id,
    name: active.name.trim() || 'Workout',
    routine_id: active.routine_id,
    started_at: active.started_at,
    finished_at: active.editing_finished_at ?? new Date().toISOString(),
    exercises,
    notes: null,
  });
  await setActive(null);
  const totalSets = exercises.reduce((sum, e) => sum + e.sets.length, 0);
  track('workout_finished', { exercises: exercises.length, sets: totalSets, prs: prs.length });
  return { workout, prs };
}

export const discardWorkout = () => setActive(null);

export async function saveAsRoutine(name: string, exercises: { exerciseId: string; sets: unknown[] }[]) {
  track('routine_saved', { exercises: exercises.length });
  return saveRow<RoutineRow>('routines', {
    id: uid(),
    name,
    exercises: exercises.map((e) => ({ exerciseId: e.exerciseId, sets: Math.max(1, e.sets.length) })),
  });
}

export async function exportData() {
  const entries = await Promise.all(SYNC_TABLES.map(async (t) => [t, await db.table(t).toArray()] as const));
  return { app: 'gym-tracker', version: 2, exported_at: new Date().toISOString(), ...Object.fromEntries(entries) };
}

export async function importData(json: unknown) {
  const d = json as Record<string, unknown[]>;
  if (!d || typeof d !== 'object' || !Array.isArray(d.workouts)) throw new Error('Not a valid Gym Tracker backup file');
  await db.transaction('rw', SYNC_TABLES.map((t) => db.table(t)), async () => {
    for (const t of SYNC_TABLES) {
      for (const row of (d[t] ?? []) as Record<string, unknown>[]) {
        const local = await db.table(t).get(row.id as string);
        if (!local || (row.updated_at as string) > local.updated_at) await db.table(t).put({ ...row, _dirty: 1 });
      }
    }
  });
}
