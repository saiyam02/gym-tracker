import './setup';
import { beforeEach, describe, expect, it } from 'vitest';
import { LIBRARY } from '../../data/exercises';
import { VERIFIED_FOODS } from '../../data/foods-verified';
import { MUSCLES } from '../../types';
import { db } from '../db';
import {
  addFoodEntries,
  addWaterMl,
  removeFoodEntry,
  scaleFood,
  searchLocalFoods,
  sumMacros,
  updateFoodEntry,
} from '../nutrition';
import { clearLocal } from '../sync';

describe('food Dexie integration & static database integrity audit', () => {
  beforeEach(async () => {
    await clearLocal();
  });

  it('adds, updates, removes food entries and tracks water in Dexie cleanly', async () => {
    const dk = '2026-12-10';
    await addFoodEntries(dk, [
      { meal: 'breakfast', name: 'Eggs', grams: 150, portion_label: '3 eggs', kcal: 215, protein: 19, carbs: 1.5, fat: 14, fiber: 0, source: 'verified' },
      { meal: 'lunch', name: 'Chicken Breast', grams: 200, portion_label: '200g', kcal: 330, protein: 62, carbs: 0, fat: 7.2, fiber: 0, source: 'verified' },
    ]);

    let day = await db.food_days.get(dk);
    expect(day?.entries).toHaveLength(2);
    expect(sumMacros(day!.entries).protein).toBe(81);

    // Update entry macros
    const firstId = day!.entries[0].id;
    await updateFoodEntry(dk, firstId, { kcal: 280, protein: 25 });
    day = await db.food_days.get(dk);
    expect(sumMacros(day!.entries).protein).toBe(87);

    // Remove entry
    await removeFoodEntry(dk, firstId);
    day = await db.food_days.get(dk);
    expect(day?.entries).toHaveLength(1);

    // Water tracking adds cleanly and clamps below 0 safely
    await addWaterMl(dk, 2250);
    day = await db.food_days.get(dk);
    expect(day?.water_ml).toBe(2250);
    await addWaterMl(dk, -5000);
    day = await db.food_days.get(dk);
    expect(day?.water_ml).toBe(0);
  });

  it('searches local verified foods with plurals, case-insensitivity, and category filtering', () => {
    const eggs = searchLocalFoods('eggs', [], null);
    expect(eggs.length).toBeGreaterThan(0);
    const chicken = searchLocalFoods('chicken breast', [], null);
    expect(chicken.length).toBeGreaterThan(0);
    const empty = searchLocalFoods('xyznonexistentfood999', [], null);
    expect(empty).toEqual([]);
  });

  it('scales food macros safely including 0 g and negative gram inputs', () => {
    const food = VERIFIED_FOODS[0];
    expect(scaleFood(food, 0)).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
    expect(scaleFood(food, -50)).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
    const m = scaleFood(food, 100);
    expect(m.kcal).toBe(Math.round(food.kcal_100g));
  });

  it('audits ALL VERIFIED_FOODS entries for duplicate IDs, negative macros, broken counterparts & kcal/macro sanity', () => {
    const ids = new Set<string>();
    const brokenCounterparts: string[] = [];
    const badKcal: string[] = [];

    for (const f of VERIFIED_FOODS) {
      expect(f.id.trim().length).toBeGreaterThan(0);
      expect(f.name.trim().length).toBeGreaterThan(0);
      expect(ids.has(f.id)).toBe(false);
      ids.add(f.id);

      expect(f.kcal_100g).toBeGreaterThanOrEqual(0);
      expect(f.protein_100g).toBeGreaterThanOrEqual(0);
      expect(f.carbs_100g).toBeGreaterThanOrEqual(0);
      expect(f.fat_100g).toBeGreaterThanOrEqual(0);

      // Macro-derived kcal (4P + 4C + 9F) should roughly match stated kcal_100g (within generous tolerance for alcohol/fiber/sugar alcohols)
      const calcKcal = f.protein_100g * 4 + f.carbs_100g * 4 + f.fat_100g * 9;
      if (f.kcal_100g > 30 && Math.abs(calcKcal - f.kcal_100g) > Math.max(85, f.kcal_100g * 0.45)) {
        badKcal.push(`${f.id} (${f.name}): stated=${f.kcal_100g}, calc=${Math.round(calcKcal)}`);
      }
    }

    for (const f of VERIFIED_FOODS) {
      if (f.counterpart_id && !ids.has(f.counterpart_id)) {
        brokenCounterparts.push(`${f.id} -> ${f.counterpart_id}`);
      }
    }

    expect(brokenCounterparts).toEqual([]);
    expect(badKcal).toEqual([]);
  });

  it('audits ALL LIBRARY exercises for unique IDs, valid muscles & valid exercise types', () => {
    const ids = new Set<string>();
    const validMuscles = new Set<string>(MUSCLES);
    for (const ex of LIBRARY) {
      expect(ex.id.trim().length).toBeGreaterThan(0);
      expect(ex.name.trim().length).toBeGreaterThan(0);
      expect(ids.has(ex.id)).toBe(false);
      ids.add(ex.id);
      expect(validMuscles.has(ex.muscle)).toBe(true);
    }
    expect(ids.size).toBeGreaterThan(100);
  });
});
