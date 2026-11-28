import type { Exercise, LibraryExercise } from '../types';
import { UPPER } from './exercises-upper';
import { LEGS_ARMS } from './exercises-lower';
import EXTRA from './exercises-extra.json';
import CURATED_IMAGES from './curated-images.json';

const CORE_CARDIO: LibraryExercise[] = [
  // ---------------- CORE ----------------
  {
    id: 'plank', name: 'Plank', muscle: 'Core', type: 'time', equipment: 'None',
    primary: ['Abs', 'Deep core'], secondary: ['Shoulders', 'Glutes'],
    steps: [
      'Place forearms on the floor, elbows under shoulders.',
      'Extend legs back, balancing on toes.',
      'Make your body one straight line from head to heels.',
      'Hold, breathing steadily.',
    ],
    cues: ['Squeeze glutes', 'Pull belly button in', 'Push the floor away with forearms'],
    mistakes: ['Hips sagging', 'Butt piked high', 'Holding your breath'],
    safety: ['Quality over time — stop when your form breaks.'],
    beginner: 'Plank on knees',
  },
  {
    id: 'hanging-leg-raise', name: 'Hanging Leg Raise', muscle: 'Core', type: 'bodyweight', equipment: 'Pull-up bar',
    primary: ['Lower abs', 'Hip flexors'], secondary: ['Grip', 'Obliques'],
    steps: [
      'Hang from a pull-up bar with arms straight.',
      'Brace your core to stop swinging.',
      'Raise your legs (bent or straight) until thighs are at least parallel to the floor.',
      'Curl your pelvis up at the top, then lower slowly.',
    ],
    cues: ['No swinging', 'Curl the pelvis', 'Slow lowering'],
    mistakes: ['Using momentum', 'Only lifting legs without curling hips', 'Dropping fast'],
    safety: ['Use ab straps if grip gives out first.'],
    beginner: 'Hanging knee raise or lying leg raise',
  },
  {
    id: 'cable-crunch', name: 'Cable Crunch', muscle: 'Core', type: 'weight', equipment: 'Cable machine, rope',
    primary: ['Abs'], secondary: ['Obliques'],
    steps: [
      'Kneel facing a high cable with a rope, holding it beside your head.',
      'Keep hips still.',
      'Crunch down by curling your spine, bringing elbows toward your thighs.',
      'Return slowly to the stretched position.',
    ],
    cues: ['Curl the spine', 'Hips don\'t move', 'Exhale on the crunch'],
    mistakes: ['Pulling with arms', 'Sitting back onto heels', 'Not rounding the back'],
    safety: ['Control the weight up — don\'t let it yank you.'],
  },
  {
    id: 'crunch', name: 'Crunch', muscle: 'Core', type: 'bodyweight', equipment: 'Mat',
    primary: ['Abs'], secondary: [],
    steps: [
      'Lie on your back, knees bent, feet flat.',
      'Hands lightly behind your head or crossed on chest.',
      'Curl your shoulders off the floor toward your knees.',
      'Lower slowly.',
    ],
    cues: ['Ribs to hips', 'Don\'t pull on your neck', 'Exhale up'],
    mistakes: ['Yanking the head', 'Using momentum', 'Lifting the lower back off the floor'],
    safety: ['Keep your chin slightly tucked, eyes on the ceiling.'],
  },
  {
    id: 'russian-twist', name: 'Russian Twist', muscle: 'Core', type: 'bodyweight', equipment: 'Mat, optional weight',
    primary: ['Obliques'], secondary: ['Abs'],
    steps: [
      'Sit with knees bent, lean back slightly with a straight back.',
      'Lift feet off the floor (or keep them down for easier).',
      'Rotate your torso to touch the floor beside one hip, then the other.',
      'Each side counts as one rep.',
    ],
    cues: ['Rotate the chest, not just arms', 'Straight back', 'Controlled'],
    mistakes: ['Rounding the back', 'Only moving the arms', 'Going too fast'],
    safety: ['Keep feet down if you feel lower back strain.'],
  },
  {
    id: 'ab-wheel', name: 'Ab Wheel Rollout', muscle: 'Core', type: 'bodyweight', equipment: 'Ab wheel',
    primary: ['Abs'], secondary: ['Lats', 'Shoulders'],
    steps: [
      'Kneel on a mat holding the ab wheel under your shoulders.',
      'Brace your core and roll forward slowly, keeping your back flat.',
      'Go as far as you can without your lower back sagging.',
      'Pull back to the start using your abs.',
    ],
    cues: ['Hollow body (slightly rounded upper back)', 'Squeeze glutes', 'Only go as far as you control'],
    mistakes: ['Lower back sagging', 'Going too far too soon', 'Hips leading the return'],
    safety: ['Advanced — build up range gradually.'],
    beginner: 'Short rollouts toward a wall',
  },
  {
    id: 'dead-bug', name: 'Dead Bug', muscle: 'Core', type: 'bodyweight', equipment: 'Mat',
    primary: ['Deep core', 'Abs'], secondary: ['Hip flexors'],
    steps: [
      'Lie on your back, arms pointing to the ceiling, knees bent at 90° over hips.',
      'Press your lower back into the floor.',
      'Slowly extend one arm overhead and the opposite leg out, just above the floor.',
      'Return and switch sides.',
    ],
    cues: ['Lower back glued to the floor', 'Move slowly', 'Breathe out as you extend'],
    mistakes: ['Arching the back', 'Rushing', 'Holding breath'],
    safety: ['Excellent beginner core and back-friendly exercise.'],
  },
  // ---------------- CARDIO ----------------
  {
    id: 'treadmill', name: 'Treadmill (Run/Walk)', muscle: 'Cardio', type: 'treadmill', equipment: 'Treadmill',
    primary: ['Heart & lungs', 'Legs'], secondary: [],
    steps: ['Start walking at a slow pace to warm up for 3–5 min.', 'Increase speed or incline to your target effort.', 'Cool down by walking slowly for 3–5 min.'],
    cues: ['Stand tall', 'Don\'t hold the rails', 'Steady breathing'],
    mistakes: ['Holding the handrails', 'Overstriding', 'Skipping warm-up'],
    safety: ['Clip the safety key to your clothes.'],
    beginner: 'Incline walking (e.g. 10% incline, 5 km/h)',
  },
  {
    id: 'cycling', name: 'Stationary Bike', muscle: 'Cardio', type: 'cardio_machine', equipment: 'Exercise bike',
    primary: ['Heart & lungs', 'Quads'], secondary: ['Glutes', 'Calves'],
    steps: ['Adjust seat so your knee is slightly bent at the bottom of the pedal stroke.', 'Warm up with easy pedalling.', 'Increase resistance to your target effort.', 'Cool down easy.'],
    cues: ['Smooth circles', 'Relaxed shoulders', 'Steady cadence'],
    mistakes: ['Seat too low (knee pain)', 'Bouncing in the seat', 'Resistance too low to matter'],
    safety: ['Very joint-friendly cardio option.'],
  },
  {
    id: 'rowing', name: 'Rowing Machine', muscle: 'Cardio', type: 'rowing', equipment: 'Rowing machine',
    primary: ['Heart & lungs', 'Back', 'Legs'], secondary: ['Arms', 'Core'],
    steps: [
      'Strap in, grab the handle, shins vertical (the "catch").',
      'Push with legs first, then lean back slightly, then pull the handle to your lower ribs.',
      'Reverse: arms out, lean forward, then bend knees.',
    ],
    cues: ['Legs → back → arms, then arms → back → legs', 'Drive with legs', 'Smooth rhythm'],
    mistakes: ['Pulling with arms first', 'Rounding the back', 'Bending knees before arms are out'],
    safety: ['Keep a neutral spine through each stroke.'],
  },
  {
    id: 'jump-rope', name: 'Jump Rope', muscle: 'Cardio', type: 'jump_rope', equipment: 'Skipping rope',
    primary: ['Heart & lungs', 'Calves'], secondary: ['Shoulders'],
    steps: ['Hold handles at hip height, elbows close.', 'Turn the rope with your wrists.', 'Jump just high enough to clear the rope, landing softly on the balls of your feet.'],
    cues: ['Small jumps', 'Wrists, not arms', 'Land softly'],
    mistakes: ['Jumping too high', 'Big arm circles', 'Landing on heels'],
    safety: ['Start with short intervals (30 s on, 30 s off).'],
  },
];

