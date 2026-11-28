import type { ExerciseType, Unit, WorkoutSet } from '../types';
import { round, trim, toDisplay, toKg, weightStep } from './stats';

const MI_PER_KM = 0.621371;
const YD_PER_M = 1.09361;
const IN_PER_CM = 0.393701;

export interface FieldSpec {
  key: 'weight' | 'reps' | 'duration' | 'distance' | 'speed' | 'incline' | 'resistance' | 'height';
  label: (unit: Unit) => string;
  toDisplay: (set: WorkoutSet, unit: Unit) => number | null;
  fromDisplay: (val: number | null, unit: Unit) => Partial<WorkoutSet>;
  step: (unit: Unit) => number;
  decimals: boolean;
  placeholder: (prev: WorkoutSet | undefined, unit: Unit) => string;
  required?: boolean;
}

const F_WEIGHT = (prefix = ''): FieldSpec => ({
  key: 'weight',
  label: (u) => `${prefix}${u}`,
  toDisplay: (s, u) => toDisplay(s.weight, u),
  fromDisplay: (v, u) => ({ weight: toKg(v, u) }),
  step: weightStep,
  decimals: true,
  placeholder: (p, u) => (p?.weight != null ? String(toDisplay(p.weight, u)) : prefix ? '0' : '–'),
  required: !prefix,
});

const F_REPS = (lbl = 'Reps', def = '–', step = 1): FieldSpec => ({
  key: 'reps',
  label: () => lbl,
  toDisplay: (s) => s.reps,
  fromDisplay: (v) => ({ reps: v == null ? null : Math.round(v) }),
  step: () => step,
  decimals: false,
  placeholder: (p) => (p?.reps != null ? String(p.reps) : def),
  required: true,
});

const F_SEC = (def = '60'): FieldSpec => ({
  key: 'duration',
  label: () => 'Sec',
  toDisplay: (s) => (s.duration == null ? null : Math.round(s.duration)),
  fromDisplay: (v) => ({ duration: v == null ? null : Math.round(v) }),
  step: () => 15,
  decimals: false,
  placeholder: (p) => (p?.duration != null ? String(Math.round(p.duration)) : def),
  required: true,
});

const F_MIN = (def = '20'): FieldSpec => ({
  key: 'duration',
  label: () => 'Min',
  toDisplay: (s) => (s.duration == null ? null : round(s.duration / 60, 1)),
  fromDisplay: (v) => ({ duration: v == null ? null : Math.round(v * 60) }),
  step: () => 5,
  decimals: true,
  placeholder: (p) => (p?.duration != null ? trim(p.duration / 60) : def),
  required: true,
});

const F_SPEED: FieldSpec = {
  key: 'speed',
  label: (u) => (u === 'kg' ? 'km/h' : 'mph'),
  toDisplay: (s, u) => (s.speed == null ? null : u === 'kg' ? round(s.speed, 1) : round(s.speed * MI_PER_KM, 1)),
  fromDisplay: (v, u) => ({ speed: v == null ? null : u === 'kg' ? v : v / MI_PER_KM }),
  step: () => 0.5,
  decimals: true,
  placeholder: (p, u) => (p?.speed != null ? trim(u === 'kg' ? p.speed : p.speed * MI_PER_KM) : u === 'kg' ? '8' : '5'),
};

const F_INCLINE: FieldSpec = {
  key: 'incline',
  label: () => 'Incl %',
  toDisplay: (s) => (s.incline == null ? null : round(s.incline, 1)),
  fromDisplay: (v) => ({ incline: v }),
  step: () => 0.5,
  decimals: true,
  placeholder: (p) => (p?.incline != null ? trim(p.incline) : '1'),
};

const F_LEVEL = (lbl = 'Level', def = '8'): FieldSpec => ({
  key: 'resistance',
  label: () => lbl,
  toDisplay: (s) => s.resistance ?? null,
  fromDisplay: (v) => ({ resistance: v == null ? null : Math.round(v) }),
  step: () => 1,
  decimals: false,
  placeholder: (p) => (p?.resistance != null ? String(p.resistance) : def),
});

const F_DIST_KM: FieldSpec = {
  key: 'distance',
  label: (u) => (u === 'kg' ? 'km' : 'mi'),
  toDisplay: (s, u) => {
    if (s.distance == null) return null;
    const km = s.distance / 1000;
    return round(u === 'kg' ? km : km * MI_PER_KM, 2);
  },
  fromDisplay: (v, u) => ({ distance: v == null ? null : (u === 'kg' ? v : v / MI_PER_KM) * 1000 }),
  step: () => 0.5,
  decimals: true,
  placeholder: (p, u) => (p?.distance != null ? trim(u === 'kg' ? p.distance / 1000 : (p.distance / 1000) * MI_PER_KM) : '–'),
};

