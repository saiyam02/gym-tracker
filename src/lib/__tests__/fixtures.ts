/**
 * Realistic multi-month test fixtures & personas for Korsen unit tests.
 * Exercises real exercise definitions, progressive overload, food logs, weigh-ins,
 * tape/DEXA measurements, life events (creatine, travel, salty meal), and share snapshots.
 */
import { LIBRARY_MAP, toExercise } from '../../data/exercises';
import type {
  BodyLogRow,
  CheckinRow,
  Exercise,
  FoodDayRow,
  LifeEventRow,
  SettingsRow,
  WorkoutRow,
} from '../../types';
import { computeBadges } from '../badges';
import { ageOf, bodyComposition, muscleModel, weightTrend, workoutCalories, type WeeklyNutritionSummary } from '../body';
import { cleanBodyLogs, pausedDays, recentAvgSteps, sleepByWeek } from '../checkins';
import { computeDailyTargets, computeTdee, isCompleteFoodDay, sumMacros } from '../nutrition';
import type { StatsData } from '../share';
import { computePRsByWorkout, dayKey, weeklyStreak, weekStart } from '../stats';

export const getTestExercise = (id: string): Exercise => {
  const info = LIBRARY_MAP[id];
  if (info) return toExercise(info);
  return { id, name: id, muscle: 'Chest', type: 'weight', equipment: 'Barbell', custom: true };
};

export function makeSettings(patch: Partial<SettingsRow> = {}): SettingsRow {
  return {
    id: 'settings',
    unit: 'kg',
    weekly_goal: 4,
    rest_seconds: 90,
    sex: 'male',
    birth_year: 1998,
    height_cm: 176,
    ethnicity: 'south_asian',
    activity: 'light',
    experience: 'intermediate',
    nutrition_goal: 'cut',
    eat_back_workout_kcal: true,
    water_goal_ml: 2500,
    onboarded_at: new Date(Date.now() - 90 * 864e5).toISOString(),
    deleted: false,
    updated_at: new Date().toISOString(),
    ...patch,
  };
}

export function daysAgoDate(days: number, hour = 18): Date {
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d;
}

export function daysAgoKey(days: number): string {
  return dayKey(daysAgoDate(days, 12));
}

