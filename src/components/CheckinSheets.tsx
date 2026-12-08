import { Camera, Repeat, Timer, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { navyBodyFat } from '../lib/body';
import { LIFE_EVENTS, saveCheckin } from '../lib/checkins';
import { saveRow, uid } from '../lib/db';
import { compressImage, savePhoto, usePhotoUrl } from '../lib/photos';
import { dayKey, round, toDisplay, toKg } from '../lib/stats';
import type { BodyFatSource, BodyLogRow, FoodDayRow, LifeEventRow, LifeEventType, SettingsRow, WorkoutRow } from '../types';
import { sumMacros, isCompleteFoodDay } from '../lib/nutrition';
import type { TrendPoint } from '../lib/body';
import { Button, Chip, cx, Sheet } from './ui';

const DAY = 864e5;

const emptyLog = (): Omit<BodyLogRow, 'updated_at' | 'deleted' | '_dirty'> => ({
  id: uid(), date: new Date().toISOString(), weight_kg: null, waist_cm: null, neck_cm: null, hip_cm: null,
  body_fat: null, body_fat_source: null, photo_path: null, notes: null,
});

const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-1.5 text-sm text-muted">{children}</div>;

function EmojiScale({ options, value, onChange }: { options: [number, string, string][]; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {options.map(([v, emoji, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(value === v ? null : v)}
          className={cx('flex flex-col items-center rounded-xl border py-2 text-[10px]', value === v ? 'border-accent bg-accent-dim text-accent' : 'border-line bg-card2 text-muted')}
        >
          <span className="text-xl">{emoji}</span>
          {label}
        </button>
      ))}
    </div>
  );
}

const ENERGY: [number, string, string][] = [[1, '😴', 'Drained'], [2, '😕', 'Low'], [3, '😐', 'OK'], [4, '🙂', 'Good'], [5, '💪', 'Great']];
const WEEK_RATING: [number, string, string][] = [[1, '😫', 'Rough'], [2, '😕', 'Meh'], [3, '😐', 'OK'], [4, '🙂', 'Good'], [5, '🔥', 'Great']];
const SLEEP: [number, string][] = [[5, '≤5h'], [6, '6h'], [7, '7h'], [8, '8h'], [9, '9h+']];

// ---------------- morning check-in ----------------

export function MorningCheckinSheet({ open, onClose, settings, lastWeight, preview }: {
  open: boolean; onClose: () => void; settings: SettingsRow; lastWeight: number | null; preview?: boolean;
}) {
  const unit = settings.unit;
  const [weight, setWeight] = useState('');
  const [sleep, setSleep] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) { setWeight(''); setSleep(null); setEnergy(null); }
  }, [open]);

  const weightKg = weight ? toKg(Number(weight), unit) : null;
  const save = async () => {
    setSaving(true);
    if (!preview) {
      if (weightKg) await saveRow<BodyLogRow>('body_logs', { ...emptyLog(), weight_kg: weightKg });
      if (sleep != null || energy != null) await saveCheckin(dayKey(new Date()), { sleep_hours: sleep, energy });
    }
    setSaving(false);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="☀️ Morning check-in">
      <div className="space-y-5">
        <div>
          <Label>Weight ({unit})</Label>
          <input
            className="input text-2xl font-bold"
            inputMode="decimal"
            autoFocus
            placeholder={lastWeight ? String(round(toDisplay(lastWeight, unit)!, 1)) : unit === 'kg' ? 'e.g. 72.5' : 'e.g. 160'}
            value={weight}
            onChange={(e) => setWeight(e.target.value.replace(',', '.'))}
          />
          <p className="mt-1 text-[11px] text-muted">Best: after the loo, before food or drink. Daily swings are normal — we use the trend.</p>
        </div>
        <div>
          <Label>Sleep last night</Label>
          <div className="grid grid-cols-5 gap-1.5">
            {SLEEP.map(([v, l]) => (
              <button key={v} type="button" onClick={() => setSleep(sleep === v ? null : v)} className={cx('rounded-xl border py-2.5 text-sm font-semibold', sleep === v ? 'border-accent bg-accent-dim text-accent' : 'border-line bg-card2')}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div>
          <Label>Energy</Label>
          <EmojiScale options={ENERGY} value={energy} onChange={setEnergy} />
        </div>
        <Button className="w-full" size="lg" disabled={saving || (!weightKg && sleep == null && energy == null)} onClick={save}>
          {saving ? 'Saving…' : 'Save · 10 sec'}
        </Button>
      </div>
    </Sheet>
  );
}

// ---------------- weekly check-in ----------------

export function WeeklyCheckinSheet({ open, onClose, settings, workouts, trend, foodDays, rawBodyLogs, preview }: {
  open: boolean; onClose: () => void; settings: SettingsRow; workouts: WorkoutRow[]; trend: TrendPoint[];
  foodDays: FoodDayRow[]; rawBodyLogs: BodyLogRow[]; preview?: boolean;
}) {
  const unit = settings.unit;
  const [mUnit, setMUnit] = useState<'cm' | 'in'>('cm');
  const [waist, setWaist] = useState('');
  const [steps, setSteps] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) { setWaist(''); setSteps(''); setRating(null); }
  }, [open]);

  // last 7 days summary
  const weekAgo = Date.now() - 7 * DAY;
  const days = new Set(workouts.filter((w) => new Date(w.started_at).getTime() >= weekAgo).map((w) => dayKey(w.started_at))).size;
  const last = trend.at(-1);
  const prev = [...trend].reverse().find((p) => new Date(p.date).getTime() <= weekAgo);
  const weightChange = last && prev ? last.trend - prev.trend : null;
  const fromKey = dayKey(new Date(weekAgo));
  const food = foodDays.filter((f) => f.id > fromKey && isCompleteFoodDay(f));
  const avg = (fn: (m: ReturnType<typeof sumMacros>) => number) => (food.length ? Math.round(food.reduce((a, f) => a + fn(sumMacros(f.entries)), 0) / food.length) : null);

  const lastTape = [...rawBodyLogs].reverse().find((l) => l.neck_cm != null && Date.now() - new Date(l.date).getTime() < 56 * DAY);
  const lastWaist = [...rawBodyLogs].reverse().find((l) => l.waist_cm != null);
  const toCm = (v: string) => (v ? Number(v) * (mUnit === 'in' ? 2.54 : 1) : null);
  const waistCm = toCm(waist);
  const bf = waistCm && lastTape && settings.sex && settings.height_cm
    ? navyBodyFat(settings.sex, settings.height_cm, waistCm, lastTape.neck_cm!, lastTape.hip_cm)
    : null;
  const disp = (cm: number) => (mUnit === 'in' ? round(cm / 2.54, 1) : round(cm, 1));

  const save = async () => {
    setSaving(true);
    if (!preview) {
      if (waistCm) {
        await saveRow<BodyLogRow>('body_logs', {
          ...emptyLog(), waist_cm: waistCm, neck_cm: bf ? lastTape!.neck_cm : null, hip_cm: bf ? lastTape!.hip_cm : null,
          body_fat: bf, body_fat_source: bf ? 'tape' : null,
        });
      }
      const stepsN = steps ? Math.round(Number(steps)) : null;
      if (stepsN || rating != null) await saveCheckin(dayKey(new Date()), { avg_steps: stepsN, week_rating: rating });
      localStorage.setItem('checkin:lastWeekly', dayKey(new Date()));
    }
    setSaving(false);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="📏 Weekly check-in">
      <div className="space-y-5">
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-card2 p-3 text-center">
          <div>
            <div className="text-[11px] text-muted">Workouts</div>
            <div className={cx('text-lg font-bold', days >= settings.weekly_goal && 'text-accent')}>{days}/{settings.weekly_goal}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Weight trend</div>
            <div className="text-lg font-bold">{weightChange == null ? '—' : `${weightChange <= 0 ? '−' : '+'}${round(toDisplay(Math.abs(weightChange), unit)!, 1)}`}</div>
            <div className="text-[10px] text-muted">{unit} / 7 days</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Food logged</div>
            <div className="text-lg font-bold">{food.length}/7</div>
            {avg((m) => m.protein) != null && <div className="text-[10px] text-muted">{avg((m) => m.protein)}g protein avg</div>}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-sm text-muted">
            <span>Waist (at the belly button, relaxed)</span>
            <span className="flex gap-1"><Chip active={mUnit === 'cm'} onClick={() => setMUnit('cm')}>cm</Chip><Chip active={mUnit === 'in'} onClick={() => setMUnit('in')}>in</Chip></span>
          </div>
          <input className="input text-lg font-semibold" inputMode="decimal" placeholder={lastWaist ? `Last: ${disp(lastWaist.waist_cm!)}` : mUnit === 'cm' ? 'e.g. 84' : 'e.g. 33'} value={waist} onChange={(e) => setWaist(e.target.value.replace(',', '.'))} />
          {bf != null && <p className="mt-1 text-xs text-accent">≈ {bf.toFixed(1)}% body fat (using your last neck{settings.sex === 'female' ? ' & hip' : ''} measurement)</p>}
        </div>

        <div>
          <Label>Average daily steps this week</Label>
          <input className="input" inputMode="numeric" placeholder="e.g. 8500" value={steps} onChange={(e) => setSteps(e.target.value.replace(/\D/g, ''))} />
          <p className="mt-1 text-[11px] text-muted">Phone Health app → Steps → Week → daily average. Makes your calorie burn more accurate.</p>
        </div>

        <div>
          <Label>How was your week?</Label>
          <EmojiScale options={WEEK_RATING} value={rating} onChange={setRating} />
        </div>

        <Button className="w-full" size="lg" disabled={saving || (!waistCm && !steps && rating == null)} onClick={save}>
          {saving ? 'Saving…' : 'Save check-in'}
        </Button>
      </div>
    </Sheet>
  );
}

