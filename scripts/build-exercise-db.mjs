// Builds src/data/exercises-extra.json from the public-domain Free Exercise DB
// (https://github.com/yuhonas/free-exercise-db, Unlicense).
// Usage: node scripts/build-exercise-db.mjs
import { writeFileSync } from 'node:fs';

const SRC = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';

/** Curated exercise id → matching dataset id (curated entry gets its images; dataset duplicate is skipped). */
export const CURATED_MATCH = {
  'bench-press': 'Barbell_Bench_Press_-_Medium_Grip', 'incline-db-press': 'Incline_Dumbbell_Press', 'db-bench-press': 'Dumbbell_Bench_Press',
  'push-up': 'Pushups', 'cable-fly': 'Cable_Crossover', 'machine-chest-press': 'Machine_Bench_Press', dips: 'Dips_-_Chest_Version',
  deadlift: 'Barbell_Deadlift', 'pull-up': 'Pullups', 'chin-up': 'Chin-Up', 'lat-pulldown': 'Wide-Grip_Lat_Pulldown',
  'barbell-row': 'Bent_Over_Barbell_Row', 'db-row': 'One-Arm_Dumbbell_Row', 'seated-cable-row': 'Seated_Cable_Rows', 'face-pull': 'Face_Pull',
  shrug: 'Dumbbell_Shrug', 'overhead-press': 'Standing_Military_Press', 'db-shoulder-press': 'Seated_Dumbbell_Press',
  'lateral-raise': 'Side_Lateral_Raise', 'rear-delt-fly': 'Reverse_Flyes', 'arnold-press': 'Arnold_Dumbbell_Press',
  'back-squat': 'Barbell_Squat', 'goblet-squat': 'Goblet_Squat', 'leg-press': 'Leg_Press', 'romanian-deadlift': 'Romanian_Deadlift',
  'walking-lunge': 'Dumbbell_Lunges', 'bulgarian-split-squat': 'Split_Squat_with_Dumbbells', 'leg-extension': 'Leg_Extensions',
  'leg-curl': 'Lying_Leg_Curls', 'calf-raise': 'Standing_Calf_Raises', 'hip-thrust': 'Barbell_Hip_Thrust', 'barbell-curl': 'Barbell_Curl',
  'db-curl': 'Dumbbell_Bicep_Curl', 'hammer-curl': 'Hammer_Curls', 'preacher-curl': 'Preacher_Curl',
  'tricep-pushdown': 'Triceps_Pushdown_-_Rope_Attachment', 'overhead-tricep-ext': 'Standing_Dumbbell_Triceps_Extension',
  'skull-crusher': 'EZ-Bar_Skullcrusher', 'close-grip-bench': 'Close-Grip_Barbell_Bench_Press', 'bench-dip': 'Bench_Dips',
  plank: 'Plank', 'hanging-leg-raise': 'Hanging_Leg_Raise', 'cable-crunch': 'Cable_Crunch', crunch: 'Crunches',
  'russian-twist': 'Russian_Twist', 'ab-wheel': 'Ab_Roller', 'dead-bug': 'Dead_Bug', treadmill: 'Jogging_Treadmill',
  cycling: 'Bicycling_Stationary', rowing: 'Rowing_Stationary', 'jump-rope': 'Rope_Jumping',
};

const MUSCLE = {
  chest: 'Chest', lats: 'Back', 'middle back': 'Back', 'lower back': 'Back', traps: 'Back', neck: 'Shoulders',
  quadriceps: 'Legs', hamstrings: 'Legs', glutes: 'Legs', calves: 'Legs', adductors: 'Legs', abductors: 'Legs',
  shoulders: 'Shoulders', biceps: 'Arms', triceps: 'Arms', forearms: 'Arms', abdominals: 'Core',
};
const EQUIP = {
  barbell: 'Barbell', dumbbell: 'Dumbbell', other: 'Other', 'body only': 'Bodyweight', cable: 'Cable', machine: 'Machine',
  kettlebells: 'Kettlebell', bands: 'Bands', 'medicine ball': 'Medicine ball', 'exercise ball': 'Exercise ball',
  'foam roll': 'Foam roller', 'e-z curl bar': 'EZ bar',
};
const cap = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