/** Generate a realistic 90-day cutting/recomp lifter persona (matches the real 90-day SQL seed). */
export function build90DayPersona(opts: {
  experience?: SettingsRow['experience'];
  goal?: SettingsRow['nutrition_goal'];
  startWeightKg?: number;
  endWeightKg?: number;
  startBf?: number | null;
  endBf?: number | null;
  bfSource?: BodyLogRow['body_fat_source'];
  includeTravelWeek?: boolean;
  includeFood?: boolean;
  dailyKcal?: number;
  dailyProteinG?: number;
} = {}) {
  const {
    experience = 'intermediate',
    goal = 'cut',
    startWeightKg = 78.4,
    endWeightKg = 75.3,
    startBf = 18.8,
    endBf = 15.6,
    bfSource = 'tape',
    includeTravelWeek = true,
    includeFood = true,
    dailyKcal = 2050,
    dailyProteinG = 144,
  } = opts;

  const settings = makeSettings({ experience, nutrition_goal: goal, weekly_goal: 4 });
  const now = new Date();
  const thisMonday = weekStart(now);

  const travelStart = daysAgoKey(24);
  const travelEnd = daysAgoKey(19);
  const lifeEvents: LifeEventRow[] = includeTravelWeek
    ? [{ id: 'ev-travel', date: travelStart, end_date: travelEnd, type: 'travel', note: 'Trip', deleted: false, updated_at: now.toISOString() }]
    : [];

  // 12 weeks of 4x/wk Upper/Lower progressive overload
  const workoutsAsc: WorkoutRow[] = [];
  let idx = 0;
  for (let w = 0; w < 12; w++) {
    const mon = new Date(thisMonday);
    mon.setDate(mon.getDate() - (11 - w) * 7);
    const offsets = w === 10 ? [0, 1, 3, 4, 5] : [0, 1, 3, 4];
    for (const off of offsets) {
      const d = new Date(mon);
      d.setDate(d.getDate() + off);
      if (d > now) continue;
      if (w === 5 && off === 4) continue; // 1 imperfect week
      const dk = dayKey(d);
      if (includeTravelWeek && dk >= travelStart && dk <= travelEnd) continue;

      idx++;
      const prog = Math.min(1, w / 11);
      const start = new Date(d);
      start.setHours(18, 0, 0, 0);
      const end = new Date(start.getTime() + 52 * 60000);
      const step = (base: number, inc: number) => Math.round((base + prog * inc) / 2.5) * 2.5;

      const exercises =
        idx % 4 === 1
          ? [
              { exerciseId: 'bench-press', sets: [{ weight: step(60, 15) - 10, reps: 8, duration: null, warmup: true, done: true }, { weight: step(60, 15), reps: 6, duration: null, warmup: false, done: true }, { weight: step(60, 15), reps: 6, duration: null, warmup: false, done: true }, { weight: step(60, 15), reps: 5, duration: null, warmup: false, done: true }] },
              { exerciseId: 'incline-db-press', sets: [{ weight: step(22.5, 7.5), reps: 8, duration: null, warmup: false, done: true }, { weight: step(22.5, 7.5), reps: 8, duration: null, warmup: false, done: true }, { weight: step(22.5, 7.5), reps: 8, duration: null, warmup: false, done: true }] },
              { exerciseId: 'lateral-raise', sets: [{ weight: 10, reps: 12, duration: null, warmup: false, done: true }, { weight: 10, reps: 12, duration: null, warmup: false, done: true }, { weight: 10, reps: 11, duration: null, warmup: false, done: true }] },
              { exerciseId: 'tricep-pushdown', sets: [{ weight: step(25, 7.5), reps: 12, duration: null, warmup: false, done: true }, { weight: step(25, 7.5), reps: 11, duration: null, warmup: false, done: true }] },
            ]
          : idx % 4 === 2
            ? [
                { exerciseId: 'back-squat', sets: [{ weight: step(82.5, 17.5), reps: 5, duration: null, warmup: false, done: true }, { weight: step(82.5, 17.5), reps: 5, duration: null, warmup: false, done: true }, { weight: step(82.5, 17.5), reps: 5, duration: null, warmup: false, done: true }] },
                { exerciseId: 'leg-press', sets: [{ weight: step(130, 30), reps: 10, duration: null, warmup: false, done: true }, { weight: step(130, 30), reps: 10, duration: null, warmup: false, done: true }] },
                { exerciseId: 'leg-curl', sets: [{ weight: step(40, 10), reps: 12, duration: null, warmup: false, done: true }, { weight: step(40, 10), reps: 11, duration: null, warmup: false, done: true }] },
              ]
            : idx % 4 === 3
              ? [
                  { exerciseId: 'lat-pulldown', sets: [{ weight: step(55, 12.5), reps: 10, duration: null, warmup: false, done: true }, { weight: step(55, 12.5), reps: 9, duration: null, warmup: false, done: true }, { weight: step(55, 12.5), reps: 9, duration: null, warmup: false, done: true }] },
                  { exerciseId: 'barbell-row', sets: [{ weight: step(60, 12.5), reps: 8, duration: null, warmup: false, done: true }, { weight: step(60, 12.5), reps: 8, duration: null, warmup: false, done: true }, { weight: step(60, 12.5), reps: 8, duration: null, warmup: false, done: true }] },
                  { exerciseId: 'db-curl', sets: [{ weight: 12.5, reps: 10, duration: null, warmup: false, done: true }, { weight: 12.5, reps: 10, duration: null, warmup: false, done: true }] },
                ]
              : [
                  { exerciseId: 'romanian-deadlift', sets: [{ weight: step(77.5, 17.5), reps: 8, duration: null, warmup: false, done: true }, { weight: step(77.5, 17.5), reps: 8, duration: null, warmup: false, done: true }, { weight: step(77.5, 17.5), reps: 8, duration: null, warmup: false, done: true }] },
                  { exerciseId: 'leg-extension', sets: [{ weight: step(45, 12.5), reps: 12, duration: null, warmup: false, done: true }, { weight: step(45, 12.5), reps: 12, duration: null, warmup: false, done: true }] },
                  { exerciseId: 'cable-crunch', sets: [{ weight: step(30, 10), reps: 15, duration: null, warmup: false, done: true }, { weight: step(30, 10), reps: 14, duration: null, warmup: false, done: true }] },
                ];

      workoutsAsc.push({
        id: `w-${idx}`,
        name: `Session ${idx}`,
        routine_id: null,
        started_at: start.toISOString(),
        finished_at: end.toISOString(),
        exercises,
        notes: null,
        deleted: false,
        updated_at: end.toISOString(),
      });
    }
  }
  const workouts = [...workoutsAsc].reverse(); // newest first (same order as useWorkouts)

  // 24 weigh-ins across 89 days
  const rawBodyLogs: BodyLogRow[] = [];
  for (let i = 0; i < 24; i++) {
    const daysAgo = Math.round(((23 - i) * 89) / 23);
    const dt = daysAgoDate(daysAgo, 7);
    const wVal = Math.round((startWeightKg + ((endWeightKg - startWeightKg) * i) / 23) * 10) / 10;
    const isStart = i === 0;
    const isEnd = i === 22;
    rawBodyLogs.push({
      id: `b-${i}`,
      date: dt.toISOString(),
      weight_kg: wVal,
      waist_cm: isStart ? 86 : isEnd ? 82.5 : null,
      neck_cm: isStart || isEnd ? 38 : null,
      hip_cm: null,
      body_fat: isStart ? startBf : isEnd ? endBf : null,
      body_fat_source: isStart || isEnd ? (startBf != null ? bfSource : null) : null,
      photo_path: null,
      notes: null,
      deleted: false,
      updated_at: dt.toISOString(),
    });
  }

  // ~82 food days
  const foodDays: FoodDayRow[] = [];
  if (includeFood) {
    const skip = new Set([12, 21, 22, 23, 38, 54, 67, 81]);
    for (let d = 89; d >= 1; d--) {
      if (skip.has(d)) continue;
      const dk = daysAgoKey(d);
      foodDays.push({
        id: dk,
        water_ml: 2500,
        deleted: false,
        updated_at: now.toISOString(),
        entries: [
          { id: `e1-${d}`, meal: 'breakfast', name: 'Oats & whey', grams: 300, portion_label: '1 bowl', kcal: Math.round(dailyKcal * 0.25), protein: Math.round(dailyProteinG * 0.28), carbs: 55, fat: 12, fiber: 7, source: 'verified', logged_at: `${dk}T08:30:00Z` },
          { id: `e2-${d}`, meal: 'lunch', name: 'Chicken & rice', grams: 420, portion_label: '1 plate', kcal: Math.round(dailyKcal * 0.35), protein: Math.round(dailyProteinG * 0.36), carbs: 70, fat: 16, fiber: 6, source: 'verified', logged_at: `${dk}T13:00:00Z` },
          { id: `e3-${d}`, meal: 'dinner', name: 'Salmon & veggies', grams: 400, portion_label: '1 plate', kcal: Math.round(dailyKcal * 0.40), protein: Math.round(dailyProteinG * 0.36), carbs: 55, fat: 22, fiber: 8, source: 'verified', logged_at: `${dk}T20:00:00Z` },
        ],
      });
    }
  }

  const checkins: CheckinRow[] = [];
  return assembleStats({ settings, workouts, rawBodyLogs, foodDays, checkins, lifeEvents });
}

