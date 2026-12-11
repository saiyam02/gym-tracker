import type { CustomFoodRow, FoodItem } from '../types';
import { db, saveRow } from './db';
import { blobToBase64, fnErrorMessage } from './photos';
import { round } from './stats';
import { supabase } from './supabase';

/**
 * Sanity check for external food databases (Open Food Facts has occasional user typos like kJ entered as kcal).
 * Fixes obvious kJ->kcal 4.184x mistakes and rejects physically impossible rows (> 910 kcal/100g).
 */
function sanitizePer100g(raw: {
  kcal?: number | null;
  kj?: number | null;
  protein?: number | null;
  carbs?: number | null;
  fat?: number | null;
  fiber?: number | null;
}) {
  const p = Math.max(0, Number(raw.protein ?? 0));
  const c = Math.max(0, Number(raw.carbs ?? 0));
  const f = Math.max(0, Number(raw.fat ?? 0));
  const fib = raw.fiber != null && !isNaN(Number(raw.fiber)) ? Math.max(0, Number(raw.fiber)) : null;
  if (p + c + f > 105) return null;

  const macroKcal = 4 * p + 4 * c + 9 * f + 2 * (fib ?? 0);
  let kcal = raw.kcal != null && !isNaN(Number(raw.kcal)) ? Number(raw.kcal) : raw.kj ? Number(raw.kj) / 4.184 : macroKcal;

  // If reported kcal is ~4.18x the Atwater macro sum, someone typed kJ into the kcal field!
  if (macroKcal > 25 && kcal > macroKcal * 3.5 && kcal < macroKcal * 4.8) {
    kcal = kcal / 4.184;
  }
  if (kcal < 0 || kcal > 915) return null;
  // Reject wildly broken crowd entries where macros are 0 on a high-kcal non-alcohol food or off by >45%
  if (macroKcal > 40 && (kcal < macroKcal * 0.55 || kcal > macroKcal * 1.45 + 30)) {
    kcal = macroKcal;
  }
  return {
    kcal_100g: round(kcal, 1),
    protein_100g: round(p, 1),
    carbs_100g: round(c, 1),
    fat_100g: round(f, 1),
    fiber_100g: fib != null ? round(fib, 1) : null,
  };
}

function parseServingGrams(servingQty: unknown, servingSizeStr: unknown): { label: string; grams: number } | null {
  const qty = Number(servingQty);
  const str = typeof servingSizeStr === 'string' ? servingSizeStr.trim() : '';
  if (qty > 0 && qty <= 1500) {
    return { label: str && str.length <= 28 ? str : `1 serving (${Math.round(qty)}g)`, grams: round(qty, 1) };
  }
  const m = str.match(/(\d+(?:\.\d+)?)\s*(g|ml)\b/i);
  if (m) {
    const g = Number(m[1]);
    if (g > 0 && g <= 1500) return { label: str.slice(0, 28), grams: g };
  }
  return null;
}

export function customRowToFoodItem(r: CustomFoodRow): FoodItem {
  return {
    id: r.id,
    name: r.name,
    brand: r.brand,
    barcode: r.barcode,
    state: r.state,
    kcal_100g: r.kcal_100g,
    protein_100g: r.protein_100g,
    carbs_100g: r.carbs_100g,
    fat_100g: r.fat_100g,
    fiber_100g: r.fiber_100g,
    portions: r.serving_g ? [{ label: r.serving_name || `1 serving`, grams: r.serving_g }] : undefined,
    source: r.source ?? (r.barcode ? 'barcode' : 'custom'),
  };
}

