/**
 * Body-science estimates. Every number here is an *estimate* built on published formulas;
 * the UI always shows how it was calculated and presents ranges where uncertainty is large.
 */
import type { BodyLogRow, Ethnicity, Exercise, SettingsRow, Sex, TrainingExperience, WorkoutRow } from '../types';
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

/** Minimum needed for body maths. Ethnicity is optional (improves BMI-based estimates when given). */
export const profileComplete = (s: SettingsRow) => !!(s.sex && s.birth_year && s.height_cm);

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

export const EXPERIENCE_LABEL: Record<TrainingExperience, string> = {
  beginner: 'Beginner (< 1 yr consistent lifting)',
  intermediate: 'Intermediate (1–3 yrs consistent lifting)',
  advanced: 'Advanced (3+ yrs consistent lifting)',
};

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

export type MuscleTier = 1 | 2 | 3 | 4;

export interface MuscleLimiter {
  key: 'volume' | 'overload' | 'protein' | 'energy' | 'sleep';
  label: string;
  detail: string;
  missedKg: number;
  tip: string;
}

export interface WeeklyNutritionSummary {
  avgProtein: number;
  avgKcal: number;
  days: number;
}

export interface MuscleModelInput {
  workoutsDesc: WorkoutRow[];
  prsByWorkout: Map<string, PR[]>;
  getExercise: (id: string) => Exercise;
  sex: Sex;
  age: number | null;
  weightKg: number;
  experience: TrainingExperience;
  bodyLogsAsc: BodyLogRow[];
  nutritionByWeek: Map<number, WeeklyNutritionSummary>;
  /** average sleep per week (weeks with 3+ nights logged only) */
  sleepByWeek?: Map<number, { avg: number; nights: number }>;
  tdeeKcal: number;
}

export interface MuscleEstimate {
  total: number;
  potential: number;
  capturedPct: number;
  low: number;
  high: number;
  thisWeek: number;
  /** per week: total before it, gain earned in it, and the training-day timestamps (for "since baseline") */
  byWeek: { week: number; total: number; gain: number; days: number[] }[];
  maxMonthly: number;
  tier: MuscleTier;
  tierLabel: string;
  errorPct: number;
  nextUpgrade: string | null;
  limiters: MuscleLimiter[];
  strengthWeeks: number;
}

const EXP_MONTHLY_PCT: Record<TrainingExperience, number[]> = {
  beginner: [0.0125, 0.0065, 0.0035, 0.0018],
  intermediate: [0.0065, 0.0035, 0.0018, 0.0012],
  advanced: [0.003, 0.0018, 0.0012, 0.001],
};

/**
 * Tiered natural lean-mass gain model (Aragon & McDonald %BW/mo rates + Schoenfeld volume curve):
 *   Tier 1 (±40%): Strength workouts + profile (sex, age, weight, experience)
 *   Tier 2 (±25–30%): Tier 1 + weight trend (≥14d) OR food logs (≥3 complete days/wk)
 *   Tier 3 (±20%): Tier 1 + weight trend + food logs
 *   Tier 4 (±15%): Tier 1 + ≥2 BF%/tape logs (≥28d apart) → blends direct ΔLean Mass with model
 *
 * Also computes counterfactual "Potential vs. Gained" and exact limiters ONLY from data the user logged.
 */