// ---------------- monthly progress check-in (full tape + 3-pose photos) ----------------

type Pose = 'front' | 'side' | 'back';
const POSES: { key: Pose; label: string; tip: string; field: 'photo_path' | 'photo_side_path' | 'photo_back_path' }[] = [
  { key: 'front', label: 'Front', tip: 'Face the camera, arms relaxed slightly away from your body', field: 'photo_path' },
  { key: 'side', label: 'Side', tip: 'Turn to your left, arms relaxed, stand tall', field: 'photo_side_path' },
  { key: 'back', label: 'Back', tip: 'Back to the camera, arms relaxed slightly out', field: 'photo_back_path' },
];

const MEASURES: { key: 'waist_cm' | 'neck_cm' | 'hip_cm' | 'chest_cm' | 'arm_cm' | 'thigh_cm' | 'calf_cm'; label: string; how: string; femaleOnly?: boolean }[] = [
  { key: 'waist_cm', label: 'Waist', how: 'At the belly button, relaxed' },
  { key: 'neck_cm', label: 'Neck', how: 'Just below the Adam’s apple' },
  { key: 'hip_cm', label: 'Hips', how: 'Widest point of the bum', femaleOnly: true },
  { key: 'chest_cm', label: 'Chest', how: 'Across the nipples, arms down' },
  { key: 'arm_cm', label: 'Arm', how: 'Flexed, widest point of the bicep' },
  { key: 'thigh_cm', label: 'Thigh', how: 'Widest point, standing relaxed' },
  { key: 'calf_cm', label: 'Calf', how: 'Widest point, standing' },
];

