import './setup';
import { beforeEach, describe, expect, it } from 'vitest';
import type { RoutineRow, WorkoutRow } from '../../types';
import { db, getActive, saveRow } from '../db';
import { clearLocal } from '../sync';
import {
  discardWorkout,
  editWorkout,
  exportData,
  finishWorkout,
  importData,
  prefillNextSet,
  saveAsRoutine,
  startWorkout,
  WELCOME_BACK_DAYS,
} from '../workout';
import { daysAgoDate, getTestExercise } from './fixtures';

describe('workout lifecycle integration (real Dexie in-memory)', () => {
  beforeEach(async () => {
    await clearLocal();
  });

  it('runs startWorkout -> log sets -> finishWorkout -> PR detection -> Dexie persistence', async () => {
    const routine: RoutineRow = {
      id: 'r-push',
      name: 'Push Day',
      exercises: [
        { exerciseId: 'bench-press', sets: 3 },
        { exerciseId: 'incline-db-press', sets: 2 },
      ],
      deleted: false,
      updated_at: new Date().toISOString(),
    };

    const prevHistory: WorkoutRow[] = [
      {
        id: 'old-1',
        name: 'Push Day',
        routine_id: 'r-push',
        started_at: daysAgoDate(3, 18).toISOString(),
        finished_at: daysAgoDate(3, 19).toISOString(),
        exercises: [
          {
            exerciseId: 'bench-press',
            sets: [{ weight: 70, reps: 6, duration: null, warmup: false, done: true }],
          },
        ],
        notes: null,
        deleted: false,
        updated_at: daysAgoDate(3, 19).toISOString(),
      },
    ];

    // Start from routine -> starts with 1 prefilled set per exercise
    const active = await startWorkout({ routine, history: prevHistory });
    expect(active.exercises).toHaveLength(2);
    expect(active.exercises[0].sets).toHaveLength(1);
    expect(active.exercises[0].sets[0].weight).toBe(70);
    expect(active.exercises[0].sets[0].reps).toBe(6);
    expect(active.exercises[0].sets[0].done).toBe(false);
    expect(await getActive()).not.toBeNull();

    // User ticks a heavier set (PR!) + leaves an unticked set behind
    active.exercises[0].sets = [
      { weight: 75, reps: 6, duration: null, warmup: false, done: true },
      { weight: 75, reps: 6, duration: null, warmup: false, done: false }, // unticked -> should be stripped
    ];
    active.exercises[1].sets = [{ weight: 25, reps: 8, duration: null, warmup: false, done: false }]; // all unticked -> exercise dropped

    const res = await finishWorkout(active, prevHistory, (id) => getTestExercise(id).type);
    expect(res).not.toBeNull();
    expect(res!.workout.exercises).toHaveLength(1);
    expect(res!.workout.exercises[0].sets).toHaveLength(1);
    expect(res!.prs.length).toBeGreaterThan(0);

    // Persisted in Dexie as dirty for next sync, and active_workout cleared
    const saved = await db.workouts.get(res!.workout.id);
    expect(saved?._dirty).toBe(1);
    expect(await getActive()).toBeNull();
  });

  it('returns null without corrupting DB if user finishes a workout with zero ticked sets', async () => {
    const active = await startWorkout({ history: [] });
    active.exercises = [{ exerciseId: 'bench-press', sets: [{ weight: 60, reps: 8, duration: null, warmup: false, done: false }] }];
    const res = await finishWorkout(active, [], (id) => getTestExercise(id).type);
    expect(res).toBeNull();
    expect(await db.workouts.count()).toBe(0);
    await discardWorkout();
    expect(await getActive()).toBeNull();
  });

  it('scales weight down after a >=10 day break, EXCEPT for assisted exercises (where less weight = harder)', async () => {
    const old: WorkoutRow[] = [
      {
        id: 'old-break',
        name: 'Pull',
        routine_id: null,
        started_at: daysAgoDate(WELCOME_BACK_DAYS + 4, 18).toISOString(),
        finished_at: daysAgoDate(WELCOME_BACK_DAYS + 4, 19).toISOString(),
        exercises: [
          { exerciseId: 'bench-press', sets: [{ weight: 80, reps: 6, duration: null, warmup: false, done: true }] },
          { exerciseId: 'assisted-pullup', sets: [{ weight: 25, reps: 8, duration: null, warmup: false, done: true }] },
        ],
        notes: null,
        deleted: false,
        updated_at: '',
      },
    ];

    const benchPrefill = prefillNextSet('bench-press', [], old, 'weight');
    expect(benchPrefill.weight).toBeLessThan(80);

    const assistedPrefill = prefillNextSet('assisted-pullup', [], old, 'assisted');
    expect(assistedPrefill.weight).toBe(25);

    // Also verify startWorkout itself never makes assisted exercises harder after a long break
    const started = await startWorkout({
      repeat: old[0],
      history: old,
      typeOf: (id) => (id === 'assisted-pullup' ? 'assisted' : 'weight'),
    });
    expect(started.exercises[0].sets[0].weight).toBeLessThan(80);
    expect(started.exercises[1].sets[0].weight).toBe(25);
    await discardWorkout();
  });

  it('preserves original started_at & finished_at when editing a historical workout', async () => {
    const origStart = '2026-10-10T17:00:00.000Z';
    const origEnd = '2026-10-10T17:52:00.000Z';
    const saved = await saveRow<WorkoutRow>('workouts', {
      id: 'hist-1',
      name: 'Leg Day',
      routine_id: null,
      started_at: origStart,
      finished_at: origEnd,
      exercises: [{ exerciseId: 'back-squat', sets: [{ weight: 90, reps: 5, duration: null, warmup: false, done: true }] }],
      notes: null,
    });

    const ok = await editWorkout(saved);
    expect(ok).toBe(true);
    const active = await getActive();
    expect(active?.editing_finished_at).toBe(origEnd);

    // Add a set and finish edit
    active!.exercises[0].sets.push({ weight: 95, reps: 5, duration: null, warmup: false, done: true });
    const updated = await finishWorkout(active!, [saved], (id) => getTestExercise(id).type);
    expect(updated?.workout.started_at).toBe(origStart);
    expect(updated?.workout.finished_at).toBe(origEnd);
    expect(updated?.workout.exercises[0].sets).toHaveLength(2);
  });

  it('saves routine and round-trips full exportData -> clearLocal -> importData cleanly', async () => {
    await saveAsRoutine('Upper A', [{ exerciseId: 'bench-press', sets: [{}, {}, {}] }]);
    await saveRow<WorkoutRow>('workouts', {
      id: 'exp-1',
      name: 'Upper A',
      routine_id: null,
      started_at: daysAgoDate(1, 18).toISOString(),
      finished_at: daysAgoDate(1, 19).toISOString(),
      exercises: [{ exerciseId: 'bench-press', sets: [{ weight: 80, reps: 5, duration: null, warmup: false, done: true }] }],
      notes: 'Felt strong',
    });

    const backup = await exportData();
    await clearLocal();
    expect(await db.workouts.count()).toBe(0);
    expect(await db.routines.count()).toBe(0);

    await importData(backup);
    expect(await db.workouts.count()).toBe(1);
    expect(await db.routines.count()).toBe(1);
    const restored = await db.workouts.get('exp-1');
    expect(restored?.notes).toBe('Felt strong');
    expect(restored?._dirty).toBe(1);
  });
});
