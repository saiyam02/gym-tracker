/**
 * Body-science estimates. Every number here is an *estimate* built on published formulas;
 * the UI always shows how it was calculated and presents ranges where uncertainty is large.
 */
import type { BodyLogRow, Ethnicity, Exercise, SettingsRow, Sex, WorkoutRow } from '../types';
import { isWorking, weekStart, type PR } from './stats';

export const ETHNICITY_LABEL: Record<Ethnicity, string> = {
  south_asian: 'South Asian (Indian, Pakistani, Bangladeshi, Sri Lankan…)',
  east_asian: 'East Asian (Chinese, Japanese, Korean…)',
  southeast_asian: 'Southeast Asian',
  white: 'White / European',
  black: 'Black / African',
  hispanic: 'Hispanic / Latino',
  middle_eastern: 'Middle Eastern / North African',
  other: 'Other / Mixed',
};

/**
 * Body fat % offset vs. the (largely European-derived) BMI formula at the same BMI.
 * Asian populations carry notably more fat at a given BMI (WHO Expert Consultation 2004;
 * Deurenberg et al. 1998/2002), South Asians the most; Black populations somewhat less.
 */
const ETHNICITY_BF_OFFSET: Record<Ethnicity, number> = {
  south_asian: 4, east_asian: 2.5, southeast_asian: 3, white: 0, black: -1.5, hispanic: 0.5, middle_eastern: 1, other: 0,
};

export const ageOf = (s: SettingsRow) => (s.birth_year ? new Date().getFullYear() - s.birth_year : null);

export const profileComplete = (s: SettingsRow) => !!(s.sex && s.birth_year && s.height_cm && s.ethnicity);

// ---------------- body fat formulas ----------------

/** U.S. Navy circumference method (Hodgdon & Beckett 1984). Typical error ±3–4%. */
export function navyBodyFat(sex: Sex, heightCm: number, waistCm: number, neckCm: number, hipCm?: number | null): number | null {
  if (sex === 'male') {
    if (waistCm - neckCm <= 0) return null;
    return clampBf(495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450);
  }
  if (!hipCm || waistCm + hipCm - neckCm <= 0) return null;
  return clampBf(495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.221 * Math.log10(heightCm)) - 450);
}

/** BMI-based estimate (Deurenberg 1991) with an ethnicity adjustment. Typical error ±5–6%. */
export function bmiBodyFat(sex: Sex, age: number, weightKg: number, heightCm: number, ethnicity: Ethnicity): number {
  const bmi = weightKg / (heightCm / 100) ** 2;
  return clampBf(1.2 * bmi + 0.23 * age - 10.8 * (sex === 'male' ? 1 : 0) - 5.4 + ETHNICITY_BF_OFFSET[ethnicity]);
}

const clampBf = (v: number) => Math.min(60, Math.max(3, v));

export const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2;

/** BMI category using WHO Asian cut-offs for Asian ethnicities (overweight ≥23, obese ≥27.5). */
export function bmiCategory(b: number, ethnicity?: Ethnicity | null) {
  const asian = ethnicity === 'south_asian' || ethnicity === 'east_asian' || ethnicity === 'southeast_asian';
  const [over, obese] = asian ? [23, 27.5] : [25, 30];
  if (b < 18.5) return 'Underweight';
  if (b < over) return 'Healthy';
  if (b < obese) return 'Overweight';
  return 'Obese';
}

// ---------------- energy ----------------

/** Resting metabolic rate (Mifflin-St Jeor 1990). */
export function bmr(sex: Sex, kg: number, cm: number, age: number) {
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161);
}

export const ACTIVITY_FACTOR = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725 } as const;
export const ACTIVITY_LABEL = {
  sedentary: 'Desk job, little walking',
  light: 'Some walking (5–7k steps)',
  moderate: 'On my feet a lot (8–12k steps)',
  active: 'Physical job / very active',
} as const;

const COMPOUND = new Set([
  'bench-press', 'incline-db-press', 'db-bench-press', 'push-up', 'dips', 'machine-chest-press', 'deadlift', 'pull-up', 'chin-up',
  'barbell-row', 'db-row', 'seated-cable-row', 'lat-pulldown', 'back-squat', 'goblet-squat', 'leg-press', 'romanian-deadlift',
  'walking-lunge', 'bulgarian-split-squat', 'hip-thrust', 'overhead-press', 'db-shoulder-press', 'arnold-press', 'close-grip-bench',
]);

