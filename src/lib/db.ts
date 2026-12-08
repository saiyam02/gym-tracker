import Dexie, { type Table } from 'dexie';
import type {
  ActiveWorkout,
  BodyLogRow,
  CheckinRow,
  CustomExerciseRow,
  CustomFoodRow,
  ExercisePrefRow,
  FoodDayRow,
  LifeEventRow,
  RoutineRow,
  SavedMealRow,
  SettingsRow,
  SyncFields,
  WorkoutRow,
} from '../types';

export const SYNC_TABLES = [
  'settings',
  'custom_exercises',
  'exercise_prefs',
  'routines',
  'workouts',
  'body_logs',
  'food_days',
  'custom_foods',
  'saved_meals',
  'checkins',
  'life_events',
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

class GymDB extends Dexie {
  settings!: Table<SettingsRow, string>;
  custom_exercises!: Table<CustomExerciseRow, string>;
  exercise_prefs!: Table<ExercisePrefRow, string>;
  routines!: Table<RoutineRow, string>;
  workouts!: Table<WorkoutRow, string>;
  body_logs!: Table<BodyLogRow, string>;
  food_days!: Table<FoodDayRow, string>;
  custom_foods!: Table<CustomFoodRow, string>;
  saved_meals!: Table<SavedMealRow, string>;
  checkins!: Table<CheckinRow, string>;
  life_events!: Table<LifeEventRow, string>;
  /** Local-only cache of progress photos (uploaded to Supabase Storage when online). */
  photos!: Table<{ id: string; blob: Blob; uploaded: 0 | 1 }, string>;
  /** Local-only key/value store (active workout, sync metadata). */
  kv!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('gym-tracker');
    this.version(1).stores({
      settings: 'id, _dirty',
      custom_exercises: 'id, _dirty',
      exercise_prefs: 'id, _dirty',
      routines: 'id, _dirty, updated_at',
      workouts: 'id, _dirty, started_at',
      kv: 'key',
    });
    this.version(2).stores({
      body_logs: 'id, _dirty, date',
      photos: 'id, uploaded',
    });
    this.version(3).stores({
      food_days: 'id, _dirty',
      custom_foods: 'id, _dirty, barcode',
      saved_meals: 'id, _dirty, updated_at',
    });
    this.version(4).stores({
      checkins: 'id, _dirty',
      life_events: 'id, _dirty, date',
    });
  }
}

export const db = new GymDB();

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

// ---- write helpers: every write marks the row dirty and schedules a sync ----

type Listener = () => void;
const writeListeners = new Set<Listener>();
export const onLocalWrite = (fn: Listener) => {
  writeListeners.add(fn);
  return () => writeListeners.delete(fn);
};

export async function saveRow<T extends SyncFields>(table: SyncTable, row: Omit<T, 'updated_at' | '_dirty' | 'deleted'> & { deleted?: boolean }) {
  const full = { deleted: false, ...row, updated_at: new Date().toISOString(), _dirty: 1 as const };
  await db.table(table).put(full);
  writeListeners.forEach((fn) => fn());
  return full as unknown as T;
}

export async function deleteRow(table: SyncTable, id: string) {
  const existing = await db.table(table).get(id);
  if (!existing) return;
  await db.table(table).put({ ...existing, deleted: true, updated_at: new Date().toISOString(), _dirty: 1 });
  writeListeners.forEach((fn) => fn());
}

// ---- active workout (local only) ----

export const getActive = async () => ((await db.kv.get('active'))?.value as ActiveWorkout | undefined) ?? null;
export const setActive = (w: ActiveWorkout | null) => (w ? db.kv.put({ key: 'active', value: w }) : db.kv.delete('active'));
