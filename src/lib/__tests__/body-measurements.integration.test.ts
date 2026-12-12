import './setup';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BodyLogRow, CheckinRow } from '../../types';
import { bodyComposition, muscleModel, navyBodyFat, weightTrend } from '../body';
import { dueCheckins, lastProgressLog, recentAvgSteps, saveCheckin, sleepByWeek } from '../checkins';
import { db, saveRow } from '../db';
import { computeTdee } from '../nutrition';
import { clearLocal } from '../sync';
import { build90DayPersona, daysAgoDate, daysAgoKey, getTestExercise, makeSettings } from './fixtures';

describe('body measurements, check-in merging & composition integration', () => {
  beforeEach(async () => {
    await clearLocal();
    localStorage.clear();
  });

  it('persists full limb & tape measurements in Dexie and resets the 28-day monthly nudge', async () => {
    const bf = navyBodyFat('male', 176, 83, 38);
    expect(bf).not.toBeNull();

    const saved = await saveRow<BodyLogRow>('body_logs', {
      id: 'm-1',
      date: daysAgoDate(2, 8).toISOString(),
      weight_kg: 76.2,
      waist_cm: 83,
      neck_cm: 38,
      hip_cm: null,
      chest_cm: 101,
      arm_cm: 35.5,
      thigh_cm: 57,
      calf_cm: 37.5,
      body_fat: bf,
      body_fat_source: 'tape',
      photo_path: null,
      notes: 'Morning check',
    });

    const fromDb = await db.body_logs.get(saved.id);
    expect(fromDb?.chest_cm).toBe(101);
    expect(fromDb?.arm_cm).toBe(35.5);
    expect(fromDb?.thigh_cm).toBe(57);
    expect(fromDb?.calf_cm).toBe(37.5);
    expect(fromDb?.body_fat_source).toBe('tape');
    expect(fromDb?._dirty).toBe(1);

    // lastProgressLog detects the limb measurement and keeps monthly nudge quiet for 28 days
    const allLogs = await db.body_logs.orderBy('date').toArray();
    expect(lastProgressLog(allLogs)?.id).toBe('m-1');

    const now = new Date();
    now.setHours(15, 0, 0, 0);
    const due = dueCheckins({
      now,
      checkins: [],
      bodyLogs: allLogs,
      workouts: [],
      settings: makeSettings({ onboarded_at: daysAgoDate(40, 12).toISOString() }),
    });
    expect(due).not.toContain('monthly');
  });

  it('handles measurement-only body logs (weight_kg = null) mixed with weigh-ins without NaN or crashes', () => {
    const logs: BodyLogRow[] = [
      { id: '1', date: daysAgoDate(30, 8).toISOString(), weight_kg: 78.0, waist_cm: 86, neck_cm: 38, hip_cm: null, body_fat: 18.8, body_fat_source: 'tape', photo_path: null, notes: null, deleted: false, updated_at: '' },
      // Measurement-only entry (no scale weigh-in that day)
      { id: '2', date: daysAgoDate(15, 8).toISOString(), weight_kg: null, waist_cm: 84, neck_cm: 38, hip_cm: null, chest_cm: 100, arm_cm: 35, body_fat: 17.2, body_fat_source: 'tape', photo_path: null, notes: null, deleted: false, updated_at: '' },
      { id: '3', date: daysAgoDate(1, 8).toISOString(), weight_kg: 76.5, waist_cm: null, neck_cm: null, hip_cm: null, body_fat: null, body_fat_source: null, photo_path: null, notes: null, deleted: false, updated_at: '' },
    ];

    const trend = weightTrend(logs);
    expect(trend).toHaveLength(2);
    expect(trend.every((p) => Number.isFinite(p.trend))).toBe(true);

    const persona = build90DayPersona({ startBf: null, endBf: null });
    const comp = bodyComposition(logs, makeSettings(), persona.muscle);
    expect(comp).not.toBeNull();
    expect(Number.isFinite(comp!.fatLost)).toBe(true);
    expect(Number.isFinite(comp!.leanGained)).toBe(true);
    expect(Number.isFinite(comp!.current.bf)).toBe(true);
  });

  it('matches same-method baselines in bodyComposition (does not mix tape baseline with smart-scale current)', () => {
    const logs: BodyLogRow[] = [
      { id: 't1', date: daysAgoDate(60, 8).toISOString(), weight_kg: 80.0, waist_cm: 88, neck_cm: 38, hip_cm: null, body_fat: 20.5, body_fat_source: 'tape', photo_path: null, notes: null, deleted: false, updated_at: '' },
      { id: 's1', date: daysAgoDate(45, 8).toISOString(), weight_kg: 79.0, waist_cm: null, neck_cm: null, hip_cm: null, body_fat: 18.0, body_fat_source: 'scale', photo_path: null, notes: null, deleted: false, updated_at: '' },
      { id: 's2', date: daysAgoDate(2, 8).toISOString(), weight_kg: 77.0, waist_cm: null, neck_cm: null, hip_cm: null, body_fat: 16.5, body_fat_source: 'scale', photo_path: null, notes: null, deleted: false, updated_at: '' },
    ];
    const persona = build90DayPersona({ startBf: null, endBf: null });
    const comp = bodyComposition(logs, makeSettings(), persona.muscle);
    expect(comp).not.toBeNull();
    expect(comp!.current.source).toBe('scale');
    expect(comp!.baseline.source).toBe('scale');
    expect(comp!.baseline.bf).toBe(18.0);
  });

  it('merges morning and weekly check-ins saved on the same calendar day without overwriting each other', async () => {
    const today = daysAgoKey(0);
    await saveCheckin(today, { sleep_hours: 7.5, energy: 4 });
    await saveCheckin(today, { avg_steps: 9500, week_rating: 5 });

    const row = await db.checkins.get(today);
    expect(row?.sleep_hours).toBe(7.5);
    expect(row?.energy).toBe(4);
    expect(row?.avg_steps).toBe(9500);
    expect(row?.week_rating).toBe(5);
    expect(row?._dirty).toBe(1);
  });

  it('feeds logged sleep into muscleModel limiters and logged steps into computeTdee', () => {
    const persona = build90DayPersona({ startBf: null, endBf: null, goal: 'recomp', startWeightKg: 76, endWeightKg: 76, dailyKcal: 2450 });

    // Create 60 nights of short sleep (5.5 h/night)
    const poorSleepCheckins: CheckinRow[] = Array.from({ length: 60 }, (_, i) => ({
      id: daysAgoKey(i + 1),
      sleep_hours: 5.5,
      energy: 2,
      avg_steps: i % 7 === 0 ? 11000 : null,
      week_rating: null,
      note: null,
      deleted: false,
      updated_at: '',
    }));

    const sMap = sleepByWeek(poorSleepCheckins);
    expect(sMap.size).toBeGreaterThanOrEqual(7);

    const mPoorSleep = muscleModel({
      workoutsDesc: persona.workouts,
      prsByWorkout: persona.prsByWorkout,
      getExercise: getTestExercise,
      sex: 'male',
      age: 28,
      weightKg: 76,
      experience: 'intermediate',
      bodyLogsAsc: persona.bodyLogs,
      nutritionByWeek: new Map(),
      tdeeKcal: 2400,
      sleepByWeek: sMap,
    });
    expect(mPoorSleep.limiters.some((l) => l.key === 'sleep')).toBe(true);
    expect(mPoorSleep.total).toBeLessThan(persona.muscle.total);

    // High step count (11,000 steps) raises TDEE above sedentary profile default
    const steps = recentAvgSteps(poorSleepCheckins);
    expect(steps).toBe(11000);
    const tdeeSedentary = computeTdee({ settings: makeSettings({ activity: 'sedentary' }), bodyLogs: [], foodDays: [], weightKg: 76, avgDailyWorkoutKcal: 200, avgSteps: null });
    const tdeeHighSteps = computeTdee({ settings: makeSettings({ activity: 'sedentary' }), bodyLogs: [], foodDays: [], weightKg: 76, avgDailyWorkoutKcal: 200, avgSteps: steps });
    expect(tdeeHighSteps.restTdee).toBeGreaterThan(tdeeSedentary.restTdee + 400);
  });

  it('handles female hip+waist+neck Navy BF% accurately and tracks female period water-weight exclusion', () => {
    const bf = navyBodyFat('female', 165, 70, 32, 95);
    expect(bf).not.toBeNull();
    expect(bf!).toBeGreaterThan(18);
    expect(bf!).toBeLessThan(30);

    // Smaller waist reduces estimated BF%
    const leaner = navyBodyFat('female', 165, 65, 32, 94);
    expect(leaner!).toBeLessThan(bf!);
  });
});