/** MET values from the 2024 Adult Compendium of Physical Activities + ACSM metabolic equations. */
const CARDIO_MET: Record<string, number> = {
  treadmill: 6.0, 'fx-running_treadmill': 8.5, 'fx-walking_treadmill': 3.8,
  cycling: 6.8, 'fx-recumbent_bike': 5.5, 'fx-elliptical_trainer': 5.0,
  'fx-stairmaster': 9.0, 'fx-step_mill': 9.0,
  rowing: 7.0, 'jump-rope': 11.0, 'fx-fast_skipping': 10.0,
  'fx-bicycling': 7.5, 'fx-trail_running_walking': 7.0, 'fx-skating': 7.0,
  'fx-prowler_sprint': 8.0,
};

function setCardioMet(ex: Exercise, s: import('../types').WorkoutSet): number {
  if (ex.muscle === 'Stretching') return 2.3;
  // ACSM treadmill equation (VO2 in mL/kg/min, 1 MET = 3.5 mL/kg/min)
  if (ex.type === 'treadmill' && s.speed != null && s.speed > 0) {
    const v = (s.speed * 1000) / 60; // meters/min
    const grade = Math.max(0, s.incline ?? 0) / 100;
    const running = s.speed >= 7.2; // >= 4.5 mph
    const vo2 = running ? 0.2 * v + 0.9 * v * grade + 3.5 : 0.1 * v + 1.8 * v * grade + 3.5;
    return Math.min(18, Math.max(2, vo2 / 3.5));
  }
  if ((ex.type === 'cardio_machine' || ex.type === 'stairs') && s.resistance != null) {
    const base = ex.type === 'stairs' ? 6.0 : 4.0;
    return Math.min(14, base + s.resistance * 0.4);
  }
  if (ex.type === 'rowing' && s.distance && s.duration) {
    const paceMinPer500 = (s.duration / 60) / (s.distance / 500);
    if (paceMinPer500 < 2.0) return 12.0;
    if (paceMinPer500 < 2.3) return 8.5;
    return 6.0;
  }
  return CARDIO_MET[ex.id] ?? 6.0;
}

export interface CalorieEstimate {
  low: number;
  mid: number;
  high: number;
  met: number;
  minutes: number;
}

/**
 * Active calories (above resting) for a workout:  (MET − 1) × kg × hours.
 * Strength MET scales from 3.5 (light, lots of rest) to 6.0 (vigorous circuit-like density),
 * nudged up for compound-heavy sessions. Cardio uses machine-specific METs. ±20% range.
 */