export function muscleModel(input: MuscleModelInput): MuscleEstimate {
  const {
    workoutsDesc, prsByWorkout, getExercise, sex, age, weightKg, experience,
    bodyLogsAsc = [], nutritionByWeek, tdeeKcal, sleepByWeek,
  } = input;
  const refKg = Math.min(100, Math.max(45, weightKg));
  const ageFactor = age == null ? 1 : age >= 60 ? 0.55 : age >= 50 ? 0.7 : age >= 40 ? 0.85 : 1;
  const sexFactor = sex === 'female' ? 0.5 : 1;
  const rates = EXP_MONTHLY_PCT[experience] ?? EXP_MONTHLY_PCT.beginner;
  const maxMonthly = refKg * rates[0] * sexFactor * ageFactor;

  const empty: MuscleEstimate = {
    total: 0, potential: 0, capturedPct: 100, low: 0, high: 0, thisWeek: 0, byWeek: [], maxMonthly,
    tier: 1, tierLabel: 'Modelled', errorPct: 40,
    nextUpgrade: 'Log your weight over 2+ weeks or track food to tighten this estimate.',
    limiters: [], strengthWeeks: 0,
  };
  if (!workoutsDesc.length) return empty;

  const asc = [...workoutsDesc].reverse();
  const first = weekStart(asc[0].started_at).getTime();
  const now = weekStart(new Date()).getTime();
  const WEEK = 7 * 864e5;
  // DST-safe week stepping: a fixed 7-day ms step drifts ±1h across clock changes and misses Map keys!
  const nextWeekMs = (k: number) => {
    const d = new Date(k);
    d.setDate(d.getDate() + 7);
    return weekStart(d).getTime();
  };
  const prevWeekMs = (k: number) => {
    const d = new Date(k);
    d.setDate(d.getDate() - 7);
    return weekStart(d).getTime();
  };

  // Aggregate strength working sets per muscle group (with fractional credit for compounds)
  // Muscle-mass share sums to 1.0 so training only 1 muscle (e.g. arms) can't claim full-body gains.
  const MUSCLE_SHARE: Record<string, number> = {
    Legs: 0.36, Back: 0.22, Chest: 0.14, Arms: 0.11, Shoulders: 0.1, Core: 0.07,
  };
  const COMPOUND_SYNERGY: Record<string, [string, number][]> = {
    Chest: [['Shoulders', 0.4], ['Arms', 0.4]],
    Back: [['Arms', 0.4], ['Core', 0.25]],
    Legs: [['Core', 0.3], ['Back', 0.2]],
    Shoulders: [['Arms', 0.35]],
  };

  const weekSets = new Map<number, number>();
  const weekMuscleSets = new Map<number, Record<string, number>>();
  const weekDays = new Map<number, Set<string>>();
  const dayTimes = new Map<number, Map<string, number>>();
  const prWeeks = new Set<number>();

  for (const w of asc) {
    const k = weekStart(w.started_at).getTime();
    let strengthSetsInWorkout = 0;
    const ms = weekMuscleSets.get(k) ?? {};
    for (const e of w.exercises) {
      const ex = getExercise(e.exerciseId);
      if (ex.muscle === 'Cardio' || ex.muscle === 'Stretching') continue;
      const n = e.sets.filter(isWorking).length;
      if (n === 0) continue;
      strengthSetsInWorkout += n;
      ms[ex.muscle] = (ms[ex.muscle] ?? 0) + n;
      const isCompound = COMPOUND.has(ex.id) || ex.info?.mechanic === 'compound';
      if (isCompound && COMPOUND_SYNERGY[ex.muscle]) {
        for (const [sec, frac] of COMPOUND_SYNERGY[ex.muscle]) {
          ms[sec] = (ms[sec] ?? 0) + n * frac;
        }
      }
    }
    if (strengthSetsInWorkout === 0) continue;
    weekMuscleSets.set(k, ms);
    weekSets.set(k, (weekSets.get(k) ?? 0) + strengthSetsInWorkout);
    if (!weekDays.has(k)) weekDays.set(k, new Set());
    const ds = new Date(w.started_at).toDateString();
    weekDays.get(k)!.add(ds);
    if (!dayTimes.has(k)) dayTimes.set(k, new Map());
    const dt = dayTimes.get(k)!;
    if (!dt.has(ds)) dt.set(ds, new Date(w.started_at).getTime());
    if (prsByWorkout.get(w.id)?.length) prWeeks.add(k);
  }

  if (weekSets.size === 0) return empty;

  // Smoothed weight trend for inferring real calorie surplus/deficit per week
  const trend = weightTrend(bodyLogsAsc);
  const hasWeightTrend = trend.length >= 2 && (new Date(trend[trend.length - 1].date).getTime() - new Date(trend[0].date).getTime()) >= 14 * 864e5;
  const trendAtMs = (ms: number): number | null => {
    if (!trend.length) return null;
    const firstMs = new Date(trend[0].date).getTime();
    const lastMs = new Date(trend[trend.length - 1].date).getTime();
    if (ms < firstMs - 7 * 864e5 || ms > lastMs + 7 * 864e5) return null;
    let v = trend[0].trend;
    for (const p of trend) if (new Date(p.date).getTime() <= ms) v = p.trend;
    return v;
  };

  let total = 0;
  let potential = 0;
  let thisWeek = 0;
  let offStreak = 0;
  let activeWeeks = 0;
  let foodWeeksUsed = 0;
  let weightTrendWeeksUsed = 0;

  // Track marginal missed muscle per limiter (only when that data was actually logged)
  let rawMissVolume = 0;
  let rawMissOverload = 0;
  let rawMissProtein = 0;
  let rawMissEnergy = 0;
  let rawMissSleep = 0;
  let sleepSum = 0;
  let sleepWeeks = 0;

  let totalSetsSum = 0;
  let noPrWeeksCount = 0;
  let proteinSumGPerKg = 0;
  let proteinWeeksCount = 0;
  let deficitSlopeSum = 0;
  let deficitSlopeWeeks = 0;
  let deficitKcalSum = 0;
  let deficitKcalWeeks = 0;

  const targetProteinG = Math.min(weightKg, 95) * 1.6;
  const byWeek: MuscleEstimate['byWeek'] = [];

  for (let k = first, i = 0; k <= now + 1; k = nextWeekMs(k), i++) {
    const entry = { week: k, total, gain: 0, days: [...(dayTimes.get(k)?.values() ?? [])] };
    byWeek.push(entry);

    const sets = weekSets.get(k) ?? 0;
    const nDays = weekDays.get(k)?.size ?? 0;
    if (sets === 0) {
      offStreak++;
      if (offStreak > 3) {
        const loss = Math.min(total, 0.05);
        total -= loss;
        entry.gain = -loss;
      }
      continue;
    }

    offStreak = 0;
    activeWeeks++;
    totalSetsSum += sets;

    const yearIdx = Math.min(3, Math.floor(i / 52));
    const weeklyMax = (refKg * rates[yearIdx] * sexFactor * ageFactor * 12) / 52;
    potential += weeklyMax;

    // 1. Per-muscle-group diminishing-returns volume curve (Pelland/Schoenfeld: ~10–12 hard sets/muscle/wk saturates)
    const ms = weekMuscleSets.get(k) ?? {};
    let volumeFactor = 0;
    for (const [m, share] of Object.entries(MUSCLE_SHARE)) {
      const eff = ms[m] ?? 0;
      if (eff <= 0) continue;
      const muscleStim = Math.min(1, (1 - Math.exp(-eff / 5.2)) / (1 - Math.exp(-12 / 5.2)));
      volumeFactor += share * muscleStim;
    }
    // tiny frequency nudge: spreading sets across 2+ days beats cramming everything into 1 day
    if (nDays === 1) volumeFactor *= 0.88;
    volumeFactor = Math.min(1, volumeFactor);

    // 2. Progressive overload (PR within last 4 weeks; first 2 active weeks not penalized)
    let overloadFactor = 0.7;
    for (let j = 0, pk = k; j < 4; j++, pk = prevWeekMs(pk)) if (prWeeks.has(pk)) overloadFactor = 1;
    if (activeWeeks <= 2) overloadFactor = 1;
    if (overloadFactor < 1) noPrWeeksCount++;

    // 3. Protein adequacy (ONLY if >= 3 complete food days logged this week)
    const nut = nutritionByWeek?.get(k);
    let proteinFactor: number | null = null;
    if (nut && nut.days >= 3) {
      foodWeeksUsed++;
      const gPerKg = nut.avgProtein / Math.min(weightKg, 95);
      proteinSumGPerKg += gPerKg;
      proteinWeeksCount++;
      proteinFactor = Math.max(0.55, Math.min(1, 0.55 + 0.45 * ((gPerKg - 0.8) / 0.8)));
    }

    // 4. Energy balance (Priority A: smoothed weight trend slope; Priority B: food kcal vs TDEE)
    let energyFactor: number | null = null;
    if (hasWeightTrend) {
      const wEnd = trendAtMs(k + WEEK);
      const wStart = trendAtMs(k - WEEK); // 2-week centered window for smooth slope
      if (wEnd != null && wStart != null && wStart > 0) {
        const weeklyPct = ((wEnd - wStart) / wStart) / 2; // per week
        weightTrendWeeksUsed++;
        if (weeklyPct >= 0.0005) energyFactor = 1;
        else if (weeklyPct >= -0.0025) energyFactor = 0.82;
        else if (weeklyPct >= -0.0075) energyFactor = 0.58;
        else energyFactor = 0.35;
        if (energyFactor < 0.95) {
          deficitSlopeSum += weeklyPct * 100;
          deficitSlopeWeeks++;
        }
      }
    }
    if (energyFactor == null && nut && nut.days >= 3 && tdeeKcal > 0) {
      const diff = nut.avgKcal - tdeeKcal;
      if (diff >= -50) energyFactor = 1;
      else if (diff >= -300) energyFactor = 0.82;
      else if (diff >= -600) energyFactor = 0.58;
      else energyFactor = 0.35;
      if (energyFactor < 0.95) {
        deficitKcalSum += diff;
        deficitKcalWeeks++;
      }
    }

    const pMult = proteinFactor ?? 1;
    const eMult = energyFactor ?? 1;

    // 5. Sleep (ONLY if >= 3 nights logged this week): short sleep measurably blunts muscle gain
    const sl = sleepByWeek?.get(k);
    let sleepFactor: number | null = null;
    if (sl) {
      sleepFactor = sl.avg >= 7 ? 1 : sl.avg >= 6 ? 0.92 : 0.82;
      sleepSum += sl.avg;
      sleepWeeks++;
    }
    const sMult = sleepFactor ?? 1;
    const gain = weeklyMax * volumeFactor * overloadFactor * pMult * eMult * sMult;
    total += gain;
    entry.gain = gain;
    if (k >= now) thisWeek = gain;

    // Counterfactual attribution: how much more would you have gained if ONLY this factor were 1.0?
    if (volumeFactor < 0.95) rawMissVolume += gain * (1 / volumeFactor - 1);
    if (overloadFactor < 0.95) rawMissOverload += gain * (1 / overloadFactor - 1);
    if (proteinFactor != null && proteinFactor < 0.95) rawMissProtein += gain * (1 / proteinFactor - 1);
    if (energyFactor != null && energyFactor < 0.95) rawMissEnergy += gain * (1 / energyFactor - 1);
    if (sleepFactor != null && sleepFactor < 0.95) rawMissSleep += gain * (1 / sleepFactor - 1);
  }

  // Tier 4 check: >= 2 direct body-fat measurements at least 28 days apart (DEXA pairs preferred when available)
  const allMeasured = bodyLogsAsc.filter((l) => l.body_fat != null);
  const span = (ls: BodyLogRow[]) => (ls.length >= 2 ? new Date(ls[ls.length - 1].date).getTime() - new Date(ls[0].date).getTime() : 0);
  const dexa = allMeasured.filter((l) => l.body_fat_source === 'dexa');
  const measuredBf = span(dexa) >= 28 * 864e5 ? dexa : allMeasured;
  const hasTier4 = measuredBf.length >= 2 && trend.length >= 2 && span(measuredBf) >= 28 * 864e5;

  let tier: MuscleTier = 1;
  let tierLabel = 'Modelled';
  let errorPct = 40;
  let nextUpgrade: string | null = 'Log your weight over 2+ weeks or log food to improve accuracy.';

  if (hasTier4) {
    tier = 4;
    tierLabel = 'Measured';
    errorPct = 15;
    nextUpgrade = null;
    const b0 = measuredBf[0];
    const b1 = measuredBf[measuredBf.length - 1];
    const w0 = b0.weight_kg ?? trendAtMs(new Date(b0.date).getTime()) ?? weightKg;
    const w1 = b1.weight_kg ?? trendAtMs(new Date(b1.date).getTime()) ?? weightKg;
    const directDelta = w1 * (1 - b1.body_fat! / 100) - w0 * (1 - b0.body_fat! / 100);
    // Sanity-clamp direct lean-mass delta against biological bounds to filter water/tape noise
    const preTotal = total;
    const clampedDirect = Math.max(preTotal * 0.25, Math.min(preTotal * 1.45, directDelta));
    total = Math.max(0, 0.65 * clampedDirect + 0.35 * preTotal);
    // Keep weekly breakdown (byWeek & thisWeek) mathematically consistent with the blended total
    if (preTotal > 0) {
      const ratio = total / preTotal;
      let running = 0;
      for (const entry of byWeek) {
        entry.total = running;
        entry.gain *= ratio;
        running += entry.gain;
      }
      thisWeek *= ratio;
    }
  } else if (weightTrendWeeksUsed > 0 && foodWeeksUsed > 0) {
    tier = 3;
    tierLabel = 'Good est.';
    errorPct = 20;
    nextUpgrade = 'Take a tape measurement once a month to unlock Measured (Tier 4).';
  } else if (weightTrendWeeksUsed > 0 || foodWeeksUsed > 0) {
    tier = 2;
    tierLabel = 'Estimated';
    errorPct = foodWeeksUsed > 0 ? 25 : 30;
    nextUpgrade = foodWeeksUsed > 0
      ? 'Log your weight over 2+ weeks to reach Tier 3 accuracy.'
      : 'Log food for 3+ days/week so protein intake is factored in (Tier 3).';
  }

  // Normalize counterfactual limiters so they sum cleanly to <= (potential - total)
  const totalMissed = Math.max(0, potential - total);
  const rawSum = rawMissVolume + rawMissOverload + rawMissProtein + rawMissEnergy + rawMissSleep;
  const scale = rawSum > 0 ? Math.min(1, totalMissed / rawSum) : 0;

  const limiters: MuscleLimiter[] = [];
  const avgSets = activeWeeks > 0 ? Math.round(totalSetsSum / activeWeeks) : 0;
  if (rawMissVolume * scale >= 0.02) {
    limiters.push({
      key: 'volume',
      label: 'Lower lifting volume',
      detail: `Averaging ~${avgSets} hard strength sets/week (optimal is ~30–36+ across 3+ days)`,
      missedKg: rawMissVolume * scale,
      tip: 'Add 1–2 extra working sets per exercise or an extra lifting day.',
    });
  }
  if (rawMissOverload * scale >= 0.02) {
    limiters.push({
      key: 'overload',
      label: 'Stalled progressive overload',
      detail: `${noPrWeeksCount} of ${activeWeeks} active weeks had no recent PRs in the prior 4 weeks`,
      missedKg: rawMissOverload * scale,
      tip: 'Aim to add +1 rep or +1–2.5 kg on key lifts every couple of weeks.',
    });
  }
  if (rawMissProtein * scale >= 0.02 && proteinWeeksCount > 0) {
    const avgGPerKg = proteinSumGPerKg / proteinWeeksCount;
    limiters.push({
      key: 'protein',
      label: 'Low protein intake',
      detail: `Averaged ${avgGPerKg.toFixed(1)} g/kg vs 1.6 g/kg target on logged food weeks`,
      missedKg: rawMissProtein * scale,
      tip: `Aim for ~${Math.round(targetProteinG)}g protein/day on training and rest days.`,
    });
  }
  if (rawMissEnergy * scale >= 0.02 && (deficitSlopeWeeks > 0 || deficitKcalWeeks > 0)) {
    const detail = deficitSlopeWeeks > 0
      ? `Weight trend averaged ${(deficitSlopeSum / deficitSlopeWeeks).toFixed(2)}%/week (calorie deficit slows muscle growth)`
      : `Averaged ${Math.round(deficitKcalSum / deficitKcalWeeks)} kcal/day below maintenance on logged weeks`;
    limiters.push({
      key: 'energy',
      label: 'Calorie deficit',
      detail,
      missedKg: rawMissEnergy * scale,
      tip: 'Normal during fat loss — eat at maintenance or a slight +150–250 kcal surplus to maximize muscle gain.',
    });
  }
  if (rawMissSleep * scale >= 0.02 && sleepWeeks > 0) {
    limiters.push({
      key: 'sleep',
      label: 'Short sleep',
      detail: `Averaged ${(sleepSum / sleepWeeks).toFixed(1)} h/night on weeks you logged sleep (7+ h is ideal for recovery)`,
      missedKg: rawMissSleep * scale,
      tip: 'Aim for 7–9 hours — a consistent bedtime is the easiest win.',
    });
  }
  limiters.sort((a, b) => b.missedKg - a.missedKg);

  const capturedPct = potential > 0 ? Math.min(100, Math.round((total / potential) * 100)) : 100;
  const low = Math.max(0, total * (1 - errorPct / 100));
  const high = total * (1 + (errorPct * 0.6) / 100);

  return {
    total, potential, capturedPct, low, high, thisWeek, byWeek, maxMonthly,
    tier, tierLabel, errorPct, nextUpgrade, limiters, strengthWeeks: activeWeeks,
  };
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
  source: 'tape' | 'photo' | 'manual' | 'dexa' | 'scale' | 'formula' | 'model';
}

