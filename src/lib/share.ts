/**
 * Shareable Progress Snapshots ("Proof of Progress").
 *
 * Privacy-first design:
 *  - Only summary stats the user explicitly leaves enabled are placed into the JSON snapshot.
 *  - Deselected sections are completely omitted (never uploaded).
 *  - Body progress ONLY exposes changes/deltas (e.g. "-2.4 kg", "+480 g muscle") and a relative
 *    0-anchored curve — never exact body weight, height, age, health flags, or private photos.
 */
import type { Unit } from '../types';
import { pausedWeeks } from './checkins';
import { isCompleteFoodDay, sumMacros } from './nutrition';
import { dayKey, fmtPR, round, volumeComparison, weekStart, workoutVolume } from './stats';
import { supabase } from './supabase';
import type { useStats } from './useStats';

export type ShareTimeframe = '30d' | '90d' | 'all';

export interface SharePrivacy {
  displayName: string;
  showWorkouts: boolean;
  showStrength: boolean;
  showNutrition: boolean;
  showCalories: boolean;
  showBodyDelta: boolean;
  showBadges: boolean;
}

export interface ShareWeekPoint {
  label: string;
  count: number;
  paused?: boolean;
}

export interface PublicShareSnapshot {
  v: 1;
  displayName: string;
  timeframe: ShareTimeframe;
  timeframeLabel: string;
  dateRange: string;
  unit: Unit;
  generatedAt: string;
  workouts?: {
    count: number;
    totalMinutes: number;
    avgMinutes: number;
    streakWeeks: number;
    bestStreakWeeks: number;
    weeklyGoal: number;
    weeks: ShareWeekPoint[];
  };
  strength?: {
    totalVolumeKg: number;
    volumeFun: string;
    totalPRs: number;
    topPRs: { exercise: string; value: string }[];
  };
  nutrition?: {
    completeDays: number;
    totalTrackedDays: number;
    avgProteinG: number | null;
    avgKcal: number | null;
    foodStreakWeeks: number;
    weeks: ShareWeekPoint[];
  };
  body?: {
    weightDeltaKg: number | null;
    muscleGainKg: number | null;
    fatLostKg: number | null;
    goalDirection: 'lose' | 'gain' | 'maintain' | null;
    /** Weight trend normalized so first point = 0.0 (shows trajectory without leaking exact kg) */
    deltaCurve: number[];
  };
  badges?: { emoji: string; name: string }[];
}

export interface PublicShareRecord {
  slug: string;
  user_id: string;
  active: boolean;
  snapshot: PublicShareSnapshot;
  views: number;
  created_at: string;
  updated_at: string;
}

export type StatsData = ReturnType<typeof useStats>;

const prevWeek = (k: number) => weekStart(new Date(k - 4 * 864e5)).getTime();

const TIMEFRAME_META: Record<ShareTimeframe, { label: string; days: number | null; ringWeeks: number }> = {
  '30d': { label: 'Last 30 days', days: 30, ringWeeks: 5 },
  '90d': { label: 'Last 90 days', days: 90, ringWeeks: 8 },
  all: { label: 'All-time log', days: null, ringWeeks: 8 },
};

