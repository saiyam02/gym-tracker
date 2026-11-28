export type Unit = 'kg' | 'lb';
export type ExerciseType = 'weight' | 'bodyweight' | 'time';
export type Muscle = 'Chest' | 'Back' | 'Legs' | 'Shoulders' | 'Arms' | 'Core' | 'Cardio';

export const MUSCLES: Muscle[] = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Cardio'];

/** Built-in library entry (static, shipped with the app). */
export interface LibraryExercise {
  id: string;
  name: string;
  muscle: Muscle;
  type: ExerciseType;
  equipment: string;
  primary: string[];
  secondary: string[];
  steps: string[];
  cues: string[];
  mistakes: string[];
  safety: string[];
  beginner?: string;
}

/** Unified exercise shape used across the UI (built-in or custom). */
export interface Exercise {
  id: string;
  name: string;
  muscle: Muscle;
  type: ExerciseType;
  equipment: string;
  custom: boolean;
  info?: LibraryExercise;
}

/** Fields every synced row carries. `_dirty` is local-only (1 = needs push). */
export interface SyncFields {
  id: string;
  deleted: boolean;
  updated_at: string;
  _dirty?: 0 | 1;
}

export interface SettingsRow extends SyncFields {
  unit: Unit;
  weekly_goal: number;
  rest_seconds: number;
}

export interface CustomExerciseRow extends SyncFields {
  name: string;
  muscle: Muscle;
  equipment: string | null;
  type: ExerciseType;
}

export interface ExercisePrefRow extends SyncFields {
  video_url: string | null;
  notes: string | null;
}

export interface RoutineExercise {
  exerciseId: string;
  sets: number;
}

export interface RoutineRow extends SyncFields {
  name: string;
  exercises: RoutineExercise[];
}

export interface WorkoutSet {
  weight: number | null; // always stored in kg
  reps: number | null;
  duration: number | null; // seconds
  warmup: boolean;
  done: boolean;
}

export interface WorkoutExercise {
  exerciseId: string;
  sets: WorkoutSet[];
}

export interface WorkoutRow extends SyncFields {
  name: string;
  routine_id: string | null;
  started_at: string;
  finished_at: string;
  exercises: WorkoutExercise[];
  notes: string | null;
}

/** In-progress workout, stored locally only until finished. */
export interface ActiveWorkout {
  id: string;
  name: string;
  routine_id: string | null;
  started_at: string;
  exercises: WorkoutExercise[];
}
