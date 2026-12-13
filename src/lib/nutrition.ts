import { useLiveQuery } from 'dexie-react-hooks';
import { VERIFIED_FOODS } from '../data/foods-verified';
import type {
  BodyLogRow,
  FoodDayRow,
  FoodItem,
  FoodLogEntry,
  MealSlot,
  NutritionGoal,
  SettingsRow,
} from '../types';
import { ACTIVITY_FACTOR, ageOf, bmr, KCAL_PER_KG_FAT, weightTrend } from './body';
import { stepsActivityFactor } from './checkins';
import { db, saveRow, uid } from './db';
import { customRowToFoodItem } from './foodApi';
import { track } from './telemetry';
import { dayKey, round } from './stats';

export const MEAL_SLOTS: { key: MealSlot; label: string; sub: string }[] = [
  { key: 'breakfast', label: 'Breakfast', sub: 'Morning fuel' },
  { key: 'lunch', label: 'Lunch', sub: 'Midday meal' },
  { key: 'dinner', label: 'Dinner', sub: 'Evening meal' },
  { key: 'snacks', label: 'Snacks & Shakes', sub: 'Pre/post-workout, drinks, extras' },
];

export const GOAL_INFO: Record<NutritionGoal, { label: string; delta: number; desc: string }> = {
  cut: { label: 'Cut (Fat Loss)', delta: -400, desc: '400 kcal deficit + high protein to lose ~0.4 kg fat/week while building/keeping muscle' },
  recomp: { label: 'Body Recomp', delta: 0, desc: 'Eat at maintenance — lose fat gradually and build muscle at the same time' },
  bulk: { label: 'Lean Bulk', delta: 250, desc: 'Controlled +250 kcal surplus to maximise muscle growth with minimal fat gain' },
  custom: { label: 'Custom', delta: 0, desc: 'Set your own daily calorie and protein targets' },
};

export interface MacroTotals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export function sumMacros(entries: Pick<FoodLogEntry, 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber'>[]): MacroTotals {
  let kcal = 0, protein = 0, carbs = 0, fat = 0, fiber = 0;
  for (const e of entries) {
    kcal += e.kcal || 0;
    protein += e.protein || 0;
    carbs += e.carbs || 0;
    fat += e.fat || 0;
    fiber += e.fiber || 0;
  }
  return { kcal: Math.round(kcal), protein: round(protein, 1), carbs: round(carbs, 1), fat: round(fat, 1), fiber: round(fiber, 1) };
}

export function scaleFood(food: FoodItem, grams: number): MacroTotals {
  const factor = Math.max(0, grams) / 100;
  return {
    kcal: Math.round(food.kcal_100g * factor),
    protein: round(food.protein_100g * factor, 1),
    carbs: round(food.carbs_100g * factor, 1),
    fat: round(food.fat_100g * factor, 1),
    fiber: round((food.fiber_100g ?? 0) * factor, 1),
  };
}

/** A day under 800 kcal is treated as partially logged so incomplete days never skew averages or Adaptive TDEE. */
export const isCompleteFoodDay = (d: FoodDayRow) => !d.deleted && sumMacros(d.entries).kcal >= 800;

export function defaultMealSlot(now = new Date()): MealSlot {
  const h = now.getHours();
  if (h < 11) return 'breakfast';
  if (h < 16) return 'lunch';
  if (h < 22) return 'dinner';
  return 'snacks';
}

// ---------------- Dexie live hooks & write helpers ----------------

export function useFoodDays() {
  return useLiveQuery(async () => {
    const all = await db.food_days.toArray();
    return all.filter((d) => !d.deleted).sort((a, b) => a.id.localeCompare(b.id));
  }, []);
}

export function useFoodDay(dateKey: string) {
  return useLiveQuery(async () => {
    const row = await db.food_days.get(dateKey);
    return row && !row.deleted ? row : { id: dateKey, entries: [], water_ml: 0, deleted: false, updated_at: '' };
  }, [dateKey]);
}

export function useCustomFoods() {
  return useLiveQuery(async () => {
    const all = await db.custom_foods.toArray();
    return all.filter((f) => !f.deleted).map(customRowToFoodItem);
  }, []);
}

export function useSavedMeals() {
  return useLiveQuery(async () => {
    const all = await db.saved_meals.toArray();
    return all.filter((m) => !m.deleted).sort((a, b) => a.name.localeCompare(b.name));
  }, []);
}

