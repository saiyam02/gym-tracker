import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { computeBadges } from './badges';
import { ageOf, bodyComposition, muscleModel, weightTrend, workoutCalories, type CalorieEstimate } from './body';
import { db } from './db';
import { useExercises, useSettings, useWorkouts } from './hooks';
import { computePRsByWorkout, weeklyStreak } from './stats';

export const DEFAULT_BODY_WEIGHT = 70;

export function useBodyLogs() {
  return useLiveQuery(async () => (await db.body_logs.orderBy('date').toArray()).filter((l) => !l.deleted), []);
}

/** Derived stats shared by Home, History, Progress and Body. */
export function useStats() {
  const workouts = useWorkouts();
  const settings = useSettings();
  const ex = useExercises();
  const logs = useBodyLogs();
  return useMemo(() => {
    const list = workouts ?? [];
    const bodyLogs = logs ?? [];
    const prsByWorkout = computePRsByWorkout(list, (id) => ex.get(id).type);
    const streak = weeklyStreak(list, settings.weekly_goal);
    const badges = computeBadges(list, prsByWorkout, streak.best);

    // body weight at the time of each workout (trend), falling back to latest / default
    const trend = weightTrend(bodyLogs);
    const hasWeight = trend.length > 0;
    const weightAt = (iso: string) => {
      if (!hasWeight) return DEFAULT_BODY_WEIGHT;
      let v = trend[0].trend;
      for (const p of trend) if (p.date <= iso) v = p.trend;
      return v;
    };
    const calories = new Map<string, CalorieEstimate>();
    for (const w of list) calories.set(w.id, workoutCalories(w, weightAt(w.started_at), ex.get));
    const totalKcal = [...calories.values()].reduce((a, c) => a + c.mid, 0);

    const muscle = muscleModel(list, prsByWorkout, settings.sex ?? 'male', ageOf(settings));
    const comp = bodyComposition(bodyLogs, settings, muscle);

    return {
      workouts: list, loaded: workouts !== undefined, prsByWorkout, streak, badges, settings, ex,
      bodyLogs, hasWeight, calories, totalKcal, muscle, comp,
    };
  }, [workouts, settings, ex, logs]);
}
