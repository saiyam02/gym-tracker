import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { computeBadges } from './badges';
import { ageOf, bodyComposition, muscleModel, weightTrend, workoutCalories, type CalorieEstimate, type WeeklyNutritionSummary } from './body';
import { db } from './db';
import { cleanBodyLogs, pausedDays, recentAvgSteps, sleepByWeek, useCheckins, useLifeEvents } from './checkins';
import { useExercises, useSettings, useWorkouts } from './hooks';
import { computeDailyTargets, computeTdee, isCompleteFoodDay, sumMacros, useFoodDays } from './nutrition';
import { computePRsByWorkout, dayKey, weeklyStreak, weekStart } from './stats';

export const DEFAULT_BODY_WEIGHT = 70;

export function useBodyLogs() {
  return useLiveQuery(async () => (await db.body_logs.orderBy('date').toArray()).filter((l) => !l.deleted), []);
}

/** Derived stats shared by Home, Food, History, Progress and Body. */
export function useStats() {
  const workouts = useWorkouts();
  const settings = useSettings();
  const ex = useExercises();
  const logs = useBodyLogs();
  const rawFoodDays = useFoodDays();
  const rawCheckins = useCheckins();
  const rawEvents = useLifeEvents();

  return useMemo(() => {
    const list = workouts ?? [];
    const rawBodyLogs = logs ?? [];
    const foodDays = rawFoodDays ?? [];
    const checkins = rawCheckins ?? [];
    const lifeEvents = rawEvents ?? [];
    // known water-weight days (ill, travel, salty meal, period) and creatine water are removed before the maths
    const cleaned = cleanBodyLogs(rawBodyLogs, lifeEvents);
    const bodyLogs = cleaned.logs;
    const paused = pausedDays(lifeEvents);
    const prsByWorkout = computePRsByWorkout(list, (id) => ex.get(id).type);
    const streak = weeklyStreak(list, settings.weekly_goal);
    const badges = computeBadges(list, prsByWorkout, streak.best);

    // body weight at the time of each workout (trend), falling back to latest / default
    const trend = weightTrend(bodyLogs);
    const hasWeight = trend.length > 0;
    const currentWeightKg = trend.length ? trend[trend.length - 1].trend : DEFAULT_BODY_WEIGHT;
    const weightAt = (iso: string) => {
      if (!hasWeight) return DEFAULT_BODY_WEIGHT;
      let v = trend[0].trend;
      for (const p of trend) if (p.date <= iso) v = p.trend;
      return v;
    };

    const calories = new Map<string, CalorieEstimate>();
    const workoutKcalByDay = new Map<string, number>();
    for (const w of list) {
      const c = workoutCalories(w, weightAt(w.started_at), ex.get);
      calories.set(w.id, c);
      const dk = dayKey(w.started_at);
      workoutKcalByDay.set(dk, (workoutKcalByDay.get(dk) ?? 0) + c.mid);
    }
    const totalKcal = [...calories.values()].reduce((a, c) => a + c.mid, 0);

    // 14-day average daily workout burn (for rest-vs-workout TDEE separation)
    const twoWeeksAgo = Date.now() - 14 * 864e5;
    const avgDailyWorkoutKcal =
      list.filter((w) => new Date(w.started_at).getTime() >= twoWeeksAgo).reduce((a, w) => a + (calories.get(w.id)?.mid ?? 0), 0) / 14;

    const tdee = computeTdee({
      settings,
      bodyLogs,
      foodDays,
      weightKg: currentWeightKg,
      avgDailyWorkoutKcal,
      avgSteps: recentAvgSteps(checkins),
    });

    // Weekly nutrition averages (only from complete food days)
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
      workoutsDesc: list,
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
      computeDailyTargets({
        settings,
        weightKg: currentWeightKg,
        leanKg: comp?.current.leanKg ?? null,
        tdee,
        todayWorkoutKcal: workoutKcalByDay.get(dk) ?? 0,
      });

    return {
      workouts: list,
      loaded: workouts !== undefined,
      prsByWorkout,
      streak,
      badges,
      settings,
      ex,
      bodyLogs,
      /** body logs exactly as entered (for history lists & check-in prompts) */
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
  }, [workouts, settings, ex, logs, rawFoodDays, rawCheckins, rawEvents]);
}
