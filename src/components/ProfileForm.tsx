import { useState } from 'react';
import { Field } from './ExercisePicker';
import { Button, Chip } from './ui';
import { ACTIVITY_LABEL, ETHNICITY_LABEL, EXPERIENCE_LABEL } from '../lib/body';
import { saveRow } from '../lib/db';
import type { Activity, Ethnicity, SettingsRow, Sex, TrainingExperience } from '../types';

/** Body profile form: sex, birth year, height, ethnicity, activity. */
export function ProfileForm({ settings, onDone }: { settings: SettingsRow; onDone?: () => void }) {
  const [sex, setSex] = useState<Sex | null>(settings.sex ?? null);
  const [birthYear, setBirthYear] = useState(settings.birth_year ? String(settings.birth_year) : '');
  const [heightMode, setHeightMode] = useState<'cm' | 'ft'>('ft');
  const [cm, setCm] = useState(settings.height_cm ? String(Math.round(settings.height_cm)) : '');
  const initFt = settings.height_cm ? Math.floor(settings.height_cm / 30.48) : null;
  const [ft, setFt] = useState(initFt != null ? String(initFt) : '');
  const [inch, setInch] = useState(settings.height_cm && initFt != null ? String(Math.round((settings.height_cm - initFt * 30.48) / 2.54)) : '');
  const [ethnicity, setEthnicity] = useState<Ethnicity | null>(settings.ethnicity ?? null);
  const [activity, setActivity] = useState<Activity>(settings.activity ?? 'light');
  const [experience, setExperience] = useState<TrainingExperience>(settings.experience ?? 'beginner');

  const heightCm = heightMode === 'cm' ? Number(cm) || null : ft ? Number(ft) * 30.48 + (Number(inch) || 0) * 2.54 : null;
  const year = Number(birthYear);
  const valid = sex && ethnicity && heightCm && heightCm > 100 && heightCm < 250 && year > 1920 && year < new Date().getFullYear() - 10;

  const save = async () => {
    await saveRow<SettingsRow>('settings', { ...settings, id: 'settings', sex, birth_year: year, height_cm: Math.round(heightCm! * 10) / 10, ethnicity, activity, experience });
    onDone?.();
  };

  return (
    <div className="space-y-5">
      <Field label="Sex (used in body-fat & calorie formulas)">
        <div className="flex gap-2">
          <Chip active={sex === 'male'} onClick={() => setSex('male')}>Male</Chip>
          <Chip active={sex === 'female'} onClick={() => setSex('female')}>Female</Chip>
        </div>
      </Field>
      <Field label="Birth year">
        <input className="input" inputMode="numeric" placeholder="e.g. 2000" value={birthYear} onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, '').slice(0, 4))} />
      </Field>
      <div>
        <div className="mb-1.5 flex items-center justify-between text-sm text-muted">
          <span>Height</span>
          <span className="flex gap-1">
            <Chip active={heightMode === 'ft'} onClick={() => setHeightMode('ft')}>ft / in</Chip>
            <Chip active={heightMode === 'cm'} onClick={() => setHeightMode('cm')}>cm</Chip>
          </span>
        </div>
        {heightMode === 'cm' ? (
          <input className="input" inputMode="decimal" placeholder="e.g. 175" value={cm} onChange={(e) => setCm(e.target.value)} />
        ) : (
          <div className="flex gap-2">
            <input className="input" inputMode="numeric" placeholder="ft (e.g. 5)" value={ft} onChange={(e) => setFt(e.target.value)} />
            <input className="input" inputMode="numeric" placeholder="in (e.g. 9)" value={inch} onChange={(e) => setInch(e.target.value)} />
          </div>
        )}
        {heightCm && <div className="mt-1 text-xs text-muted">= {Math.round(heightCm)} cm</div>}
      </div>
      <Field label="Ethnicity (body fat distribution differs between populations)">
        <div className="space-y-1.5">
          {(Object.keys(ETHNICITY_LABEL) as Ethnicity[]).map((k) => (
            <button key={k} type="button" onClick={() => setEthnicity(k)} className={`block w-full rounded-xl border px-3 py-2 text-left text-sm ${ethnicity === k ? 'border-accent bg-accent-dim' : 'border-line bg-card2'}`}>
              {ETHNICITY_LABEL[k]}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Activity outside the gym">
        <div className="space-y-1.5">
          {(Object.keys(ACTIVITY_LABEL) as Activity[]).map((k) => (
            <button key={k} type="button" onClick={() => setActivity(k)} className={`block w-full rounded-xl border px-3 py-2 text-left text-sm ${activity === k ? 'border-accent bg-accent-dim' : 'border-line bg-card2'}`}>
              {ACTIVITY_LABEL[k]}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Lifting experience (calibrates realistic muscle-gain ceiling)">
        <div className="space-y-1.5">
          {(Object.keys(EXPERIENCE_LABEL) as TrainingExperience[]).map((k) => (
            <button key={k} type="button" onClick={() => setExperience(k)} className={`block w-full rounded-xl border px-3 py-2 text-left text-sm ${experience === k ? 'border-accent bg-accent-dim' : 'border-line bg-card2'}`}>
              {EXPERIENCE_LABEL[k]}
            </button>
          ))}
        </div>
      </Field>
      <Button className="w-full" size="lg" disabled={!valid} onClick={save}>Save profile</Button>
    </div>
  );
}