const F_DIST_M = (imperialYards = true, def = '20'): FieldSpec => ({
  key: 'distance',
  label: (u) => (imperialYards && u === 'lb' ? 'yd' : 'm'),
  toDisplay: (s, u) => (s.distance == null ? null : round(imperialYards && u === 'lb' ? s.distance * YD_PER_M : s.distance, 0)),
  fromDisplay: (v, u) => ({ distance: v == null ? null : imperialYards && u === 'lb' ? v / YD_PER_M : v }),
  step: () => (imperialYards ? 10 : 250),
  decimals: false,
  placeholder: (p, u) => (p?.distance != null ? String(Math.round(imperialYards && u === 'lb' ? p.distance * YD_PER_M : p.distance)) : def),
  required: imperialYards,
});

const F_HEIGHT: FieldSpec = {
  key: 'height',
  label: (u) => (u === 'kg' ? 'cm' : 'in'),
  toDisplay: (s, u) => (s.height == null ? null : round(u === 'kg' ? s.height : s.height * IN_PER_CM, 0)),
  fromDisplay: (v, u) => ({ height: v == null ? null : u === 'kg' ? v : v / IN_PER_CM }),
  step: (u) => (u === 'kg' ? 5 : 2),
  decimals: false,
  placeholder: (p, u) => (p?.height != null ? String(Math.round(u === 'kg' ? p.height : p.height * IN_PER_CM)) : u === 'kg' ? '60' : '24'),
};

export function fieldsForType(type: ExerciseType): FieldSpec[] {
  switch (type) {
    case 'weight':
      return [F_WEIGHT(''), F_REPS('Reps')];
    case 'bodyweight':
      return [F_WEIGHT('+'), F_REPS('Reps')];
    case 'assisted':
      return [F_WEIGHT('−'), F_REPS('Reps')];
    case 'band_reps':
      return [F_WEIGHT('+'), F_REPS('Reps')];
    case 'time':
      return [{ ...F_SEC('60'), label: () => 'Time (sec)' }];
    case 'weight_time':
      return [F_WEIGHT(''), F_SEC('30')];
    case 'weight_distance':
      return [F_WEIGHT(''), F_DIST_M(true, '20'), { ...F_SEC('–'), required: false }];
    case 'jump_height':
      return [F_HEIGHT, F_REPS('Reps')];
    case 'treadmill':
      return [F_MIN('20'), F_SPEED, F_INCLINE];
    case 'cardio_machine':
      return [F_MIN('20'), F_LEVEL('Level', '8'), F_DIST_KM];
    case 'stairs':
      return [F_MIN('15'), F_LEVEL('Level', '6'), { ...F_REPS('Floors', '–', 10), required: false }];
    case 'rowing':
      return [F_MIN('10'), { ...F_DIST_M(false, '2000'), required: false }, F_LEVEL('Damper', '5')];
    case 'jump_rope':
      return [F_SEC('60'), { ...F_REPS('Jumps', '–', 25), required: false }];
    case 'cardio_distance':
      return [F_MIN('30'), F_DIST_KM, F_SPEED];
  }
}

export const TYPE_LABEL: Record<ExerciseType, string> = {
  weight: 'Weight × Reps',
  bodyweight: 'Bodyweight (+weight) × Reps',
  assisted: 'Assisted (−weight) × Reps',
  band_reps: 'Band × Reps',
  time: 'Time (sec)',
  weight_time: 'Weight × Time',
  weight_distance: 'Weight × Distance × Time',
  jump_height: 'Box Height × Reps',
  treadmill: 'Time × Speed × Incline %',
  cardio_machine: 'Time × Level × Distance',
  stairs: 'Time × Level × Floors',
  rowing: 'Time × Distance (m) × Damper',
  jump_rope: 'Time × Jumps',
  cardio_distance: 'Time × Distance × Speed',
};

export function fmtSpeed(kmh: number, unit: Unit) {
  return unit === 'kg' ? `${trim(kmh)} km/h` : `${trim(kmh * MI_PER_KM)} mph`;
}
export function fmtDistKm(meters: number, unit: Unit) {
  const km = meters / 1000;
  return unit === 'kg' ? `${trim(km)} km` : `${trim(km * MI_PER_KM)} mi`;
}
export function fmtDistM(meters: number, unit: Unit) {
  return unit === 'lb' ? `${Math.round(meters * YD_PER_M)} yd` : `${Math.round(meters)} m`;
}
export function fmtHeight(cm: number, unit: Unit) {
  return unit === 'kg' ? `${Math.round(cm)} cm` : `${Math.round(cm * IN_PER_CM)} in`;
}
