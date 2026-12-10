import { Camera, Check, Flame, Loader2, Plus, ScanBarcode, Sparkles, Trash2, Utensils } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { VERIFIED_MAP } from '../data/foods-verified';
import { deleteRow, saveRow, uid } from '../lib/db';
import {
  analyzeMealWithAI,
  analyzeNutritionLabel,
  customRowToFoodItem,
  lookupBarcode,
  searchOnlineFoods,
  type AIMealItem,
} from '../lib/foodApi';
import {
  addFoodEntries,
  GOAL_INFO,
  MEAL_SLOTS,
  scaleFood,
  searchLocalFoods,
  sumMacros,
  useCustomFoods,
  useFoodDays,
  useSavedMeals,
  type TdeeInfo,
} from '../lib/nutrition';
import { compressImage } from '../lib/photos';
import { round } from '../lib/stats';
import { cloudEnabled } from '../lib/supabase';
import type {
  CustomFoodRow,
  FoodItem,
  FoodLogEntry,
  FoodState,
  MealSlot,
  NutritionGoal,
  SavedMealRow,
  SettingsRow,
} from '../types';
import { Field } from './ExercisePicker';
import { Stepper } from './Stepper';
import { Button, Card, Chip, cx, Sheet } from './ui';

const BarcodeScanner = lazy(() => import('./BarcodeScanner').then((m) => ({ default: m.BarcodeScanner })));

const CATEGORIES = ['Protein', 'South Asian', 'Carbs', 'Dairy', 'Supplements', 'Fats & Oils', 'Fruit & Veg', 'My Foods'];

// ---------------- Portion & Raw/Cooked Sheet ----------------