/**
 * Current = a recent measurement (≤ 21 days) if available, otherwise lean mass is projected
 * from the muscle model and fat = trend weight − lean.
 * Baseline = the first measurement made with the SAME method as the current one (so tape is
 * compared with tape, DEXA with DEXA — mixing methods adds ±3–5% error), else DEXA → tape →
 * any measurement, else a BMI-formula estimate from the first weigh-in.
 */
export function bodyComposition(logsAsc: BodyLogRow[], s: SettingsRow, muscle: MuscleEstimate) {
  if (!s.sex || !s.height_cm) return null;
  const ethnicity = s.ethnicity ?? 'other';
  const age = ageOf(s) ?? 30;
  const trend = weightTrend(logsAsc);
  if (!trend.length) return null;
  const trendAt = (date: string) => {
    let v = trend[0].trend;
    for (const p of trend) if (p.date <= date) v = p.trend;
    return v;
  };

  const measured = logsAsc.filter((l) => l.body_fat != null);
  const latestMeasured = measured.at(-1);
  const recentCandidate = latestMeasured && Date.now() - new Date(latestMeasured.date).getTime() < 21 * 864e5 ? latestMeasured : null;
  const sameMethod = recentCandidate ? measured.find((l) => l.body_fat_source === recentCandidate.body_fat_source && l.date < recentCandidate.date) : undefined;
  const baseLog =
    sameMethod ??
    measured.find((l) => l.body_fat_source === 'dexa') ??
    measured.find((l) => l.body_fat_source === 'tape') ??
    measured[0];
  let baseline: CompSnapshot;
  if (baseLog) {
    const w = baseLog.weight_kg ?? trendAt(baseLog.date);
    baseline = snap(baseLog.date, w, baseLog.body_fat!, (baseLog.body_fat_source ?? 'manual') as CompSnapshot['source']);
  } else {
    const t0 = trend[0];
    baseline = snap(t0.date, t0.weight, bmiBodyFat(s.sex, age, t0.weight, s.height_cm, ethnicity), 'formula');
  }

  const last = trend[trend.length - 1];
  const recent = recentCandidate && recentCandidate.date > baseline.date ? recentCandidate : null;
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

// ---------------- target weight ----------------

export interface TargetProgress {
  targetKg: number;
  date: string | null;
  remainingKg: number; // target − current (negative = need to lose)
  neededPerWeek: number | null; // kg/week to hit the date
  currentPerWeek: number | null; // kg/week over the last ~3 weeks of trend
  status: 'reached' | 'on_track' | 'behind' | 'wrong_way' | 'no_data' | 'unsafe';
  weeksLeft: number | null;
}

/**
 * Compares the smoothed weight trend against the user's target.
 * "Unsafe" = the date needs more than 1% of body weight per week (loss) or 0.5%/week (gain).
 */
export function targetProgress(trend: TrendPoint[], s: SettingsRow): TargetProgress | null {
  if (s.target_weight_kg == null || !trend.length) return null;
  const cur = trend[trend.length - 1];
  const remainingKg = s.target_weight_kg - cur.trend;
  const weeksLeft = s.target_date ? Math.max(0, (new Date(s.target_date + 'T12:00:00').getTime() - Date.now()) / (7 * 864e5)) : null;
  const neededPerWeek = weeksLeft != null && weeksLeft > 0.5 ? remainingKg / weeksLeft : null;

  const t = new Date(cur.date).getTime();
  const past = [...trend].reverse().find((p) => t - new Date(p.date).getTime() >= 14 * 864e5);
  const currentPerWeek = past ? ((cur.trend - past.trend) / ((t - new Date(past.date).getTime()) / (7 * 864e5))) : null;

  let status: TargetProgress['status'] = 'no_data';
  if (Math.abs(remainingKg) < 0.3) status = 'reached';
  else if (neededPerWeek != null && (neededPerWeek < -0.01 * cur.trend || neededPerWeek > 0.005 * cur.trend)) status = 'unsafe';
  else if (currentPerWeek == null) status = 'no_data';
  else if (Math.sign(currentPerWeek) !== Math.sign(remainingKg) && Math.abs(currentPerWeek) > 0.05) status = 'wrong_way';
  else if (neededPerWeek == null) status = 'on_track';
  else status = Math.abs(currentPerWeek) >= Math.abs(neededPerWeek) * 0.85 ? 'on_track' : 'behind';

  return { targetKg: s.target_weight_kg, date: s.target_date ?? null, remainingKg, neededPerWeek, currentPerWeek, status, weeksLeft };
}

/** Safe weekly pace limits for a target (kg/week): loss ≤ 1% BW, gain ≤ 0.5% BW. */
export const safePace = (weightKg: number) => ({ maxLoss: weightKg * 0.01, maxGain: weightKg * 0.005 });
