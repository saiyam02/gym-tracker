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
export type TrainingExperience = 'beginner' | 'intermediate' | 'advanced';
export type DietType = 'anything' | 'vegetarian' | 'vegan' | 'pescatarian' | 'halal' | 'eggetarian';
export type Allergy = 'dairy' | 'eggs' | 'nuts' | 'peanuts' | 'gluten' | 'soy' | 'fish' | 'shellfish';
export type HealthFlag = 'pregnant' | 'breastfeeding' | 'diabetes' | 'eating_disorder' | 'heart' | 'injury';
export type NutritionGoal = 'cut' | 'recomp' | 'bulk' | 'custom';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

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
  experience?: TrainingExperience | null;
  // goal & personalisation (collected in onboarding or later)
  target_weight_kg?: number | null;
  target_date?: string | null; // 'YYYY-MM-DD'
  diet_type?: DietType | null;
  allergies?: Allergy[] | null;
  /** null = never answered, [] = "none apply" */
  health_flags?: HealthFlag[] | null;
  onboarded_at?: string | null;
  // nutrition preferences
  nutrition_goal?: NutritionGoal | null;
  eat_back_workout_kcal?: boolean | null;
  custom_kcal?: number | null;
  custom_protein_g?: number | null;
  water_goal_ml?: number | null;
}

export type BodyFatSource = 'tape' | 'photo' | 'manual' | 'dexa' | 'scale';

/** A weigh-in and/or measurement entry. */
export interface BodyLogRow extends SyncFields {
  date: string; // ISO
  weight_kg: number | null;
  waist_cm: number | null;
  neck_cm: number | null;
  hip_cm: number | null;
  chest_cm?: number | null;
  arm_cm?: number | null; // flexed upper arm
  thigh_cm?: number | null;
  calf_cm?: number | null;
  body_fat: number | null; // %
  body_fat_source: BodyFatSource | null;
  photo_path: string | null; // storage path of a progress photo (front)
  photo_side_path?: string | null;
  photo_back_path?: string | null;
  notes: string | null;
}

/** One row per calendar day (id = 'YYYY-MM-DD'): morning + weekly check-in answers. */
export interface CheckinRow extends SyncFields {
  sleep_hours: number | null;
  energy: number | null; // 1–5
  avg_steps: number | null; // weekly: average daily steps
  week_rating: number | null; // weekly: 1–5
  note: string | null;
}

export type LifeEventType = 'creatine_start' | 'creatine_stop' | 'ill' | 'travel' | 'injury' | 'period' | 'salty_meal' | 'other';

export interface LifeEventRow extends SyncFields {
  date: string; // 'YYYY-MM-DD'
  end_date: string | null;
  type: LifeEventType;
  note: string | null;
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
  /** Optional planned set count when started from a routine. */
  targetSets?: number;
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

// ---------------- nutrition & food logging ----------------

export type FoodState = 'raw' | 'cooked' | 'prepared';
export type FoodSource = 'verified' | 'barcode' | 'label' | 'ai' | 'recipe' | 'custom';

export interface FoodPortion {
  label: string; // e.g. '1 medium egg', '1 scoop', '1 tbsp'
  grams: number;
}

/** Normalized food definition (per 100g) from verified DB, barcode, label OCR, or custom. */
export interface FoodItem {
  id: string;
  name: string;
  brand?: string | null;
  barcode?: string | null;
  category?: string;
  state?: FoodState | null;
  /** Optional id of the raw/cooked counterpart so users can toggle Raw ↔ Cooked in 1 tap. */
  counterpart_id?: string | null;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  fiber_100g?: number | null;
  portions?: FoodPortion[];
  source: FoodSource;
}

export interface CustomFoodRow extends SyncFields {
  name: string;
  brand: string | null;
  barcode: string | null;
  state: FoodState | null;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  fiber_100g: number | null;
  serving_name: string | null;
  serving_g: number | null;
  source?: FoodSource | null;
}

export interface FoodLogEntry {
  id: string;
  meal: MealSlot;
  name: string;
  brand?: string | null;
  state?: FoodState | null;
  grams: number;
  portion_label: string; // e.g. '150 g' or '2 × 1 medium egg (100g)'
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  source: FoodSource;
  confidence_pct?: number | null;
  food_id?: string | null;
  logged_at: string;
}

/** One row per calendar day (id = 'YYYY-MM-DD'). */
export interface FoodDayRow extends SyncFields {
  entries: FoodLogEntry[];
  water_ml: number;
}

export interface SavedMealItem {
  name: string;
  brand?: string | null;
  state?: FoodState | null;
  grams: number;
  portion_label: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  food_id?: string | null;
}

export interface SavedMealRow extends SyncFields {
  name: string;
  servings: number; // e.g. 1 for a personal meal, 4 for a 4-portion pot
  items: SavedMealItem[];
}
