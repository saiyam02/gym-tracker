import { describe, expect, it } from 'vitest';
import type { FoodDayRow } from '../../types';
import { computeDailyTargets, computeTdee, isCompleteFoodDay, sumMacros } from '../nutrition';
import { build90DayPersona, makeSettings } from './fixtures';

describe('nutrition, TDEE & safety rules', () => {
  it('blocks calorie deficit when pregnancy, breastfeeding, or eating-disorder flag is set', () => {
    for (const flag of ['pregnant', 'breastfeeding', 'eating_disorder'] as const) {
      const settings = makeSettings({ nutrition_goal: 'cut', health_flags: [flag], sex: 'female', height_cm: 165 });
      const tdee = computeTdee({ settings, bodyLogs: [], foodDays: [], weightKg: 62, avgDailyWorkoutKcal: 200 });
      const targets = computeDailyTargets({ settings, weightKg: 62, leanKg: null, tdee, todayWorkoutKcal: 200 });
      expect(targets.kcal).toBeGreaterThanOrEqual(targets.maintenanceToday);
      expect(targets.safetyNote).not.toBeNull();
    }
  });

  it('caps protein target cleanly for higher-BMI users when BF% is unmeasured', () => {
    const settings = makeSettings({ height_cm: 175, sex: 'male', nutrition_goal: 'cut' });
    const tdee = computeTdee({ settings, bodyLogs: [], foodDays: [], weightKg: 130, avgDailyWorkoutKcal: 150 });
    const targets = computeDailyTargets({ settings, weightKg: 130, leanKg: null, tdee, todayWorkoutKcal: 0 });
    // BMI 25 at 175cm is ~76.6 kg → ~123 g protein (NOT 130 * 2 = 260 g!)
    expect(targets.protein).toBeLessThanOrEqual(140);
    expect(targets.protein).toBeGreaterThanOrEqual(110);
  });

  it('activates adaptive TDEE when 10+ complete food days and 4+ weigh-ins span >=12 days', () => {
    const persona = build90DayPersona();
    expect(persona.tdee.isAdaptive).toBe(true);
    expect(persona.tdee.totalTdee).toBeGreaterThan(1600);
    expect(persona.tdee.totalTdee).toBeLessThan(3500);
  });

  it('adds workout calorie bonus only when eat_back_workout_kcal is enabled', () => {
    const base = makeSettings({ eat_back_workout_kcal: true, nutrition_goal: 'recomp' });
    const tdee = computeTdee({ settings: base, bodyLogs: [], foodDays: [], weightKg: 75, avgDailyWorkoutKcal: 200 });
    const restDay = computeDailyTargets({ settings: base, weightKg: 75, leanKg: null, tdee, todayWorkoutKcal: 0 });
    const liftDay = computeDailyTargets({ settings: base, weightKg: 75, leanKg: null, tdee, todayWorkoutKcal: 350 });
    expect(liftDay.kcal - restDay.kcal).toBe(350);

    const noEatBack = makeSettings({ eat_back_workout_kcal: false, nutrition_goal: 'recomp' });
    const noBonusRest = computeDailyTargets({ settings: noEatBack, weightKg: 75, leanKg: null, tdee, todayWorkoutKcal: 0 });
    const noBonusLift = computeDailyTargets({ settings: noEatBack, weightKg: 75, leanKg: null, tdee, todayWorkoutKcal: 350 });
    expect(noBonusLift.kcal).toBe(noBonusRest.kcal);
  });

  it('treats partial food logs (<800 kcal) as incomplete so averages are never skewed', () => {
    const coffeeOnly: FoodDayRow = {
      id: '2026-12-01', water_ml: 500, deleted: false, updated_at: '',
      entries: [{ id: '1', meal: 'breakfast', name: 'Latte', grams: 250, portion_label: '1 cup', kcal: 140, protein: 7, carbs: 14, fat: 6, fiber: 0, source: 'verified', logged_at: '' }],
    };
    expect(isCompleteFoodDay(coffeeOnly)).toBe(false);
    expect(sumMacros(coffeeOnly.entries).kcal).toBe(140);
  });
});