export async function addFoodEntries(dateKey: string, newEntries: Omit<FoodLogEntry, 'id' | 'logged_at'>[]) {
  const cur = await db.food_days.get(dateKey);
  const existing = cur && !cur.deleted ? cur.entries : [];
  const water_ml = cur && !cur.deleted ? cur.water_ml : 0;
  const now = new Date().toISOString();
  const stamped: FoodLogEntry[] = newEntries.map((e) => ({ ...e, id: uid(), logged_at: now }));
  const source = newEntries[0]?.source ?? 'search';
  track('food_logged', { source, count: stamped.length });
  return saveRow<FoodDayRow>('food_days', { id: dateKey, entries: [...existing, ...stamped], water_ml });
}

export async function updateFoodEntry(dateKey: string, entryId: string, patch: Partial<FoodLogEntry>) {
  const cur = await db.food_days.get(dateKey);
  if (!cur || cur.deleted) return;
  const entries = cur.entries.map((e) => (e.id === entryId ? { ...e, ...patch } : e));
  return saveRow<FoodDayRow>('food_days', { id: dateKey, entries, water_ml: cur.water_ml });
}

export async function removeFoodEntry(dateKey: string, entryId: string) {
  const cur = await db.food_days.get(dateKey);
  if (!cur || cur.deleted) return;
  return saveRow<FoodDayRow>('food_days', { id: dateKey, entries: cur.entries.filter((e) => e.id !== entryId), water_ml: cur.water_ml });
}

export async function addWaterMl(dateKey: string, deltaMl: number) {
  const cur = await db.food_days.get(dateKey);
  const entries = cur && !cur.deleted ? cur.entries : [];
  const curWater = cur && !cur.deleted ? cur.water_ml : 0;
  return saveRow<FoodDayRow>('food_days', { id: dateKey, entries, water_ml: Math.max(0, curWater + deltaMl) });
}

