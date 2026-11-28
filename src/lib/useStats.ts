import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { computeBadges } from './badges';
import { ageOf, bodyComposition, muscleModel, weightTrend, workoutCalories, type CalorieEstimate } from './body';
import { db } from './db';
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

  return useMemo(() => {
    const list = workouts ?? [];
    const bodyLogs = logs ?? [];
    const foodDays = rawFoodDays ?? [];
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

    // Protein adequacy factor per week (only active on weeks with >= 3 complete food days)
    const proteinByWeek = new Map<number, number[]>();
    for (const fd of foodDays) {
      if (!isCompleteFoodDay(fd)) continue;
      const wk = weekStart(fd.id + 'T12:00:00').getTime();
      if (!proteinByWeek.has(wk)) proteinByWeek.set(wk, []);
      proteinByWeek.get(wk)!.push(sumMacros(fd.entries).protein);
    }
    const nutFactorByWeek = new Map<number, number>();
    const targetP = Math.min(currentWeightKg, 95) * 1.6;
    for (const [wk, vals] of proteinByWeek) {
      if (vals.length < 3) continue;
      const avgP = vals.reduce((a, b) => a + b, 0) / vals.length;
      // 1.0 at >= 1.6g/kg, scaling gently down to 0.72 if protein is very low
      nutFactorByWeek.set(wk, Math.min(1.05, Math.max(0.72, 0.7 + 0.3 * (avgP / targetP))));
    }

    const muscle = muscleModel(list, prsByWorkout, settings.sex ?? 'male', ageOf(settings), nutFactorByWeek);
    const comp = bodyComposition(bodyLogs, settings, muscle);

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
    });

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
  }, [workouts, settings, ex, logs, rawFoodDays]);
}
