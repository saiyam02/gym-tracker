import { useLiveQuery } from 'dexie-react-hooks';
import type { BodyLogRow, CheckinRow, LifeEventRow, LifeEventType, SettingsRow, WorkoutRow } from '../types';
import { db, saveRow } from './db';
import { dayKey, weekStart } from './stats';

const DAY = 864e5;

// ---------------- hooks & writes ----------------

export function useCheckins() {
  return useLiveQuery(async () => (await db.checkins.toArray()).filter((c) => !c.deleted), []);
}

export function useLifeEvents() {
  return useLiveQuery(async () => (await db.life_events.orderBy('date').toArray()).filter((e) => !e.deleted), []);
}

/** Merge a patch into the check-in row for `dayId` ('YYYY-MM-DD'), keeping fields from other check-ins that day. */
export async function saveCheckin(dayId: string, patch: Partial<Omit<CheckinRow, 'id' | 'updated_at' | 'deleted' | '_dirty'>>) {
  const existing = await db.checkins.get(dayId);
  const base = { sleep_hours: null, energy: null, avg_steps: null, week_rating: null, note: null };
  await saveRow<CheckinRow>('checkins', { ...base, ...(existing && !existing.deleted ? existing : {}), ...patch, id: dayId });
}

// ---------------- life events ----------------

export const LIFE_EVENTS: Record<LifeEventType, { emoji: string; label: string; desc: string; multiDay?: boolean; femaleOnly?: boolean }> = {
  creatine_start: { emoji: '💊', label: 'Started creatine', desc: 'Adds ~1 kg of water to muscles over ~3 weeks — we adjust for it' },
  creatine_stop: { emoji: '⏹️', label: 'Stopped creatine', desc: 'That water weight leaves over ~3 weeks' },
  ill: { emoji: '🤒', label: 'Ill', desc: 'Pauses streak pressure; weigh-ins excluded', multiDay: true },
  travel: { emoji: '✈️', label: 'Travelling', desc: 'Pauses streak pressure; weigh-ins excluded', multiDay: true },
  injury: { emoji: '🩹', label: 'Injured', desc: 'Pauses streak pressure while you recover', multiDay: true },
  period: { emoji: '🩸', label: 'Period started', desc: 'Water retention around this time is excluded', femaleOnly: true },
  salty_meal: { emoji: '🍕', label: 'Salty / high-carb meal', desc: 'Next 2 days of water weight excluded' },
  other: { emoji: '📝', label: 'Something else', desc: 'Just a note for context' },
};