const TREADMILLS = new Set(['fx-running_treadmill', 'fx-walking_treadmill']);
const CARDIO_MACHINES = new Set(['fx-recumbent_bike', 'fx-elliptical_trainer']);
const STAIRS = new Set(['fx-stairmaster', 'fx-step_mill']);
const JUMP_ROPES = new Set(['fx-fast_skipping']);
const CARDIO_DIST = new Set(['fx-bicycling', 'fx-trail_running_walking', 'fx-skating']);
const WEIGHT_TIME = new Set(['fx-crucifix', 'fx-plate_pinch', 'fx-conans_wheel']);
const TIMED_HOLDS = new Set([
  'fx-side_bridge', 'fx-downward_facing_balance', 'fx-balance_board', 'fx-battling_ropes',
  'fx-isometric_chest_squeezes', 'fx-isometric_neck_exercise_-_front_and_back',
  'fx-isometric_neck_exercise_-_sides', 'fx-moving_claw_series', 'fx-carioca_quick_step',
  'fx-kneeling_arm_drill', 'fx-linear_acceleration_wall_drill', 'fx-linear_3-part_start_technique',
  'fx-single-cone_sprint_drill',
]);
const WEIGHT_DIST = new Set([
  'fx-farmers_walk', 'fx-yoke_walk', 'fx-rickshaw_carry', 'fx-sled_push', 'fx-prowler_sprint',
  'fx-sled_drag_-_harness', 'fx-backward_drag', 'fx-bear_crawl_sled_drags',
  'fx-forward_drag_with_press', 'fx-sled_overhead_backward_walk',
]);
const ASSISTED = new Set(['fx-band_assisted_pull-up']);
const JUMP_HEIGHT = new Set([
  'fx-box_jump_multiple_response', 'fx-front_box_jump', 'fx-lateral_box_jump', 'fx-box_skip',
  'fx-bench_jump', 'fx-depth_jump_leap', 'fx-linear_depth_jump', 'fx-hurdle_hops',
  'fx-front_cone_hops_or_hurdle_hops',
]);
const PURE_BODYWEIGHT = new Set([
  'fx-bodyweight_mid_row', 'fx-gironda_sternum_chins', 'fx-hyperextensions_back_extensions',
  'fx-inverted_row_with_straps', 'fx-kipping_muscle_up', 'fx-knee_hip_raise_on_parallel_bars',
  'fx-london_bridges', 'fx-mixed_grip_chin', 'fx-muscle_up', 'fx-one_arm_chin-up', 'fx-otis-up',
  'fx-parallel_bar_dip', 'fx-platform_hamstring_slides', 'fx-ring_dips', 'fx-rocky_pull-ups_pulldowns',
  'fx-rope_climb', 'fx-side_to_side_chins', 'fx-single-leg_high_box_squat', 'fx-suspended_fallout',
  'fx-suspended_push-up', 'fx-suspended_reverse_crunch', 'fx-suspended_row', 'fx-suspended_split_squat',
  'fx-donkey_calf_raises', 'fx-sledgehammer_swings', 'fx-tire_flip', 'fx-heavy_bag_thrust', 'fx-drop_push',
  'fx-incline_push-up_depth_jump', 'fx-lateral_cone_hops', 'fx-quick_leap', 'fx-side_hop-sprint',
  'fx-side_to_side_box_shuffle', 'fx-single_leg_push-off', 'fx-single-leg_hop_progression',
  'fx-single-leg_lateral_hop', 'fx-single-leg_stride_jump', 'fx-stride_jump_crossover', 'fx-bench_sprint',
  'fx-ball_leg_curl', 'fx-exercise_ball_crunch', 'fx-exercise_ball_pull-in', 'fx-physioball_hip_bridge',
  'fx-push-ups_with_feet_on_an_exercise_ball', 'fx-bodyweight_flyes',
]);

function classifyType(id, name, equipment, category, muscle) {
  const n = name.toLowerCase();
  if (TREADMILLS.has(id)) return 'treadmill';
  if (CARDIO_MACHINES.has(id)) return 'cardio_machine';
  if (STAIRS.has(id)) return 'stairs';
  if (JUMP_ROPES.has(id)) return 'jump_rope';
  if (CARDIO_DIST.has(id)) return 'cardio_distance';
  if (category === 'stretching' || muscle === 'Stretching' || equipment === 'Foam roller') return 'time';
  if (WEIGHT_TIME.has(id)) return 'weight_time';
  if (TIMED_HOLDS.has(id)) return 'time';
  if (WEIGHT_DIST.has(id)) return 'weight_distance';
  if (ASSISTED.has(id)) return 'assisted';
  if (equipment === 'Bands' || id.includes('with_band') || id === 'fx-seated_band_hamstring_curl') {
    if (['Barbell', 'EZ bar', 'Dumbbell'].includes(equipment) || n.includes('bench press') || n.includes('deadlift')) {
      return 'weight';
    }
    return 'band_reps';
  }
  if (JUMP_HEIGHT.has(id)) return 'jump_height';
  if (PURE_BODYWEIGHT.has(id) || equipment === 'None' || equipment === 'Bodyweight') return 'bodyweight';
  return 'weight';
}

const data = await (await fetch(SRC)).json();
const skip = new Set(Object.values(CURATED_MATCH));

const out = [];
for (const x of data) {
  if (skip.has(x.id)) continue;
  const id = `fx-${x.id.toLowerCase()}`;
  const equipment = x.equipment ? EQUIP[x.equipment] ?? cap(x.equipment) : 'None';
  const muscle = x.category === 'cardio' ? 'Cardio' : x.category === 'stretching' || equipment === 'Foam roller' ? 'Stretching' : MUSCLE[x.primaryMuscles[0]] ?? 'Core';
  const type = classifyType(id, x.name.trim(), equipment, x.category, muscle);
  out.push({
    id,
    name: x.name.trim(),
    muscle,
    type,
    equipment,
    primary: x.primaryMuscles.map(cap),
    secondary: x.secondaryMuscles.map(cap),
    steps: x.instructions.map((s) => s.trim()).filter(Boolean),
    level: x.level,
    mechanic: x.mechanic ?? undefined,
    category: x.category,
    images: x.images,
  });
}
out.sort((a, b) => a.name.localeCompare(b.name));
writeFileSync('src/data/exercises-extra.json', JSON.stringify(out));
writeFileSync('src/data/curated-images.json', JSON.stringify(
  Object.fromEntries(Object.entries(CURATED_MATCH).map(([k, v]) => [k, data.find((x) => x.id === v)?.images ?? []])),
));
console.log(`Wrote ${out.length} extra exercises`);