const CURATED: LibraryExercise[] = [...UPPER, ...LEGS_ARMS, ...CORE_CARDIO].map((e) => ({
  ...e,
  detailed: true,
  images: (CURATED_IMAGES as Record<string, string[]>)[e.id] ?? [],
}));

/** 51 hand-written guides + ~825 exercises from the public-domain Free Exercise DB. */
export const LIBRARY: LibraryExercise[] = [
  ...CURATED,
  ...(EXTRA as unknown as LibraryExercise[]).map((e) => ({ ...e, cues: [], mistakes: [], safety: [] })),
];

/** Exercise demo images (start/end position) served from the jsDelivr CDN. */
export const imageUrl = (path: string) => `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/${path}`;

const ALIASES: Record<string, string> = {
  db: 'dumbbell', bb: 'barbell', kb: 'kettlebell', ohp: 'overhead press', rdl: 'romanian deadlift', bw: 'bodyweight',
  abs: 'core', lat: 'lats', pecs: 'chest', delts: 'shoulders', quads: 'quadriceps', hammies: 'hamstrings', tris: 'triceps', bis: 'biceps',
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ');

/** Every word of the query must appear in the name, equipment or muscles (with gym-slang aliases). */
export function matchesQuery(e: Exercise, query: string) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm([e.name, e.equipment, e.muscle, ...(e.info?.primary ?? []), ...(e.info?.secondary ?? [])].join(' '));
  return words.every((w) => hay.includes(w) || (ALIASES[w] != null && hay.includes(ALIASES[w])) || (w.endsWith('s') && hay.includes(w.slice(0, -1))));
}

export const LIBRARY_MAP: Record<string, LibraryExercise> = Object.fromEntries(LIBRARY.map((e) => [e.id, e]));

export const toExercise = (e: LibraryExercise): Exercise => ({
  id: e.id, name: e.name, muscle: e.muscle, type: e.type, equipment: e.equipment, custom: false, info: e,
});

/** YouTube search for a proper-form tutorial. */
export const youtubeSearchUrl = (name: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} proper form tutorial`)}`;

/** Convert a YouTube watch/share/shorts link into an embeddable URL, or null if not YouTube. */
export function toEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url.trim());
    let id: string | null = null;
    if (u.hostname.includes('youtu.be')) id = u.pathname.slice(1);
    else if (u.hostname.includes('youtube.com')) {
      if (u.pathname.startsWith('/watch')) id = u.searchParams.get('v');
      else if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) id = u.pathname.split('/')[2];
    }
    return id ? `https://www.youtube.com/embed/${id}?rel=0&playsinline=1` : null;
  } catch {
    return null;
  }
}
