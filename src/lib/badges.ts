import type { WorkoutRow } from '../types';
import { type PR, workoutVolume } from './stats';

export interface Badge {
  id: string;
  emoji: string;
  name: string;
  desc: string;
  earned: boolean;
  progress?: { cur: number; target: number };
}

export function computeBadges(workouts: WorkoutRow[], prsByWorkout: Map<string, PR[]>, bestStreak: number): Badge[] {
  const n = workouts.length;
  const totalPRs = [...prsByWorkout.values()].reduce((a, p) => a + p.length, 0);
  const volume = workouts.reduce((a, w) => a + workoutVolume(w), 0);
  const first = workouts.length ? new Date(workouts[workouts.length - 1].started_at) : null;
  const daysActive = first ? Math.floor((Date.now() - first.getTime()) / 864e5) : 0;
  const earlyBird = workouts.some((w) => new Date(w.started_at).getHours() < 7);
  const nightOwl = workouts.some((w) => new Date(w.started_at).getHours() >= 21);

  const count = (id: string, emoji: string, name: string, target: number, desc: string): Badge => ({
    id, emoji, name, desc, earned: n >= target, progress: { cur: Math.min(n, target), target },
  });

  return [
    count('w1', '🌱', 'First Step', 1, 'Complete your first workout'),
    count('w10', '💪', 'Getting Serious', 10, 'Complete 10 workouts'),
    count('w25', '🔥', 'On Fire', 25, 'Complete 25 workouts'),
    count('w50', '⚡', 'Half Century', 50, 'Complete 50 workouts'),
    count('w100', '🏆', 'Centurion', 100, 'Complete 100 workouts'),
    { id: 'pr1', emoji: '🎯', name: 'Record Breaker', desc: 'Set your first PR', earned: totalPRs >= 1, progress: { cur: Math.min(totalPRs, 1), target: 1 } },
    { id: 'pr25', emoji: '🚀', name: 'PR Machine', desc: 'Set 25 PRs', earned: totalPRs >= 25, progress: { cur: Math.min(totalPRs, 25), target: 25 } },
    { id: 's4', emoji: '📅', name: 'Habit Formed', desc: 'Hit your weekly goal 4 weeks in a row', earned: bestStreak >= 4, progress: { cur: Math.min(bestStreak, 4), target: 4 } },
    { id: 's12', emoji: '👑', name: 'Unstoppable', desc: 'Hit your weekly goal 12 weeks in a row', earned: bestStreak >= 12, progress: { cur: Math.min(bestStreak, 12), target: 12 } },
    { id: 'd30', emoji: '🗓️', name: 'Day 30 Survivor', desc: 'Still training 30 days after your first workout', earned: daysActive >= 30 && n >= 8, progress: { cur: Math.min(daysActive, 30), target: 30 } },
    { id: 'd45', emoji: '🛡️', name: 'Past the Quit Zone', desc: 'Still training 45 days in — most people quit before this!', earned: daysActive >= 45 && n >= 12, progress: { cur: Math.min(daysActive, 45), target: 45 } },
    { id: 'v10k', emoji: '🐘', name: 'Elephant Lifter', desc: 'Lift 10,000 kg total volume', earned: volume >= 10000, progress: { cur: Math.min(Math.round(volume), 10000), target: 10000 } },
    { id: 'v100k', emoji: '🐋', name: 'Whale Lifter', desc: 'Lift 100,000 kg total volume', earned: volume >= 100000, progress: { cur: Math.min(Math.round(volume), 100000), target: 100000 } },
    { id: 'early', emoji: '🌅', name: 'Early Bird', desc: 'Start a workout before 7 AM', earned: earlyBird },
    { id: 'night', emoji: '🌙', name: 'Night Owl', desc: 'Start a workout after 9 PM', earned: nightOwl },
  ];
}