function fmtShortDate(d: Date) {
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function fmtRangeDate(d: Date, includeYear: boolean) {
  return d.toLocaleDateString(undefined, includeYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
}

function computeHabitStreak(counts: Map<number, number>, min: number, thisWeek: number, paused: Set<number>): number {
  let k = (counts.get(thisWeek) ?? 0) >= min ? thisWeek : prevWeek(thisWeek);
  let s = 0;
  for (let i = 0; i < 200; i++) {
    if ((counts.get(k) ?? 0) >= min) s++;
    else if (!paused.has(k)) break;
    k = prevWeek(k);
  }
  return s;
}

/** Build a clean, sanitized snapshot strictly respecting timeframe + privacy toggles. */
export function buildShareSnapshot(stats: StatsData, timeframe: ShareTimeframe, privacy: SharePrivacy): PublicShareSnapshot {
  const meta = TIMEFRAME_META[timeframe];
  const now = new Date();
  const cutoffMs = meta.days != null ? now.getTime() - meta.days * 864e5 : 0;
  const cutoffDay = meta.days != null ? dayKey(new Date(cutoffMs)) : '';

  const workouts = stats.workouts.filter((w) => new Date(w.started_at).getTime() >= cutoffMs);
  const foodDays = stats.foodDays.filter((f) => f.entries.length > 0 && (!cutoffDay || f.id >= cutoffDay));
  const completeFoodDays = foodDays.filter(isCompleteFoodDay);

  // Determine honest date range from actual data or selected window
  const earliestTimes: number[] = [];
  const pushValid = (ms: number) => {
    if (Number.isFinite(ms)) earliestTimes.push(ms);
  };
  if (workouts.length) pushValid(new Date(workouts[workouts.length - 1].started_at).getTime());
  if (foodDays.length) pushValid(new Date(foodDays[0].id + 'T12:00:00').getTime());
  if (stats.comp?.trend.length) {
    const firstTrend = stats.comp.trend.find((p) => !cutoffDay || dayKey(p.date) >= cutoffDay);
    if (firstTrend) pushValid(new Date(firstTrend.date).getTime());
  }
  const startDate = meta.days != null
    ? new Date(cutoffMs)
    : earliestTimes.length
      ? new Date(Math.min(...earliestTimes))
      : now;
  const sameYear = startDate.getFullYear() === now.getFullYear();
  const dateRange = `${fmtRangeDate(startDate, !sameYear)} – ${fmtRangeDate(now, true)}`;

  const thisWeek = weekStart(now).getTime();
  const weekKeys = [thisWeek];
  while (weekKeys.length < meta.ringWeeks) weekKeys.unshift(prevWeek(weekKeys[0]));
  const paused = pausedWeeks(stats.pausedDays);

  const unit = stats.settings.unit;
  const displayName = privacy.displayName.trim() || 'Korsen Athlete';

  const snapshot: PublicShareSnapshot = {
    v: 1,
    displayName,
    timeframe,
    timeframeLabel: meta.label,
    dateRange,
    unit,
    generatedAt: now.toISOString(),
  };

  // 1. Workouts & weekly rings
  if (privacy.showWorkouts) {
    const workoutDays = new Set(workouts.map((w) => dayKey(w.started_at)));
    const allWorkoutCounts = new Map<number, number>();
    for (const dk of new Set(stats.workouts.map((w) => dayKey(w.started_at)))) {
      const wk = weekStart(dk + 'T12:00:00').getTime();
      allWorkoutCounts.set(wk, (allWorkoutCounts.get(wk) ?? 0) + 1);
    }
    const windowCounts = new Map<number, number>();
    for (const dk of workoutDays) {
      const wk = weekStart(dk + 'T12:00:00').getTime();
      windowCounts.set(wk, (windowCounts.get(wk) ?? 0) + 1);
    }
    const totalMinutes = Math.round(
      workouts.reduce((a, w) => a + Math.max(0, (new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 60000), 0),
    );
    const wGoal = Math.max(1, Math.min(7, stats.settings.weekly_goal));
    snapshot.workouts = {
      count: workouts.length,
      totalMinutes,
      avgMinutes: workouts.length ? Math.round(totalMinutes / workouts.length) : 0,
      streakWeeks: computeHabitStreak(allWorkoutCounts, wGoal, thisWeek, paused),
      bestStreakWeeks: stats.streak.best,
      weeklyGoal: wGoal,
      weeks: weekKeys.map((k) => ({
        label: fmtShortDate(new Date(k)),
        count: windowCounts.get(k) ?? 0,
        ...(paused.has(k) ? { paused: true } : {}),
      })),
    };
  }

  // 2. Strength, volume & top PRs
  if (privacy.showStrength) {
    const totalVolumeKg = round(workouts.reduce((a, w) => a + workoutVolume(w), 0), 0);
    const prList = workouts.flatMap((w) => stats.prsByWorkout.get(w.id) ?? []);
    // Pick up to 3 distinct exercises, preferring weight or e1rm PRs with highest numeric value
    const bestByEx = new Map<string, { exercise: string; value: string; score: number }>();
    for (const pr of prList) {
      const exObj = stats.ex.get(pr.exerciseId);
      const kindBoost = pr.kind === 'weight' ? 3 : pr.kind === 'e1rm' ? 2 : 1;
      const score = kindBoost * 10000 + pr.value;
      const cur = bestByEx.get(pr.exerciseId);
      if (!cur || score > cur.score) {
        bestByEx.set(pr.exerciseId, {
          exercise: exObj.name,
          value: fmtPR(pr.kind, pr.value, unit, exObj.type),
          score,
        });
      }
    }
    const topPRs = [...bestByEx.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ exercise, value }) => ({ exercise, value }));

    snapshot.strength = {
      totalVolumeKg,
      volumeFun: totalVolumeKg > 0 ? volumeComparison(totalVolumeKg) : '',
      totalPRs: prList.length,
      topPRs,
    };
  }

  // 3. Nutrition & food log consistency
  if (privacy.showNutrition) {
    const allFoodCounts = new Map<number, number>();
    for (const fd of stats.foodDays) {
      if (!isCompleteFoodDay(fd)) continue;
      const wk = weekStart(fd.id + 'T12:00:00').getTime();
      allFoodCounts.set(wk, (allFoodCounts.get(wk) ?? 0) + 1);
    }
    const windowFoodCounts = new Map<number, number>();
    let sumProtein = 0;
    let sumKcal = 0;
    for (const fd of completeFoodDays) {
      const wk = weekStart(fd.id + 'T12:00:00').getTime();
      windowFoodCounts.set(wk, (windowFoodCounts.get(wk) ?? 0) + 1);
      const m = sumMacros(fd.entries);
      sumProtein += m.protein;
      sumKcal += m.kcal;
    }
    const n = completeFoodDays.length;
    snapshot.nutrition = {
      completeDays: n,
      totalTrackedDays: foodDays.length,
      avgProteinG: n > 0 ? Math.round(sumProtein / n) : null,
      avgKcal: privacy.showCalories && n > 0 ? Math.round(sumKcal / n) : null,
      foodStreakWeeks: computeHabitStreak(allFoodCounts, 5, thisWeek, paused),
      weeks: weekKeys.map((k) => ({
        label: fmtShortDate(new Date(k)),
        count: windowFoodCounts.get(k) ?? 0,
        ...(paused.has(k) ? { paused: true } : {}),
      })),
    };
  }

  // 4. Body progress (STRICTLY deltas — never exact weight or photos)
  if (privacy.showBodyDelta) {
    const trendAll = stats.comp?.trend ?? [];
    const trendWindow = cutoffDay ? trendAll.filter((p) => dayKey(p.date) >= cutoffDay) : trendAll;
    const weightDeltaKg = trendWindow.length >= 2
      ? round(trendWindow[trendWindow.length - 1].trend - trendWindow[0].trend, 1)
      : null;

    // Sample up to 16 points normalized to 0.0 at start so no raw weight can be inferred
    let deltaCurve: number[] = [];
    if (trendWindow.length >= 2) {
      const base = trendWindow[0].trend;
      const step = Math.max(1, (trendWindow.length - 1) / 15);
      const pts: number[] = [];
      for (let i = 0; i < trendWindow.length; i = Math.min(trendWindow.length - 1, Math.round(i + step))) {
        pts.push(round(trendWindow[i].trend - base, 2));
        if (i === trendWindow.length - 1) break;
      }
      if (pts.length < 2) pts.push(round(trendWindow[trendWindow.length - 1].trend - base, 2));
      deltaCurve = pts;
    }

    // Muscle gained inside the selected window
    const muscleGainRaw = cutoffMs > 0
      ? stats.muscle.byWeek
          .filter((w) => w.week + 7 * 864e5 >= cutoffMs)
          .reduce((a, w) => a + w.gain, 0)
      : stats.muscle.total;
    const muscleGainKg = muscleGainRaw >= 0.01 ? round(muscleGainRaw, 3) : null;

    const fatLostKg = timeframe === 'all' && stats.comp && Math.abs(stats.comp.fatLost) >= 0.1
      ? round(stats.comp.fatLost, 1)
      : null;

    const g = stats.settings.nutrition_goal;
    const goalDirection: 'lose' | 'gain' | 'maintain' | null =
      g === 'cut' ? 'lose' : g === 'bulk' ? 'gain' : g === 'recomp' ? 'maintain' : null;

    if (weightDeltaKg != null || muscleGainKg != null || fatLostKg != null) {
      snapshot.body = { weightDeltaKg, muscleGainKg, fatLostKg, goalDirection, deltaCurve };
    }
  }

  // 5. Earned badges
  if (privacy.showBadges) {
    const earned = stats.badges.filter((b) => b.earned).map((b) => ({ emoji: b.emoji, name: b.name }));
    if (earned.length) snapshot.badges = earned;
  }

  return snapshot;
}

/** Generate a crisp 7-char URL-safe slug (no ambiguous 0/O/1/l/I). */
function randomSlug(len = 7): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

export function shareUrl(slug: string): string {
  return `${window.location.origin}/p/${slug}`;
}

export async function fetchMyShare(userId: string): Promise<PublicShareRecord | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('public_shares')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    if (error.code === '42P01' || error.message.includes('public_shares')) return null;
    throw error;
  }
  return (data as PublicShareRecord | null) ?? null;
}

