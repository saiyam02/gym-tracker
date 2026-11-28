import { useSyncExternalStore } from 'react';

/** Global rest timer that survives navigation and app reloads (persisted in localStorage). */
interface RestState {
  endAt: number | null;
  total: number;
}

const KEY = 'rest-timer';
let state: RestState = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '') as RestState;
  } catch {
    return { endAt: null, total: 0 };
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
    set({ endAt: Date.now() + seconds * 1000, total: seconds });
  },
  add(seconds: number) {
    if (!state.endAt) return;
    const endAt = Math.max(Date.now(), state.endAt + seconds * 1000);
    set({ endAt, total: Math.max(1, state.total + seconds) });
  },
  stop() {
    set({ endAt: null, total: 0 });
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