const addDays = (dk: string, n: number) => {
  const d = new Date(dk + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return dayKey(d);
};

/** Days an event covers. Multi-day events without an end date are "ongoing" up to today (capped at 14 days). */
export function eventDays(e: LifeEventRow, today = dayKey(new Date())): string[] {
  let end = e.end_date ?? e.date;
  if (!e.end_date && LIFE_EVENTS[e.type]?.multiDay) {
    const cap = addDays(e.date, 13);
    end = today < cap ? today : cap;
  }
  const out: string[] = [];
  for (let d = e.date; d <= end && out.length < 60; d = addDays(d, 1)) out.push(d);
  return out;
}

export const isOngoing = (e: LifeEventRow) => !e.end_date && !!LIFE_EVENTS[e.type]?.multiDay && eventDays(e).at(-1) === dayKey(new Date());

/** Days where training targets are paused (ill / travelling / injured). */
export function pausedDays(events: LifeEventRow[]): Set<string> {
  const s = new Set<string>();
  for (const e of events) if (e.type === 'ill' || e.type === 'travel' || e.type === 'injury') eventDays(e).forEach((d) => s.add(d));
  return s;
}

/** Week-start timestamps where 3+ days were paused (plus the current week if today is paused). */
export function pausedWeeks(paused: Set<string>): Set<number> {
  const counts = new Map<number, number>();
  for (const d of paused) {
    const k = weekStart(d + 'T12:00:00').getTime();
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const out = new Set([...counts].filter(([, n]) => n >= 3).map(([k]) => k));
  if (paused.has(dayKey(new Date()))) out.add(weekStart(new Date()).getTime());
  return out;
}

const CREATINE_WATER_KG = 1.0;
const CREATINE_RAMP_DAYS = 21;

/**
 * Removes known water-weight noise before the maths:
 *   • weigh-ins on ill / travel / salty-meal / period days are ignored
 *   • creatine water (~1 kg, ramping over 3 weeks) is subtracted while on it
 * Measurements and body-fat readings are kept; only `weight_kg` changes.
 */
export function cleanBodyLogs(logs: BodyLogRow[], events: LifeEventRow[]) {
  const excluded = new Set<string>();
  for (const e of events) {
    if (e.type === 'ill' || e.type === 'travel') {
      const days = eventDays(e);
      days.forEach((d) => excluded.add(d));
      const last = days.at(-1)!;
      [1, 2].forEach((n) => excluded.add(addDays(last, n)));
    } else if (e.type === 'salty_meal') {
      [0, 1, 2].forEach((n) => excluded.add(addDays(e.date, n)));
    } else if (e.type === 'period') {
      [-2, -1, 0, 1, 2, 3, 4].forEach((n) => excluded.add(addDays(e.date, n)));
    }
  }

  // creatine on/off periods
  const creatine = events
    .filter((e) => e.type === 'creatine_start' || e.type === 'creatine_stop')
    .sort((a, b) => a.date.localeCompare(b.date));
  const offsetAt = (t: number) => {
    let offset = 0;
    let lastT: number | null = null;
    let on = false;
    for (const e of creatine) {
      const et = new Date(e.date + 'T00:00:00').getTime();
      if (et > t) break;
      if (lastT != null) offset = step(offset, on, (et - lastT) / DAY);
      on = e.type === 'creatine_start';
      lastT = et;
    }
    if (lastT != null) offset = step(offset, on, (t - lastT) / DAY);
    return offset;
  };
  function step(offset: number, on: boolean, days: number) {
    const delta = (days / CREATINE_RAMP_DAYS) * CREATINE_WATER_KG;
    return on ? Math.min(CREATINE_WATER_KG, offset + delta) : Math.max(0, offset - delta);
  }

  let excludedCount = 0;
  let creatineAdjusted = false;
  const cleaned = logs.map((l) => {
    if (l.weight_kg == null) return l;
    if (excluded.has(dayKey(l.date))) {
      excludedCount++;
      return { ...l, weight_kg: null };
    }
    const off = creatine.length ? offsetAt(new Date(l.date).getTime()) : 0;
    if (off > 0.05) creatineAdjusted = true;
    return off > 0 ? { ...l, weight_kg: l.weight_kg - off } : l;
  });
  return { logs: cleaned, excludedCount, creatineAdjusted };
}

// ---------------- automatic "big weight jump" prompt ----------------

export const JUMP_KG = 1.5;

/** A fresh weigh-in that's ≥1.5 kg above the lowest weigh-in in the 3 days before it, with no event explaining it. */
export function detectWeightJump(logsAsc: BodyLogRow[], events: LifeEventRow[]) {
  const weighed = logsAsc.filter((l) => l.weight_kg != null);
  const latest = weighed.at(-1);
  if (!latest) return null;
  const t = new Date(latest.date).getTime();
  if (Date.now() - t > 2 * DAY) return null;
  const prev = weighed.filter((l) => {
    const lt = new Date(l.date).getTime();
    return lt < t && lt >= t - 3 * DAY;
  });
  if (!prev.length) return null;
  const min = Math.min(...prev.map((l) => l.weight_kg!));
  const jump = latest.weight_kg! - min;
  if (jump < JUMP_KG) return null;
  const from = dayKey(new Date(t - 4 * DAY));
  const to = dayKey(latest.date);
  if (events.some((e) => e.date >= from && e.date <= to)) return null;
  if (typeof localStorage !== 'undefined' && localStorage.getItem(`jump:dismissed:${latest.id}`)) return null;
  return { log: latest, jump };
}

// ---------------- what check-ins are due today ----------------

export type CheckinKind = 'morning' | 'weekly' | 'monthly';

export const NUDGE_KEYS: Record<CheckinKind, string> = { morning: 'nudge:morning', weekly: 'nudge:weekly', monthly: 'nudge:monthly' };
export const nudgeEnabled = (k: CheckinKind) => localStorage.getItem(NUDGE_KEYS[k]) !== '0';
export const weeklyDay = () => Number(localStorage.getItem('checkin:weeklyDay') ?? 0); // 0 = Sunday
const snoozeKey = (k: CheckinKind) => `nudge:snooze:${k}`;
export const snoozeToday = (k: CheckinKind) => localStorage.setItem(snoozeKey(k), dayKey(new Date()));
const snoozed = (k: CheckinKind) => localStorage.getItem(snoozeKey(k)) === dayKey(new Date());

export const lastProgressLog = (logs: BodyLogRow[]) =>
  [...logs].reverse().find((l) => l.photo_path || l.arm_cm || l.chest_cm || l.thigh_cm || l.calf_cm) ?? null;

export function dueCheckins(opts: {
  now?: Date;
  checkins: CheckinRow[];
  bodyLogs: BodyLogRow[];
  workouts: WorkoutRow[];
  settings: SettingsRow;
}): CheckinKind[] {
  const { checkins, bodyLogs, workouts, settings } = opts;
  const now = opts.now ?? new Date();
  const today = dayKey(now);
  const due: CheckinKind[] = [];

  // morning: before noon, nothing logged yet today
  const todayCheckin = checkins.find((c) => c.id === today);
  const weighedToday = bodyLogs.some((l) => l.weight_kg != null && dayKey(l.date) === today);
  if (nudgeEnabled('morning') && !snoozed('morning') && now.getHours() < 12 && !weighedToday && !(todayCheckin?.sleep_hours || todayCheckin?.energy)) {
    due.push('morning');
  }

  // weekly: on the chosen day or the day after, if not done in the last 4 days
  const wd = weeklyDay();
  const isDay = now.getDay() === wd || now.getDay() === (wd + 1) % 7;
  const cutoff = dayKey(new Date(now.getTime() - 4 * DAY));
  const lastLocal = localStorage.getItem('checkin:lastWeekly');
  const doneRecently = (lastLocal != null && lastLocal >= cutoff) || checkins.some((c) => c.id >= cutoff && (c.week_rating != null || c.avg_steps != null));
  if (nudgeEnabled('weekly') && !snoozed('weekly') && isDay && !doneRecently && (workouts.length > 0 || bodyLogs.length > 0)) {
    due.push('weekly');
  }

  // monthly progress: 28 days since the last one (first one 14 days after starting)
  const last = lastProgressLog(bodyLogs);
  const firstWorkout = workouts.at(-1)?.started_at ?? null;
  const ref = last?.date ?? settings.onboarded_at ?? firstWorkout;
  if (nudgeEnabled('monthly') && !snoozed('monthly') && ref) {
    const days = (now.getTime() - new Date(ref).getTime()) / DAY;
    if (days >= (last ? 28 : 14)) due.push('monthly');
  }
  return due;
}

// ---------------- derived inputs for the maths ----------------

/** Average of weekly step entries in the last 21 days (null if none). */
export function recentAvgSteps(checkins: CheckinRow[]) {
  const from = dayKey(new Date(Date.now() - 21 * DAY));
  const vals = checkins.filter((c) => c.id >= from && c.avg_steps != null && c.avg_steps > 0).map((c) => c.avg_steps!);
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
}

/** Activity multiplier from average daily steps (replaces the profile answer when steps are logged). */
export function stepsActivityFactor(steps: number) {
  if (steps < 5000) return 1.2;
  if (steps < 7500) return 1.375;
  if (steps < 10000) return 1.55;
  return 1.725;
}

/** Average sleep per week (only weeks with 3+ nights logged). */
export function sleepByWeek(checkins: CheckinRow[]) {
  const buckets = new Map<number, number[]>();
  for (const c of checkins) {
    if (c.sleep_hours == null) continue;
    const k = weekStart(c.id + 'T12:00:00').getTime();
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(c.sleep_hours);
  }
  const out = new Map<number, { avg: number; nights: number }>();
  for (const [k, v] of buckets) if (v.length >= 3) out.set(k, { avg: v.reduce((a, b) => a + b, 0) / v.length, nights: v.length });
  return out;
}