export async function upsertMyShare(
  userId: string,
  snapshot: PublicShareSnapshot,
  existingSlug?: string,
): Promise<PublicShareRecord> {
  if (!supabase) throw new Error('Cloud sync is not configured.');
  const slug = existingSlug || randomSlug();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('public_shares')
    .upsert(
      { slug, user_id: userId, active: true, snapshot, updated_at: now },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single();
  if (error) {
    if (error.code === '42P01' || error.message.includes('public_shares')) {
      throw new Error('Share table not created yet — run 008_public_shares.sql in Supabase SQL Editor.');
    }
    throw error;
  }
  return data as PublicShareRecord;
}

export async function setShareActive(userId: string, active: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('public_shares')
    .update({ active, updated_at: new Date().toISOString() })
    .eq('user_id', userId);
  if (error) throw error;
}

export async function deleteMyShare(userId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('public_shares').delete().eq('user_id', userId);
  if (error) throw error;
}

export async function fetchPublicShare(slug: string): Promise<PublicShareRecord | null> {
  if (!supabase) return null;
  const clean = slug.trim().toLowerCase();
  if (!clean) return null;
  const { data, error } = await supabase
    .from('public_shares')
    .select('*')
    .eq('slug', clean)
    .eq('active', true)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  // Record a unique session view silently (fire-and-forget)
  const key = `korsen:viewed:${clean}`;
  if (!sessionStorage.getItem(key)) {
    sessionStorage.setItem(key, '1');
    void supabase.rpc('record_share_view', { p_slug: clean });
  }
  return data as PublicShareRecord;
}
