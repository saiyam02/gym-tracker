import { useMemo } from 'react';
import { computeBadges } from './badges';
import { useExercises, useSettings, useWorkouts } from './hooks';
import { computePRsByWorkout, weeklyStreak } from './stats';

/** Derived stats shared by Home and Progress. */
export function useStats() {
  const workouts = useWorkouts();
  const settings = useSettings();
  const ex = useExercises();
  return useMemo(() => {
    const list = workouts ?? [];
    const prsByWorkout = computePRsByWorkout(list, (id) => ex.get(id).type);
    const streak = weeklyStreak(list, settings.weekly_goal);
    const badges = computeBadges(list, prsByWorkout, streak.best);
    return { workouts: list, loaded: workouts !== undefined, prsByWorkout, streak, badges, settings, ex };
  }, [workouts, settings, ex]);
}