/** Pure non-React mirror of useStats() so we can test the exact full pipeline end-to-end. */
export function assembleStats(input: {
  settings: SettingsRow;
  workouts: WorkoutRow[];
  rawBodyLogs: BodyLogRow[];
  foodDays: FoodDayRow[];
  checkins: CheckinRow[];
  lifeEvents: LifeEventRow[];
}): StatsData {
  const { settings, workouts, rawBodyLogs, foodDays, checkins, lifeEvents } = input;
  const ex = { list: [], get: getTestExercise, loaded: true };
  const cleaned = cleanBodyLogs(rawBodyLogs, lifeEvents);
  const bodyLogs = cleaned.logs;
  const paused = pausedDays(lifeEvents);
  const prsByWorkout = computePRsByWorkout(workouts, (id) => ex.get(id).type);
  const streak = weeklyStreak(workouts, settings.weekly_goal);
  const badges = computeBadges(workouts, prsByWorkout, streak.best);

  const trend = weightTrend(bodyLogs);
  const hasWeight = trend.length > 0;
  const currentWeightKg = trend.length ? trend[trend.length - 1].trend : 70;
  const weightAt = (iso: string) => {
    if (!hasWeight) return 70;
    let v = trend[0].trend;
    for (const p of trend) if (p.date <= iso) v = p.trend;
    return v;
  };

  const calories = new Map<string, ReturnType<typeof workoutCalories>>();
  const workoutKcalByDay = new Map<string, number>();
  for (const w of workouts) {
    const c = workoutCalories(w, weightAt(w.started_at), ex.get);
    calories.set(w.id, c);
    const dk = dayKey(w.started_at);
    workoutKcalByDay.set(dk, (workoutKcalByDay.get(dk) ?? 0) + c.mid);
  }
  const totalKcal = [...calories.values()].reduce((a, c) => a + c.mid, 0);
  const twoWeeksAgo = Date.now() - 14 * 864e5;
  const avgDailyWorkoutKcal =
    workouts.filter((w) => new Date(w.started_at).getTime() >= twoWeeksAgo).reduce((a, w) => a + (calories.get(w.id)?.mid ?? 0), 0) / 14;

  const tdee = computeTdee({ settings, bodyLogs, foodDays, weightKg: currentWeightKg, avgDailyWorkoutKcal, avgSteps: recentAvgSteps(checkins) });

  const nutBuckets = new Map<number, { protein: number; kcal: number; days: number }>();
  for (const fd of foodDays) {
    if (!isCompleteFoodDay(fd)) continue;
    const wk = weekStart(fd.id + 'T12:00:00').getTime();
    const m = sumMacros(fd.entries);
    const cur = nutBuckets.get(wk) ?? { protein: 0, kcal: 0, days: 0 };
    cur.protein += m.protein;
    cur.kcal += m.kcal;
    cur.days += 1;
    nutBuckets.set(wk, cur);
  }
  const nutritionByWeek = new Map<number, WeeklyNutritionSummary>();
  for (const [wk, b] of nutBuckets) {
    nutritionByWeek.set(wk, { avgProtein: b.protein / b.days, avgKcal: b.kcal / b.days, days: b.days });
  }

  const muscle = muscleModel({
    workoutsDesc: workouts,
    prsByWorkout,
    getExercise: ex.get,
    sex: settings.sex ?? 'male',
    age: ageOf(settings),
    weightKg: currentWeightKg,
    experience: settings.experience ?? 'beginner',
    bodyLogsAsc: bodyLogs,
    nutritionByWeek,
    tdeeKcal: tdee.totalTdee,
    sleepByWeek: sleepByWeek(checkins),
  });
  const comp = bodyComposition(bodyLogs, settings, muscle);
  const targetsForDay = (dk: string) =>
    computeDailyTargets({ settings, weightKg: currentWeightKg, leanKg: comp?.current.leanKg ?? null, tdee, todayWorkoutKcal: workoutKcalByDay.get(dk) ?? 0 });

  return {
    workouts,
    loaded: true,
    prsByWorkout,
    streak,
    badges,
    settings,
    ex,
    bodyLogs,
    rawBodyLogs,
    waterWeight: { excludedCount: cleaned.excludedCount, creatineAdjusted: cleaned.creatineAdjusted },
    checkins,
    lifeEvents,
    pausedDays: paused,
    hasWeight,
    currentWeightKg,
    calories,
    workoutKcalByDay,
    totalKcal,
    muscle,
    comp,
    foodDays,
    tdee,
    targetsForDay,
  };
}