/** Look up a barcode (EAN-13 / EAN-8 / UPC) in local cache first, then Open Food Facts. */
export async function lookupBarcode(rawCode: string): Promise<FoodItem | null> {
  const code = rawCode.replace(/\D/g, '');
  if (!code) return null;

  const cached = await db.custom_foods.where('barcode').equals(code).first();
  if (cached && !cached.deleted) return customRowToFoodItem(cached);

  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_en,brands,nutriments,serving_quantity,serving_size`);
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.product) return null;
  const p = data.product;
  const n = p.nutriments ?? {};
  const macros = sanitizePer100g({
    kcal: n['energy-kcal_100g'] ?? n['energy-kcal'],
    kj: n['energy-kj_100g'] ?? n['energy_100g'],
    protein: n.proteins_100g,
    carbs: n.carbohydrates_100g,
    fat: n.fat_100g,
    fiber: n.fiber_100g,
  });
  if (!macros) return null;
  const name = (p.product_name_en || p.product_name || '').trim();
  if (!name) return null;
  const brand = p.brands ? String(p.brands).split(',')[0].trim() : null;
  const serving = parseServingGrams(p.serving_quantity, p.serving_size);

  const saved = await saveRow<CustomFoodRow>('custom_foods', {
    id: `off-${code}`,
    name,
    brand,
    barcode: code,
    state: 'prepared',
    ...macros,
    serving_name: serving?.label ?? null,
    serving_g: serving?.grams ?? null,
    source: 'barcode',
  });
  return customRowToFoodItem(saved);
}

/**
 * Live search combining:
 *   1) USDA FoodData Central Foundation & SR Legacy (lab-analyzed whole foods)
 *   2) Open Food Facts UK (Tesco, Sainsbury's, Aldi, M&S, Myprotein, Grenade, Huel, etc.)
 */
export async function searchOnlineFoods(query: string, signal?: AbortSignal): Promise<FoodItem[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const usdaKey = (import.meta.env.VITE_USDA_API_KEY as string | undefined) || 'DEMO_KEY';

  const usdaPromise = fetch(
    `https://api.nal.usda.gov/fdc/v1/foods/search?query=${encodeURIComponent(q)}&dataType=${encodeURIComponent('Foundation,SR Legacy')}&pageSize=10&api_key=${encodeURIComponent(usdaKey)}`,
    { signal },
  )
    .then((r) => (r.ok ? r.json() : null))
    .then((d): FoodItem[] => {
      if (!d?.foods) return [];
      const out: FoodItem[] = [];
      for (const f of d.foods) {
        const getN = (nums: number[]) => {
          const hit = (f.foodNutrients ?? []).find((x: { nutrientNumber?: string; nutrientId?: number }) =>
            nums.includes(Number(x.nutrientNumber)) || nums.includes(Number(x.nutrientId)),
          );
          return hit?.value ?? null;
        };
        const macros = sanitizePer100g({
          kcal: getN([208, 1008, 957]),
          protein: getN([203, 1003]),
          carbs: getN([205, 1005]),
          fat: getN([204, 1004]),
          fiber: getN([291, 1079]),
        });
        if (!macros) continue;
        const desc = String(f.description ?? '').trim();
        const lower = desc.toLowerCase();
        const state = lower.includes('raw') || lower.includes('dry') ? 'raw' : lower.includes('cooked') || lower.includes('boiled') || lower.includes('roasted') || lower.includes('grilled') ? 'cooked' : null;
        out.push({
          id: `usda-${f.fdcId}`,
          name: desc,
          brand: 'USDA Lab Data',
          state,
          ...macros,
          source: 'verified',
        });
      }
      return out;
    })
    .catch(() => [] as FoodItem[]);

  const offPromise = fetch(
    `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=10&fields=code,product_name,product_name_en,brands,serving_quantity,serving_size`,
    { signal },
  )
    .then((r) => (r.ok ? r.json() : null))
    .then((d): FoodItem[] => {
      const hits: Record<string, unknown>[] = d?.hits ?? [];
      const out: FoodItem[] = [];
      for (const h of hits) {
        const code = h.code ? String(h.code) : '';
        const name = String(h.product_name_en || h.product_name || '').trim();
        if (!code || !name) continue;
        const brandsArr = Array.isArray(h.brands) ? h.brands : h.brands ? [h.brands] : [];
        const brandStr = brandsArr.length ? String(brandsArr[0]).replace(/^[a-z]{2}:/i, '').trim() : 'Packaged';
        const serving = parseServingGrams(h.serving_quantity, h.serving_size);
        out.push({
          id: `off-${code}`,
          name,
          brand: brandStr,
          barcode: code,
          state: 'prepared',
          kcal_100g: -1, // fetched on tap via lookupBarcode (avoids Open Food Facts burst rate limits)
          protein_100g: 0,
          carbs_100g: 0,
          fat_100g: 0,
          portions: serving ? [serving] : undefined,
          source: 'barcode',
        });
      }
      return out;
    })
    .catch(() => [] as FoodItem[]);

  const [usda, off] = await Promise.all([usdaPromise, offPromise]);
  return [...usda, ...off];
}

export interface ScannedLabelResult {
  name: string;
  brand: string | null;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  fiber_100g: number | null;
  serving_name: string | null;
  serving_g: number | null;
}

export async function analyzeNutritionLabel(photo: Blob): Promise<ScannedLabelResult> {
  if (!supabase) throw new Error('Connect Supabase + deploy the analyze-food function to scan labels with AI.');
  const image = await blobToBase64(photo);
  const { data, error } = await supabase.functions.invoke('analyze-food', { body: { mode: 'label', image, mime: 'image/jpeg' } });
  if (error) throw new Error(await fnErrorMessage(error, 'Could not read nutrition label'));
  if (data?.error) throw new Error(data.error);
  return data as ScannedLabelResult;
}

export interface AIMealItem {
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface AIMealResult {
  meal_title: string;
  confidence_pct: number;
  notes: string;
  items: AIMealItem[];
}

export async function analyzeMealWithAI(opts: {
  photo?: Blob | null;
  description: string;
  oilLevel: 'light' | 'home' | 'restaurant';
}): Promise<AIMealResult> {
  if (!supabase) throw new Error('Connect Supabase + deploy the analyze-food function to use AI meal estimation.');
  const image = opts.photo ? await blobToBase64(opts.photo) : undefined;
  const { data, error } = await supabase.functions.invoke('analyze-food', {
    body: { mode: 'meal', image, mime: 'image/jpeg', description: opts.description, oilLevel: opts.oilLevel },
  });
  if (error) throw new Error(await fnErrorMessage(error, 'AI meal analysis failed'));
  if (data?.error) throw new Error(data.error);
  return data as AIMealResult;
}