export function PortionSheet({
  food: initialFood,
  open,
  onClose,
  dateKey,
  defaultMeal,
  initialGrams,
  onLogged,
}: {
  food: FoodItem | null;
  open: boolean;
  onClose: () => void;
  dateKey: string;
  defaultMeal: MealSlot;
  initialGrams?: number;
  onLogged?: () => void;
}) {
  const [food, setFood] = useState<FoodItem | null>(initialFood);
  const [meal, setMeal] = useState<MealSlot>(defaultMeal);
  const [mode, setMode] = useState<'grams' | number>('grams'); // 'grams' or index into food.portions
  const [grams, setGrams] = useState<number | null>(100);
  const [count, setCount] = useState<number | null>(1);

  useEffect(() => {
    if (!initialFood) return;
    setFood(initialFood);
    setMeal(defaultMeal);
    if (initialGrams) {
      setMode('grams');
      setGrams(initialGrams);
    } else if (initialFood.portions?.length) {
      setMode(0);
      setCount(1);
      setGrams(initialFood.portions[0].grams);
    } else {
      setMode('grams');
      setGrams(100);
    }
  }, [initialFood, defaultMeal, initialGrams]);

  if (!food) return null;

  const counterpart = food.counterpart_id ? VERIFIED_MAP[food.counterpart_id] ?? null : null;
  const activePortion = typeof mode === 'number' ? food.portions?.[mode] : null;
  const effectiveGrams = activePortion ? round((count ?? 0) * activePortion.grams, 1) : (grams ?? 0);
  const macros = scaleFood(food, effectiveGrams);

  const cleanPortionText = (lbl: string) => lbl.replace(/\s*\(\d+(?:\.\d+)?\s*(?:g|ml)\)\s*$/i, '').trim();
  const portionLabel = activePortion
    ? `${count === 1 ? '' : `${count ?? 1} × `}${cleanPortionText(activePortion.label)} (${Math.round(effectiveGrams)}g)`
    : `${round(effectiveGrams, 1)} g`;

  const save = async () => {
    if (effectiveGrams <= 0) return;
    // Cache online search items locally so they appear offline next time
    if (food.source === 'barcode' || food.id.startsWith('usda-') || food.id.startsWith('off-')) {
      const existing = await saveRow<CustomFoodRow>('custom_foods', {
        id: food.id,
        name: food.name,
        brand: food.brand ?? null,
        barcode: food.barcode ?? null,
        state: food.state ?? 'prepared',
        kcal_100g: food.kcal_100g,
        protein_100g: food.protein_100g,
        carbs_100g: food.carbs_100g,
        fat_100g: food.fat_100g,
        fiber_100g: food.fiber_100g ?? null,
        serving_name: food.portions?.[0]?.label ?? null,
        serving_g: food.portions?.[0]?.grams ?? null,
        source: food.source,
      });
      void existing;
    }
    await addFoodEntries(dateKey, [
      {
        meal,
        name: food.name,
        brand: food.brand ?? null,
        state: food.state ?? null,
        grams: effectiveGrams,
        portion_label: portionLabel,
        ...macros,
        source: food.source,
        food_id: food.id,
      },
    ]);
    navigator.vibrate?.(30);
    onClose();
    onLogged?.();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Log portion">
      <div className="space-y-4">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-accent-dim px-2 py-0.5 text-[11px] font-semibold text-accent">
              {food.source === 'verified' ? '✓ Lab verified' : food.source === 'barcode' ? '📷 Packaged label' : food.source === 'label' ? '🏷️ Scanned label' : 'Custom'}
            </span>
            {food.state && (
              <span className="rounded-full border border-line bg-card2 px-2 py-0.5 text-[11px] uppercase text-muted">
                {food.state} weight
              </span>
            )}
          </div>
          <h4 className="mt-1.5 text-lg font-bold leading-snug">{food.name}</h4>
          <div className="text-xs text-muted">
            {food.brand ? `${food.brand} · ` : ''}Per 100g: {food.kcal_100g} kcal · {food.protein_100g}g P · {food.carbs_100g}g C · {food.fat_100g}g F
          </div>
        </div>

        {/* Raw vs Cooked 1-tap accuracy safeguard */}
        {counterpart && (
          <div className="rounded-xl border border-accent/30 bg-card2 p-2.5">
            <div className="mb-1.5 text-xs font-medium text-accent">⚖️ Did you weigh this raw/dry or cooked?</div>
            <div className="grid grid-cols-2 gap-2">
              {[food, counterpart]
                .sort((a) => (a.state === 'raw' ? -1 : 1))
                .map((item) => {
                  const active = item.id === food.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setFood(item);
                        setMode('grams');
                      }}
                      className={cx(
                        'rounded-lg border px-2.5 py-2 text-left text-xs transition',
                        active ? 'border-accent bg-accent text-black font-semibold' : 'border-line bg-card text-muted',
                      )}
                    >
                      <div className="capitalize">{item.state === 'raw' ? 'Raw / Uncooked' : 'Cooked / Ready'}</div>
                      <div className={cx('text-[11px]', active ? 'text-black/80' : 'text-muted')}>
                        {item.kcal_100g} kcal · {item.protein_100g}g P /100g
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* Live Macro Summary */}
        <div className="grid grid-cols-4 gap-2 rounded-2xl border border-line bg-card2 p-3 text-center">
          <div>
            <div className="text-[11px] text-muted">Calories</div>
            <div className="text-lg font-bold text-accent tabular-nums">{macros.kcal}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Protein</div>
            <div className="text-lg font-bold tabular-nums">{macros.protein}g</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Carbs</div>
            <div className="text-lg font-bold tabular-nums">{macros.carbs}g</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Fat</div>
            <div className="text-lg font-bold tabular-nums">{macros.fat}g</div>
          </div>
        </div>

        {/* Portion unit selector */}
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Unit / Portion</div>
          <div className="flex flex-wrap gap-1.5">
            <Chip active={mode === 'grams'} onClick={() => { setMode('grams'); setGrams(Math.round(effectiveGrams) || 100); }}>
              Grams (g)
            </Chip>
            {food.portions?.map((p, idx) => (
              <Chip key={idx} active={mode === idx} onClick={() => { setMode(idx); setCount(1); }}>
                {cleanPortionText(p.label)} ({p.grams}g)
              </Chip>
            ))}
          </div>
        </div>

        {mode === 'grams' ? (
          <div>
            <Stepper value={grams} onChange={setGrams} step={10} min={1} placeholder="100" />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[30, 50, 100, 150, 200, 250, 300].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrams(g)}
                  className={cx('rounded-lg border px-2.5 py-1 text-xs', grams === g ? 'border-accent text-accent' : 'border-line bg-card2 text-muted')}
                >
                  {g}g
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-1 text-xs text-muted">Quantity ({Math.round(effectiveGrams)}g total)</div>
            <Stepper value={count} onChange={setCount} step={0.5} min={0.25} placeholder="1" />
          </div>
        )}

        {/* Meal slot */}
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Meal</div>
          <div className="grid grid-cols-4 gap-1.5">
            {MEAL_SLOTS.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setMeal(s.key)}
                className={cx(
                  'rounded-xl border py-2 text-xs font-medium',
                  meal === s.key ? 'border-accent bg-accent text-black' : 'border-line bg-card2 text-muted',
                )}
              >
                {s.label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <Button className="w-full" size="lg" disabled={effectiveGrams <= 0} onClick={save}>
          <Check size={18} /> Log {macros.kcal} kcal
        </Button>
      </div>
    </Sheet>
  );
}

// ---------------- Main Add Food Hub Sheet ----------------

export function AddFoodSheet({
  open,
  onClose,
  dateKey,
  defaultMeal,
}: {
  open: boolean;
  onClose: () => void;
  dateKey: string;
  defaultMeal: MealSlot;
}) {
  const customFoods = useCustomFoods() ?? [];
  const savedMeals = useSavedMeals() ?? [];
  const foodDays = useFoodDays() ?? [];

  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'staples' | 'recent' | 'meals'>('staples');
  const [cat, setCat] = useState<string | null>(null);
  const [online, setOnline] = useState<FoodItem[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);

  const [picked, setPicked] = useState<{ food: FoodItem; grams?: number } | null>(null);
  const [loadingCode, setLoadingCode] = useState<string | null>(null);

  const selectFood = async (f: FoodItem, grams?: number) => {
    if (f.kcal_100g < 0 && f.barcode) {
      setLoadingCode(f.barcode);
      const full = await lookupBarcode(f.barcode).catch(() => null);
      setLoadingCode(null);
      if (full) setPicked({ food: full, grams });
      else {
        setNotFoundBarcode(f.barcode);
        setSubMode('custom');
      }
      return;
    }
    setPicked({ food: f, grams });
  };
  const [scannerOpen, setScannerOpen] = useState(false);
  const [subMode, setSubMode] = useState<null | 'label' | 'ai' | 'custom'>(null);
  const [notFoundBarcode, setNotFoundBarcode] = useState<string | null>(null);
  const [mealServings, setMealServings] = useState<Record<string, number>>({});

  // Build recently logged foods with their last-used gram weight
  const recentFoods = useMemo(() => {
    const map = new Map<string, { food: FoodItem; grams: number }>();
    const customMap = new Map(customFoods.map((c) => [c.id, c]));
    for (let i = foodDays.length - 1; i >= 0 && map.size < 25; i--) {
      const entries = foodDays[i].entries;
      for (let j = entries.length - 1; j >= 0; j--) {
        const e = entries[j];
        const key = e.food_id || e.name;
        if (map.has(key)) continue;
        const ref = (e.food_id && (VERIFIED_MAP[e.food_id] || customMap.get(e.food_id))) || null;
        if (ref) {
          map.set(key, { food: ref, grams: e.grams });
        } else if (e.grams > 0) {
          const f = 100 / e.grams;
          map.set(key, {
            food: {
              id: e.food_id || `hist-${key}`,
              name: e.name,
              brand: e.brand,
              state: e.state,
              kcal_100g: round(e.kcal * f, 1),
              protein_100g: round(e.protein * f, 1),
              carbs_100g: round(e.carbs * f, 1),
              fat_100g: round(e.fat * f, 1),
              fiber_100g: round(e.fiber * f, 1),
              source: e.source,
            },
            grams: e.grams,
          });
        }
      }
    }
    return [...map.values()];
  }, [foodDays, customFoods]);

  const localResults = useMemo(() => searchLocalFoods(q, customFoods, cat), [q, customFoods, cat]);

  // Debounced live search against Open Food Facts UK + USDA Lab Data
  useEffect(() => {
    if (!open || q.trim().length < 2) {
      setOnline([]);
      setSearchingOnline(false);
      return;
    }
    const ctrl = new AbortController();
    setSearchingOnline(true);
    const t = setTimeout(() => {
      searchOnlineFoods(q, ctrl.signal)
        .then((res) => {
          if (!ctrl.signal.aborted) {
            setOnline(res);
            setSearchingOnline(false);
          }
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setSearchingOnline(false);
        });
    }, 380);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, open]);

  const resetAndClose = () => {
    setQ('');
    setSubMode(null);
    setNotFoundBarcode(null);
    onClose();
  };

  const logSavedMeal = async (m: SavedMealRow) => {
    const mult = (mealServings[m.id] ?? 1) / Math.max(0.25, m.servings);
    await addFoodEntries(
      dateKey,
      m.items.map((it) => ({
        meal: defaultMeal,
        name: it.name,
        brand: m.name,
        state: it.state ?? null,
        grams: round(it.grams * mult, 1),
        portion_label: `${round(it.grams * mult, 0)}g (${m.name})`,
        kcal: Math.round(it.kcal * mult),
        protein: round(it.protein * mult, 1),
        carbs: round(it.carbs * mult, 1),
        fat: round(it.fat * mult, 1),
        fiber: round(it.fiber * mult, 1),
        source: 'recipe',
        food_id: it.food_id ?? null,
      })),
    );
    navigator.vibrate?.(30);
    resetAndClose();
  };

  return (
    <>
      <Sheet
        open={open && !scannerOpen && !picked}
        onClose={resetAndClose}
        tall={!subMode}
        title={
          subMode === 'label' ? 'Scan nutrition label'
          : subMode === 'ai' ? 'AI meal breakdown'
          : subMode === 'custom' ? 'Create custom food'
          : `Add to ${MEAL_SLOTS.find((s) => s.key === defaultMeal)?.label ?? 'Log'}`
        }
      >
        {subMode === 'label' ? (
          <ScanLabelForm
            barcode={notFoundBarcode}
            onCancel={() => { setSubMode(null); setNotFoundBarcode(null); }}
            onCreated={(food) => { setSubMode(null); setNotFoundBarcode(null); setPicked({ food }); }}
          />
        ) : subMode === 'custom' ? (
          <CustomFoodForm
            initialName={q}
            barcode={notFoundBarcode}
            onCancel={() => { setSubMode(null); setNotFoundBarcode(null); }}
            onCreated={(food) => { setSubMode(null); setNotFoundBarcode(null); setPicked({ food }); }}
          />
        ) : subMode === 'ai' ? (
          <AIMealForm
            dateKey={dateKey}
            defaultMeal={defaultMeal}
            onCancel={() => setSubMode(null)}
            onLogged={resetAndClose}
          />
        ) : (
          <>
            {/* 4 Fast Logging Actions */}
            <div className="grid grid-cols-4 gap-1.5 pb-3">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="flex flex-col items-center gap-1 rounded-xl border border-line bg-card2 py-2.5 text-[11px] font-medium active:border-accent"
              >
                <ScanBarcode size={18} className="text-accent" /> Barcode
              </button>
              <button
                type="button"
                onClick={() => setSubMode('label')}
                className="flex flex-col items-center gap-1 rounded-xl border border-line bg-card2 py-2.5 text-[11px] font-medium active:border-accent"
              >
                <Camera size={18} className="text-accent" /> Label OCR
              </button>
              <button
                type="button"
                onClick={() => setSubMode('ai')}
                className="flex flex-col items-center gap-1 rounded-xl border border-line bg-card2 py-2.5 text-[11px] font-medium active:border-accent"
              >
                <Sparkles size={18} className="text-accent" /> AI Meal
              </button>
              <button
                type="button"
                onClick={() => setSubMode('custom')}
                className="flex flex-col items-center gap-1 rounded-xl border border-line bg-card2 py-2.5 text-[11px] font-medium active:border-accent"
              >
                <Plus size={18} className="text-accent" /> Custom
              </button>
            </div>

            {/* Search Input */}
            <div className="sticky top-0 z-10 -mx-4 bg-card px-4 pb-2">
              <input
                value={q}
                onChange={(e) => { setQ(e.target.value); if (tab !== 'staples') setTab('staples'); }}
                placeholder="Search verified staples, UK brands, Indian dishes…"
                className="input"
              />
              {!q.trim() && (
                <div className="mt-2 grid grid-cols-3 rounded-xl bg-card2 p-1 text-xs font-semibold">
                  <button type="button" onClick={() => setTab('staples')} className={cx('rounded-lg py-1.5', tab === 'staples' ? 'bg-card text-white' : 'text-muted')}>
                    Staples
                  </button>
                  <button type="button" onClick={() => setTab('recent')} className={cx('rounded-lg py-1.5', tab === 'recent' ? 'bg-card text-white' : 'text-muted')}>
                    Recent ({recentFoods.length})
                  </button>
                  <button type="button" onClick={() => setTab('meals')} className={cx('rounded-lg py-1.5', tab === 'meals' ? 'bg-card text-white' : 'text-muted')}>
                    Saved Meals ({savedMeals.length})
                  </button>
                </div>
              )}
            </div>

            {tab === 'recent' && !q.trim() ? (
              recentFoods.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted">Foods you log will appear here for 1-tap repeat.</div>
              ) : (
                <div className="divide-y divide-line">
                  {recentFoods.map(({ food, grams }) => (
                    <FoodRow key={food.id} food={food} subExtra={`Last: ${grams}g`} onClick={() => selectFood(food, grams)} />
                  ))}
                </div>
              )
            ) : tab === 'meals' && !q.trim() ? (
              savedMeals.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted">
                  Log items into Breakfast, Lunch or Dinner, then tap <b>Save meal</b> on that meal card to create a 1-tap meal or multi-portion recipe!
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  {savedMeals.map((m) => {
                    const tot = sumMacros(m.items);
                    const perServingKcal = Math.round(tot.kcal / Math.max(1, m.servings));
                    const perServingP = round(tot.protein / Math.max(1, m.servings), 1);
                    const qty = mealServings[m.id] ?? 1;
                    return (
                      <Card key={m.id} className="p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{m.name}</div>
                            <div className="text-xs text-muted">
                              {m.servings > 1 ? `Recipe (${m.servings} servings) · ` : ''}
                              {perServingKcal} kcal · {perServingP}g P per serving
                            </div>
                          </div>
                          <button onClick={() => deleteRow('saved_meals', m.id)} className="p-1 text-muted" aria-label="Delete saved meal">
                            <Trash2 size={15} />
                          </button>
                        </div>
                        <div className="mt-2.5 flex items-center gap-2">
                          <div className="w-32">
                            <Stepper
                              value={qty}
                              step={0.5}
                              min={0.25}
                              compact
                              onChange={(v) => setMealServings({ ...mealServings, [m.id]: v ?? 1 })}
                            />
                          </div>
                          <span className="text-xs text-muted">serving(s)</span>
                          <Button size="sm" className="ml-auto" onClick={() => logSavedMeal(m)}>
                            Log {Math.round(perServingKcal * qty)} kcal
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )
            ) : (
              <>
                <div className="no-scrollbar -mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4">
                  <Chip active={!cat} onClick={() => setCat(null)}>All</Chip>
                  {CATEGORIES.map((c) => (
                    <Chip key={c} active={cat === c} onClick={() => setCat(cat === c ? null : c)}>{c}</Chip>
                  ))}
                </div>

                {localResults.length > 0 && (
                  <>
                    <div className="px-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Verified Staples & Saved ({localResults.length})
                    </div>
                    <div className="divide-y divide-line">
                      {localResults.slice(0, 40).map((f) => (
                        <FoodRow key={f.id} food={f} onClick={() => selectFood(f)} />
                      ))}
                    </div>
                  </>
                )}

                {q.trim().length >= 2 && (
                  <>
                    <div className="mt-3 flex items-center gap-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      <span>UK Groceries & USDA Lab ({online.length})</span>
                      {searchingOnline && <Loader2 size={12} className="animate-spin text-accent" />}
                    </div>
                    <div className="divide-y divide-line">
                      {online.map((f) => (
                        <FoodRow key={f.id} food={f} loading={loadingCode === f.barcode} onClick={() => selectFood(f)} />
                      ))}
                      {!searchingOnline && online.length === 0 && (
                        <div className="py-4 text-center text-xs text-muted">
                          No online matches for "{q}". Tap <b>Label OCR</b> or <b>Custom</b> above to add it.
                        </div>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}
      </Sheet>

      {scannerOpen && (
        <Suspense fallback={null}>
          <BarcodeScanner
            open={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onFound={(food) => {
              setScannerOpen(false);
              setPicked({ food });
            }}
            onNotFound={(code) => {
              setScannerOpen(false);
              setNotFoundBarcode(code);
              setSubMode('label');
            }}
          />
        </Suspense>
      )}

      <PortionSheet
        food={picked?.food ?? null}
        initialGrams={picked?.grams}
        open={!!picked}
        onClose={() => setPicked(null)}
        dateKey={dateKey}
        defaultMeal={defaultMeal}
        onLogged={resetAndClose}
      />
    </>
  );
}

function FoodRow({ food, subExtra, loading, onClick }: { food: FoodItem; subExtra?: string; loading?: boolean; onClick: () => void }) {
  const lazy = food.kcal_100g < 0;
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-1 py-2.5 text-left active:bg-card2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-medium">{food.name}</span>
          {food.state && food.state !== 'prepared' && (
            <span className={cx('shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase', food.state === 'raw' ? 'bg-sky-500/15 text-sky-300' : 'bg-amber-500/15 text-amber-300')}>
              {food.state}
            </span>
          )}
        </div>
        <div className="truncate text-xs text-muted">
          {food.brand ? `${food.brand} · ` : ''}
          {lazy ? 'Packaged · tap to load nutrition label' : `${food.protein_100g}g P · ${food.carbs_100g}g C · ${food.fat_100g}g F /100g`}
          {subExtra ? ` · ${subExtra}` : ''}
        </div>
      </div>
      <div className="shrink-0 text-right">
        {loading ? (
          <Loader2 size={16} className="animate-spin text-accent" />
        ) : lazy ? (
          <span className="rounded-lg bg-card2 px-2 py-1 text-[11px] text-accent">Load</span>
        ) : (
          <>
            <div className="text-sm font-bold tabular-nums">{Math.round(food.kcal_100g)}</div>
            <div className="text-[10px] text-muted">kcal/100g</div>
          </>
        )}
      </div>
    </button>
  );
}

// ---------------- Back-of-Pack Nutrition Label OCR ----------------

function ScanLabelForm({
  barcode,
  onCancel,
  onCreated,
}: {
  barcode: string | null;
  onCancel: () => void;
  onCreated: (food: FoodItem) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handlePhoto = async (file: File) => {
    setBusy(true);
    setErr(null);
    try {
      const compressed = await compressImage(file, 1280, 0.85);
      const res = await analyzeNutritionLabel(compressed);
      const saved = await saveRow<CustomFoodRow>('custom_foods', {
        id: barcode ? `off-${barcode}` : `lbl-${uid()}`,
        name: res.name || 'Scanned Label Food',
        brand: res.brand ?? null,
        barcode: barcode ?? null,
        state: 'prepared',
        kcal_100g: round(res.kcal_100g, 1),
        protein_100g: round(res.protein_100g, 1),
        carbs_100g: round(res.carbs_100g, 1),
        fat_100g: round(res.fat_100g, 1),
        fiber_100g: res.fiber_100g != null ? round(res.fiber_100g, 1) : null,
        serving_name: res.serving_name ?? null,
        serving_g: res.serving_g ?? null,
        source: 'label',
      });
      onCreated(customRowToFoodItem(saved));
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      {barcode && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
          Barcode <b>{barcode}</b> wasn't in Open Food Facts yet. Snap the nutrition table on the back of the packet (or enter it manually) and we'll save it to that barcode for next time!
        </div>
      )}
      {!cloudEnabled ? (
        <div className="rounded-xl bg-card2 p-3 text-sm text-muted">
          AI label OCR needs Supabase + Gemini configured (`analyze-food` function). You can enter the per-100g numbers directly using <b>Custom</b> instead.
        </div>
      ) : (
        <>
          <p className="text-sm text-muted">
            Take a clear close-up of the <b>Nutrition Information</b> table (per 100g). The AI extracts exact kcal (never confusing kJ with kcal), protein, carbs, fat, and fibre.
          </p>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && handlePhoto(e.target.files[0])} />
          <Button className="w-full py-8" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? <><Loader2 size={20} className="animate-spin" /> Reading nutrition table…</> : <><Camera size={20} /> Take photo of nutrition table</>}
          </Button>
        </>
      )}
      {err && <div className="rounded-xl bg-red-500/15 p-3 text-xs text-red-300">{err}</div>}
      <Button variant="secondary" className="w-full" onClick={onCancel}>Back</Button>
    </div>
  );
}

// ---------------- Manual Custom Food Form ----------------

function CustomFoodForm({
  initialName,
  barcode,
  onCancel,
  onCreated,
}: {
  initialName: string;
  barcode: string | null;
  onCancel: () => void;
  onCreated: (food: FoodItem) => void;
}) {
  const [name, setName] = useState(initialName);
  const [brand, setBrand] = useState('');
  const [basis, setBasis] = useState<'100g' | 'serving'>('100g');
  const [servingName, setServingName] = useState('1 serving');
  const [servingG, setServingG] = useState('100');
  const [state, setState] = useState<FoodState>('prepared');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');

  const sg = Number(servingG) || 100;
  const mult = basis === '100g' ? 1 : 100 / sg;
  const valid = name.trim().length > 0 && kcal !== '' && !isNaN(Number(kcal)) && sg > 0;

  const save = async () => {
    const saved = await saveRow<CustomFoodRow>('custom_foods', {
      id: barcode ? `off-${barcode}` : `cf-${uid()}`,
      name: name.trim(),
      brand: brand.trim() || null,
      barcode: barcode ?? null,
      state,
      kcal_100g: round(Number(kcal) * mult, 1),
      protein_100g: round((Number(protein) || 0) * mult, 1),
      carbs_100g: round((Number(carbs) || 0) * mult, 1),
      fat_100g: round((Number(fat) || 0) * mult, 1),
      fiber_100g: fiber ? round(Number(fiber) * mult, 1) : null,
      serving_name: basis === 'serving' || servingG !== '100' ? servingName.trim() || '1 serving' : null,
      serving_g: basis === 'serving' || servingG !== '100' ? sg : null,
      source: 'custom',
    });
    onCreated(customRowToFoodItem(saved));
  };

  return (
    <div className="space-y-3">
      <Field label="Food name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tesco High Protein Pudding" /></Field>
      <Field label="Brand (optional)"><input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="e.g. Tesco, Homemade" /></Field>
      <div className="flex items-center justify-between text-xs text-muted">
        <span>Enter values per:</span>
        <span className="flex gap-1.5">
          <Chip active={basis === '100g'} onClick={() => setBasis('100g')}>Per 100g</Chip>
          <Chip active={basis === 'serving'} onClick={() => setBasis('serving')}>Per serving</Chip>
        </span>
      </div>
      {basis === 'serving' && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Serving label"><input className="input" value={servingName} onChange={(e) => setServingName(e.target.value)} placeholder="1 pot / 1 bar" /></Field>
          <Field label="Serving weight (g)"><input className="input" inputMode="decimal" value={servingG} onChange={(e) => setServingG(e.target.value)} /></Field>
        </div>
      )}
      <div className="flex gap-1.5">
        {(['prepared', 'raw', 'cooked'] as FoodState[]).map((st) => (
          <Chip key={st} active={state === st} onClick={() => setState(st)}>{st === 'prepared' ? 'Ready to eat' : st}</Chip>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Calories (kcal)"><input className="input" inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="e.g. 150" /></Field>
        <Field label="Protein (g)"><input className="input" inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} placeholder="e.g. 20" /></Field>
        <Field label="Carbs (g)"><input className="input" inputMode="decimal" value={carbs} onChange={(e) => setCarbs(e.target.value)} placeholder="e.g. 12" /></Field>
        <Field label="Fat (g)"><input className="input" inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} placeholder="e.g. 3" /></Field>
      </div>
      <Field label="Fibre (g, optional)"><input className="input" inputMode="decimal" value={fiber} onChange={(e) => setFiber(e.target.value)} placeholder="e.g. 2" /></Field>
      <div className="flex gap-2 pt-2">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>Cancel</Button>
        <Button className="flex-1" disabled={!valid} onClick={save}>Continue</Button>
      </div>
    </div>
  );
}

// ---------------- AI Restaurant / Unweighed Meal Breakdown ----------------

function AIMealForm({
  dateKey,
  defaultMeal,
  onCancel,
  onLogged,
}: {
  dateKey: string;
  defaultMeal: MealSlot;
  onCancel: () => void;
  onLogged: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [desc, setDesc] = useState('');
  const [oil, setOil] = useState<'light' | 'home' | 'restaurant'>('home');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [items, setItems] = useState<(AIMealItem & { baseGrams: number })[] | null>(null);
  const [notes, setNotes] = useState('');
  const [conf, setConf] = useState(20);

  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await analyzeMealWithAI({ photo, description: desc, oilLevel: oil });
      setItems(res.items.map((it) => ({ ...it, baseGrams: Math.max(1, it.grams) })));
      setNotes(res.notes);
      setConf(res.confidence_pct || 20);
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };

  const adjustItemGrams = (idx: number, newGrams: number) => {
    if (!items) return;
    setItems(
      items.map((it, i) => {
        if (i !== idx) return it;
        const g = Math.max(0, newGrams);
        const ratio = g / Math.max(1, it.grams || it.baseGrams);
        return {
          ...it,
          grams: g,
          kcal: Math.round(it.kcal * ratio),
          protein: round(it.protein * ratio, 1),
          carbs: round(it.carbs * ratio, 1),
          fat: round(it.fat * ratio, 1),
          fiber: round((it.fiber ?? 0) * ratio, 1),
        };
      }),
    );
  };

  const logAll = async () => {
    if (!items?.length) return;
    await addFoodEntries(
      dateKey,
      items
        .filter((it) => it.grams > 0)
        .map((it) => ({
          meal: defaultMeal,
          name: it.name,
          brand: 'AI Estimate',
          state: 'cooked',
          grams: round(it.grams, 0),
          portion_label: `~${Math.round(it.grams)}g (±${conf}%)`,
          kcal: Math.round(it.kcal),
          protein: round(it.protein, 1),
          carbs: round(it.carbs, 1),
          fat: round(it.fat, 1),
          fiber: round(it.fiber ?? 0, 1),
          source: 'ai',
          confidence_pct: conf,
        })),
    );
    navigator.vibrate?.(30);
    onLogged();
  };

  const tot = items ? sumMacros(items) : null;

  return (
    <div className="space-y-3">
      {!items ? (
        <>
          <div className="rounded-xl bg-card2 p-3 text-xs leading-relaxed text-muted">
            Best for <b>restaurants, takeaways, canteens or someone else's cooking</b> when you can't weigh ingredients. Snap a photo and/or type what's on the plate, and pick the cooking oil level.
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const b = await compressImage(f, 1024);
              setPhoto(b);
              setPreview(URL.createObjectURL(b));
            }}
          />
          {preview ? (
            <img src={preview} alt="Meal" className="mx-auto max-h-48 rounded-xl" onClick={() => fileRef.current?.click()} />
          ) : (
            <Button variant="secondary" className="w-full py-5" onClick={() => fileRef.current?.click()}>
              <Camera size={18} /> Add meal photo (optional)
            </Button>
          )}
          <Field label="Describe the meal & portion size">
            <textarea
              rows={2}
              className="input"
              placeholder="e.g. 2 tandoori rotis, 1 bowl home chicken curry, small cucumber raita"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
          </Field>
          <div>
            <div className="mb-1.5 text-xs text-muted">Cooking oil / ghee / butter level (biggest hidden calorie factor)</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ['light', 'Light / Air-fried'],
                ['home', 'Home-cooked'],
                ['restaurant', 'Restaurant'],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setOil(k)}
                  className={cx(
                    'rounded-xl border py-2 text-xs font-medium',
                    oil === k ? 'border-accent bg-accent text-black' : 'border-line bg-card2 text-muted',
                  )}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          {err && <div className="rounded-xl bg-red-500/15 p-3 text-xs text-red-300">{err}</div>}
          <div className="flex gap-2 pt-1">
            <Button variant="secondary" onClick={onCancel}>Back</Button>
            <Button className="flex-1" disabled={busy || (!photo && !desc.trim())} onClick={run}>
              {busy ? <><Loader2 size={18} className="animate-spin" /> Estimating…</> : <><Sparkles size={18} /> Analyse meal</>}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="rounded-xl border border-accent/40 bg-accent-dim p-3 text-center">
            <div className="text-xs text-muted">Estimated total (±{conf}% range: {Math.round(tot!.kcal * (1 - conf / 100))}–{Math.round(tot!.kcal * (1 + conf / 100))} kcal)</div>
            <div className="text-2xl font-bold">{tot!.kcal} kcal · {tot!.protein}g P</div>
            <div className="text-xs text-muted">{tot!.carbs}g C · {tot!.fat}g F · {tot!.fiber}g Fibre</div>
            {notes && <div className="mt-1 text-xs text-white/80">{notes}</div>}
          </div>
          <div className="text-xs text-muted">Tweak any gram estimate below before logging:</div>
          <div className="space-y-2">
            {items.map((it, idx) => (
              <Card key={idx} className="flex items-center gap-2 p-2.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{it.name}</div>
                  <div className="text-xs text-muted">{it.kcal} kcal · {it.protein}g P</div>
                </div>
                <div className="w-28">
                  <Stepper value={Math.round(it.grams)} step={15} decimals={false} compact onChange={(v) => adjustItemGrams(idx, v ?? 0)} />
                  <div className="text-center text-[10px] text-muted">grams</div>
                </div>
                <button onClick={() => setItems(items.filter((_, i) => i !== idx))} className="p-1 text-muted" aria-label="Remove item">
                  <Trash2 size={15} />
                </button>
              </Card>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="secondary" onClick={() => setItems(null)}>Re-analyse</Button>
            <Button className="flex-1" disabled={!items.length} onClick={logAll}>Log {tot!.kcal} kcal</Button>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- Save Meal / Recipe Sheet ----------------

export function SaveMealSheet({
  open,
  onClose,
  entries,
  defaultName,
}: {
  open: boolean;
  onClose: () => void;
  entries: FoodLogEntry[];
  defaultName: string;
}) {
  const [name, setName] = useState(defaultName);
  const [servings, setServings] = useState<number | null>(1);

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setServings(1);
    }
  }, [open, defaultName]);

  const tot = sumMacros(entries);
  const s = Math.max(1, servings ?? 1);

  const save = async () => {
    if (!name.trim() || !entries.length) return;
    await saveRow<SavedMealRow>('saved_meals', {
      id: uid(),
      name: name.trim(),
      servings: s,
      items: entries.map((e) => ({
        name: e.name,
        brand: e.brand ?? null,
        state: e.state ?? null,
        grams: e.grams,
        portion_label: e.portion_label,
        kcal: e.kcal,
        protein: e.protein,
        carbs: e.carbs,
        fat: e.fat,
        fiber: e.fiber,
        food_id: e.food_id ?? null,
      })),
    });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Save as meal / recipe">
      <div className="space-y-4">
        <Field label="Meal or recipe name">
          <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Morning Protein Oats, Chicken Curry Pot" />
        </Field>
        <Field label="How many servings do these ingredients make?">
          <Stepper value={servings} onChange={setServings} step={1} min={1} decimals={false} />
          <p className="mt-1 text-xs text-muted">
            Keep <b>1</b> for a single meal. Set e.g. <b>4</b> if you logged a whole pot of curry — next time you can log 1 serving ({Math.round(tot.kcal / s)} kcal · {round(tot.protein / s, 1)}g P).
          </p>
        </Field>
        <Button className="w-full" size="lg" disabled={!name.trim()} onClick={save}>
          <Utensils size={18} /> Save ({Math.round(tot.kcal / s)} kcal / serving)
        </Button>
      </div>
    </Sheet>
  );
}

// ---------------- Nutrition Goal & TDEE Settings Sheet ----------------

export function NutritionGoalSheet({
  open,
  onClose,
  settings,
  tdee,
  todayWorkoutKcal,
}: {
  open: boolean;
  onClose: () => void;
  settings: SettingsRow;
  tdee: TdeeInfo;
  todayWorkoutKcal: number;
}) {
  const [goal, setGoal] = useState<NutritionGoal>(settings.nutrition_goal ?? 'cut');
  const [eatBack, setEatBack] = useState(settings.eat_back_workout_kcal !== false);
  const [customKcal, setCustomKcal] = useState(String(settings.custom_kcal ?? 2000));
  const [customP, setCustomP] = useState(String(settings.custom_protein_g ?? 150));
  const [waterGoal, setWaterGoal] = useState<number | null>(settings.water_goal_ml ?? 2500);

  useEffect(() => {
    if (!open) return;
    setGoal(settings.nutrition_goal ?? 'cut');
    setEatBack(settings.eat_back_workout_kcal !== false);
    setCustomKcal(String(settings.custom_kcal ?? 2000));
    setCustomP(String(settings.custom_protein_g ?? 150));
    setWaterGoal(settings.water_goal_ml ?? 2500);
  }, [open, settings]);

  const save = async () => {
    await saveRow<SettingsRow>('settings', {
      ...settings,
      id: 'settings',
      nutrition_goal: goal,
      eat_back_workout_kcal: eatBack,
      custom_kcal: goal === 'custom' ? Number(customKcal) || 2000 : settings.custom_kcal ?? null,
      custom_protein_g: goal === 'custom' ? Number(customP) || 150 : settings.custom_protein_g ?? null,
      water_goal_ml: waterGoal ?? 2500,
    });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Nutrition goal & TDEE">
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-card2 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">
              {tdee.isAdaptive ? '⚡ Adaptive TDEE (Calibrated to You)' : '📐 Formula TDEE (Baseline)'}
            </span>
            <span className="font-bold text-accent">{tdee.restTdee} kcal rest</span>
          </div>
          <p className="mt-1 text-muted">
            {tdee.isAdaptive
              ? `Calculated from ${tdee.completeDays28} logged food days + your smoothed scale weight trend over the last 4 weeks.`
              : `Using Mifflin-St Jeor + activity (${tdee.completeDays28}/10 complete food days logged toward unlocking personal Adaptive TDEE).`}
            {todayWorkoutKcal > 0 && ` Today's training adds +${Math.round(todayWorkoutKcal)} active kcal.`}
          </p>
        </div>

        <div className="space-y-2">
          {(Object.keys(GOAL_INFO) as NutritionGoal[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGoal(g)}
              className={cx(
                'block w-full rounded-xl border p-3 text-left transition',
                goal === g ? 'border-accent bg-accent-dim' : 'border-line bg-card2',
              )}
            >
              <div className="flex items-center justify-between font-semibold">
                <span>{GOAL_INFO[g].label}</span>
                {g !== 'custom' && (
                  <span className="text-xs text-accent">
                    {GOAL_INFO[g].delta === 0 ? 'Maintenance' : `${GOAL_INFO[g].delta > 0 ? '+' : ''}${GOAL_INFO[g].delta} kcal`}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs text-muted">{GOAL_INFO[g].desc}</div>
            </button>
          ))}
        </div>

        {goal === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Base daily kcal"><input className="input" inputMode="numeric" value={customKcal} onChange={(e) => setCustomKcal(e.target.value)} /></Field>
            <Field label="Daily protein (g)"><input className="input" inputMode="numeric" value={customP} onChange={(e) => setCustomP(e.target.value)} /></Field>
          </div>
        )}

        <button
          type="button"
          onClick={() => setEatBack(!eatBack)}
          className="flex w-full items-center gap-3 rounded-xl border border-line bg-card2 p-3 text-left"
        >
          <Flame size={20} className={eatBack ? 'text-orange-400' : 'text-muted'} />
          <div className="flex-1">
            <div className="text-sm font-semibold">Adjust target on workout days</div>
            <div className="text-xs text-muted">Adds active gym calories burned on days you train instead of averaging across rest days</div>
          </div>
          <span className={cx('flex h-6 w-6 items-center justify-center rounded-md border-2', eatBack ? 'border-accent bg-accent text-black' : 'border-zinc-400')}>
            {eatBack && <Check size={15} strokeWidth={3} />}
          </span>
        </button>

        <Field label="Daily water goal (ml)">
          <Stepper value={waterGoal} onChange={setWaterGoal} step={250} min={1000} decimals={false} />
        </Field>

        <Button className="w-full" size="lg" onClick={save}>Save nutrition settings</Button>
      </div>
    </Sheet>
  );
}
