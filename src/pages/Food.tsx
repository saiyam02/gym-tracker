import { BookmarkPlus, ChevronLeft, ChevronRight, Copy, Droplets, Flame, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { CalorieRing } from '../components/CalorieRing';
import { AddFoodSheet, NutritionGoalSheet, SaveMealSheet } from '../components/FoodLogSheets';
import { Stepper } from '../components/Stepper';
import { Button, Card, cx, Page, SectionTitle, Sheet } from '../components/ui';
import { profileComplete } from '../lib/body';
import {
  addFoodEntries,
  addWaterMl,
  defaultMealSlot,
  GOAL_INFO,
  MEAL_SLOTS,
  removeFoodEntry,
  sumMacros,
  updateFoodEntry,
  useFoodDay,
} from '../lib/nutrition';
import { dayKey, round } from '../lib/stats';
import { useStats } from '../lib/useStats';
import type { Allergy, DietType, FoodLogEntry, MealSlot } from '../types';

type IdeaTag = 'meat' | 'fish' | 'shellfish' | 'eggs' | 'dairy' | 'soy' | 'gluten' | 'peanuts' | 'nuts';
const PROTEIN_IDEAS: { name: string; p: number; tags: IdeaTag[] }[] = [
  { name: 'Chicken breast 150 g', p: 46, tags: ['meat'] },
  { name: 'Prawns 150 g', p: 30, tags: ['shellfish'] },
  { name: 'Tofu (firm) 200 g', p: 26, tags: ['soy'] },
  { name: 'Tuna, 1 tin', p: 25, tags: ['fish'] },
  { name: 'Seitan 100 g', p: 25, tags: ['gluten'] },
  { name: 'Cottage cheese 200 g', p: 22, tags: ['dairy'] },
  { name: 'Whey shake', p: 22, tags: ['dairy'] },
  { name: 'Pea protein shake', p: 22, tags: [] },
  { name: 'Lentils (cooked) 250 g', p: 22, tags: [] },
  { name: 'Greek yoghurt 0% 200 g', p: 20, tags: ['dairy'] },
  { name: 'Tempeh 100 g', p: 20, tags: ['soy'] },
  { name: '3 eggs', p: 19, tags: ['eggs'] },
  { name: 'Paneer 100 g', p: 18, tags: ['dairy'] },
  { name: 'Chickpeas (cooked) 250 g', p: 18, tags: [] },
  { name: 'Edamame 150 g', p: 17, tags: ['soy'] },
];

const DIET_EXCLUDES: Record<DietType, IdeaTag[]> = {
  anything: [],
  halal: [],
  pescatarian: ['meat'],
  vegetarian: ['meat', 'fish', 'shellfish', 'eggs'],
  eggetarian: ['meat', 'fish', 'shellfish'],
  vegan: ['meat', 'fish', 'shellfish', 'eggs', 'dairy'],
};

/** Top 4 high-protein foods that fit the user's diet and avoid their allergies. */
function proteinIdeasFor(diet: DietType, allergies: Allergy[]) {
  const blocked = new Set<string>([...DIET_EXCLUDES[diet], ...allergies]);
  return PROTEIN_IDEAS.filter((i) => !i.tags.some((t) => blocked.has(t))).slice(0, 4);
}

function shiftDateKey(dk: string, deltaDays: number) {
  const d = new Date(dk + 'T12:00:00');
  d.setDate(d.getDate() + deltaDays);
  return dayKey(d);
}

function formatDateHeading(dk: string) {
  const today = dayKey(new Date());
  if (dk === today) return 'Today';
  if (dk === shiftDateKey(today, -1)) return 'Yesterday';
  if (dk === shiftDateKey(today, 1)) return 'Tomorrow';
  return new Date(dk + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function Food() {
  const [dateKey, setDateKey] = useState(() => dayKey(new Date()));
  const day = useFoodDay(dateKey);
  const prevDay = useFoodDay(shiftDateKey(dateKey, -1));
  const { settings, hasWeight, tdee, targetsForDay, workoutKcalByDay, foodDays } = useStats();

  const [addOpen, setAddOpen] = useState(false);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const [activeMeal, setActiveMeal] = useState<MealSlot>(() => defaultMealSlot());
  const [goalOpen, setGoalOpen] = useState(false);
  const [saveMealSlot, setSaveMealSlot] = useState<MealSlot | null>(null);
  const [editingEntry, setEditingEntry] = useState<FoodLogEntry | null>(null);
  const [editGrams, setEditGrams] = useState<number | null>(null);

  const entries = day?.entries ?? [];
  const totals = sumMacros(entries);
  const targets = targetsForDay(dateKey);
  const gymKcal = Math.round(workoutKcalByDay.get(dateKey) ?? 0);
  const remaining = targets.kcal - totals.kcal;
  const pct = Math.min(1.15, totals.kcal / Math.max(1, targets.kcal));
  const waterMl = day?.water_ml ?? 0;
  // after 2pm on today, if protein is well short, suggest foods that fit the user's diet & allergies
  const isToday = dateKey === dayKey(new Date());
  const proteinIdeas =
    isToday && new Date().getHours() >= 14 && totals.protein < targets.protein * 0.6 && targets.protein - totals.protein >= 25
      ? proteinIdeasFor(settings.diet_type ?? 'anything', settings.allergies ?? [])
      : [];

  const openAdd = (slot: MealSlot) => {
    setActiveMeal(slot);
    setAddOpen(true);
  };

  // Home's "+ Log lunch" / checklist opens the sheet directly and returns to Home when closed
  const loc = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const st = loc.state as { openAdd?: MealSlot; returnTo?: string } | null;
    if (!st?.openAdd) return;
    setReturnTo(st.returnTo ?? null);
    openAdd(st.openAdd);
    navigate(loc.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.state]);

  const closeAdd = () => {
    setAddOpen(false);
    if (returnTo) {
      const dest = returnTo;
      setReturnTo(null);
      navigate(dest, { replace: true });
    }
  };

  const copyFromYesterday = async (slot: MealSlot) => {
    const yesterdayEntries = (prevDay?.entries ?? []).filter((e) => e.meal === slot);
    if (!yesterdayEntries.length) return;
    await addFoodEntries(
      dateKey,
      yesterdayEntries.map(({ id: _i, logged_at: _l, ...rest }) => rest),
    );
    navigator.vibrate?.(30);
  };

  const saveEntryEdit = async () => {
    if (!editingEntry || editGrams == null || editGrams <= 0) return;
    const ratio = editGrams / Math.max(0.1, editingEntry.grams);
    await updateFoodEntry(dateKey, editingEntry.id, {
      grams: round(editGrams, 1),
      portion_label: `${round(editGrams, 1)} g`,
      kcal: Math.round(editingEntry.kcal * ratio),
      protein: round(editingEntry.protein * ratio, 1),
      carbs: round(editingEntry.carbs * ratio, 1),
      fat: round(editingEntry.fat * ratio, 1),
      fiber: round(editingEntry.fiber * ratio, 1),
    });
    setEditingEntry(null);
  };

  // 7-day history chart ending on dateKey
  const weekBars = Array.from({ length: 7 }, (_, i) => {
    const dk = shiftDateKey(dateKey, -(6 - i));
    const fd = foodDays.find((f) => f.id === dk);
    const m = fd ? sumMacros(fd.entries) : { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    return {
      label: new Date(dk + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' }),
      kcal: m.kcal,
      protein: m.protein,
    };
  });

  return (
    <Page>
      {/* Header + Goal Switcher */}
      <div className="mb-3 flex items-center justify-between pt-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Nutrition</h1>
          <div className="text-xs text-muted">
            {tdee.isAdaptive ? '⚡ Adaptive TDEE active' : '📐 Formula TDEE'} · {GOAL_INFO[targets.goal].label}
          </div>
        </div>
        <button
          onClick={() => setGoalOpen(true)}
          className="flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold text-accent active:bg-card2"
        >
          <SlidersHorizontal size={14} /> Goal
        </button>
      </div>

      {/* Date switcher */}
      <div className="mb-3 flex items-center justify-between rounded-2xl border border-line bg-card px-2 py-1.5">
        <button onClick={() => setDateKey(shiftDateKey(dateKey, -1))} className="rounded-xl p-2 active:bg-card2" aria-label="Previous day">
          <ChevronLeft size={20} />
        </button>
        <button onClick={() => setDateKey(dayKey(new Date()))} className="text-sm font-bold">
          {formatDateHeading(dateKey)}
        </button>
        <button onClick={() => setDateKey(shiftDateKey(dateKey, 1))} className="rounded-xl p-2 active:bg-card2" aria-label="Next day">
          <ChevronRight size={20} />
        </button>
      </div>

      {(!profileComplete(settings) || !hasWeight) && (
        <Link to="/body">
          <Card className="mb-3 border-accent/40 bg-accent-dim p-3 text-xs">
            <b>Tip for maximum accuracy:</b> complete your Body profile & weigh-in so calorie and protein targets match your exact body. →
          </Card>
        </Link>
      )}

      {/* Main Calorie + Macro Card */}
      <Card className="p-4">
        <div className="flex items-center gap-4">
          <CalorieRing pct={pct} remaining={remaining} />
          <div className="flex-1 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Target</span>
              <span className="font-semibold tabular-nums">{targets.kcal.toLocaleString()} kcal</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Eaten</span>
              <span className="font-semibold tabular-nums">{totals.kcal.toLocaleString()} kcal</span>
            </div>
            {targets.eatBack && gymKcal > 0 && (
              <div className="flex items-center justify-between text-xs text-orange-300">
                <span className="flex items-center gap-1"><Flame size={12} /> Workout bonus</span>
                <span>+{gymKcal} kcal included</span>
              </div>
            )}
          </div>
        </div>

        {/* 4 Macro Bars */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
          <MacroBar label="Protein" cur={totals.protein} target={targets.protein} color="bg-accent" highlight />
          <MacroBar label="Carbs" cur={totals.carbs} target={targets.carbs} color="bg-sky-400" />
          <MacroBar label="Fat" cur={totals.fat} target={targets.fat} color="bg-amber-400" />
          <MacroBar label="Fibre" cur={totals.fiber} target={targets.fiber} color="bg-emerald-400" />
        </div>
      </Card>

      {targets.safetyNote && (
        <div className="mt-3 rounded-xl border border-sky-400/40 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">🩺 {targets.safetyNote}</div>
      )}

      {proteinIdeas.length > 0 && (
        <Card className="mt-3 p-3">
          <div className="text-sm font-semibold">
            💡 {Math.round(targets.protein - totals.protein)} g protein to go — easy wins
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {proteinIdeas.map((i) => (
              <span key={i.name} className="rounded-full bg-card2 px-2.5 py-1 text-xs">
                {i.name} <b className="text-accent">{i.p}g</b>
              </span>
            ))}
          </div>
          {!settings.diet_type && <div className="mt-1.5 text-[11px] text-muted">Tip: set your diet & allergies in Body → Profile for tailored ideas.</div>}
        </Card>
      )}

      {/* Quick Log Button */}
      <Button size="lg" className="mt-3 w-full" onClick={() => openAdd(defaultMealSlot())}>
        <Plus size={20} /> Log food
      </Button>

      {/* Meal Slots */}
      <div className="mt-4 space-y-3">
        {MEAL_SLOTS.map((slot) => {
          const slotEntries = entries.filter((e) => e.meal === slot.key);
          const slotMacros = sumMacros(slotEntries);
          const yesterdayHas = (prevDay?.entries ?? []).some((e) => e.meal === slot.key);

          return (
            <Card key={slot.key} className="p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{slot.label}</div>
                  <div className="text-xs text-muted">
                    {slotEntries.length ? `${slotMacros.kcal} kcal · ${slotMacros.protein}g P · ${slotMacros.carbs}g C · ${slotMacros.fat}g F` : slot.sub}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {slotEntries.length > 0 && (
                    <button
                      onClick={() => setSaveMealSlot(slot.key)}
                      title="Save as reusable meal/recipe"
                      aria-label={`Save ${slot.label} as meal`}
                      className="rounded-xl p-2 text-muted active:bg-card2 active:text-white"
                    >
                      <BookmarkPlus size={17} />
                    </button>
                  )}
                  <button
                    onClick={() => openAdd(slot.key)}
                    className="flex items-center gap-1 rounded-xl bg-card2 px-3 py-1.5 text-xs font-semibold text-accent active:scale-95"
                  >
                    <Plus size={15} /> Add
                  </button>
                </div>
              </div>

              {slotEntries.length === 0 && yesterdayHas && (
                <button
                  onClick={() => copyFromYesterday(slot.key)}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line py-2 text-xs text-muted active:bg-card2 active:text-white"
                >
                  <Copy size={13} /> Copy yesterday's {slot.label.toLowerCase()}
                </button>
              )}

              {slotEntries.length > 0 && (
                <div className="mt-2 divide-y divide-line border-t border-line">
                  {slotEntries.map((e) => (
                    <div key={e.id} className="flex items-center gap-2 py-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEntry(e);
                          setEditGrams(e.grams);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-sm font-medium">{e.name}</div>
                        <div className="truncate text-xs text-muted">
                          {e.portion_label} · {e.protein}g P · {e.carbs}g C · {e.fat}g F
                        </div>
                      </button>
                      <div className="shrink-0 text-right text-sm font-semibold tabular-nums">{e.kcal}</div>
                      <button
                        type="button"
                        onClick={() => removeFoodEntry(dateKey, e.id)}
                        aria-label={`Remove ${e.name}`}
                        className="rounded-lg p-1.5 text-muted active:bg-card2 active:text-red-400"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Water Tracker */}
      <SectionTitle>Hydration</SectionTitle>
      <Card className="p-3">
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-1.5 font-semibold">
            <Droplets size={17} className="text-sky-400" /> {(waterMl / 1000).toFixed(2)} / {(targets.water_ml / 1000).toFixed(1)} L
          </span>
          <span className="text-xs text-muted">{Math.round((waterMl / Math.max(1, targets.water_ml)) * 100)}%</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-card2">
          <div className="h-full bg-sky-400 transition-all" style={{ width: `${Math.min(100, (waterMl / Math.max(1, targets.water_ml)) * 100)}%` }} />
        </div>
        <div className="mt-2.5 flex gap-2">
          <Button variant="secondary" size="sm" className="flex-1" onClick={() => addWaterMl(dateKey, 250)}>+250 ml</Button>
          <Button variant="secondary" size="sm" className="flex-1" onClick={() => addWaterMl(dateKey, 500)}>+500 ml</Button>
          {waterMl > 0 && (
            <Button variant="ghost" size="sm" onClick={() => addWaterMl(dateKey, -250)}>−250</Button>
          )}
        </div>
      </Card>

      {/* 7-Day Calorie Consistency */}
      <SectionTitle>Last 7 days (kcal vs target)</SectionTitle>
      <Card className="px-2 pb-2 pt-4">
        <div className="h-36">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weekBars} margin={{ left: 4, right: 4, top: 6, bottom: 0 }}>
              <XAxis dataKey="label" tick={{ fill: '#8b8b96', fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: '#ffffff08' }} contentStyle={{ background: '#1d1d22', border: '1px solid #2a2a31', borderRadius: 12 }} />
              <ReferenceLine y={targets.kcal} stroke="#8b8b96" strokeDasharray="4 4" />
              <Bar dataKey="kcal" name="Calories" fill="#c6f432" radius={[6, 6, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Sheets */}
      <AddFoodSheet open={addOpen} onClose={closeAdd} dateKey={dateKey} defaultMeal={activeMeal} />

      <NutritionGoalSheet
        open={goalOpen}
        onClose={() => setGoalOpen(false)}
        settings={settings}
        tdee={tdee}
        todayWorkoutKcal={gymKcal}
      />

      <SaveMealSheet
        open={!!saveMealSlot}
        onClose={() => setSaveMealSlot(null)}
        entries={saveMealSlot ? entries.filter((e) => e.meal === saveMealSlot) : []}
        defaultName={saveMealSlot ? `My ${MEAL_SLOTS.find((s) => s.key === saveMealSlot)?.label}` : ''}
      />

      <Sheet open={!!editingEntry} onClose={() => setEditingEntry(null)} title={editingEntry?.name}>
        {editingEntry && (
          <div className="space-y-4">
            <div className="text-xs text-muted">Adjust gram amount:</div>
            <Stepper value={editGrams} onChange={setEditGrams} step={10} min={1} />
            {editGrams != null && editGrams > 0 && (
              <div className="text-center text-sm">
                <b>{Math.round((editingEntry.kcal * editGrams) / Math.max(0.1, editingEntry.grams))} kcal</b> ·{' '}
                {round((editingEntry.protein * editGrams) / Math.max(0.1, editingEntry.grams), 1)}g protein
              </div>
            )}
            <Button className="w-full" size="lg" onClick={saveEntryEdit}>Update portion</Button>
          </div>
        )}
      </Sheet>
    </Page>
  );
}

function MacroBar({
  label,
  cur,
  target,
  color,
  highlight,
}: {
  label: string;
  cur: number;
  target: number;
  color: string;
  highlight?: boolean;
}) {
  const pct = Math.min(100, (cur / Math.max(1, target)) * 100);
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className={highlight ? 'font-semibold text-white' : 'text-muted'}>{label}</span>
        <span className="tabular-nums text-muted">
          <b className="text-white">{Math.round(cur)}</b>/{target}g
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-card2">
        <div className={cx('h-full rounded-full transition-all', color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
