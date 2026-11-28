import { Camera, Flame, Info, Pencil, Ruler, Scale, Sparkles, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis, ComposedChart } from 'recharts';
import { AIPhotoSheet, BodyLogSheet } from '../components/BodyLogSheets';
import { ProfileForm } from '../components/ProfileForm';
import { Button, Card, Header, Page, SectionTitle, Sheet } from '../components/ui';
import { ACTIVITY_FACTOR, ageOf, bmi, bmiCategory, bmr, KCAL_PER_KG_FAT, profileComplete } from '../lib/body';
import { deleteRow } from '../lib/db';
import { usePhotoUrl } from '../lib/photos';
import { fmtW, round, toDisplay } from '../lib/stats';
import { useStats } from '../lib/useStats';
import type { BodyLogRow } from '../types';

export default function Body() {
  const { settings, comp, muscle, totalKcal, bodyLogs, workouts, calories, hasWeight, tdee } = useStats();
  const unit = settings.unit;
  const [sheet, setSheet] = useState<null | 'weight' | 'tape' | 'ai' | 'profile'>(null);
  const [info, setInfo] = useState<null | 'kcal' | 'muscle' | 'fat' | 'bf'>(null);
  const lastWeight = comp?.trend.at(-1)?.weight ?? [...bodyLogs].reverse().find((l) => l.weight_kg)?.weight_kg ?? null;
  const complete = profileComplete(settings);

  if (!complete) {
    return (
      <Page>
        <Header back title="Body profile" sub="Unlocks calories, muscle & fat estimates" />
        <ProfileForm settings={settings} />
      </Page>
    );
  }

  const weekAgo = Date.now() - 7 * 864e5;
  const weekKcal = workouts.filter((w) => new Date(w.started_at).getTime() >= weekAgo).reduce((a, w) => a + (calories.get(w.id)?.mid ?? 0), 0);
  const age = ageOf(settings) ?? 30;
  const maintenance = lastWeight && settings.sex && settings.height_cm
    ? bmr(settings.sex, lastWeight, settings.height_cm, age) * ACTIVITY_FACTOR[settings.activity ?? 'light'] + weekKcal / 7 : null;
  const curBmi = lastWeight && settings.height_cm ? bmi(lastWeight, settings.height_cm) : null;
  const photos = bodyLogs.filter((l) => l.photo_path);
  const w = (kg: number) => fmtW(kg, unit);
  const signed = (kg: number) => `${kg >= 0 ? '+' : '−'}${fmtW(Math.abs(kg), unit)}`;

  return (
    <Page>
      <Header back title="Body" right={<Button variant="ghost" size="sm" onClick={() => setSheet('profile')}><Pencil size={14} /> Profile</Button>} />

      <div className="grid grid-cols-3 gap-2">
        <Button variant="secondary" className="flex-col gap-1 py-3 text-xs" onClick={() => setSheet('weight')}><Scale size={20} /> Weigh-in</Button>
        <Button variant="secondary" className="flex-col gap-1 py-3 text-xs" onClick={() => setSheet('tape')}><Ruler size={20} /> Tape measure</Button>
        <Button variant="secondary" className="flex-col gap-1 py-3 text-xs" onClick={() => setSheet('ai')}><Sparkles size={20} /> AI photo</Button>
      </div>

      {!hasWeight && (
        <Card className="mt-4 border-accent/40 bg-accent-dim text-sm">
          <b>Step 1:</b> log your weight. <b>Step 2:</b> take a tape measurement to set your body-fat baseline (1 minute). The numbers below start working after that.
        </Card>
      )}

      {/* Headline numbers */}
      <SectionTitle>Since you started</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Metric emoji="🔥" label="Burned in training" value={`${Math.round(totalKcal).toLocaleString()} kcal`} sub={`≈ ${round(totalKcal / KCAL_PER_KG_FAT, 2)} kg fat-equivalent`} onInfo={() => setInfo('kcal')} />
        <Metric emoji="💪" label="Muscle gained (est.)" value={`+${round(toDisplay(muscle.total, unit)!, 2)} ${unit}`} sub={`range ${round(toDisplay(muscle.low, unit)!, 1)}–${round(toDisplay(muscle.high, unit)!, 1)} ${unit}`} onInfo={() => setInfo('muscle')} />
        <Metric
          emoji="📉" label="Fat lost (est.)"
          value={comp ? signed(-comp.fatLost) : '—'}
          sub={comp ? (comp.current.source === 'model' ? 'from weight trend + muscle model' : `measured (${comp.current.source})`) : 'log weight to start'}
          onInfo={() => setInfo('fat')}
          good={comp ? comp.fatLost > 0 : undefined}
        />
        <Metric
          emoji="📏" label="Body fat"
          value={comp ? `${comp.current.bf.toFixed(1)}%` : '—'}
          sub={comp ? `start ${comp.baseline.bf.toFixed(1)}% (${comp.baseline.source === 'formula' ? 'BMI estimate' : comp.baseline.source})` : 'measure to set baseline'}
          onInfo={() => setInfo('bf')}
        />
      </div>

      <Card className="mt-2 flex items-center gap-3 text-sm">
        <Flame className="shrink-0 text-orange-400" />
        <div className="flex-1">
          <div>Last 7 days: <b>{Math.round(weekKcal).toLocaleString()} kcal</b> burned · <b>+{round(toDisplay(muscle.thisWeek, unit)! * 1000, 0)} g</b> muscle this week (est.)</div>
          {muscle.thisWeek === 0 && workouts.length > 0 && <div className="text-xs text-muted">Train this week to keep the muscle number growing 💪</div>}
        </div>
      </Card>

      {/* Weight chart */}
      {comp && comp.trend.length > 0 && (
        <>
          <SectionTitle>Weight ({unit})</SectionTitle>
          <Card className="px-1 pb-2 pt-4">
            <div className="mb-2 flex justify-around px-3 text-center text-sm">
              <div><div className="text-xs text-muted">Trend now</div><b>{w(comp.current.weight)}</b></div>
              <div><div className="text-xs text-muted">Change</div><b className={comp.weightChange <= 0 ? 'text-accent' : ''}>{signed(comp.weightChange)}</b></div>
              {curBmi && <div><div className="text-xs text-muted">BMI</div><b>{curBmi.toFixed(1)}</b> <span className="text-xs text-muted">{bmiCategory(curBmi, settings.ethnicity)}</span></div>}
            </div>
            {comp.trend.length > 1 && (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={comp.trend.map((p, i) => ({ i, date: new Date(p.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), weight: toDisplay(p.weight, unit), trend: round(toDisplay(p.trend, unit)!, 1) }))} margin={{ left: -18, right: 12 }}>
                    <CartesianGrid stroke="#2a2a31" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: '#8b8b96', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis tick={{ fill: '#8b8b96', fontSize: 11 }} tickLine={false} axisLine={false} domain={['dataMin - 1', 'dataMax + 1']} />
                    <Tooltip contentStyle={{ background: '#1d1d22', border: '1px solid #2a2a31', borderRadius: 12 }} />
                    <Scatter dataKey="weight" name="Weigh-in" fill="#8b8b96" isAnimationActive={false} />
                    <Line dataKey="trend" name="Trend" stroke="#c6f432" strokeWidth={3} dot={false} type="monotone" isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="px-3 text-[11px] text-muted">Dots = weigh-ins · Line = smoothed trend (ignores daily water swings)</div>
          </Card>
        </>
      )}

      {/* Composition */}
      {comp && (
        <>
          <SectionTitle>Body composition</SectionTitle>
          <Card className="grid grid-cols-3 gap-2 text-center text-sm">
            <div />
            <div className="text-xs text-muted">Start</div>
            <div className="text-xs text-muted">Now</div>
            <div className="text-left text-muted">Fat mass</div>
            <div>{w(comp.baseline.fatKg)}</div>
            <div className="font-semibold">{w(comp.current.fatKg)}</div>
            <div className="text-left text-muted">Lean mass</div>
            <div>{w(comp.baseline.leanKg)}</div>
            <div className="font-semibold">{w(comp.current.leanKg)}</div>
            <div className="text-left text-muted">Body fat</div>
            <div>{comp.baseline.bf.toFixed(1)}%</div>
            <div className="font-semibold">{comp.current.bf.toFixed(1)}%</div>
          </Card>
          {comp.baseline.source === 'formula' && (
            <p className="mt-1.5 text-xs text-muted">Your baseline is a BMI-formula estimate (±5–6%). Do a <button className="text-accent underline" onClick={() => setSheet('tape')}>tape measurement</button> to make it much more accurate.</p>
          )}
        </>
      )}

      {maintenance && (
        <>
          <SectionTitle right={<Link to="/food" className="text-sm text-accent">Food log</Link>}>Daily energy & TDEE</SectionTitle>
          <Card className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">{tdee.isAdaptive ? '⚡ Adaptive TDEE (personal)' : '📐 Formula TDEE'}</span>
              <b>≈ {tdee.totalTdee.toLocaleString()} kcal/day</b>
            </div>
            {tdee.avgIntake7 != null && (
              <div className="flex justify-between text-xs">
                <span className="text-muted">7-day average eaten</span>
                <span><b>{tdee.avgIntake7.toLocaleString()} kcal</b> · <b>{tdee.avgProtein7}g protein</b></span>
              </div>
            )}
            <div className="text-xs text-muted">
              {tdee.isAdaptive
                ? `Calibrated directly from ${tdee.completeDays28} days of food logs + your smoothed scale weight trend.`
                : `Log at least 10 complete days in the Food tab (${tdee.completeDays28}/10 so far) + 4 weigh-ins to unlock personal Adaptive TDEE.`}
            </div>
          </Card>
        </>
      )}

      {photos.length > 0 && (
        <>
          <SectionTitle>Progress photos</SectionTitle>
          {photos.length > 1 && (
            <div className="mb-2 grid grid-cols-2 gap-2">
              <PhotoTile log={photos[0]} label="First" />
              <PhotoTile log={photos[photos.length - 1]} label="Latest" />
            </div>
          )}
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {[...photos].reverse().map((p) => <div key={p.id} className="w-24 shrink-0"><PhotoTile log={p} small /></div>)}
          </div>
        </>
      )}

      {bodyLogs.length > 0 && (
        <>
          <SectionTitle>Log</SectionTitle>
          <Card className="divide-y divide-line p-0">
            {[...bodyLogs].reverse().map((l) => (
              <div key={l.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <div className="w-16 shrink-0 text-xs text-muted">{new Date(l.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</div>
                <div className="min-w-0 flex-1">
                  {l.weight_kg != null && <span className="font-medium">{w(l.weight_kg)}</span>}
                  {l.body_fat != null && <span className="text-muted"> · {l.body_fat.toFixed(1)}% <span className="text-[11px]">({l.body_fat_source})</span></span>}
                  {l.photo_path && <Camera size={13} className="ml-1.5 inline text-muted" />}
                </div>
                <button onClick={() => deleteRow('body_logs', l.id)} className="p-1 text-muted" aria-label="Delete entry"><Trash2 size={15} /></button>
              </div>
            ))}
          </Card>
        </>
      )}

      <BodyLogSheet open={sheet === 'weight' || sheet === 'tape'} mode={sheet === 'tape' ? 'tape' : 'weight'} onClose={() => setSheet(null)} settings={settings} lastWeight={lastWeight} />
      <AIPhotoSheet open={sheet === 'ai'} onClose={() => setSheet(null)} settings={settings} lastWeight={lastWeight} />
      <Sheet open={sheet === 'profile'} onClose={() => setSheet(null)} title="Body profile">
        <ProfileForm settings={settings} onDone={() => setSheet(null)} />
      </Sheet>

      <Sheet open={!!info} onClose={() => setInfo(null)} title="How is this calculated?">
        <div className="space-y-3 text-sm leading-relaxed text-white/85">{info && INFO[info]({ maxMonthly: muscle.maxMonthly, unit })}</div>
      </Sheet>
    </Page>
  );
}

function Metric({ emoji, label, value, sub, onInfo, good }: { emoji: string; label: string; value: string; sub: string; onInfo: () => void; good?: boolean }) {
  return (
    <button onClick={onInfo} className="rounded-2xl border border-line bg-card p-3 text-left active:bg-card2">
      <div className="flex items-center justify-between text-xs text-muted"><span>{emoji} {label}</span><Info size={13} /></div>
      <div className={`mt-0.5 text-xl font-bold ${good ? 'text-accent' : ''}`}>{value}</div>
      <div className="text-[11px] leading-tight text-muted">{sub}</div>
    </button>
  );
}

function PhotoTile({ log, label, small }: { log: BodyLogRow; label?: string; small?: boolean }) {
  const url = usePhotoUrl(log.photo_path);
  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-card2">
      {url ? <img src={url} alt="Progress" className={`w-full object-cover ${small ? 'aspect-[3/4]' : 'aspect-[3/4]'}`} /> : <div className="flex aspect-[3/4] items-center justify-center text-muted"><Camera /></div>}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-1.5 text-[11px]">
        {label && <b>{label} · </b>}{new Date(log.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: small ? undefined : '2-digit' })}
      </div>
    </div>
  );
}

const INFO: Record<'kcal' | 'muscle' | 'fat' | 'bf', (p: { maxMonthly: number; unit: string }) => ReactNode> = {
  kcal: () => (
    <>
      <p><b>Active calories</b> per workout = (MET − 1) × body weight × hours, using values from the <i>2024 Compendium of Physical Activities</i>.</p>
      <p>Strength MET goes from 3.5 (relaxed, long rests) to 6.0 (dense, hard sessions), based on sets per minute and how many compound lifts you did. Cardio uses machine-specific values.</p>
      <p>Your body weight at the time is taken from your weigh-ins (70 kg default until you log one).</p>
      <p className="text-muted">Accuracy: about ±20%, the same as most fitness watches for weight training. "Fat-equivalent" = kcal ÷ 7,700 (the energy in 1 kg of body fat). Actual fat loss also depends on what you eat.</p>
    </>
  ),
  muscle: ({ maxMonthly, unit }) => (
    <>
      <p>Muscle can't be measured from workouts, so this is a <b>research-based model</b> (Aragon / McDonald natural gain rates).</p>
      <p>Your realistic max in year 1 is about <b>{round(maxMonthly, 2)} kg/month</b>{unit === 'lb' ? ` (${round(maxMonthly * 2.2, 1)} lb)` : ''}, roughly halving each following year.</p>
      <p>Each week you earn a share of that max:<br />• <b>Consistency</b>: training days ÷ 3<br />• <b>Progressive overload</b>: full credit if you set a PR in the last 4 weeks, 70% otherwise<br />• Breaks over 3 weeks slowly reduce the total</p>
      <p className="text-muted">The range shows uncertainty: protein, sleep, calories and genetics matter a lot. The number can never exceed what's naturally realistic.</p>
    </>
  ),
  fat: () => (
    <>
      <p><b>Fat lost = starting fat mass − current fat mass.</b></p>
      <p>Starting fat mass = starting weight × baseline body fat %.</p>
      <p>Current fat mass uses a recent tape or photo measurement (within 3 weeks) if available. Otherwise it's estimated as <b>trend weight − (baseline lean mass + modelled muscle gain)</b>.</p>
      <p className="text-muted">This is real data, not a motivational number: if your weight trend goes up without muscle to explain it, this number goes down. Measure with a tape every 2 weeks for the most accurate result.</p>
    </>
  ),
  bf: () => (
    <>
      <p><b>Tape (US Navy formula)</b>: waist, neck (+ hips for women) and height. Typical error ±3–4%. Best for tracking change.</p>
      <p><b>AI photo</b>: Gemini vision compares your photo to visual body-fat references. ±4–6%. Good as a cross-check.</p>
      <p><b>BMI estimate</b> (fallback): Deurenberg formula, adjusted for ethnicity. South Asians, for example, carry about 3–5% more body fat than Europeans at the same BMI. ±5–6%.</p>
      <p className="text-muted">Only DEXA scans are lab-accurate. For motivation, the <i>trend</i> matters more than the exact number.</p>
    </>
  ),
};
