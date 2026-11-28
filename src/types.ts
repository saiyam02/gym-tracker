export type Unit = 'kg' | 'lb';
export type ExerciseType =
  | 'weight'          // Weight (kg/lb) × Reps
  | 'bodyweight'      // Bodyweight (+optional kg/lb) × Reps
  | 'assisted'        // Assisted (-kg/lb) × Reps
  | 'band_reps'       // Band (+optional kg/lb) × Reps
  | 'time'            // Time (sec)
  | 'weight_time'     // Weight (kg/lb) × Time (sec)
  | 'weight_distance' // Weight (kg/lb) × Distance (m/yd) × Time (sec)
  | 'jump_height'     // Height (cm/in) × Reps
  | 'treadmill'       // Time (min) × Speed (km/h or mph) × Incline (%)
  | 'cardio_machine'  // Time (min) × Level × Distance (km/mi)
  | 'stairs'          // Time (min) × Level × Floors
  | 'rowing'          // Time (min) × Distance (m) × Damper (1-10)
  | 'jump_rope'       // Time (sec) × Jumps
  | 'cardio_distance'; // Time (min) × Distance (km/mi) × Speed (km/h or mph)
export type Muscle = 'Chest' | 'Back' | 'Legs' | 'Shoulders' | 'Arms' | 'Core' | 'Cardio' | 'Stretching';

export const MUSCLES: Muscle[] = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Cardio', 'Stretching'];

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
  /** image paths in the Free Exercise DB (start / end position) */
  images?: string[];
  level?: 'beginner' | 'intermediate' | 'expert';
  mechanic?: 'compound' | 'isolation';
  category?: string;
  /** true for the hand-written guides with cues, mistakes and safety tips */
  detailed?: boolean;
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

export type Sex = 'male' | 'female';
export type Ethnicity = 'south_asian' | 'east_asian' | 'southeast_asian' | 'white' | 'black' | 'hispanic' | 'middle_eastern' | 'other';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active';

export interface SettingsRow extends SyncFields {
  unit: Unit;
  weekly_goal: number;
  rest_seconds: number;
  // body profile (all optional until the user fills them in)
  sex?: Sex | null;
  birth_year?: number | null;
  height_cm?: number | null;
  ethnicity?: Ethnicity | null;
  activity?: Activity | null;
}

export type BodyFatSource = 'tape' | 'photo' | 'manual';

/** A weigh-in and/or measurement entry. */
export interface BodyLogRow extends SyncFields {
  date: string; // ISO
  weight_kg: number | null;
  waist_cm: number | null;
  neck_cm: number | null;
  hip_cm: number | null;
  body_fat: number | null; // %
  body_fat_source: BodyFatSource | null;
  photo_path: string | null; // storage path of a progress photo
  notes: string | null;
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
  reps: number | null; // reps, jumps, or floors
  duration: number | null; // always stored in seconds
  distance?: number | null; // always stored in meters
  speed?: number | null; // always stored in km/h
  incline?: number | null; // % grade
  resistance?: number | null; // machine level or damper (1-20)
  height?: number | null; // always stored in cm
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
  /** Set when editing an already-finished workout: keeps its original finish time. */
  editing_finished_at?: string;
}
