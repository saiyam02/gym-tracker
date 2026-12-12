import './setup';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkoutRow } from '../../types';

// 100% local in-memory fake Supabase backend — ZERO network calls, ZERO free-tier usage!
const remoteTables = new Map<string, Record<string, unknown>[]>();
const upsertCalls: { table: string; rows: Record<string, unknown>[] }[] = [];
let mockSessionUserId: string | null = 'user-1';

vi.mock('../supabase', () => {
  const from = (table: string) => ({
    upsert: async (rows: Record<string, unknown>[]) => {
      upsertCalls.push({ table, rows });
      const list = remoteTables.get(table) ?? [];
      for (const r of rows) {
        const idx = list.findIndex((x) => x.id === r.id && x.user_id === r.user_id);
        if (idx >= 0) list[idx] = r;
        else list.push(r);
      }
      remoteTables.set(table, list);
      return { error: null };
    },
    select: () => {
      let gtCursor: string | null = null;
      const run = async () => {
        const list = (remoteTables.get(table) ?? []).filter(
          (r) => r.user_id === mockSessionUserId && (!gtCursor || String(r.updated_at) > gtCursor),
        );
        return { data: list, error: null };
      };
      return {
        gt: (_col: string, val: string) => {
          gtCursor = val;
          return run();
        },
        then: (resolve: (v: unknown) => void, reject: (e: unknown) => void) => run().then(resolve, reject),
      };
    },
  });

  return {
    cloudEnabled: true,
    supabase: {
      auth: {
        getSession: async () => ({
          data: { session: mockSessionUserId ? { user: { id: mockSessionUserId } } : null },
        }),
      },
      from,
      storage: { from: () => ({ upload: async () => ({ error: null }) }) },
    },
  };
});

import { db, saveRow } from '../db';
import { clearLocal, getSyncState, syncNow } from '../sync';

describe('incremental delta-sync integration (100% mocked Supabase, zero cloud calls)', () => {
  beforeEach(async () => {
    await clearLocal();
    remoteTables.clear();
    upsertCalls.length = 0;
    mockSessionUserId = 'user-1';
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
  });

  it('pushes only dirty rows, flips _dirty to 0, pulls newer remote rows & advances cursor', async () => {
    // Local dirty workout
    const localW = await saveRow<WorkoutRow>('workouts', {
      id: 'local-1', name: 'Local Push', routine_id: null,
      started_at: '2026-12-10T18:00:00Z', finished_at: '2026-12-10T18:50:00Z',
      exercises: [], notes: null,
    });
    expect(localW._dirty).toBe(1);

    // Remote workout created on another device
    remoteTables.set('workouts', [
      {
        user_id: 'user-1', id: 'remote-1', name: 'Phone Leg Day', routine_id: null,
        started_at: '2026-12-11T18:00:00Z', finished_at: '2026-12-11T18:55:00Z',
        exercises: [], notes: null, deleted: false, updated_at: '2026-12-11T18:55:00Z',
      },
    ]);

    await syncNow();

    expect(getSyncState().state).toBe('idle');
    // Local row pushed & marked clean
    expect(upsertCalls.some((c) => c.table === 'workouts' && c.rows[0].id === 'local-1')).toBe(true);
    expect((await db.workouts.get('local-1'))?._dirty).toBe(0);
    // Remote row pulled cleanly
    const pulled = await db.workouts.get('remote-1');
    expect(pulled?.name).toBe('Phone Leg Day');
    expect(pulled?._dirty).toBe(0);
    // Cursor saved so next sync sends minimal incremental query
    const cursor = await db.kv.get('cursor:user-1:workouts');
    expect(cursor?.value).toBeTruthy();

    // Second sync should push ZERO rows (nothing dirty!)
    upsertCalls.length = 0;
    await syncNow();
    expect(upsertCalls).toHaveLength(0);
  });

  it('switches cleanly to offline state without hitting Supabase when navigator.onLine is false', async () => {
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    await saveRow<WorkoutRow>('workouts', {
      id: 'offline-1', name: 'Offline Gym', routine_id: null,
      started_at: '2026-12-12T10:00:00Z', finished_at: '2026-12-12T10:45:00Z',
      exercises: [], notes: null,
    });

    await syncNow();

    expect(getSyncState().state).toBe('offline');
    expect(upsertCalls).toHaveLength(0);
    expect((await db.workouts.get('offline-1'))?._dirty).toBe(1);
  });
});