export function workoutCalories(w: WorkoutRow, kg: number, get: (id: string) => Exercise): CalorieEstimate {
  const rawMin = (new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 60000;
  let cardioMin = 0;
  let cardioKcal = 0;
  let sets = 0;
  let compound = 0;
  for (const e of w.exercises) {
    const ex = get(e.exerciseId);
    const done = e.sets.filter(isWorking);
    if (ex.muscle === 'Cardio' || ex.muscle === 'Stretching') {
      for (const s of done) {
        const m = (s.duration ?? 0) / 60;
        cardioMin += m;
        cardioKcal += (setCardioMet(ex, s) - 1) * kg * (m / 60);
      }
    } else {
      sets += done.length;
      if (COMPOUND.has(ex.id)) compound += done.length;
    }
  }
  // guard against a workout left running for hours (~4 min/set upper bound), and against
  // sets that were all logged at the end (< 1.5 min/set) — then assume a typical 3 min/set
  let strengthMin = Math.max(0, Math.min(rawMin - cardioMin, Math.max(10, sets * 4)));
  if (sets && strengthMin < sets * 1.5) strengthMin = sets * 3;
  const density = strengthMin > 0 ? sets / strengthMin : 0;
  let met = 3.5 + ((density - 0.15) / 0.2) * 2.5;
  met = Math.min(6, Math.max(3.5, met)) + (sets ? (compound / sets) * 0.5 : 0);
  met = Math.min(6, met);
  const strengthKcal = sets ? (met - 1) * kg * (strengthMin / 60) : 0;
  const mid = strengthKcal + cardioKcal;
  return { low: mid * 0.8, mid, high: mid * 1.2, met, minutes: strengthMin + cardioMin };
}

// ---------------- weight trend ----------------

export interface TrendPoint {
  date: string;
  weight: number;
  trend: number;
}

/** Exponentially smoothed weight (~10-day window) so daily water swings don't mislead. */
export function weightTrend(logsAsc: BodyLogRow[]): TrendPoint[] {
  const out: TrendPoint[] = [];
  let trend: number | null = null;
  let prev: number | null = null;
  for (const l of logsAsc) {
    if (l.weight_kg == null) continue;
    const t = new Date(l.date).getTime();
    if (trend == null || prev == null) trend = l.weight_kg;
    else {
      const days = Math.max(0.5, (t - prev) / 864e5);
      trend = trend + (1 - 0.9 ** days) * (l.weight_kg - trend);
    }
    prev = t;
    out.push({ date: l.date, weight: l.weight_kg, trend });
  }
  return out;
}

// ---------------- muscle model ----------------

export interface MuscleEstimate {
  total: number;
  low: number;
  high: number;
  thisWeek: number;
  /** per week: total before it, gain earned in it, and the training-day timestamps (for "since baseline") */
  byWeek: { week: number; total: number; gain: number; days: number[] }[];
  maxMonthly: number;
}

/**
 * Natural lean-mass gain model (rates per Aragon & McDonald): year 1 ≈ 0.9 kg/month for men,
 * then roughly halving each year; women ≈ half. Each week's max is scaled by:
 *   consistency  = training days ÷ 3 (capped at 1)
 *   overload     = 1.0 if you set a PR within the last 4 weeks, else 0.7
 * Long breaks (> 3 weeks off) slowly reduce the total. It can never exceed the realistic max.
 */
export function muscleModel(
  workoutsDesc: WorkoutRow[],
  prsByWorkout: Map<string, PR[]>,
  sex: Sex,
  age: number | null,
  nutritionFactorByWeek?: Map<number, number>,
): MuscleEstimate {
  const empty: MuscleEstimate = { total: 0, low: 0, high: 0, thisWeek: 0, byWeek: [], maxMonthly: 0 };
  if (!workoutsDesc.length) return empty;
  const asc = [...workoutsDesc].reverse();
  const first = weekStart(asc[0].started_at).getTime();
  const now = weekStart(new Date()).getTime();
  const days = new Map<number, Set<string>>();
  const dayTimes = new Map<number, Map<string, number>>();
  const prWeeks = new Set<number>();
  for (const w of asc) {
    const k = weekStart(w.started_at).getTime();
    if (!days.has(k)) days.set(k, new Set());
    days.get(k)!.add(new Date(w.started_at).toDateString());
    if (!dayTimes.has(k)) dayTimes.set(k, new Map());
    const dt = dayTimes.get(k)!;
    const ds = new Date(w.started_at).toDateString();
    if (!dt.has(ds)) dt.set(ds, new Date(w.started_at).getTime());
    if (prsByWorkout.get(w.id)?.length) prWeeks.add(k);
  }
  const yearRates = [0.9, 0.45, 0.22, 0.1];
  const ageFactor = age == null ? 1 : age >= 50 ? 0.65 : age >= 40 ? 0.8 : 1;
  const sexFactor = sex === 'female' ? 0.5 : 1;
  const WEEK = 7 * 864e5;
  let total = 0;
  let thisWeek = 0;
  let offStreak = 0;
  const byWeek: MuscleEstimate['byWeek'] = [];
  for (let k = first, i = 0; k <= now + 1; k += WEEK, i++) {
    const entry = { week: k, total, gain: 0, days: [...(dayTimes.get(k)?.values() ?? [])] };
    byWeek.push(entry);
    const n = days.get(k)?.size ?? 0;
    if (n === 0) {
      offStreak++;
      if (offStreak > 3) total = Math.max(0, total - 0.05);
      continue;
    }
    offStreak = 0;
    const year = Math.min(3, Math.floor(i / 52));
    const weeklyMax = (yearRates[year] * sexFactor * ageFactor * 12) / 52;
    const consistency = Math.min(1, n / 3);
    let overload = 0.7;
    for (let j = 0; j < 4; j++) if (prWeeks.has(k - j * WEEK)) overload = 1;
    // first 2 weeks: no PRs possible yet, don't penalise
    if (i < 2) overload = 1;
    const nutFactor = nutritionFactorByWeek?.get(k) ?? 1;
    const gain = weeklyMax * consistency * overload * nutFactor;
    total += gain;
    entry.gain = gain;
    if (k >= now) thisWeek = gain;
  }
  return { total, low: total * 0.6, high: total * 1.15, thisWeek, byWeek, maxMonthly: yearRates[0] * sexFactor * ageFactor };
}

/** Modelled muscle total as of `date`: a week's gain is credited per training day done by then. */
export const muscleAt = (m: MuscleEstimate, date: string) => {
  const t = new Date(date).getTime();
  let v = 0;
  for (const p of m.byWeek) {
    if (p.week > t) break;
    const doneBy = p.days.filter((d) => d <= t).length;
    v = p.total + (p.days.length ? (p.gain * doneBy) / p.days.length : 0);
  }
  return v;
};

// ---------------- body composition ----------------

export interface CompSnapshot {
  date: string;
  weight: number;
  bf: number;
  fatKg: number;
  leanKg: number;
  source: 'tape' | 'photo' | 'manual' | 'formula' | 'model';
}

/**
 * Baseline = first entry with a measured body fat (tape preferred), else the first weigh-in
 * with a BMI-formula estimate. Current = a recent measurement (≤ 21 days) if available,
 * otherwise lean mass is projected from the muscle model and fat = trend weight − lean.
 */
export function bodyComposition(logsAsc: BodyLogRow[], s: SettingsRow, muscle: MuscleEstimate) {
  if (!s.sex || !s.height_cm || !s.ethnicity) return null;
  const age = ageOf(s) ?? 30;
  const trend = weightTrend(logsAsc);
  if (!trend.length) return null;
  const trendAt = (date: string) => {
    let v = trend[0].trend;
    for (const p of trend) if (p.date <= date) v = p.trend;
    return v;
  };

  const measured = logsAsc.filter((l) => l.body_fat != null);
  const baseLog = measured.find((l) => l.body_fat_source === 'tape') ?? measured[0];
  let baseline: CompSnapshot;
  if (baseLog) {
    const w = baseLog.weight_kg ?? trendAt(baseLog.date);
    baseline = snap(baseLog.date, w, baseLog.body_fat!, (baseLog.body_fat_source ?? 'manual') as CompSnapshot['source']);
  } else {
    const t0 = trend[0];
    baseline = snap(t0.date, t0.weight, bmiBodyFat(s.sex, age, t0.weight, s.height_cm, s.ethnicity), 'formula');
  }

  const last = trend[trend.length - 1];
  const recent = [...measured].reverse().find((l) => l.date > baseline.date && Date.now() - new Date(l.date).getTime() < 21 * 864e5);
  let current: CompSnapshot;
  if (recent) {
    current = snap(recent.date, trendAt(recent.date), recent.body_fat!, (recent.body_fat_source ?? 'manual') as CompSnapshot['source']);
  } else {
    const lean = baseline.leanKg + (muscle.total - muscleAt(muscle, baseline.date));
    const fat = Math.max(last.trend * 0.03, last.trend - lean);
    current = { date: last.date, weight: last.trend, bf: (fat / last.trend) * 100, fatKg: fat, leanKg: last.trend - fat, source: 'model' };
  }
  return {
    baseline,
    current,
    fatLost: baseline.fatKg - current.fatKg,
    leanGained: current.leanKg - baseline.leanKg,
    weightChange: current.weight - baseline.weight,
    trend,
  };
}

function snap(date: string, weight: number, bf: number, source: CompSnapshot['source']): CompSnapshot {
  const fatKg = (weight * bf) / 100;
  return { date, weight, bf, fatKg, leanKg: weight - fatKg, source };
}

export const KCAL_PER_KG_FAT = 7700;