export function ProgressCheckinForm({ settings, rawBodyLogs, onDone, onSkip, saveLabel = 'Save check-in', preview }: {
  settings: SettingsRow; rawBodyLogs: BodyLogRow[]; onDone: () => void; onSkip?: () => void; saveLabel?: string; preview?: boolean;
}) {
  const [mUnit, setMUnit] = useState<'cm' | 'in'>('cm');
  const [vals, setVals] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Partial<Record<Pose, Blob>>>({});
  const [camera, setCamera] = useState<Pose | null>(null);
  const [knownOpen, setKnownOpen] = useState(false);
  const [knownBf, setKnownBf] = useState('');
  const [knownSrc, setKnownSrc] = useState<BodyFatSource>('dexa');
  const [saving, setSaving] = useState(false);

  const measures = MEASURES.filter((m) => !m.femaleOnly || settings.sex === 'female');
  const lastOf = (key: string) => [...rawBodyLogs].reverse().find((l) => (l as unknown as Record<string, unknown>)[key] != null);
  const toCm = (v?: string) => (v ? Number(v) * (mUnit === 'in' ? 2.54 : 1) : null);
  const disp = (cm: number) => (mUnit === 'in' ? round(cm / 2.54, 1) : round(cm, 1));
  const waist = toCm(vals.waist_cm);
  const neck = toCm(vals.neck_cm);
  const navy = settings.sex && settings.height_cm && waist && neck ? navyBodyFat(settings.sex, settings.height_cm, waist, neck, toCm(vals.hip_cm)) : null;
  const known = knownOpen && knownBf ? Number(knownBf) : null;
  const anyMeasure = measures.some((m) => vals[m.key]);
  const canSave = anyMeasure || Object.keys(photos).length > 0 || (known != null && known > 2 && known < 60);

  const save = async () => {
    setSaving(true);
    if (!preview) {
      const paths: Partial<Record<Pose, string>> = {};
      for (const p of POSES) if (photos[p.key]) paths[p.key] = await savePhoto(photos[p.key]!);
      const row: Omit<BodyLogRow, 'updated_at' | 'deleted' | '_dirty'> = { ...emptyLog() };
      for (const m of measures) (row as unknown as Record<string, number | null>)[m.key] = toCm(vals[m.key]);
      row.body_fat = known ?? navy;
      row.body_fat_source = known != null ? knownSrc : navy != null ? 'tape' : null;
      row.photo_path = paths.front ?? null;
      row.photo_side_path = paths.side ?? null;
      row.photo_back_path = paths.back ?? null;
      await saveRow<BodyLogRow>('body_logs', row);
    }
    setSaving(false);
    onDone();
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <div className="text-sm font-semibold">📏 Measurements</div>
          <span className="flex gap-1"><Chip active={mUnit === 'cm'} onClick={() => setMUnit('cm')}>cm</Chip><Chip active={mUnit === 'in'} onClick={() => setMUnit('in')}>in</Chip></span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {measures.map((m) => {
            const prev = lastOf(m.key) as unknown as Record<string, number> | undefined;
            return (
              <label key={m.key} className="block rounded-xl border border-line bg-card2 px-3 py-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold">{m.label}</span>
                  {prev && <span className="text-[10px] text-muted">last {disp(prev[m.key])}</span>}
                </div>
                <input
                  className="mt-1 w-full bg-transparent text-lg font-bold outline-none placeholder:text-muted/40"
                  inputMode="decimal"
                  placeholder="—"
                  value={vals[m.key] ?? ''}
                  onChange={(e) => setVals((v) => ({ ...v, [m.key]: e.target.value.replace(',', '.') }))}
                />
                <div className="text-[10px] leading-tight text-muted">{m.how}</div>
              </label>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11px] text-muted">Tape snug but not squeezing. Morning, same spot each time. Arm & thigh growth with a steady waist = real muscle.</p>
        {navy != null && !known && (
          <div className="mt-2 rounded-xl border border-accent/40 bg-accent-dim p-2.5 text-center text-sm">
            ≈ <b>{navy.toFixed(1)}%</b> body fat <span className="text-xs text-muted">(US Navy formula, ±3–4%)</span>
          </div>
        )}
      </div>

      <div>
        <button type="button" onClick={() => setKnownOpen((o) => !o)} className="text-sm font-semibold text-accent">
          {knownOpen ? '− ' : '+ '}I have a DEXA or smart-scale reading
        </button>
        {knownOpen && (
          <div className="mt-2 space-y-2">
            <input className="input" inputMode="decimal" placeholder="Body fat %" value={knownBf} onChange={(e) => setKnownBf(e.target.value.replace(',', '.'))} />
            <div className="flex gap-1.5">
              {([['dexa', 'DEXA scan'], ['scale', 'Smart scale'], ['manual', 'Other']] as [BodyFatSource, string][]).map(([k, l]) => (
                <Chip key={k} active={knownSrc === k} onClick={() => setKnownSrc(k)}>{l}</Chip>
              ))}
            </div>
            <p className="text-[11px] text-muted">DEXA is the gold standard and becomes your most trusted reading. Smart scales swing with hydration — use the same time each day.</p>
          </div>
        )}
      </div>

      <div>
        <div className="mb-2 text-sm font-semibold">📸 Progress photos</div>
        <div className="grid grid-cols-3 gap-2">
          {POSES.map((p) => (
            <PhotoSlot key={p.key} label={p.label} blob={photos[p.key]} onTap={() => setCamera(p.key)} />
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-muted">A faint outline of last month's photo helps you match the pose. Private to you.</p>
      </div>

      <div className="space-y-2">
        <Button className="w-full" size="lg" disabled={!canSave || saving} onClick={save}>{saving ? 'Saving…' : saveLabel}</Button>
        {onSkip && <button type="button" onClick={onSkip} className="w-full py-2 text-sm text-muted">Skip for now</button>}
      </div>

      {camera && (
        <GhostCamera
          pose={POSES.find((p) => p.key === camera)!}
          ghostPath={[...rawBodyLogs].reverse().find((l) => l[POSES.find((p) => p.key === camera)!.field])?.[POSES.find((p) => p.key === camera)!.field] ?? null}
          onClose={() => setCamera(null)}
          onCapture={(b) => {
            setPhotos((ph) => ({ ...ph, [camera]: b }));
            setCamera(null);
          }}
        />
      )}
    </div>
  );
}

function PhotoSlot({ label, blob, onTap }: { label: string; blob?: Blob; onTap: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return setUrl(null);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return (
    <button type="button" onClick={onTap} className="relative flex aspect-[3/4] flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-card2 text-muted">
      {url ? <img src={url} alt={label} className="absolute inset-0 h-full w-full object-cover" /> : <Camera size={22} />}
      <span className={cx('relative mt-1 text-xs font-semibold', url && 'absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent py-1 text-white')}>
        {url ? `${label} ✓` : label}
      </span>
    </button>
  );
}

export function ProgressCheckinSheet({ open, onClose, settings, rawBodyLogs, preview }: {
  open: boolean; onClose: () => void; settings: SettingsRow; rawBodyLogs: BodyLogRow[]; preview?: boolean;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="📸 Progress check-in">
      {open && <ProgressCheckinForm settings={settings} rawBodyLogs={rawBodyLogs} onDone={onClose} preview={preview} />}
    </Sheet>
  );
}

// ---------------- camera with ghost overlay of last photo ----------------

function GhostCamera({ pose, ghostPath, onCapture, onClose }: {
  pose: (typeof POSES)[number]; ghostPath: string | null; onCapture: (b: Blob) => void; onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [timer, setTimer] = useState<0 | 3 | 10>(3);
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ghost = usePhotoUrl(ghostPath);
  const mirrored = facing === 'user';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1706 } }, audio: false });
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        streamRef.current = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => {});
        }
        setError(null);
      } catch {
        setError('Camera not available. You can pick a photo instead.');
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing]);

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d')!;
    if (mirrored) { ctx.translate(c.width, 0); ctx.scale(-1, 1); } // save what you saw, so next month's ghost lines up
    ctx.drawImage(v, 0, 0);
    c.toBlob(async (b) => { if (b) onCapture(await compressImage(b)); }, 'image/jpeg', 0.9);
  };

  const shoot = () => {
    if (!timer) return capture();
    let n = timer;
    setCount(n);
    const t = setInterval(() => {
      n -= 1;
      if (n <= 0) { clearInterval(t); setCount(null); capture(); }
      else setCount(n);
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black">
      <div className="pt-safe flex items-center justify-between px-4 py-3 text-white">
        <button onClick={onClose} className="rounded-full bg-white/10 p-2" aria-label="Close camera"><X size={20} /></button>
        <div className="text-center">
          <div className="text-sm font-bold">{pose.label} photo</div>
          <div className="text-[11px] text-white/70">{pose.tip}</div>
        </div>
        <button onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))} className="rounded-full bg-white/10 p-2" aria-label="Flip camera"><Repeat size={20} /></button>
      </div>

      <div className="relative flex-1 overflow-hidden">
        {error ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white/80">
            <p className="text-sm">{error}</p>
            <Button onClick={() => fileRef.current?.click()}><Camera size={18} /> Choose photo</Button>
          </div>
        ) : (
          <>
            <video ref={videoRef} playsInline muted className={cx('h-full w-full object-cover', mirrored && '-scale-x-100')} />
            {ghost ? (
              <img src={ghost} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35" />
            ) : (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-y-6 left-1/2 w-px bg-white/30" />
                <div className="absolute inset-x-10 top-[14%] h-px bg-white/30" />
                <div className="absolute inset-x-10 bottom-[8%] h-px bg-white/30" />
                <div className="absolute inset-x-0 bottom-3 text-center text-[11px] text-white/70">Head on the top line, feet on the bottom line</div>
              </div>
            )}
            {count != null && <div className="absolute inset-0 flex items-center justify-center text-8xl font-black text-white drop-shadow-lg">{count}</div>}
          </>
        )}
      </div>

      <div className="pb-safe flex items-center justify-around px-6 py-5">
        <button onClick={() => setTimer((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))} className="flex w-16 flex-col items-center text-xs text-white/80">
          <Timer size={22} /> {timer ? `${timer}s` : 'Off'}
        </button>
        <button onClick={shoot} disabled={!!error || count != null} className="h-18 w-18 rounded-full border-4 border-white bg-white/20 p-1 disabled:opacity-40" aria-label="Take photo">
          <span className="block h-14 w-14 rounded-full bg-white" />
        </button>
        <button onClick={() => fileRef.current?.click()} className="flex w-16 flex-col items-center text-xs text-white/80">
          <Camera size={22} /> Library
        </button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) onCapture(await compressImage(f)); }} />
    </div>
  );
}

