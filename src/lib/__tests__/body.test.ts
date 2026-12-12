import { describe, expect, it } from 'vitest';
import type { BodyLogRow, WorkoutRow } from '../../types';
import { bmiBodyFat, muscleModel, navyBodyFat, targetProgress, weightTrend, workoutCalories } from '../body';
import { assembleStats, build90DayPersona, daysAgoDate, getTestExercise, makeSettings } from './fixtures';

describe('body science & muscle model', () => {
  it('returns strictly 0 g muscle for a brand-new user with no workouts', () => {
    const stats = assembleStats({
      settings: makeSettings(),
      workouts: [],
      rawBodyLogs: [],
      foodDays: [],
      checkins: [],
      lifeEvents: [],
    });
    expect(stats.muscle.total).toBe(0);
    expect(stats.muscle.byWeek).toEqual([]);
    expect(stats.comp).toBeNull();
  });

  it('awards 0 g hypertrophy muscle for cardio-only sessions', () => {
    const cardioWorkouts: WorkoutRow[] = Array.from({ length: 12 }, (_, i) => {
      const start = daysAgoDate(i * 3, 18);
      return {
        id: `c-${i}`,
        name: 'Run',
        routine_id: null,
        started_at: start.toISOString(),
        finished_at: new Date(start.getTime() + 40 * 60000).toISOString(),
        exercises: [{ exerciseId: 'treadmill', sets: [{ weight: null, reps: null, duration: 2400, speed: 9.5, incline: 1, warmup: false, done: true }] }],
        notes: null,
        deleted: false,
        updated_at: start.toISOString(),
      };
    });
    const stats = assembleStats({
      settings: makeSettings(),
      workouts: cardioWorkouts,
      rawBodyLogs: [],
      foodDays: [],
      checkins: [],
      lifeEvents: [],
    });
    expect(stats.muscle.total).toBe(0);
    expect(stats.totalKcal).toBeGreaterThan(2000);
  });

  it('keeps sum(byWeek.gain) strictly equal to muscle.total across ALL tiers (including Tier 4 tape/DEXA)', () => {
    const tiers = [
      build90DayPersona({ includeFood: false, startBf: null, endBf: null }), // Tier 2
      build90DayPersona({ includeFood: true, startBf: null, endBf: null }),  // Tier 3
      build90DayPersona({ includeFood: true, startBf: 18.8, endBf: 15.6, bfSource: 'tape' }), // Tier 4 (tape)
      build90DayPersona({ includeFood: true, startBf: 19.5, endBf: 15.2, bfSource: 'dexa' }), // Tier 4 (DEXA)
    ];

    for (const persona of tiers) {
      const sumWeeks = persona.muscle.byWeek.reduce((a, w) => a + w.gain, 0);
      expect(persona.muscle.total).toBeGreaterThan(0);
      expect(Math.abs(sumWeeks - persona.muscle.total)).toBeLessThan(0.005);
      // Cumulative totals in byWeek must be monotonic and never negative
      for (let i = 1; i < persona.muscle.byWeek.length; i++) {
        expect(persona.muscle.byWeek[i].gain).toBeGreaterThanOrEqual(0);
        expect(persona.muscle.byWeek[i].total).toBeGreaterThanOrEqual(persona.muscle.byWeek[i - 1].total - 0.001);
      }
      // Confidence interval must bracket total
      expect(persona.muscle.low).toBeLessThanOrEqual(persona.muscle.total + 0.001);
      expect(persona.muscle.high).toBeGreaterThanOrEqual(persona.muscle.total - 0.001);
    }
  });

  it('produces realistic 90-day muscle gains: bulk/recomp > steep cut, beginner > intermediate', () => {
    const beginnerBulk = build90DayPersona({
      experience: 'beginner',
      goal: 'bulk',
      startWeightKg: 74,
      endWeightKg: 76.5,
      startBf: null,
      endBf: null,
      dailyKcal: 2700,
      dailyProteinG: 150,
    });
    const intermediateCut = build90DayPersona({
      experience: 'intermediate',
      goal: 'cut',
      startWeightKg: 78.4,
      endWeightKg: 75.3,
      startBf: null,
      endBf: null,
      dailyKcal: 1850,
      dailyProteinG: 140,
    });
    expect(beginnerBulk.muscle.total).toBeGreaterThan(intermediateCut.muscle.total);
    expect(beginnerBulk.muscle.total).toBeGreaterThan(0.4);
    expect(beginnerBulk.muscle.total).toBeLessThan(3.5);
  });

  it('computes navyBodyFat & bmiBodyFat cleanly without NaN on bad inputs', () => {
    const maleBf = navyBodyFat('male', 176, 84, 38);
    expect(maleBf).not.toBeNull();
    expect(maleBf!).toBeGreaterThan(10);
    expect(maleBf!).toBeLessThan(25);

    const femaleBf = navyBodyFat('female', 165, 72, 33, 96);
    expect(femaleBf).not.toBeNull();
    expect(femaleBf!).toBeGreaterThan(15);
    expect(femaleBf!).toBeLessThan(35);

    // Invalid geometry must return null, never NaN/Infinity
    expect(navyBodyFat('male', 176, 35, 38)).toBeNull();
    expect(navyBodyFat('female', 165, 72, 33, null)).toBeNull();

    // South Asian ethnicity carries higher BF% estimate than White at same BMI (WHO / Deurenberg)
    const sa = bmiBodyFat('male', 28, 76, 176, 'south_asian');
    const wh = bmiBodyFat('male', 28, 76, 176, 'white');
    expect(sa).toBeGreaterThan(wh);
  });

  it('flags unsafe target weight loss pace (>1% BW/week)', () => {
    const logs: BodyLogRow[] = [
      { id: '1', date: daysAgoDate(20, 8).toISOString(), weight_kg: 80, waist_cm: null, neck_cm: null, hip_cm: null, body_fat: null, body_fat_source: null, photo_path: null, notes: null, deleted: false, updated_at: '' },
      { id: '2', date: daysAgoDate(0, 8).toISOString(), weight_kg: 79, waist_cm: null, neck_cm: null, hip_cm: null, body_fat: null, body_fat_source: null, photo_path: null, notes: null, deleted: false, updated_at: '' },
    ];
    const trend = weightTrend(logs);
    const twoWeeksFromNow = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
    const res = targetProgress(trend, makeSettings({ target_weight_kg: 70, target_date: twoWeeksFromNow }));
    expect(res?.status).toBe('unsafe');
  });

  it('estimates realistic calories for strength workouts and handles empty sessions', () => {
    const persona = build90DayPersona();
    const est = workoutCalories(persona.workouts[0], 76, getTestExercise);
    expect(est.mid).toBeGreaterThan(100);
    expect(est.mid).toBeLessThan(700);
    expect(est.low).toBeLessThanOrEqual(est.mid);
    expect(est.high).toBeGreaterThanOrEqual(est.mid);

    const emptyWorkout: WorkoutRow = {
      id: 'empty', name: 'Empty', routine_id: null,
      started_at: daysAgoDate(0, 18).toISOString(), finished_at: daysAgoDate(0, 18).toISOString(),
      exercises: [], notes: null, deleted: false, updated_at: '',
    };
    expect(workoutCalories(emptyWorkout, 75, getTestExercise).mid).toBe(0);
  });

  it('keeps bodyComposition math consistent (weightChange ≈ leanGained - fatLost)', () => {
    const persona = build90DayPersona();
    expect(persona.comp).not.toBeNull();
    const c = persona.comp!;
    expect(Math.abs(c.weightChange - (c.leanGained - c.fatLost))).toBeLessThan(0.05);
    expect(c.weightChange).toBeLessThan(-2.0);
  });

  it('never returns NaN from muscleModel on single-workout edge case', () => {
    const w: WorkoutRow = {
      id: 'one', name: 'First', routine_id: null,
      started_at: daysAgoDate(1, 18).toISOString(),
      finished_at: new Date(daysAgoDate(1, 18).getTime() + 45 * 60000).toISOString(),
      exercises: [{ exerciseId: 'bench-press', sets: [{ weight: 60, reps: 8, duration: null, warmup: false, done: true }] }],
      notes: null, deleted: false, updated_at: '',
    };
    const m = muscleModel({
      workoutsDesc: [w], prsByWorkout: new Map(), getExercise: getTestExercise,
      sex: 'male', age: 28, weightKg: 75, experience: 'beginner',
      bodyLogsAsc: [], nutritionByWeek: new Map(), tdeeKcal: 2400,
    });
    expect(Number.isFinite(m.total)).toBe(true);
    expect(m.total).toBeGreaterThanOrEqual(0);
  });

  it('does not lose weeks or trigger false detraining across DST clock changes (Sept → Dec)', () => {
    const persona = build90DayPersona({ includeTravelWeek: false, startBf: null, endBf: null });
    // Every active week across the 12-week span (crossing Oct DST) must earn > 0 gain
    const activeEntries = persona.muscle.byWeek.filter((w) => w.days.length > 0);
    expect(activeEntries.length).toBeGreaterThanOrEqual(11);
    for (const w of activeEntries) {
      expect(w.gain).toBeGreaterThan(0);
    }
    // No false detraining penalty on weeks where the user actually trained
    expect(persona.muscle.byWeek.every((w) => w.gain >= 0)).toBe(true);
  });
});
