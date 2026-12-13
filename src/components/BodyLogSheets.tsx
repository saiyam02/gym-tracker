import { Camera, Loader2, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Field } from './ExercisePicker';
import { Button, Chip, Sheet } from './ui';
import { ageOf, navyBodyFat } from '../lib/body';
import { saveRow, uid } from '../lib/db';
import { compressImage, estimateBodyFatFromPhoto, savePhoto, type BodyFatAIResult } from '../lib/photos';
import { toDisplay, toKg } from '../lib/stats';
import { cloudEnabled } from '../lib/supabase';
import { track } from '../lib/telemetry';
import type { BodyLogRow, SettingsRow } from '../types';

const nowLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

const emptyLog = (): Omit<BodyLogRow, 'updated_at' | 'deleted' | '_dirty'> => ({
  id: uid(), date: new Date().toISOString(), weight_kg: null, waist_cm: null, neck_cm: null, hip_cm: null,
  body_fat: null, body_fat_source: null, photo_path: null, notes: null,
});

/** Weigh-in + optional tape measurements + optional progress photo. */
export function BodyLogSheet({ open, onClose, settings, mode, lastWeight }: {
  open: boolean; onClose: () => void; settings: SettingsRow; mode: 'weight' | 'tape'; lastWeight: number | null;
}) {
  const unit = settings.unit;
  const [date, setDate] = useState(nowLocal);
  const [weight, setWeight] = useState('');
  const [mUnit, setMUnit] = useState<'cm' | 'in'>('cm');
  const [waist, setWaist] = useState('');
  const [neck, setNeck] = useState('');
  const [hip, setHip] = useState('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) setDate(nowLocal());
  }, [open]);

  const toCm = (v: string) => (v ? Number(v) * (mUnit === 'in' ? 2.54 : 1) : null);
  const bf = settings.sex && settings.height_cm && toCm(waist) && toCm(neck)
    ? navyBodyFat(settings.sex, settings.height_cm, toCm(waist)!, toCm(neck)!, toCm(hip)) : null;
  const weightKg = weight ? toKg(Number(weight), unit) : null;
  const canSave = !!(weightKg || bf || photo);

  const save = async () => {
    setSaving(true);
    const photo_path = photo ? await savePhoto(photo) : null;
    await saveRow<BodyLogRow>('body_logs', {
      ...emptyLog(), date: new Date(date).toISOString(), weight_kg: weightKg,
      waist_cm: toCm(waist), neck_cm: toCm(neck), hip_cm: toCm(hip),
      body_fat: bf, body_fat_source: bf ? 'tape' : null, photo_path,
    });
    track('body_logged', { kind: bf ? 'tape' : photo ? 'photo' : 'weight' });
    setSaving(false);
    setWeight(''); setWaist(''); setNeck(''); setHip(''); setPhoto(null); setDate(nowLocal());
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={mode === 'tape' ? 'Measure body fat' : 'Log weigh-in'}>
      <div className="space-y-4">
        <Field label="Date & time"><input type="datetime-local" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={`Body weight (${unit})`}>
          <input className="input text-lg font-semibold" inputMode="decimal" autoFocus={mode === 'weight'} placeholder={lastWeight ? String(toDisplay(lastWeight, unit)) : unit === 'kg' ? 'e.g. 72.5' : 'e.g. 160'} value={weight} onChange={(e) => setWeight(e.target.value.replace(',', '.'))} />
        </Field>
        {mode === 'weight' && <p className="-mt-2 text-xs text-muted">Tip: weigh in the morning, after the bathroom, before eating. Daily ups and downs are normal (water, salt); the app shows a smoothed trend line.</p>}

        {mode === 'tape' && (
          <>
            <div className="rounded-xl bg-card2 p-3 text-xs leading-relaxed text-muted">
              <b className="text-white">How to measure (US Navy method):</b><br />
              • <b>Waist</b>: {settings.sex === 'female' ? 'at the narrowest point' : 'horizontally at the belly button'}, relaxed (don't suck in)<br />
              • <b>Neck</b>: just below the Adam's apple, tape sloping slightly down to the front<br />
              {settings.sex === 'female' && <>• <b>Hips</b>: widest point of the buttocks<br /></>}
              Measure 2× and use the average. Same time of day each time.
            </div>
            <div className="flex items-center justify-between text-sm text-muted">
              <span>Measurements</span>
              <span className="flex gap-1"><Chip active={mUnit === 'cm'} onClick={() => setMUnit('cm')}>cm</Chip><Chip active={mUnit === 'in'} onClick={() => setMUnit('in')}>inches</Chip></span>
            </div>
            <div className={`grid gap-2 ${settings.sex === 'female' ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <input className="input" inputMode="decimal" placeholder="Waist" value={waist} onChange={(e) => setWaist(e.target.value)} />
              <input className="input" inputMode="decimal" placeholder="Neck" value={neck} onChange={(e) => setNeck(e.target.value)} />
              {settings.sex === 'female' && <input className="input" inputMode="decimal" placeholder="Hips" value={hip} onChange={(e) => setHip(e.target.value)} />}
            </div>
            {bf != null && (
              <div className="rounded-xl border border-accent/40 bg-accent-dim p-3 text-center">
                <div className="text-xs text-muted">Estimated body fat</div>
                <div className="text-3xl font-bold">{bf.toFixed(1)}%</div>
                <div className="text-xs text-muted">US Navy formula · typical accuracy ±3–4%</div>
              </div>
            )}
          </>
        )}

        <div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await compressImage(f)); }} />
          <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()}>
            <Camera size={18} /> {photo ? 'Progress photo added ✓ (tap to change)' : 'Add progress photo (optional)'}
          </Button>
          <p className="mt-1 text-[11px] text-muted">Photos are private: stored on your phone and in your own locked Supabase storage.</p>
        </div>

        <Button className="w-full" size="lg" disabled={!canSave || saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </Sheet>
  );
}

/** Upload a photo → Gemini vision estimate → optionally save as a body log. */
export function AIPhotoSheet({ open, onClose, settings, lastWeight }: { open: boolean; onClose: () => void; settings: SettingsRow; lastWeight: number | null }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BodyFatAIResult | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const reset = () => { setPhoto(null); setPreview(null); setResult(null); setErr(null); };
  const close = () => { reset(); onClose(); };

  const run = async () => {
    if (!photo) return;
    setBusy(true); setErr(null);
    try {
      setResult(await estimateBodyFatFromPhoto(photo, {
        sex: settings.sex ?? 'unknown', age: ageOf(settings), height_cm: settings.height_cm ?? 0, weight_kg: lastWeight, ethnicity: settings.ethnicity ?? 'unknown',
      }));
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };

  const save = async () => {
    if (!result || !photo) return;
    const photo_path = await savePhoto(photo);
    await saveRow<BodyLogRow>('body_logs', { ...emptyLog(), weight_kg: lastWeight, body_fat: result.estimate, body_fat_source: 'photo', photo_path, notes: result.notes });
    track('body_logged', { kind: 'photo_ai' });
    close();
  };

  return (
    <Sheet open={open} onClose={close} title="AI photo estimate">
      {!cloudEnabled ? (
        <p className="text-muted">This needs the cloud setup (Supabase + a Gemini API key) because the photo is analysed on a server. Meanwhile, the tape-measure method is free, private and usually more accurate.</p>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-card2 p-3 text-xs leading-relaxed text-muted">
            <b className="text-white">For the best estimate:</b> good front lighting, phone at chest height, relaxed posture, shirtless or a fitted top, torso fully visible.
            The photo is sent to Google's Gemini AI for analysis. Accuracy is about <b>±4–6%</b>, so treat it as a cross-check for your tape measurement.
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            const b = await compressImage(f, 1024); setPhoto(b); setPreview(URL.createObjectURL(b)); setResult(null);
          }} />
          {preview ? (
            <img src={preview} alt="Selected" className="mx-auto max-h-72 rounded-xl" onClick={() => fileRef.current?.click()} />
          ) : (
            <Button variant="secondary" className="w-full py-10" onClick={() => fileRef.current?.click()}><Camera size={20} /> Choose or take a photo</Button>
          )}
          {photo && !result && (
            <Button className="w-full" size="lg" disabled={busy} onClick={run}>
              {busy ? <><Loader2 size={18} className="animate-spin" /> Analysing…</> : <><Sparkles size={18} /> Estimate body fat</>}
            </Button>
          )}
          {err && <div className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{err}</div>}
          {result && (
            <div className="rounded-xl border border-accent/40 bg-accent-dim p-4 text-center">
              <div className="text-xs text-muted">AI estimate</div>
              <div className="text-4xl font-bold">{result.estimate.toFixed(0)}%</div>
              <div className="text-sm text-muted">Likely range {result.low.toFixed(0)}–{result.high.toFixed(0)}% · {result.confidence} confidence</div>
              {result.notes && <p className="mt-2 text-sm">{result.notes}</p>}
              <Button className="mt-4 w-full" onClick={save}>Save to my log</Button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
