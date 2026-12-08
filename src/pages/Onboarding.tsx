import { ArrowLeft, ArrowRight, Check, Dumbbell, Lock, SlidersHorizontal, Sparkles, Target, UserRound } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { ProgressCheckinForm } from '../components/CheckinSheets';
import { HealthStep, LifestyleStep, OptionList, StepHeader, TargetStep } from '../components/ProfileSteps';
import { Button, Chip, cx } from '../components/ui';
import { useAuth } from '../lib/auth';
import { EXPERIENCE_LABEL } from '../lib/body';
import { NUDGE_KEYS, type CheckinKind } from '../lib/checkins';
import { db, saveRow, uid } from '../lib/db';
import { updateSettings } from '../lib/hooks';
import { computeDailyTargets, computeTdee } from '../lib/nutrition';
import { round, toDisplay, toKg } from '../lib/stats';
import type { BodyLogRow, NutritionGoal, SettingsRow, Sex, TrainingExperience, Unit } from '../types';

type MainGoal = 'cut' | 'bulk' | 'recomp' | 'health';
const GOALS: { key: MainGoal; emoji: string; label: string; sub: string; maps: NutritionGoal }[] = [
  { key: 'cut', emoji: '🔥', label: 'Lose fat', sub: 'Drop body fat while keeping your muscle', maps: 'cut' },
  { key: 'bulk', emoji: '💪', label: 'Build muscle', sub: 'Lean bulk with minimal fat gain', maps: 'bulk' },
  { key: 'recomp', emoji: '⚖️', label: 'Both — recomp', sub: 'Lose fat and build muscle slowly at maintenance', maps: 'recomp' },
  { key: 'health', emoji: '❤️', label: 'Get stronger & stay healthy', sub: 'Eat at maintenance, focus on performance', maps: 'recomp' },
];

const EXP_SUB: Record<TrainingExperience, string> = {
  beginner: 'New, or back after a long break — fastest gains ahead',
  intermediate: 'Training consistently for 1–3 years',
  advanced: '3+ years of consistent, structured training',
};

/**
 * First-time setup. Steps 1–3 are mandatory (~60 s), then the user can personalise more or skip
 * straight to the app — anything skipped shows up in the Home "Finish setup" checklist.
 */