/** Search offline verified staples + user's custom/scanned foods with raw/cooked awareness. */
export function searchLocalFoods(query: string, customFoods: FoodItem[], category: string | null): FoodItem[] {
  const pool = [...customFoods, ...VERIFIED_FOODS];
  const words = query
    .toLowerCase()
    .replace(/[^a-z0-9% ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  return pool.filter((f) => {
    if (category && f.category !== category && !(category === 'My Foods' && f.source !== 'verified')) return false;
    if (category === 'My Foods' && f.source === 'verified') return false;
    if (!words.length) return true;
    const hay = `${f.name} ${f.brand ?? ''} ${f.category ?? ''} ${f.state ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w) || (w.endsWith('s') && hay.includes(w.slice(0, -1))));
  });
}

// ---------------- Adaptive TDEE & Daily Targets ----------------

export interface TdeeInfo {
  restTdee: number;
  totalTdee: number;
  formulaTotalTdee: number;
  isAdaptive: boolean;
  completeDays28: number;
  avgIntake7: number | null;
  avgProtein7: number | null;
}

export function computeTdee(opts: {
  settings: SettingsRow;
  bodyLogs: BodyLogRow[];
  foodDays: FoodDayRow[];
  weightKg: number;
  avgDailyWorkoutKcal: number;
  /** average daily steps from weekly check-ins (overrides the profile activity answer) */
  avgSteps?: number | null;
}): TdeeInfo {
  const { settings, bodyLogs, foodDays, weightKg, avgDailyWorkoutKcal, avgSteps } = opts;
  const sex = settings.sex ?? 'male';
  const heightCm = settings.height_cm ?? (sex === 'male' ? 175 : 163);
  const age = ageOf(settings) ?? 28;
  const activityFactor = avgSteps
    ? stepsActivityFactor(avgSteps)
    : settings.activity
      ? ACTIVITY_FACTOR[settings.activity]
      : 1.25; // realistic default (desk job + light movement) until Lifestyle or steps are logged
  const restFormula = bmr(sex, weightKg, heightCm, age) * activityFactor;
  const formulaTotalTdee = restFormula + avgDailyWorkoutKcal;

  const today = dayKey(new Date());
  const d28Ago = dayKey(new Date(Date.now() - 28 * 864e5));
  const d7Ago = dayKey(new Date(Date.now() - 7 * 864e5));

  // Exclude today from historical averages unless today already has >= 1200 kcal
  const complete28 = foodDays.filter((d) => d.id >= d28Ago && (d.id < today || sumMacros(d.entries).kcal >= 1200) && isCompleteFoodDay(d));
  const complete7 = foodDays.filter((d) => d.id >= d7Ago && (d.id < today || sumMacros(d.entries).kcal >= 1200) && isCompleteFoodDay(d));

  const avgIntake7 = complete7.length
    ? Math.round(complete7.reduce((a, d) => a + sumMacros(d.entries).kcal, 0) / complete7.length)
    : null;
  const avgProtein7 = complete7.length
    ? Math.round(complete7.reduce((a, d) => a + sumMacros(d.entries).protein, 0) / complete7.length)
    : null;

  // Adaptive TDEE requires >= 10 complete food days and >= 4 weigh-ins spanning >= 12 days in the last 28 days
  const trend = weightTrend(bodyLogs).filter((p) => dayKey(p.date) >= d28Ago);
  if (complete28.length >= 10 && trend.length >= 4) {
    const first = trend[0];
    const last = trend[trend.length - 1];
    const spanDays = (new Date(last.date).getTime() - new Date(first.date).getTime()) / 864e5;
    if (spanDays >= 12) {
      const avgIntake28 = complete28.reduce((a, d) => a + sumMacros(d.entries).kcal, 0) / complete28.length;
      const dailyDeltaKg = (last.trend - first.trend) / spanDays;
      const rawObserved = avgIntake28 - dailyDeltaKg * KCAL_PER_KG_FAT;
      const clamped = Math.min(formulaTotalTdee * 1.4, Math.max(formulaTotalTdee * 0.72, rawObserved));
      const alpha = Math.min(1, (complete28.length - 7) / 14);
      const totalTdee = Math.round(formulaTotalTdee * (1 - alpha) + clamped * alpha);
      const restTdee = Math.max(1100, Math.round(totalTdee - avgDailyWorkoutKcal));
      return { restTdee, totalTdee, formulaTotalTdee: Math.round(formulaTotalTdee), isAdaptive: true, completeDays28: complete28.length, avgIntake7, avgProtein7 };
    }
  }

  return {
    restTdee: Math.round(restFormula),
    totalTdee: Math.round(formulaTotalTdee),
    formulaTotalTdee: Math.round(formulaTotalTdee),
    isAdaptive: false,
    completeDays28: complete28.length,
    avgIntake7,
    avgProtein7,
  };
}

export interface DailyTargets {
  goal: NutritionGoal;
  eatBack: boolean;
  maintenanceToday: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  water_ml: number;
  /** shown on the Food page when a health flag changed the targets */
  safetyNote: string | null;
}

export function computeDailyTargets(opts: {
  settings: SettingsRow;
  weightKg: number;
  leanKg: number | null;
  tdee: TdeeInfo;
  todayWorkoutKcal: number;
}): DailyTargets {
  const { settings, weightKg, leanKg, tdee, todayWorkoutKcal } = opts;
  const flags = settings.health_flags ?? [];
  const goal: NutritionGoal = settings.nutrition_goal ?? 'cut';
  const eatBack = settings.eat_back_workout_kcal !== false;
  const maintenanceToday = Math.round(eatBack ? tdee.restTdee + todayWorkoutKcal : tdee.totalTdee);
  const minSafeKcal = settings.sex === 'female' ? 1200 : 1450;

  // Safety: no calorie deficit while pregnant / breastfeeding or with an eating-disorder history
  const noDeficit = flags.includes('pregnant') || flags.includes('breastfeeding') || flags.includes('eating_disorder');
  const delta = noDeficit ? Math.max(0, GOAL_INFO[goal].delta) : GOAL_INFO[goal].delta;
  let safetyNote: string | null = null;
  if (noDeficit && (goal === 'cut' || (goal === 'custom' && settings.custom_kcal && settings.custom_kcal < maintenanceToday))) {
    safetyNote = 'Targets are set at maintenance because of your health answers. Please plan any weight loss with your GP or midwife.';
  } else if (flags.includes('diabetes') || flags.includes('heart')) {
    safetyNote = 'You noted a medical condition — check big diet changes with your GP first.';
  }

  const kcal =
    goal === 'custom' && settings.custom_kcal && !(noDeficit && settings.custom_kcal < maintenanceToday)
      ? Math.round(settings.custom_kcal + (eatBack ? todayWorkoutKcal : 0))
      : Math.max(minSafeKcal, Math.round(maintenanceToday + delta));

  // Protein: Morton et al. 2018 plateau (~1.6 g/kg). When BF% isn't measured yet, cap weight at BMI 25 for their height so high-BMI users don't get an unrealistic target.
  const heightM = (settings.height_cm ?? (settings.sex === 'female' ? 163 : 175)) / 100;
  const proteinRefKg = Math.min(weightKg, Math.max(55, 25 * heightM * heightM), 95);
  const protein =
    goal === 'custom' && settings.custom_protein_g
      ? settings.custom_protein_g
      : leanKg != null
        ? Math.round(leanKg * 2.0)
        : Math.round(proteinRefKg * 1.6);

  const fat = Math.max(45, Math.round(Math.max(weightKg * 0.8, (kcal * 0.23) / 9)));
  const carbs = Math.max(40, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const fiber = Math.max(24, Math.min(40, Math.round((kcal / 1000) * 14)));
  const water_ml = settings.water_goal_ml ?? 2500;

  return { goal, eatBack, maintenanceToday, kcal, protein, carbs, fat, fiber, water_ml, safetyNote };
}
