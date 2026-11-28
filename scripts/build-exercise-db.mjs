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

const data = await (await fetch(SRC)).json();
const skip = new Set(Object.values(CURATED_MATCH));

const out = [];
for (const x of data) {
  if (skip.has(x.id)) continue;
  const muscle = x.category === 'cardio' ? 'Cardio' : x.category === 'stretching' ? 'Stretching' : MUSCLE[x.primaryMuscles[0]] ?? 'Core';
  const type = x.category === 'cardio' || x.category === 'stretching' ? 'time' : !x.equipment || x.equipment === 'body only' ? 'bodyweight' : 'weight';
  out.push({
    id: `fx-${x.id.toLowerCase()}`,
    name: x.name.trim(),
    muscle,
    type,
    equipment: x.equipment ? EQUIP[x.equipment] ?? cap(x.equipment) : 'None',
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