export default function Onboarding({ settings, onFinish, preview }: { settings: SettingsRow; onFinish: () => void; preview?: boolean }) {
  const { session } = useAuth();
  const firstName = (session?.user.user_metadata?.full_name as string | undefined)?.split(' ')[0];
  const lastWeight = useLiveQuery(async () => {
    const logs = await db.body_logs.orderBy('date').reverse().toArray();
    return logs.find((l) => !l.deleted && l.weight_kg != null)?.weight_kg ?? null;
  }, []);

  const [step, setStep] = useState(0);
  // mandatory answers (pre-filled for existing users)
  const [unit, setUnit] = useState<Unit>(settings.unit ?? 'kg');
  const [sex, setSex] = useState<Sex | null>(preview ? null : settings.sex ?? null);
  const [birthYear, setBirthYear] = useState(!preview && settings.birth_year ? String(settings.birth_year) : '');
  const [heightMode, setHeightMode] = useState<'cm' | 'ft'>('ft');
  const initCm = preview ? null : settings.height_cm ?? null;
  const initFt = initCm ? Math.floor(initCm / 30.48) : null;
  const [cm, setCm] = useState(initCm ? String(Math.round(initCm)) : '');
  const [ft, setFt] = useState(initFt != null ? String(initFt) : '');
  const [inch, setInch] = useState(initCm && initFt != null ? String(Math.round((initCm - initFt * 30.48) / 2.54)) : '');
  const [weight, setWeight] = useState('');
  const [goal, setGoal] = useState<MainGoal | null>(preview ? null : (settings.nutrition_goal === 'bulk' || settings.nutrition_goal === 'cut' || settings.nutrition_goal === 'recomp') ? settings.nutrition_goal : null);
  const [days, setDays] = useState(settings.weekly_goal || 3);
  const [experience, setExperience] = useState<TrainingExperience | null>(preview ? null : settings.experience ?? null);
  const [nudges, setNudges] = useState<Record<CheckinKind, boolean>>({ morning: true, weekly: true, monthly: true });

  const heightCm = heightMode === 'cm' ? Number(cm) || null : ft ? Number(ft) * 30.48 + (Number(inch) || 0) * 2.54 : null;
  const year = Number(birthYear);
  const thisYear = new Date().getFullYear();
  const weightKg = weight ? toKg(Number(weight), unit) : !preview && lastWeight ? lastWeight : null;
  const basicsValid = !!sex && !!heightCm && heightCm > 100 && heightCm < 250 && year > 1920 && year < thisYear - 12 && !!weightKg && weightKg > 25 && weightKg < 350;

  // live preview of targets on the goal step
  const draft: SettingsRow = {
    ...settings, unit, sex, birth_year: year || null, height_cm: heightCm, weekly_goal: days,
    nutrition_goal: goal ? GOALS.find((g) => g.key === goal)!.maps : 'recomp', eat_back_workout_kcal: false,
  };
  const tdee = computeTdee({ settings: draft, bodyLogs: [], foodDays: [], weightKg: weightKg ?? 70, avgDailyWorkoutKcal: (days * 250) / 7 });
  const targets = computeDailyTargets({ settings: draft, weightKg: weightKg ?? 70, leanKg: null, tdee, todayWorkoutKcal: 0 });

  const saveMandatory = async () => {
    if (preview) return;
    await updateSettings({
      unit, sex, birth_year: year, height_cm: Math.round(heightCm! * 10) / 10,
      nutrition_goal: GOALS.find((g) => g.key === goal)!.maps, weekly_goal: days, experience,
      onboarded_at: new Date().toISOString(),
    });
    if (weight) {
      await saveRow<BodyLogRow>('body_logs', {
        id: uid(), date: new Date().toISOString(), weight_kg: weightKg, waist_cm: null, neck_cm: null, hip_cm: null,
        body_fat: null, body_fat_source: null, photo_path: null, notes: null,
      });
    }
    localStorage.setItem('onboard:goal', '1');
  };

  const finish = () => {
    if (!preview) for (const k of Object.keys(nudges) as CheckinKind[]) localStorage.setItem(NUDGE_KEYS[k], nudges[k] ? '1' : '0');
    onFinish();
  };

  // live settings copy for the optional steps (they save themselves)
  const liveSettings = useLiveQuery(() => db.settings.get('settings'), []) ?? settings;
  const optionalSettings: SettingsRow = { ...liveSettings, unit, sex };

  const MANDATORY = 3;
  const OPTIONAL = 5;
  const next = () => setStep((s) => s + 1);
  const progress = step === 0 ? 0 : step <= MANDATORY ? step / MANDATORY : step === 4 ? 1 : (step - 4) / OPTIONAL;

  return (
    <div className="relative min-h-screen overflow-hidden bg-bg">
      {/* Subtle ambient glow matching Login so the transition feels seamless */}
      <div className="animate-float-slow pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-accent/14 blur-[95px]" />
      <div className="animate-float-slow-rev pointer-events-none absolute -right-24 top-1/4 h-64 w-64 rounded-full bg-sky-500/12 blur-[95px]" />

      <div className="relative mx-auto flex min-h-screen max-w-lg flex-col px-5 pb-safe pt-safe">
      {preview && (
        <div className="mt-3 rounded-xl border border-dashed border-amber-400/60 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          🧪 Preview — nothing is saved. Finish or remove <code>?onboarding</code> to exit.
        </div>
      )}

      {step > 0 && step !== 4 && (
        <div className="flex items-center gap-3 py-3">
          <button onClick={() => setStep((s) => (s === 5 ? 4 : s - 1))} className="rounded-full bg-card p-2 text-muted active:bg-card2" aria-label="Back">
            <ArrowLeft size={18} />
          </button>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-card2">
            <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${progress * 100}%` }} />
          </div>
          <span className="w-16 text-right text-[11px] text-muted">
            {step <= MANDATORY ? `${step} of ${MANDATORY}` : `Optional ${step - 4}/${OPTIONAL}`}
          </span>
        </div>
      )}

      <div className="flex-1 py-4">
        {step === 0 && (
          <div className="animate-fade-in flex min-h-[82vh] flex-col justify-between py-2">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
                <Sparkles size={12} /> 3 quick screens · ~45 sec
              </div>
              <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight">
                Welcome{firstName ? `, ${firstName}` : ''}!
                <br />
                <span className="bg-gradient-to-r from-accent via-lime-300 to-emerald-300 bg-clip-text text-transparent">
                  Let's calibrate your numbers.
                </span>
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                No long questionnaire — just 3 quick essentials so your calories, protein, muscle & fat numbers are built for your body.
              </p>

              {/* Transparent 3-step roadmap */}
              <div className="mt-6 space-y-2.5">
                {[
                  {
                    num: '01',
                    icon: <UserRound size={20} />,
                    time: '20 sec',
                    title: 'Your body basics',
                    why: 'Sex, age, height & weight → unlocks your personal calorie & protein targets',
                  },
                  {
                    num: '02',
                    icon: <Target size={20} />,
                    time: '15 sec',
                    title: 'Goal & weekly schedule',
                    why: 'Cut, bulk or recomp + training days/wk → sets your weekly rings & streaks',
                  },
                  {
                    num: '03',
                    icon: <Dumbbell size={20} />,
                    time: '5 sec',
                    title: 'Lifting experience',
                    why: '1 tap → calibrates your realistic natural muscle-gain ceiling',
                  },
                ].map((item) => (
                  <div
                    key={item.num}
                    className="flex items-start gap-3 rounded-2xl border border-white/10 bg-card/85 p-3.5 backdrop-blur-sm"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/12 text-accent">
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold">
                          <span className="mr-1.5 font-mono text-xs text-accent">{item.num}</span>
                          {item.title}
                        </span>
                        <span className="shrink-0 rounded-full bg-card2 px-2 py-0.5 text-[10px] font-semibold text-muted">
                          {item.time}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted">{item.why}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-6">
              <Button
                size="lg"
                className="w-full shadow-[0_0_28px_rgba(198,244,50,0.28)]"
                onClick={next}
              >
                Build my plan <ArrowRight size={18} />
              </Button>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1"><Lock size={11} className="text-accent" /> Private to your account</span>
                <span>Everything else is optional</span>
                <span>Change anytime</span>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <StepHeader emoji="⚖️" title="The basics" sub="Used for your metabolism, calorie targets and body-fat maths." />
            <div className="space-y-4">
              <Row label="Units">
                <div className="flex gap-1.5">
                  <Chip active={unit === 'kg'} onClick={() => setUnit('kg')}>kg</Chip>
                  <Chip active={unit === 'lb'} onClick={() => setUnit('lb')}>lb</Chip>
                </div>
              </Row>
              <Row label="Sex">
                <div className="flex gap-1.5">
                  <Chip active={sex === 'male'} onClick={() => setSex('male')}>Male</Chip>
                  <Chip active={sex === 'female'} onClick={() => setSex('female')}>Female</Chip>
                </div>
              </Row>
              <div>
                <div className="mb-1.5 text-sm text-muted">Birth year</div>
                <input className="input" inputMode="numeric" placeholder="e.g. 1998" value={birthYear} onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, '').slice(0, 4))} />
              </div>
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
              </div>
              <div>
                <div className="mb-1.5 text-sm text-muted">Current weight ({unit})</div>
                <input
                  className="input text-lg font-semibold"
                  inputMode="decimal"
                  placeholder={!preview && lastWeight ? `${round(toDisplay(lastWeight, unit)!, 1)} (last logged)` : unit === 'kg' ? 'e.g. 72.5' : 'e.g. 160'}
                  value={weight}
                  onChange={(e) => setWeight(e.target.value.replace(',', '.'))}
                />
              </div>
            </div>
            <Button size="lg" className="mt-6 w-full" disabled={!basicsValid} onClick={next}>Next</Button>
          </div>
        )}

        {step === 2 && (
          <div>
            <StepHeader emoji="🎯" title="What's your main goal?" sub="Sets your calorie & protein targets. You can switch any time." />
            <div className="space-y-2">
              {GOALS.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setGoal(g.key)}
                  className={cx('flex w-full items-center gap-3 rounded-2xl border p-3 text-left', goal === g.key ? 'border-accent bg-accent-dim' : 'border-line bg-card')}
                >
                  <span className="text-2xl">{g.emoji}</span>
                  <span>
                    <span className="block font-semibold">{g.label}</span>
                    <span className="block text-xs text-muted">{g.sub}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-5">
              <div className="mb-1.5 text-sm text-muted">How many days a week will you train?</div>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <button key={n} type="button" onClick={() => setDays(n)} className={cx('h-10 flex-1 rounded-lg border text-sm font-bold', n === days ? 'border-accent bg-accent-dim text-accent' : 'border-line bg-card2')}>
                    {n}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-muted">3–4 is a great start — rest days build muscle too. This sets your weekly ring.</p>
            </div>
            {goal && (
              <div className="mt-4 rounded-xl border border-accent/40 bg-accent-dim p-3 text-sm">
                Your starting targets: <b>≈ {targets.kcal.toLocaleString()} kcal</b> · <b>{targets.protein} g protein</b> a day
                <div className="mt-0.5 text-[11px] text-muted">They get more personal as you log weight and food.</div>
              </div>
            )}
            <Button size="lg" className="mt-6 w-full" disabled={!goal} onClick={next}>Next</Button>
          </div>
        )}

        {step === 3 && (
          <div>
            <StepHeader emoji="🏅" title="Lifting experience" sub="Sets how much muscle is realistic for you to gain." />
            <OptionList
              options={(Object.keys(EXPERIENCE_LABEL) as TrainingExperience[]).map((k) => [
                k,
                <span key={k}><span className="block font-semibold capitalize">{k}</span><span className="block text-xs text-muted">{EXP_SUB[k]}</span></span>,
              ])}
              value={experience}
              onChange={setExperience}
            />
            <Button
              size="lg"
              className="mt-6 w-full"
              disabled={!experience}
              onClick={async () => {
                await saveMandatory();
                next();
              }}
            >
              Finish setup
            </Button>
          </div>
        )}

        {step === 4 && (
          <div className="animate-fade-in flex min-h-[82vh] flex-col justify-between py-2">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/15 px-3 py-1 text-xs font-bold text-accent">
                <Check size={13} strokeWidth={3} /> Your personal plan is ready
              </div>

              <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight">
                You're all set{firstName ? `, ${firstName}` : ''}!
                <br />
                <span className="bg-gradient-to-r from-accent via-lime-300 to-emerald-300 bg-clip-text text-transparent">
                  Time to start logging.
                </span>
              </h1>
              <p className="mt-2 text-sm text-muted">
                Here are your starting daily targets — they’ll automatically calibrate as you log workouts, meals and weigh-ins.
              </p>

              {/* Visual 3-tile Plan Summary */}
              <div className="mt-5 grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-white/10 bg-card/90 p-3.5 text-center backdrop-blur-sm">
                  <div className="text-lg">🔥</div>
                  <div className="mt-1 text-xl font-extrabold tabular-nums">{targets.kcal.toLocaleString()}</div>
                  <div className="text-[11px] text-muted">kcal / day</div>
                </div>
                <div className="rounded-2xl border border-accent/35 bg-accent/10 p-3.5 text-center backdrop-blur-sm">
                  <div className="text-lg">🥩</div>
                  <div className="mt-1 text-xl font-extrabold tabular-nums text-accent">{targets.protein}g</div>
                  <div className="text-[11px] text-muted">protein / day</div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-card/90 p-3.5 text-center backdrop-blur-sm">
                  <div className="text-lg">🏋️</div>
                  <div className="mt-1 text-xl font-extrabold tabular-nums">{days}×</div>
                  <div className="text-[11px] text-muted">days / week</div>
                </div>
              </div>

              {/* Optional accuracy booster preview */}
              <div className="mt-5 rounded-2xl border border-white/10 bg-card/80 p-4 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">Want even tighter accuracy?</span>
                  <span className="rounded-full bg-card2 px-2 py-0.5 text-[10px] font-semibold text-muted">Optional · 2 min</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-white/85">
                  <div className="rounded-xl bg-card2/80 px-2.5 py-2">🎯 Target weight & date</div>
                  <div className="rounded-xl bg-card2/80 px-2.5 py-2">🥗 Diet & activity</div>
                  <div className="rounded-xl bg-card2/80 px-2.5 py-2">🩺 Health & safety</div>
                  <div className="rounded-xl bg-card2/80 px-2.5 py-2">📸 Baseline & photos</div>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-6">
              <Button
                size="lg"
                className="w-full shadow-[0_0_28px_rgba(198,244,50,0.3)]"
                onClick={finish}
              >
                Start using IronLog <ArrowRight size={18} />
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={next}
              >
                <SlidersHorizontal size={16} /> Fine-tune accuracy (2 min)
              </Button>
              <p className="pt-0.5 text-center text-[11px] text-muted">
                You can always finish optional steps anytime from Home.
              </p>
            </div>
          </div>
        )}

        {step === 5 && <TargetStep settings={optionalSettings} currentKg={weightKg} onDone={next} onSkip={next} saveLabel="Next" preview={preview} />}
        {step === 6 && <LifestyleStep settings={optionalSettings} onDone={next} onSkip={next} saveLabel="Next" preview={preview} />}
        {step === 7 && <HealthStep settings={optionalSettings} onDone={next} onSkip={next} saveLabel="Next" preview={preview} />}
        {step === 8 && (
          <div>
            <StepHeader emoji="📸" title="Set your baseline" sub="Measurements & photos today = proof of progress later. Do as much as you like." />
            <ProgressCheckinForm settings={optionalSettings} rawBodyLogs={[]} onDone={next} onSkip={next} saveLabel="Next" preview={preview} />
          </div>
        )}
        {step === 9 && (
          <div>
            <StepHeader emoji="🔔" title="Gentle check-ins" sub="Small cards on Home at the right moment — never spammy. Turn any off." />
            <div className="space-y-2">
              {([
                ['morning', '☀️ Morning check-in', 'Weight, sleep & energy · 10 sec, before noon'],
                ['weekly', '📏 Weekly check-in', 'Waist, steps & how your week went · Sundays'],
                ['monthly', '📸 Monthly progress', 'Full measurements + photos · every 4 weeks'],
              ] as [CheckinKind, string, string][]).map(([k, title, sub]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setNudges((n) => ({ ...n, [k]: !n[k] }))}
                  className={cx('flex w-full items-center gap-3 rounded-2xl border p-3 text-left', nudges[k] ? 'border-accent/60 bg-accent-dim' : 'border-line bg-card')}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{title}</span>
                    <span className="block text-xs text-muted">{sub}</span>
                  </span>
                  <span className={cx('flex h-6 w-11 items-center rounded-full p-0.5 transition', nudges[k] ? 'bg-accent' : 'bg-card2')}>
                    <span className={cx('h-5 w-5 rounded-full bg-white transition', nudges[k] && 'translate-x-5')} />
                  </span>
                </button>
              ))}
            </div>
            <Button size="lg" className="mt-6 w-full" onClick={finish}>Start training 💪</Button>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-muted">{label}</span>
      {children}
    </div>
  );
}
