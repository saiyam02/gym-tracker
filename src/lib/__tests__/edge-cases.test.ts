import './setup';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BodyLogRow, ExerciseType, WorkoutRow, WorkoutSet } from '../../types';
import { computeBadges } from '../badges';
import { bodyComposition, muscleModel } from '../body';
import { dueCheckins } from '../checkins';
import { getDemoShareRecord } from '../demoShare';
import { fieldsForType, TYPE_LABEL } from '../exerciseFields';
import { restTimer } from '../restTimer';
import { buildShareSnapshot } from '../share';
import { computePRsByWorkout, fmtPR, overloadHint, weeklyStreak, weekStart } from '../stats';
import { assembleStats, build90DayPersona, daysAgoDate, getTestExercise, makeSettings } from './fixtures';

describe('exhaustive edge cases, all 14 exercise types, 365-day DST & badges', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('handles every ExerciseType (all 14) in fieldsForType for both kg and lb round-trips without NaN', () => {
    const allTypes = Object.keys(TYPE_LABEL) as ExerciseType[];
    expect(allTypes).toHaveLength(14);

    const sampleSet: WorkoutSet = {
      weight: 60, reps: 10, duration: 900, distance: 2000,
      speed: 10, incline: 2.5, resistance: 8, height: 60,
      warmup: false, done: true,
    };

    for (const t of allTypes) {
      const specs = fieldsForType(t);
      expect(specs.length).toBeGreaterThan(0);
      for (const unit of ['kg', 'lb'] as const) {
        for (const f of specs) {
          expect(f.label(unit).length).toBeGreaterThan(0);
          const disp = f.toDisplay(sampleSet, unit);
          expect(disp).not.toBeNull();
          expect(Number.isFinite(disp!)).toBe(true);
          const back = f.fromDisplay(disp, unit);
          expect(Object.keys(back)).toContain(f.key);
          const backVal = back[f.key] as number;
          expect(Number.isFinite(backVal)).toBe(true);
          // Null input returns null cleanly
          expect(f.fromDisplay(null, unit)[f.key]).toBeNull();
        }
      }
    }
  });

  it('handles a full 365-day user crossing BOTH Spring & Autumn DST transitions + New Year boundary', () => {
    const now = new Date();
    const mon = weekStart(now);
    const workoutsAsc: WorkoutRow[] = [];
    let id = 0;

    // 52 consecutive weeks, 3x/wk = 156 workouts spanning full year + both DST transitions + year change
    for (let w = 0; w < 52; w++) {
      const wk = new Date(mon);
      wk.setDate(wk.getDate() - (51 - w) * 7);
      for (const off of [0, 2, 4]) {
        const d = new Date(wk);
        d.setDate(d.getDate() + off);
        if (d > now) continue;
        id++;
        d.setHours(18, 0, 0, 0);
        const weight = Math.round((60 + (w / 51) * 35) / 2.5) * 2.5;
        workoutsAsc.push({
          id: `yr-${id}`,
          name: 'Full Body',
          routine_id: null,
          started_at: d.toISOString(),
          finished_at: new Date(d.getTime() + 50 * 60000).toISOString(),
          exercises: [
            { exerciseId: 'bench-press', sets: [{ weight, reps: 6, duration: null, warmup: false, done: true }, { weight, reps: 6, duration: null, warmup: false, done: true }, { weight, reps: 6, duration: null, warmup: false, done: true }] },
            { exerciseId: 'back-squat', sets: [{ weight: weight + 20, reps: 5, duration: null, warmup: false, done: true }, { weight: weight + 20, reps: 5, duration: null, warmup: false, done: true }] },
            { exerciseId: 'barbell-row', sets: [{ weight, reps: 8, duration: null, warmup: false, done: true }, { weight, reps: 8, duration: null, warmup: false, done: true }] },
          ],
          notes: null,
          deleted: false,
          updated_at: d.toISOString(),
        });
      }
    }
    const workouts = [...workoutsAsc].reverse();
    const prs = computePRsByWorkout(workouts, (eid) => getTestExercise(eid).type);
    const streak = weeklyStreak(workouts, 3);
    expect(streak.best).toBeGreaterThanOrEqual(50);

    const muscle = muscleModel({
      workoutsDesc: workouts,
      prsByWorkout: prs,
      getExercise: getTestExercise,
      sex: 'male',
      age: 27,
      weightKg: 76,
      experience: 'beginner',
      bodyLogsAsc: [],
      nutritionByWeek: new Map(),
      tdeeKcal: 2400,
    });
    // Every single one of the 52 weeks must have earned > 0 gain (no DST dropout!)
    const active = muscle.byWeek.filter((w) => w.days.length > 0);
    expect(active.length).toBeGreaterThanOrEqual(51);
    expect(active.every((w) => w.gain > 0)).toBe(true);
    const sum = muscle.byWeek.reduce((a, w) => a + w.gain, 0);
    expect(Math.abs(sum - muscle.total)).toBeLessThan(0.01);
    expect(muscle.total).toBeGreaterThan(2.5);
    expect(muscle.total).toBeLessThan(12);

    // Badges should unlock Centurion (100+ workouts) & Unstoppable (12+ week streak)
    const badges = computeBadges(workouts, prs, streak.best);
    expect(badges.find((b) => b.id === 'w100')?.earned).toBe(true);
    expect(badges.find((b) => b.id === 's12')?.earned).toBe(true);
  });

  it('does not spam monthly/weekly check-ins on Day 0 for a brand-new user', () => {
    const now = new Date();
    now.setHours(15, 0, 0, 0); // afternoon
    const due = dueCheckins({
      now,
      checkins: [],
      bodyLogs: [],
      workouts: [],
      settings: makeSettings({ onboarded_at: now.toISOString() }),
    });
    expect(due).toEqual([]);
  });

  it('triggers monthly check-in 14 days after onboarding if no progress measurements logged yet', () => {
    const now = new Date();
    now.setHours(15, 0, 0, 0);
    const due = dueCheckins({
      now,
      checkins: [],
      bodyLogs: [],
      workouts: [],
      settings: makeSettings({ onboarded_at: daysAgoDate(16, 12).toISOString() }),
    });
    expect(due).toContain('monthly');
  });

  it('bodyComposition works cleanly across BMI-only, tape-only, and DEXA body logs without NaN', () => {
    const muscle = build90DayPersona({ startBf: null, endBf: null }).muscle;
    const settings = makeSettings();

    // BMI-only (only weight_kg, no BF% ever entered)
    const bmiLogs: BodyLogRow[] = [
      { id: '1', date: daysAgoDate(40, 8).toISOString(), weight_kg: 80, waist_cm: null, neck_cm: null, hip_cm: null, body_fat: null, body_fat_source: null, photo_path: null, notes: null, deleted: false, updated_at: '' },
      { id: '2', date: daysAgoDate(1, 8).toISOString(), weight_kg: 78, waist_cm: null, neck_cm: null, hip_cm: null, body_fat: null, body_fat_source: null, photo_path: null, notes: null, deleted: false, updated_at: '' },
    ];
    const cBmi = bodyComposition(bmiLogs, settings, muscle);
    expect(cBmi).not.toBeNull();
    expect(Number.isFinite(cBmi!.fatLost)).toBe(true);
    expect(Number.isFinite(cBmi!.leanGained)).toBe(true);

    // DEXA pair
    const dexaLogs: BodyLogRow[] = [
      { ...bmiLogs[0], body_fat: 20, body_fat_source: 'dexa' },
      { ...bmiLogs[1], body_fat: 17.5, body_fat_source: 'dexa' },
    ];
    const cDexa = bodyComposition(dexaLogs, settings, muscle);
    expect(cDexa?.current.source).toBe('dexa');
    expect(cDexa!.fatLost).toBeGreaterThan(1.5);
  });

  it('converts Share Progress PRs and units cleanly when user prefers lb', () => {
    const base = build90DayPersona();
    const lbStats = assembleStats({
      settings: { ...base.settings, unit: 'lb' },
      workouts: base.workouts,
      rawBodyLogs: base.rawBodyLogs,
      foodDays: base.foodDays,
      checkins: base.checkins,
      lifeEvents: base.lifeEvents,
    });
    const snap = buildShareSnapshot(lbStats, '90d', {
      displayName: 'Sam',
      showWorkouts: true,
      showStrength: true,
      showNutrition: true,
      showCalories: true,
      showBodyDelta: true,
      showBadges: true,
    });
    expect(snap.unit).toBe('lb');
    expect(snap.strength?.topPRs.every((p) => p.value.includes('lb'))).toBe(true);
    expect(snap.nutrition?.avgKcal).toBeGreaterThan(1500);
  });

  it('formats PRs & overloadHint cleanly without crashing across exercise types', () => {
    expect(fmtPR('weight', 80, 'kg', 'weight')).toContain('80');
    expect(fmtPR('duration', 90, 'kg', 'time')).toBe('1m 30s');
    expect(fmtPR('reps', 12, 'kg', 'stairs')).toBe('12 floors');
    expect(fmtPR('reps', 100, 'kg', 'jump_rope')).toBe('100 jumps');
    expect(fmtPR('distance', 2000, 'kg', 'rowing')).toBe('2000 m');
    expect(overloadHint(null, 'kg', 'weight')).toBeNull();
  });

  it('produces a valid, privacy-safe 90-day demo share record with realistic numbers', () => {
    const rec = getDemoShareRecord();
    expect(rec.slug).toBe('demo');
    expect(rec.active).toBe(true);
    expect(rec.snapshot.workouts?.count).toBeGreaterThan(30);
    expect(rec.snapshot.body?.deltaCurve[0]).toBe(0);
    expect(rec.snapshot.body?.weightDeltaKg).toBeLessThan(0);
    expect(rec.snapshot.body?.muscleGainKg).toBeGreaterThan(0.3);
    expect(JSON.stringify(rec)).not.toContain('NaN');
  });

  it('starts, extends, rotates tips, and stops restTimer cleanly in localStorage', () => {
    restTimer.start(90);
    const saved1 = JSON.parse(localStorage.getItem('rest-timer')!);
    expect(saved1.total).toBe(90);
    expect(saved1.endAt).toBeGreaterThan(Date.now());

    restTimer.add(30);
    const saved2 = JSON.parse(localStorage.getItem('rest-timer')!);
    expect(saved2.total).toBe(120);

    restTimer.start(60);
    const saved3 = JSON.parse(localStorage.getItem('rest-timer')!);
    expect(saved3.tipIndex).toBe((saved2.tipIndex + 1) % 1000);

    restTimer.stop();
    const saved4 = JSON.parse(localStorage.getItem('rest-timer')!);
    expect(saved4.endAt).toBeNull();
  });
});
