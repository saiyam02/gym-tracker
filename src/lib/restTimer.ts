import { useSyncExternalStore } from 'react';

/** Global rest timer that survives navigation and app reloads (persisted in localStorage). */
interface RestState {
  endAt: number | null;
  total: number;
  tipIndex: number;
}

const KEY = 'rest-timer';
let state: RestState = (() => {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<RestState>;
    return { endAt: parsed.endAt ?? null, total: parsed.total ?? 0, tipIndex: parsed.tipIndex ?? 0 };
  } catch {
    return { endAt: null, total: 0, tipIndex: 0 };
  }
})();
const listeners = new Set<() => void>();
const set = (s: RestState) => {
  state = s;
  localStorage.setItem(KEY, JSON.stringify(s));
  listeners.forEach((fn) => fn());
};

export const restTimer = {
  start(seconds: number) {
    set({ endAt: Date.now() + seconds * 1000, total: seconds, tipIndex: (state.tipIndex + 1) % 1000 });
  },
  add(seconds: number) {
    if (!state.endAt) return;
    const endAt = Math.max(Date.now(), state.endAt + seconds * 1000);
    set({ endAt, total: Math.max(1, state.total + seconds), tipIndex: state.tipIndex });
  },
  stop() {
    set({ endAt: null, total: 0, tipIndex: state.tipIndex });
  },
};

export function useRestTimer() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
}
