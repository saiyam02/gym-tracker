/**
 * Realistic, grounded 90-day sample progress snapshot for `/p/demo`.
 * Designed for showcasing Korsen on Reddit, X, and Product Hunt with honest,
 * achievable natural-lifter numbers (no Supabase account pollution).
 */
import type { PublicShareRecord, PublicShareSnapshot } from './share';
import { volumeComparison, weekStart } from './stats';

const prevWeek = (k: number) => weekStart(new Date(k - 4 * 864e5)).getTime();

function fmtRangeDate(d: Date, includeYear: boolean) {
  return d.toLocaleDateString(
    undefined,
    includeYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' },
  );
}

function fmtShortDate(d: Date) {
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function getDemoShareRecord(): PublicShareRecord {
  const now = new Date();
  const start = new Date(now.getTime() - 90 * 864e5);
  const sameYear = start.getFullYear() === now.getFullYear();
  const dateRange = `${fmtRangeDate(start, !sameYear)} – ${fmtRangeDate(now, true)}`;

  const thisWeek = weekStart(now).getTime();
  const weekKeys = [thisWeek];
  while (weekKeys.length < 8) weekKeys.unshift(prevWeek(weekKeys[0]));

  // Realistic 8-week cadence: 1 imperfect week, 1 travel-paused week, strong finish
  const workoutCounts = [4, 3, 4, 4, 4, 0, 5, 4];
  const foodCounts = [6, 5, 7, 6, 7, 4, 6, 7];
  const pausedIdx = 5;

  const totalVolumeKg = 194850; // ~4,235 kg/session across 46 sessions

  const snapshot: PublicShareSnapshot = {
    v: 1,
    displayName: 'Alex',
    timeframe: '90d',
    timeframeLabel: 'Last 90 days',
    dateRange,
    unit: 'kg',
    generatedAt: now.toISOString(),
    workouts: {
      count: 46,
      totalMinutes: 2438,
      avgMinutes: 53,
      streakWeeks: 6,
      bestStreakWeeks: 6,
      weeklyGoal: 4,
      weeks: weekKeys.map((k, i) => ({
        label: fmtShortDate(new Date(k)),
        count: workoutCounts[i],
        ...(i === pausedIdx ? { paused: true } : {}),
      })),
    },
    strength: {
      totalVolumeKg,
      volumeFun: volumeComparison(totalVolumeKg),
      totalPRs: 19,
      topPRs: [
        { exercise: 'Back Squat', value: '100 kg × 5' },
        { exercise: 'Romanian Deadlift', value: '95 kg × 8' },
        { exercise: 'Incline DB Press', value: '30 kg × 8' },
      ],
    },
    nutrition: {
      completeDays: 76,
      totalTrackedDays: 82,
      avgProteinG: 142,
      avgKcal: null,
      foodStreakWeeks: 6,
      weeks: weekKeys.map((k, i) => ({
        label: fmtShortDate(new Date(k)),
        count: foodCounts[i],
        ...(i === pausedIdx ? { paused: true } : {}),
      })),
    },
    body: {
      weightDeltaKg: -3.1,
      muscleGainKg: 0.68,
      fatLostKg: 3.8,
      goalDirection: 'lose',
      // Realistic natural weight fluctuations trending smoothly downward
      deltaCurve: [0, -0.15, -0.4, -0.35, -0.7, -1.05, -0.95, -1.35, -1.6, -1.55, -1.9, -2.2, -2.1, -2.55, -2.85, -3.1],
    },
    badges: [
      { emoji: '🏋️', name: 'First Workout' },
      { emoji: '🔥', name: '4-Week Streak' },
      { emoji: '💪', name: '100k Volume' },
      { emoji: '🏆', name: '10 PRs' },
      { emoji: '⚡', name: '25 Sessions' },
      { emoji: '🎯', name: 'Goal Crusher' },
    ],
  };

  return {
    slug: 'demo',
    user_id: 'demo',
    active: true,
    snapshot,
    views: 0,
    created_at: start.toISOString(),
    updated_at: now.toISOString(),
  };
}
