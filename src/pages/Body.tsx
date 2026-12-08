import { CalendarPlus, Camera, Flame, Info, Pencil, Ruler, Scale, Sparkles, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis, ComposedChart } from 'recharts';
import { AIPhotoSheet, BodyLogSheet } from '../components/BodyLogSheets';
import { LifeEventSheet, ProgressCheckinSheet } from '../components/CheckinSheets';
import { ProfileForm } from '../components/ProfileForm';
import { DIET_LABEL, HealthStep, LifestyleStep, TargetStep } from '../components/ProfileSteps';
import { Button, Card, cx, Header, Page, SectionTitle, Sheet } from '../components/ui';
import { ACTIVITY_FACTOR, ageOf, bmi, bmiCategory, bmr, KCAL_PER_KG_FAT, profileComplete, targetProgress, type TargetProgress } from '../lib/body';
import { isOngoing, LIFE_EVENTS } from '../lib/checkins';
import { deleteRow, saveRow } from '../lib/db';
import { usePhotoUrl } from '../lib/photos';
import { dayKey, fmtMuscle, fmtW, round, toDisplay } from '../lib/stats';
import { useStats } from '../lib/useStats';
import type { BodyLogRow, LifeEventRow } from '../types';

export default function Body() {
  const { settings, comp, muscle, totalKcal, rawBodyLogs: bodyLogs, workouts, calories, hasWeight, tdee, lifeEvents, waterWeight } = useStats();
  const unit = settings.unit;
  const [sheet, setSheet] = useState<null | 'weight' | 'tape' | 'ai' | 'profile' | 'progress' | 'event' | 'target' | 'lifestyle' | 'health'>(null);
  const [info, setInfo] = useState<null | 'kcal' | 'muscle' | 'fat' | 'bf'>(null);
  const lastWeight = [...bodyLogs].reverse().find((l) => l.weight_kg)?.weight_kg ?? null;
  const complete = profileComplete(settings);
  const close = () => setSheet(null);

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
  const target = comp ? targetProgress(comp.trend, settings) : null;
  const recentEvents = [...lifeEvents].reverse().slice(0, 6);

  return (
    <Page>
      <Header back title="Body" right={<Button variant="ghost" size="sm" onClick={() => setSheet('profile')}><Pencil size={14} /> Profile</Button>} />

      <div className="grid grid-cols-3 gap-2">
        <Button variant="secondary" className="flex-col gap-1 py-3 text-xs" onClick={() => setSheet('weight')}><Scale size={20} /> Weigh-in</Button>
        <Button variant="secondary" className="flex-col gap-1 py-3 text-xs" onClick={() => setSheet('tape')}><Ruler size={20} /> Tape measure</Button>
        <Button variant="secondary" className="flex-col gap-1 py-3 text-xs" onClick={() => setSheet('ai')}><Sparkles size={20} /> AI photo</Button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button variant="secondary" className="gap-1.5 py-2.5 text-xs" onClick={() => setSheet('progress')}><Camera size={16} /> Progress check-in</Button>
        <Button variant="secondary" className="gap-1.5 py-2.5 text-xs" onClick={() => setSheet('event')}><CalendarPlus size={16} /> Log an event</Button>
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
        <Metric
          emoji="💪"
          label={`Muscle gained (${muscle.tier === 4 ? 'measured' : 'est.'})`}
          value={fmtMuscle(muscle.total, unit, true)}
          sub={`Tier ${muscle.tier} (±${muscle.errorPct}%) · ${fmtMuscle(muscle.low, unit)}–${fmtMuscle(muscle.high, unit)}`}
          onInfo={() => setInfo('muscle')}
        />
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
          <div>Last 7 days: <b>{Math.round(weekKcal).toLocaleString()} kcal</b> burned · <b>{fmtMuscle(muscle.thisWeek, unit, true)}</b> muscle this week ({muscle.tier === 4 ? 'measured' : 'est.'})</div>
          {muscle.thisWeek === 0 && workouts.length > 0 && <div className="text-xs text-muted">Log a strength workout this week to keep muscle growing 💪</div>}
        </div>
      </Card>

      {/* Muscle potential & what held you back */}
      {muscle.potential >= 0.01 && (
        <>
          <SectionTitle right={<button onClick={() => setInfo('muscle')} className="text-xs text-accent">Tier {muscle.tier} · {muscle.tierLabel}</button>}>
            Muscle potential
          </SectionTitle>
          <Card className="space-y-3">
            <div>
              <div className="flex items-baseline justify-between text-sm">
                <span>
                  Gained <b className="text-accent">{fmtMuscle(muscle.total, unit, true)}</b>{' '}
                  <span className="text-muted">of {fmtMuscle(muscle.potential, unit, true)} potential</span>
                </span>
                <span className="text-xs font-semibold tabular-nums text-accent">{muscle.capturedPct}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-card2">
                <div className="h-full bg-accent transition-all" style={{ width: `${Math.min(100, muscle.capturedPct)}%` }} />
              </div>
            </div>

            {muscle.limiters.length > 0 ? (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted">What held you back</div>
                {muscle.limiters.map((lim) => (
                  <div key={lim.key} className="rounded-xl border border-line/80 bg-card2/70 p-2.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">{lim.label}</span>
                      <span className="shrink-0 rounded-full bg-orange-500/15 px-2 py-0.5 text-[11px] font-semibold text-orange-300 tabular-nums">
                        −{fmtMuscle(lim.missedKg, unit)} missed
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">{lim.detail}</p>
                    <p className="mt-1 text-xs text-white/85">→ {lim.tip}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-accent/30 bg-accent-dim px-3 py-2 text-xs text-white/90">
                You're capturing <b>{muscle.capturedPct}%</b> of your realistic natural potential — keep pushing!
              </div>
            )}

            {muscle.nextUpgrade && (
              <p className="border-t border-line/70 pt-2 text-[11px] text-muted">
                <b>Tighter accuracy:</b> {muscle.nextUpgrade}
              </p>
            )}
          </Card>
        </>
      )}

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
            {(waterWeight.excludedCount > 0 || waterWeight.creatineAdjusted) && (
              <div className="mt-1 px-3 text-[11px] text-sky-300">
                💧 {waterWeight.excludedCount > 0 && `${waterWeight.excludedCount} weigh-in${waterWeight.excludedCount === 1 ? '' : 's'} on tagged water-weight days left out`}
                {waterWeight.excludedCount > 0 && waterWeight.creatineAdjusted && ' · '}
                {waterWeight.creatineAdjusted && 'creatine water (~1 kg) adjusted'}
              </div>
            )}
          </Card>
          <TargetCard target={target} unit={unit} onSet={() => setSheet('target')} />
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
            <p className="mt-1.5 text-xs text-muted">
              Your baseline is a BMI-formula estimate (±5–6%). Do a <button className="text-accent underline" onClick={() => setSheet('tape')}>tape measurement</button> to make it much more accurate.
              {!settings.ethnicity && <> Adding your <button className="text-accent underline" onClick={() => setSheet('lifestyle')}>ethnicity</button> also helps.</>}
            </p>
          )}
        </>
      )}

      <MeasurementsCard logs={bodyLogs} onAdd={() => setSheet('progress')} />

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

      {recentEvents.length > 0 && (
        <>
          <SectionTitle right={<button onClick={() => setSheet('event')} className="text-sm text-accent">Add</button>}>Life events</SectionTitle>
          <Card className="divide-y divide-line p-0">
            {recentEvents.map((e) => {
              const def = LIFE_EVENTS[e.type];
              const ongoing = isOngoing(e);
              return (
                <div key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="text-lg">{def.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{def.label}</div>
                    <div className="text-[11px] text-muted">
                      {new Date(e.date + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                      {e.end_date && e.end_date !== e.date && ` – ${new Date(e.end_date + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
                      {ongoing && ' · ongoing'}
                      {e.note && ` · ${e.note}`}
                    </div>
                  </div>
                  {ongoing && (
                    <button onClick={() => void saveRow<LifeEventRow>('life_events', { ...e, end_date: dayKey(new Date()) })} className="rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold text-accent">
                      End today
                    </button>
                  )}
                  <button onClick={() => deleteRow('life_events', e.id)} className="p-1 text-muted" aria-label="Delete event"><Trash2 size={15} /></button>
                </div>
              );
            })}
          </Card>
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
                  {l.weight_kg == null && l.waist_cm != null && <span className="font-medium">Waist {Math.round(l.waist_cm)} cm</span>}
                  {l.body_fat != null && <span className="text-muted"> · {l.body_fat.toFixed(1)}% <span className="text-[11px]">({l.body_fat_source})</span></span>}
                  {(l.arm_cm || l.chest_cm || l.thigh_cm || l.calf_cm) && <Ruler size={13} className="ml-1.5 inline text-muted" />}
                  {l.photo_path && <Camera size={13} className="ml-1.5 inline text-muted" />}
                </div>
                <button onClick={() => deleteRow('body_logs', l.id)} className="p-1 text-muted" aria-label="Delete entry"><Trash2 size={15} /></button>
              </div>
            ))}
          </Card>
        </>
      )}

      <BodyLogSheet open={sheet === 'weight' || sheet === 'tape'} mode={sheet === 'tape' ? 'tape' : 'weight'} onClose={close} settings={settings} lastWeight={lastWeight} />
      <AIPhotoSheet open={sheet === 'ai'} onClose={close} settings={settings} lastWeight={lastWeight} />
      <ProgressCheckinSheet open={sheet === 'progress'} onClose={close} settings={settings} rawBodyLogs={bodyLogs} />
      <LifeEventSheet open={sheet === 'event'} onClose={close} settings={settings} />
      <Sheet open={sheet === 'profile'} onClose={close} title="Body profile">
        <ProfileForm settings={settings} onDone={close} />
        <div className="mt-6 border-t border-line pt-4">
          <div className="mb-2 text-sm font-semibold">More about you</div>
          <div className="space-y-1.5">
            {([
              ['target', '🎯 Target weight & date', settings.target_weight_kg != null ? `${w(settings.target_weight_kg)}${settings.target_date ? ` by ${new Date(settings.target_date + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}` : 'Not set'],
              ['lifestyle', '🥗 Diet, allergies & activity', settings.diet_type ? DIET_LABEL[settings.diet_type] : 'Not set'],
              ['health', '🩺 Health & safety', settings.health_flags == null ? 'Not answered' : settings.health_flags.length ? `${settings.health_flags.length} noted` : 'None apply'],
            ] as const).map(([k, label, val]) => (
              <button key={k} onClick={() => setSheet(k)} className="flex w-full items-center justify-between rounded-xl bg-card2 px-3 py-2.5 text-left text-sm">
                <span>{label}</span>
                <span className="text-xs text-muted">{val} ›</span>
              </button>
            ))}
          </div>
        </div>
      </Sheet>
      <Sheet open={sheet === 'target'} onClose={close} title="🎯 Target weight">
        {sheet === 'target' && <TargetStep compact settings={settings} currentKg={comp?.current.weight ?? lastWeight} onDone={close} />}
      </Sheet>
      <Sheet open={sheet === 'lifestyle'} onClose={close} title="🥗 Diet, allergies & activity">
        {sheet === 'lifestyle' && <LifestyleStep compact settings={settings} onDone={close} />}
      </Sheet>
      <Sheet open={sheet === 'health'} onClose={close} title="🩺 Health & safety">
        {sheet === 'health' && <HealthStep compact settings={settings} onDone={close} />}
      </Sheet>

      <Sheet open={!!info} onClose={() => setInfo(null)} title="How is this calculated?">
        <div className="space-y-3 text-sm leading-relaxed text-white/85">{info && INFO[info]({ maxMonthly: muscle.maxMonthly, unit, tier: muscle.tier, tierLabel: muscle.tierLabel, errorPct: muscle.errorPct })}</div>
      </Sheet>
    </Page>
  );
}

function TargetCard({ target, unit, onSet }: { target: TargetProgress | null; unit: 'kg' | 'lb'; onSet: () => void }) {
  if (!target) {
    return (
      <button onClick={onSet} className="mt-2 flex w-full items-center justify-between rounded-2xl border border-dashed border-line bg-card px-4 py-3 text-left text-sm">
        <span>🎯 <b>Set a target weight</b> <span className="text-muted">to see if you're on track</span></span>
        <span className="text-accent">›</span>
      </button>
    );
  }
  const d = (kg: number) => round(toDisplay(Math.abs(kg), unit)!, 2);
  const STATUS: Record<TargetProgress['status'], [string, string]> = {
    reached: ['🎉 Target reached!', 'text-accent'],
    on_track: ['✓ On track', 'text-accent'],
    behind: ['Slightly behind pace', 'text-orange-300'],
    wrong_way: ['Moving the other way', 'text-orange-300'],
    no_data: ['Keep weighing in — 2 weeks to see your pace', 'text-muted'],
    unsafe: ['Date needs an unsafe pace — try a later date', 'text-orange-300'],
  };
  const [label, color] = STATUS[target.status];
  return (
    <button onClick={onSet} className="mt-2 w-full rounded-2xl border border-line bg-card p-4 text-left">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm">
          🎯 Target <b>{round(toDisplay(target.targetKg, unit)!, 1)} {unit}</b>
          {target.date && <span className="text-muted"> by {new Date(target.date + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>}
        </span>
        <span className="text-xs text-muted">{target.status === 'reached' ? '' : `${target.remainingKg < 0 ? '−' : '+'}${d(target.remainingKg)} ${unit} to go`}</span>
      </div>
      <div className={cx('mt-1 text-xs font-semibold', color)}>{label}</div>
      {target.status !== 'reached' && (target.neededPerWeek != null || target.currentPerWeek != null) && (
        <div className="mt-1 text-[11px] text-muted">
          {target.neededPerWeek != null && <>Needed: {target.neededPerWeek < 0 ? '−' : '+'}{d(target.neededPerWeek)} {unit}/wk</>}
          {target.neededPerWeek != null && target.currentPerWeek != null && ' · '}
          {target.currentPerWeek != null && <>Your pace: {target.currentPerWeek < 0 ? '−' : '+'}{d(target.currentPerWeek)} {unit}/wk</>}
        </div>
      )}
    </button>
  );
}

const MEASURE_ROWS: [keyof BodyLogRow, string][] = [
  ['waist_cm', 'Waist'], ['neck_cm', 'Neck'], ['hip_cm', 'Hips'], ['chest_cm', 'Chest'], ['arm_cm', 'Arm'], ['thigh_cm', 'Thigh'], ['calf_cm', 'Calf'],
];

/** First vs latest tape measurement per body part. Muscle groups growing while the waist holds = real muscle. */
function MeasurementsCard({ logs, onAdd }: { logs: BodyLogRow[]; onAdd: () => void }) {
  const rows = MEASURE_ROWS.map(([k, label]) => {
    const withVal = logs.filter((l) => l[k] != null);
    if (!withVal.length) return null;
    const first = withVal[0][k] as number;
    const last = withVal[withVal.length - 1][k] as number;
    return { k, label, first, last, delta: last - first, count: withVal.length };
  }).filter(Boolean) as { k: string; label: string; first: number; last: number; delta: number; count: number }[];
  if (!rows.length) return null;
  return (
    <>
      <SectionTitle right={<button onClick={onAdd} className="text-sm text-accent">Measure</button>}>Measurements (cm)</SectionTitle>
      <Card className="divide-y divide-line/60 p-0">
        {rows.map((r) => {
          const good = r.k === 'waist_cm' || r.k === 'hip_cm' ? r.delta < -0.2 : r.k === 'neck_cm' ? null : r.delta > 0.2;
          return (
            <div key={r.k} className="flex items-center justify-between px-4 py-2 text-sm">
              <span className="text-muted">{r.label}</span>
              <span className="tabular-nums">
                {r.count > 1 && <span className="text-xs text-muted">{r.first.toFixed(1)} → </span>}
                <b>{r.last.toFixed(1)}</b>
                {r.count > 1 && Math.abs(r.delta) >= 0.1 && (
                  <span className={cx('ml-2 text-xs font-semibold', good === true ? 'text-accent' : good === false ? 'text-orange-300' : 'text-muted')}>
                    {r.delta > 0 ? '+' : '−'}{Math.abs(r.delta).toFixed(1)}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </Card>
    </>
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

const INFO: Record<'kcal' | 'muscle' | 'fat' | 'bf', (p: { maxMonthly: number; unit: string; tier: number; tierLabel: string; errorPct: number }) => ReactNode> = {
  kcal: () => (
    <>
      <p><b>Active calories</b> per workout = (MET − 1) × body weight × hours, using values from the <i>2024 Compendium of Physical Activities</i>.</p>
      <p>Strength MET goes from 3.5 (relaxed, long rests) to 6.0 (dense, hard sessions), based on sets per minute and how many compound lifts you did. Cardio uses machine-specific values.</p>
      <p>Your body weight at the time is taken from your weigh-ins (70 kg default until you log one).</p>
      <p className="text-muted">Accuracy: about ±20%, the same as most fitness watches for weight training. "Fat-equivalent" = kcal ÷ 7,700 (the energy in 1 kg of body fat). Actual fat loss also depends on what you eat.</p>
    </>
  ),
  muscle: ({ maxMonthly, unit, tier, tierLabel, errorPct }) => (
    <>
      <p>You're currently on <b>Tier {tier} ({tierLabel}, ±{errorPct}%)</b>.</p>
      <p>Your realistic natural ceiling is about <b>{round(maxMonthly, 2)} kg/month</b>{unit === 'lb' ? ` (${round(maxMonthly * 2.2, 1)} lb)` : ''}, scaled by your body weight, sex, age, and lifting experience (Aragon / McDonald rates).</p>
      <p><b>How each tier works:</b><br />
        • <b>Tier 1 (±40%):</b> Strength sets (cardio excluded) + progressive overload (PRs)<br />
        • <b>Tier 2 (±25–30%):</b> + Weight trend <i>or</i> food logs (protein & calories)<br />
        • <b>Tier 3 (±20%):</b> + Both weight trend & food logs<br />
        • <b>Tier 4 (±15%):</b> + 2+ tape/body-fat measurements (≥4 wks apart) blending actual lean-mass change
      </p>
      <p className="text-muted">"What held you back" only flags factors you actually logged — it never penalizes protein or calories unless you tracked them.</p>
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
