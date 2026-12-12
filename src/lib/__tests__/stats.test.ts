import { describe, expect, it } from 'vitest';
import type { WorkoutRow } from '../../types';
import { computePRsByWorkout, fmtMuscle, weeklyStreak, weekStart, workoutVolume } from '../stats';
import { build90DayPersona, daysAgoDate, getTestExercise } from './fixtures';

describe('stats, PRs, streaks & formatting', () => {
  it('excludes warmup sets and unticked sets from volume and PRs', () => {
    const w: WorkoutRow = {
      id: 'w1', name: 'Push', routine_id: null,
      started_at: daysAgoDate(1, 18).toISOString(),
      finished_at: daysAgoDate(1, 19).toISOString(),
      exercises: [{
        exerciseId: 'bench-press',
        sets: [
          { weight: 100, reps: 5, duration: null, warmup: true, done: true },   // warmup → ignored
          { weight: 120, reps: 5, duration: null, warmup: false, done: false }, // unticked → ignored
          { weight: 80, reps: 5, duration: null, warmup: false, done: true },   // working → 400 kg
        ],
      }],
      notes: null, deleted: false, updated_at: '',
    };
    expect(workoutVolume(w)).toBe(400);
    const prs = computePRsByWorkout([w], (id) => getTestExercise(id).type);
    const wPrs = prs.get('w1') ?? [];
    expect(wPrs.every((p) => p.value !== 120 && p.value !== 100)).toBe(true);
  });

  it('formats small muscle gains in grams and >= 1 kg in kg cleanly', () => {
    expect(fmtMuscle(0, 'kg', true)).toBe('0 g');
    expect(fmtMuscle(0.002, 'kg', true)).toBe('0 g');
    expect(fmtMuscle(0.68, 'kg', true)).toBe('+680 g');
    expect(fmtMuscle(1.24, 'kg', true)).toBe('+1.24 kg');
    expect(fmtMuscle(0.5, 'lb', true)).toBe('+1.1 lb');
  });

  it('calculates weekly streak accurately across consecutive weeks and handles 0 workouts', () => {
    expect(weeklyStreak([], 4)).toEqual({ streak: 0, best: 0, thisWeekCount: 0 });

    const mon = weekStart(new Date());
    const makeWk = (weeksBack: number, dayOffset: number, id: string): WorkoutRow => {
      const d = new Date(mon);
      d.setDate(d.getDate() - weeksBack * 7 + dayOffset);
      d.setHours(18, 0, 0, 0);
      return {
        id, name: 'Lift', routine_id: null,
        started_at: d.toISOString(), finished_at: new Date(d.getTime() + 45 * 60000).toISOString(),
        exercises: [], notes: null, deleted: false, updated_at: d.toISOString(),
      };
    };

    // 3 consecutive past weeks hitting 3/3 goal, plus 1 session so far this week
    const list = [
      makeWk(0, 0, 'w0'),
      makeWk(1, 0, 'w1a'), makeWk(1, 2, 'w1b'), makeWk(1, 4, 'w1c'),
      makeWk(2, 0, 'w2a'), makeWk(2, 2, 'w2b'), makeWk(2, 4, 'w2c'),
      makeWk(3, 0, 'w3a'), makeWk(3, 2, 'w3b'), makeWk(3, 4, 'w3c'),
    ];
    const s = weeklyStreak(list, 3);
    expect(s.streak).toBe(3);
    expect(s.best).toBe(3);
    expect(s.thisWeekCount).toBe(1);
  });

  it('generates real progressive overload PRs across a 90-day lifter history', () => {
    const persona = build90DayPersona();
    const totalPRs = [...persona.prsByWorkout.values()].reduce((a, p) => a + p.length, 0);
    expect(totalPRs).toBeGreaterThan(10);
  });
});
