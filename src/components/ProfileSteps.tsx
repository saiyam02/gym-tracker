import { useState, type ReactNode } from 'react';
import { ACTIVITY_LABEL, ETHNICITY_LABEL, safePace } from '../lib/body';
import { updateSettings } from '../lib/hooks';
import { round, toDisplay, toKg } from '../lib/stats';
import type { Activity, Allergy, DietType, Ethnicity, HealthFlag, SettingsRow } from '../types';
import { Button, cx } from './ui';

// ---------------- labels ----------------

export const DIET_LABEL: Record<DietType, string> = {
  anything: 'No restrictions',
  vegetarian: 'Vegetarian',
  eggetarian: 'Vegetarian + eggs',
  vegan: 'Vegan',
  pescatarian: 'Pescatarian',
  halal: 'Halal',
};

export const ALLERGY_LABEL: Record<Allergy, string> = {
  dairy: 'Dairy / lactose',
  eggs: 'Eggs',
  nuts: 'Tree nuts',
  peanuts: 'Peanuts',
  gluten: 'Gluten',
  soy: 'Soy',
  fish: 'Fish',
  shellfish: 'Shellfish',
};

export const HEALTH_LABEL: Record<HealthFlag, { label: string; femaleOnly?: boolean }> = {
  pregnant: { label: 'Pregnant', femaleOnly: true },
  breastfeeding: { label: 'Breastfeeding', femaleOnly: true },
  diabetes: { label: 'Diabetes' },
  heart: { label: 'Heart or blood-pressure condition' },
  eating_disorder: { label: 'History of an eating disorder' },
  injury: { label: 'Current injury or pain' },
};

// ---------------- shared bits ----------------

export function StepHeader({ emoji, title, sub }: { emoji: string; title: string; sub?: ReactNode }) {
  return (
    <div className="mb-5">
      <div className="text-4xl">{emoji}</div>
      <h2 className="mt-2 text-2xl font-bold tracking-tight">{title}</h2>
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
    </div>
  );
}