// ---------------- life events ----------------

export function LifeEventSheet({ open, onClose, settings, preset, date: presetDate, preview }: {
  open: boolean; onClose: () => void; settings: SettingsRow; preset?: LifeEventType; date?: string; preview?: boolean;
}) {
  const [type, setType] = useState<LifeEventType | null>(preset ?? null);
  const [date, setDate] = useState(presetDate ?? dayKey(new Date()));
  const [ongoing, setOngoing] = useState(true);
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (open) { setType(preset ?? null); setDate(presetDate ?? dayKey(new Date())); setOngoing(true); setEnd(''); setNote(''); }
  }, [open, preset, presetDate]);

  const def = type ? LIFE_EVENTS[type] : null;
  const save = async () => {
    if (!type) return;
    if (!preview) {
      await saveRow<LifeEventRow>('life_events', {
        id: uid(), date, type, note: note.trim() || null,
        end_date: def?.multiDay ? (ongoing ? null : end || date) : null,
      });
    }
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="🗓️ Log an event">
      <div className="space-y-4">
        <p className="text-xs text-muted">Explains sudden weight changes so they don't count as fat, and pauses streak pressure when life happens.</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(LIFE_EVENTS) as [LifeEventType, (typeof LIFE_EVENTS)[LifeEventType]][])
            .filter(([, v]) => !v.femaleOnly || settings.sex !== 'male')
            .map(([k, v]) => (
              <button key={k} type="button" onClick={() => setType(k)} className={cx('rounded-xl border p-2.5 text-left', type === k ? 'border-accent bg-accent-dim' : 'border-line bg-card2')}>
                <div className="text-sm font-semibold">{v.emoji} {v.label}</div>
              </button>
            ))}
        </div>
        {def && <p className="rounded-lg bg-card2 px-3 py-2 text-xs text-white/80">{def.desc}</p>}
        <div>
          <Label>{def?.multiDay ? 'Started' : 'Date'}</Label>
          <input type="date" className="input" value={date} max={dayKey(new Date())} onChange={(e) => setDate(e.target.value)} />
        </div>
        {def?.multiDay && (
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <Chip active={ongoing} onClick={() => setOngoing(true)}>Still going</Chip>
              <Chip active={!ongoing} onClick={() => setOngoing(false)}>It's over</Chip>
            </div>
            {!ongoing && <input type="date" className="input" value={end} min={date} max={dayKey(new Date())} onChange={(e) => setEnd(e.target.value)} />}
          </div>
        )}
        <input className="input" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button className="w-full" size="lg" disabled={!type} onClick={save}>Save</Button>
      </div>
    </Sheet>
  );
}
