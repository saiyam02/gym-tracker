import { db, onLocalWrite, SYNC_TABLES } from './db';
import { supabase } from './supabase';

export const PHOTO_BUCKET = 'progress-photos';

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error' | 'disabled';

let state: SyncState = supabase ? 'idle' : 'disabled';
let lastSyncedAt: string | null = null;
// cached snapshot so useSyncExternalStore gets a stable reference between changes
let snapshot: { state: SyncState; lastSyncedAt: string | null } = { state, lastSyncedAt };
const listeners = new Set<() => void>();
const emit = () => {
  snapshot = { state, lastSyncedAt };
  listeners.forEach((fn) => fn());
};

export const getSyncState = () => snapshot;
export const subscribeSync = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

let running: Promise<void> | null = null;

/**
 * Incremental delta sync (minimises Supabase egress bandwidth):
 *   1) Pushes only locally modified rows (`_dirty = 1`) with `return=minimal`.
 *   2) Pulls only rows with `updated_at > lastCursor` per table (2 bytes `[]` when unchanged!).
 */
export function syncNow(): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (running) return running;
  running = doSync().finally(() => {
    running = null;
  });
  return running;
}

/**
 * Guarantees local IndexedDB belongs to `userId` before any UI renders or syncs.
 * Wipes local data if a different user (detected via `owner_user_id` OR legacy `cursor:<otherUid>:*` keys)
 * previously used this browser.
 */
export async function ensureLocalOwner(userId: string): Promise<void> {
  const owner = (await db.kv.get('owner_user_id'))?.value as string | undefined;
  let differentOwner = Boolean(owner && owner !== userId);
  if (!differentOwner && !owner) {
    // Legacy check: if this browser synced another user before `owner_user_id` existed
    const allKv = await db.kv.toArray();
    differentOwner = allKv.some((r) => r.key.startsWith('cursor:') && !r.key.startsWith(`cursor:${userId}:`));
  }
  if (differentOwner) {
    await clearLocal();
  }
  await db.kv.put({ key: 'owner_user_id', value: userId });
}

async function doSync() {
  const client = supabase!;
  if (!navigator.onLine) {
    state = 'offline';
    emit();
    return;
  }
  const { data } = await client.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return;

  await ensureLocalOwner(userId);

  state = 'syncing';
  emit();
  let hadError = false;
  try {
    for (const table of SYNC_TABLES) {
      try {
        const t = db.table(table);
        const cursorKey = `cursor:${userId}:${table}`;

        // 1. Push only dirty rows (no .select() -> minimal response payload)
        const dirty = await t.where('_dirty').equals(1).toArray();
        if (dirty.length) {
          const rows = dirty.map(({ _dirty, ...r }) => ({ ...r, user_id: userId }));
          const { error } = await client.from(table).upsert(rows, { onConflict: 'user_id,id' });
          if (error) throw error;
          await db.transaction('rw', t, async () => {
            for (const r of dirty) {
              const cur = await t.get(r.id);
              if (cur && cur.updated_at === r.updated_at) await t.update(r.id, { _dirty: 0 });
            }
          });
        }

        // 2. Incremental pull: only rows updated after our saved cursor
        const savedCursor = ((await db.kv.get(cursorKey))?.value as string | undefined) ?? null;
        let query = client.from(table).select('*');
        if (savedCursor) query = query.gt('updated_at', savedCursor);

        const { data: remote, error } = await query;
        if (error) throw error;

        if (remote && remote.length > 0) {
          let maxUpdated = savedCursor ?? '';
          await db.transaction('rw', t, async () => {
            for (const { user_id: _u, ...r } of remote) {
              if (r.updated_at > maxUpdated) maxUpdated = r.updated_at;
              const local = await t.get(r.id);
              if (!local || (!local._dirty && local.updated_at !== r.updated_at) || r.updated_at > local.updated_at) {
                await t.put({ ...r, _dirty: 0 });
              }
            }
          });
          if (maxUpdated) await db.kv.put({ key: cursorKey, value: maxUpdated });
        }
      } catch (tableErr) {
        console.warn(`Sync skipped ${table}:`, tableErr);
        hadError = true;
      }
    }

    // Upload progress photos taken while offline (each photo uploads once and stays cached locally)
    const pending = await db.photos.where('uploaded').equals(0).toArray();
    for (const ph of pending) {
      const { error } = await client.storage.from(PHOTO_BUCKET).upload(`${userId}/${ph.id}.jpg`, ph.blob, { contentType: 'image/jpeg', upsert: true });
      if (error) throw error;
      await db.photos.update(ph.id, { uploaded: 1 });
    }
    lastSyncedAt = new Date().toISOString();
    state = hadError ? 'error' : 'idle';
  } catch (e) {
    console.error('Sync failed', e);
    state = 'error';
  }
  emit();
}

let timer: ReturnType<typeof setTimeout> | null = null;
export function scheduleSync(delay = 3500) {
  if (!supabase) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

let started = false;
export function startSyncLoop() {
  if (!supabase || started) return;
  started = true;
  onLocalWrite(() => scheduleSync());
  window.addEventListener('online', () => void syncNow());
  window.addEventListener('offline', () => {
    state = 'offline';
    emit();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
  });
  // Poll gently every 5 min only while the app is visible in the foreground
  setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow();
  }, 300_000);
  void syncNow();
}

/** Wipe local data (used on sign-out or account switch so the next user starts clean). */
export async function clearLocal() {
  await Promise.all([...SYNC_TABLES.map((t) => db.table(t).clear()), db.kv.clear(), db.photos.clear()]);
  try {
    if (typeof localStorage !== 'undefined') {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && /^(onboard:|nudge:|checkin:|jump:|rest-timer|korsen:)/.test(k)) toRemove.push(k);
      }
      for (const k of toRemove) localStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.clear();
  } catch {
    /* ignore */
  }
}
