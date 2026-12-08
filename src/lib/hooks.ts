import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { LIBRARY, toExercise } from '../data/exercises';
import type { ActiveWorkout, Exercise, SettingsRow } from '../types';
import { db, saveRow } from './db';

export const DEFAULT_SETTINGS: SettingsRow = {
  id: 'settings', unit: 'kg', weekly_goal: 3, rest_seconds: 90, deleted: false, updated_at: new Date(0).toISOString(),
};

export function useSettings(): SettingsRow {
  const row = useLiveQuery(() => db.settings.get('settings'), []);
  return row ?? DEFAULT_SETTINGS;
}

/** Settings row or `undefined` while loading / `null` if this device has none yet. */
export function useSettingsRow(): SettingsRow | null | undefined {
  return useLiveQuery(async () => (await db.settings.get('settings')) ?? null, []);
}

/** Patch the settings row, always reading the latest copy first (safe across multi-step forms). */
export async function updateSettings(patch: Partial<SettingsRow>) {
  const cur = (await db.settings.get('settings')) ?? DEFAULT_SETTINGS;
  await saveRow<SettingsRow>('settings', { ...cur, ...patch, id: 'settings' });
}

/** Finished workouts, newest first. `undefined` while loading. */
export function useWorkouts() {
  return useLiveQuery(async () => {
    const all = await db.workouts.orderBy('started_at').reverse().toArray();
    return all.filter((w) => !w.deleted);
  }, []);
}

export function useRoutines() {
  return useLiveQuery(async () => {
    const all = await db.routines.toArray();
    return all.filter((r) => !r.deleted).sort((a, b) => a.name.localeCompare(b.name));
  }, []);
}

export function usePref(exerciseId: string) {
  return useLiveQuery(() => db.exercise_prefs.get(exerciseId), [exerciseId]);
}

const BUILTIN = LIBRARY.map(toExercise);

export function useExercises() {
  const custom = useLiveQuery(() => db.custom_exercises.toArray(), []);
  return useMemo(() => {
    const list: Exercise[] = ([
      ...BUILTIN,
      ...(custom ?? [])
        .filter((c) => !c.deleted)
        .map((c) => ({ id: c.id, name: c.name, muscle: c.muscle, type: c.type, equipment: c.equipment ?? '', custom: true })),
    ] as Exercise[]).sort((a, b) => Number(!!b.info?.detailed || b.custom) - Number(!!a.info?.detailed || a.custom) || a.name.localeCompare(b.name));
    const map = new Map(list.map((e) => [e.id, e]));
    // keep deleted custom exercises resolvable so old history still shows names
    for (const c of custom ?? []) {
      if (c.deleted && !map.has(c.id)) map.set(c.id, { id: c.id, name: c.name, muscle: c.muscle, type: c.type, equipment: '', custom: true });
    }
    const get = (id: string): Exercise =>
      map.get(id) ?? { id, name: 'Unknown exercise', muscle: 'Core', type: 'weight', equipment: '', custom: true };
    return { list, get, loaded: custom !== undefined };
  }, [custom]);
}

export function useActive(): ActiveWorkout | null | undefined {
  return useLiveQuery(async () => ((await db.kv.get('active'))?.value as ActiveWorkout | undefined) ?? null, []);
}