export function OptionList<T extends string>({ options, value, onChange }: { options: [T, ReactNode][]; value: T | null; onChange: (v: T) => void }) {
  return (
    <div className="space-y-1.5">
      {options.map(([k, label]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          className={cx('block w-full rounded-xl border px-3 py-2.5 text-left text-sm', value === k ? 'border-accent bg-accent-dim' : 'border-line bg-card2')}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function ChipGroup<T extends string>({ options, selected, onToggle }: { options: [T, string][]; selected: T[]; onToggle: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([k, label]) => (
        <button
          key={k}
          type="button"
          onClick={() => onToggle(k)}
          className={cx('rounded-full border px-3 py-1.5 text-sm', selected.includes(k) ? 'border-accent bg-accent text-black font-semibold' : 'border-line bg-card2 text-white/85')}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const Label = ({ children }: { children: ReactNode }) => <div className="mb-1.5 text-sm text-muted">{children}</div>;

function StepActions({ onSave, saveLabel = 'Save', disabled, onSkip }: { onSave: () => void; saveLabel?: string; disabled?: boolean; onSkip?: () => void }) {
  return (
    <div className="mt-6 space-y-2">
      <Button className="w-full" size="lg" disabled={disabled} onClick={onSave}>{saveLabel}</Button>
      {onSkip && <button type="button" onClick={onSkip} className="w-full py-2 text-sm text-muted">Skip for now</button>}
    </div>
  );
}

interface StepProps {
  settings: SettingsRow;
  /** called after saving (or immediately in preview mode) */
  onDone: () => void;
  onSkip?: () => void;
  saveLabel?: string;
  preview?: boolean;
  /** hide the big emoji header (when shown inside a sheet that already has a title) */
  compact?: boolean;
}

const addWeeks = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n * 7);
  return d.toISOString().slice(0, 10);
};

// ---------------- target weight + date ----------------

export function TargetStep({ settings, onDone, onSkip, saveLabel, preview, compact, currentKg }: StepProps & { currentKg: number | null }) {
  const unit = settings.unit;
  const [weight, setWeight] = useState(settings.target_weight_kg ? String(round(toDisplay(settings.target_weight_kg, unit)!, 1)) : '');
  const [date, setDate] = useState(settings.target_date ?? '');
  const targetKg = weight ? toKg(Number(weight), unit) : null;
  const weeks = date ? (new Date(date + 'T12:00:00').getTime() - Date.now()) / (7 * 864e5) : null;
  const perWeek = targetKg != null && currentKg != null && weeks != null && weeks > 0.5 ? (targetKg - currentKg) / weeks : null;
  const limits = currentKg ? safePace(currentKg) : null;
  const unsafe = perWeek != null && limits != null && (perWeek < -limits.maxLoss || perWeek > limits.maxGain);
  const disp = (kg: number) => round(toDisplay(Math.abs(kg), unit)!, 2);

  const save = async () => {
    if (!preview) await updateSettings({ target_weight_kg: targetKg, target_date: date || null });
    onDone();
  };

  return (
    <div>
      {!compact && <StepHeader emoji="🎯" title="Got a target weight?" sub="We'll show if you're on track and keep the pace safe." />}
      <div className="space-y-4">
        <div>
          <Label>Target weight ({unit}){currentKg != null && <span className="ml-1 text-xs">· now {round(toDisplay(currentKg, unit)!, 1)} {unit}</span>}</Label>
          <input className="input text-lg font-semibold" inputMode="decimal" placeholder={unit === 'kg' ? 'e.g. 70' : 'e.g. 155'} value={weight} onChange={(e) => setWeight(e.target.value.replace(',', '.'))} />
        </div>
        <div>
          <Label>By when? (optional)</Label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {[[8, '8 weeks'], [12, '12 weeks'], [16, '16 weeks'], [26, '6 months']].map(([n, l]) => (
              <button key={n} type="button" onClick={() => setDate(addWeeks(n as number))} className={cx('rounded-full border px-3 py-1.5 text-sm', date === addWeeks(n as number) ? 'border-accent bg-accent-dim text-accent' : 'border-line bg-card2')}>
                {l}
              </button>
            ))}
          </div>
          <input type="date" className="input" value={date} min={addWeeks(1)} onChange={(e) => setDate(e.target.value)} />
        </div>
        {perWeek != null && (
          <div className={cx('rounded-xl border p-3 text-sm', unsafe ? 'border-orange-400/50 bg-orange-500/10 text-orange-200' : 'border-accent/40 bg-accent-dim')}>
            That's <b>{perWeek < 0 ? '−' : '+'}{disp(perWeek)} {unit}/week</b>.
            {unsafe
              ? perWeek < 0
                ? ` Faster than the safe ~${disp(limits!.maxLoss)} ${unit}/week (1% of body weight) — you'd likely lose muscle. Try a later date.`
                : ` Faster than ~${disp(limits!.maxGain)} ${unit}/week, so much of it would be fat. Try a later date.`
              : ' A realistic, sustainable pace 👍'}
          </div>
        )}
      </div>
      <StepActions onSave={save} saveLabel={saveLabel} disabled={!targetKg} onSkip={onSkip} />
    </div>
  );
}

// ---------------- lifestyle: activity, ethnicity, diet, allergies ----------------

export function LifestyleStep({ settings, onDone, onSkip, saveLabel, preview, compact }: StepProps) {
  const [activity, setActivity] = useState<Activity | null>(settings.activity ?? null);
  const [ethnicity, setEthnicity] = useState<Ethnicity | null>(settings.ethnicity ?? null);
  const [diet, setDiet] = useState<DietType | null>(settings.diet_type ?? null);
  const [allergies, setAllergies] = useState<Allergy[]>(settings.allergies ?? []);

  const save = async () => {
    if (!preview) await updateSettings({ activity, ethnicity, diet_type: diet, allergies });
    onDone();
  };

  return (
    <div>
      {!compact && <StepHeader emoji="🥗" title="Your lifestyle" sub="Makes calorie targets and food tips fit you. Answer what you like." />}
      <div className="space-y-5">
        <div>
          <Label>Activity outside the gym</Label>
          <OptionList options={Object.entries(ACTIVITY_LABEL) as [Activity, string][]} value={activity} onChange={setActivity} />
        </div>
        <div>
          <Label>Diet</Label>
          <ChipGroup options={Object.entries(DIET_LABEL) as [DietType, string][]} selected={diet ? [diet] : []} onToggle={(v) => setDiet(v === diet ? null : v)} />
        </div>
        <div>
          <Label>Allergies or foods you avoid</Label>
          <ChipGroup
            options={Object.entries(ALLERGY_LABEL) as [Allergy, string][]}
            selected={allergies}
            onToggle={(v) => setAllergies((a) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]))}
          />
        </div>
        <div>
          <Label>Ethnicity</Label>
          <p className="-mt-1 mb-2 text-xs text-muted">
            Body fat sits differently across populations — e.g. South Asians carry ~3–5% more at the same BMI. This only adjusts body-fat estimates.
          </p>
          <OptionList options={Object.entries(ETHNICITY_LABEL) as [Ethnicity, string][]} value={ethnicity} onChange={setEthnicity} />
        </div>
      </div>
      <StepActions onSave={save} saveLabel={saveLabel} onSkip={onSkip} />
    </div>
  );
}

// ---------------- health & safety ----------------

export function HealthStep({ settings, onDone, onSkip, saveLabel, preview, compact }: StepProps) {
  const [flags, setFlags] = useState<HealthFlag[]>(settings.health_flags ?? []);
  const [noneApply, setNoneApply] = useState(settings.health_flags != null && settings.health_flags.length === 0);
  const options = (Object.entries(HEALTH_LABEL) as [HealthFlag, { label: string; femaleOnly?: boolean }][])
    .filter(([, v]) => !v.femaleOnly || settings.sex !== 'male')
    .map(([k, v]) => [k, v.label] as [HealthFlag, string]);

  const save = async () => {
    if (!preview) await updateSettings({ health_flags: noneApply ? [] : flags });
    onDone();
  };

  return (
    <div>
      {!compact && <StepHeader emoji="🩺" title="Health & safety" sub="So we never suggest anything unsafe for you. Private to your account." />}
      <div className="space-y-3">
        <Label>Do any of these apply?</Label>
        <ChipGroup
          options={options}
          selected={noneApply ? [] : flags}
          onToggle={(v) => {
            setNoneApply(false);
            setFlags((f) => (f.includes(v) ? f.filter((x) => x !== v) : [...f, v]));
          }}
        />
        <button
          type="button"
          onClick={() => {
            setNoneApply(true);
            setFlags([]);
          }}
          className={cx('w-full rounded-xl border px-3 py-2.5 text-sm font-semibold', noneApply ? 'border-accent bg-accent-dim text-accent' : 'border-line bg-card2')}
        >
          ✓ None of these apply
        </button>
        <p className="text-xs text-muted">
          Pregnant, breastfeeding or with an eating-disorder history → we keep calories at maintenance (no deficits). This app isn't medical advice — check with your GP for big changes.
        </p>
      </div>
      <StepActions onSave={save} saveLabel={saveLabel} disabled={!noneApply && flags.length === 0} onSkip={onSkip} />
    </div>
  );
}
