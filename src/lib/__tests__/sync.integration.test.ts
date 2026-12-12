import './setup';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BodyLogRow, FoodDayRow, SettingsRow, WorkoutRow } from '../../types';
import { db, saveRow, SYNC_TABLES } from '../db';
import { clearLocal, ensureLocalOwner } from '../sync';

describe('account-switch isolation & local storage wipe (zero cross-user leakage)', () => {
  beforeEach(async () => {
    await clearLocal();
    localStorage.clear();
    sessionStorage.clear();
  });

  async function seedUserALocalData(userId: string) {
    await db.kv.put({ key: 'owner_user_id', value: userId });
    await db.kv.put({ key: `cursor:${userId}:workouts`, value: '2026-12-01T00:00:00Z' });
    await saveRow<WorkoutRow>('workouts', {
      id: 'userA-w1', name: 'User A Push', routine_id: null,
      started_at: '2026-12-01T10:00:00Z', finished_at: '2026-12-01T11:00:00Z',
      exercises: [], notes: null,
    });
    await saveRow<BodyLogRow>('body_logs', {
      id: 'userA-b1', date: '2026-12-01T08:00:00Z', weight_kg: 82,
      waist_cm: null, neck_cm: null, hip_cm: null, body_fat: null, body_fat_source: null,
      photo_path: null, notes: null,
    });
    await saveRow<FoodDayRow>('food_days', { id: '2026-12-01', entries: [], water_ml: 2000 });
    await saveRow<SettingsRow>('settings', { id: 'settings', unit: 'kg', weekly_goal: 5, rest_seconds: 90 });
    await db.photos.put({ id: 'p1', blob: new Blob(['fake']), uploaded: 0 });
    localStorage.setItem('onboard:hidden', '1');
    localStorage.setItem('nudge:morning', '0');
    localStorage.setItem('checkin:weeklyDay', '3');
    localStorage.setItem('jump:dismissed:userA-b1', '1');
    localStorage.setItem('rest-timer:end', '999999999');
    sessionStorage.setItem('korsen:ref_name', 'Alex');
  }

  it('completely wipes ALL tables, kv, photos, app localStorage & sessionStorage when a different user signs in', async () => {
    await seedUserALocalData('user-A');
    expect(await db.workouts.count()).toBe(1);
    expect(await db.body_logs.count()).toBe(1);

    await ensureLocalOwner('user-B');

    for (const table of SYNC_TABLES) {
      expect(await db.table(table).count()).toBe(0);
    }
    expect(await db.photos.count()).toBe(0);
    expect((await db.kv.get('owner_user_id'))?.value).toBe('user-B');
    expect(await db.kv.get('cursor:user-A:workouts')).toBeUndefined();
    expect(localStorage.getItem('onboard:hidden')).toBeNull();
    expect(localStorage.getItem('nudge:morning')).toBeNull();
    expect(localStorage.getItem('checkin:weeklyDay')).toBeNull();
    expect(localStorage.getItem('jump:dismissed:userA-b1')).toBeNull();
    expect(localStorage.getItem('rest-timer:end')).toBeNull();
    expect(sessionStorage.getItem('korsen:ref_name')).toBeNull();
  });

  it('preserves all local data when the SAME user opens the app again', async () => {
    await seedUserALocalData('user-A');
    await ensureLocalOwner('user-A');

    expect(await db.workouts.count()).toBe(1);
    expect(await db.body_logs.count()).toBe(1);
    expect(await db.food_days.count()).toBe(1);
    expect(localStorage.getItem('onboard:hidden')).toBe('1');
  });

  it('detects legacy browsers without owner_user_id via cursor:<otherUid>:* keys and wipes cleanly', async () => {
    await seedUserALocalData('user-A');
    await db.kv.delete('owner_user_id'); // simulate old app version before owner_user_id existed

    await ensureLocalOwner('user-B');

    expect(await db.workouts.count()).toBe(0);
    expect(await db.body_logs.count()).toBe(0);
    expect((await db.kv.get('owner_user_id'))?.value).toBe('user-B');
  });
});
