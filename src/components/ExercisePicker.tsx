import { Check, ChevronRight, Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { matchesQuery } from '../data/exercises';
import { saveRow, uid } from '../lib/db';
import { TYPE_LABEL } from '../lib/exerciseFields';
import { useExercises, useWorkouts } from '../lib/hooks';
import { MUSCLES, type CustomExerciseRow, type ExerciseType, type Muscle } from '../types';
import { ExerciseThumb } from './ExerciseThumb';
import { Button, Chip, cx, Sheet } from './ui';

const RESUME_KEY = 'gym-picker-resume';

interface PickerResume {
  pathname: string;
  q: string;
  muscle: Muscle | null;
  selected: string[];
  ts: number;
}

function readResume(pathname: string): PickerResume | null {
  try {
    const raw = sessionStorage.getItem(RESUME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PickerResume;
    if (parsed.pathname === pathname && Date.now() - parsed.ts < 5 * 60_000) return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

/** Keeps the ExercisePicker open when returning (< Back) after viewing an exercise page. */
export function usePickerOpen(): [boolean, (v: boolean) => void] {
  const loc = useLocation();
  const [open, setOpen] = useState(() => !!readResume(loc.pathname));
  return [open, setOpen];
}

/** Bottom sheet to pick one or more exercises (library + custom), or create a new custom one. */
export function ExercisePicker({
  open,
  onClose,
  onPick,
  onInspect,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (ids: string[]) => void;
  onInspect?: () => void;
}) {
  const loc = useLocation();
  const nav = useNavigate();
  const { list, get } = useExercises();
  const history = useWorkouts();
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(60);
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Restore search & selection if returning from an exercise detail page
  useEffect(() => {
    if (!open) return;
    const res = readResume(loc.pathname);
    if (res) {
      setQ(res.q);
      setMuscle(res.muscle);
      setSelected(res.selected);
      sessionStorage.removeItem(RESUME_KEY);
    }
  }, [open, loc.pathname]);

  const filtered = useMemo(() => list.filter((e) => (!muscle || e.muscle === muscle) && matchesQuery(e, q)), [list, q, muscle]);

  // exercises you've done recently, shown first when not searching
  const recent = useMemo(() => {
    const seen: string[] = [];
    for (const w of history ?? []) for (const e of w.exercises) if (!seen.includes(e.exerciseId)) seen.push(e.exerciseId);
    return seen.slice(0, 12).map(get).filter((e) => !muscle || e.muscle === muscle);
  }, [history, get, muscle]);
  const showRecent = !q.trim() && recent.length > 0;

  const close = () => {
    sessionStorage.removeItem(RESUME_KEY);
    setSelected([]);
    setQ('');
    setLimit(60);
    setCreating(false);
    onClose();
  };
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const inspect = (id: string) => {
    onInspect?.();
    const state: PickerResume = { pathname: loc.pathname, q, muscle, selected, ts: Date.now() };
    sessionStorage.setItem(RESUME_KEY, JSON.stringify(state));
    nav(`/exercises/${id}`);
  };

  const row = (e: (typeof list)[number], key: string) => {
    const on = selected.includes(e.id);
    return (
      <div key={key} className={cx('flex items-center transition-colors', on && 'bg-accent/[0.07]')}>
        <button
          type="button"
          onClick={() => toggle(e.id)}
          className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 pl-1 pr-2 text-left active:bg-card2"
        >
          <span
            aria-hidden="true"
            className={cx(
              'flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md border-2 transition',
              on ? 'border-accent bg-accent text-black' : 'border-zinc-400 bg-card2/80',
            )}
          >
            {on && <Check size={15} strokeWidth={3.2} />}
          </span>
          <ExerciseThumb images={e.info?.images} name={e.name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{e.name}</span>
            <span className="block truncate text-xs text-muted">
              {e.muscle} · {e.equipment || (e.custom ? 'Custom' : '')}{e.info?.detailed ? ' · ⭐ Guide' : ''}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => inspect(e.id)}
          aria-label={`How to do ${e.name}`}
          title="How to do this exercise"
          className="ml-0.5 flex h-11 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 active:bg-card2 active:text-white"
        >
          <ChevronRight size={20} />
        </button>
      </div>
    );
  };

  return (
    <Sheet open={open} onClose={close} title={creating ? 'New exercise' : 'Add exercises'}>
      {creating ? (
        <CreateCustom
          initialName={q}
          onCancel={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setSelected((s) => [...s, id]);
          }}
        />
      ) : (
        <>
          <div className="sticky top-0 z-10 -mx-4 bg-card px-4 pb-2">
            <div className="flex items-center gap-2 rounded-xl border border-line bg-card2 px-3">
              <Search size={18} className="text-muted" />
              <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(60); }} placeholder="Search exercises" className="w-full bg-transparent py-2.5 outline-none" />
            </div>
            <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
              <Chip active={!muscle} onClick={() => setMuscle(null)}>All</Chip>
              {MUSCLES.map((m) => (
                <Chip key={m} active={muscle === m} onClick={() => setMuscle(m)}>{m}</Chip>
              ))}
            </div>
          </div>
          <button onClick={() => setCreating(true)} className="mb-1 flex w-full items-center gap-3 rounded-xl px-2 py-3 text-accent active:bg-card2">
            <Plus size={20} /> Create custom exercise{q && ` "${q}"`}
          </button>
          {showRecent && <div className="px-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">Recently used</div>}
          <div className="divide-y divide-line">
            {(showRecent ? recent : []).map((e) => row(e, `r-${e.id}`))}
          </div>
          <div className="px-1 pt-3 text-xs font-semibold uppercase tracking-wider text-muted">
            {q.trim() ? `${filtered.length} result${filtered.length === 1 ? '' : 's'}` : `All exercises (${filtered.length})`}
          </div>
          <div className="divide-y divide-line">
            {filtered.slice(0, limit).map((e) => row(e, e.id))}
          </div>
          {filtered.length > limit && (
            <button onClick={() => setLimit(limit + 100)} className="w-full py-3 text-sm text-accent">
              Show more ({filtered.length - limit} left) — or search to narrow down
            </button>
          )}
          {selected.length > 0 && (
            <div className="sticky bottom-0 -mx-4 -mb-6 border-t border-line bg-card px-4 pb-5 pt-3">
              <Button className="w-full" size="lg" onClick={() => { onPick(selected); close(); }}>
                Add {selected.length} exercise{selected.length > 1 ? 's' : ''}
              </Button>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}

function CreateCustom({ initialName, onCancel, onCreated }: { initialName: string; onCancel: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState(initialName);
  const [muscle, setMuscle] = useState<Muscle>('Chest');
  const [type, setType] = useState<ExerciseType>('weight');
  const [equipment, setEquipment] = useState('');
  const save = async () => {
    const id = `custom-${uid()}`;
    await saveRow<CustomExerciseRow>('custom_exercises', { id, name: name.trim(), muscle, type, equipment: equipment.trim() || null });
    onCreated(id);
  };
  return (
    <div className="space-y-4">
      <Field label="Name"><input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Smith Machine Squat" className="input" /></Field>
      <Field label="Muscle group">
        <div className="flex flex-wrap gap-2">{MUSCLES.map((m) => <Chip key={m} active={m === muscle} onClick={() => setMuscle(m)}>{m}</Chip>)}</div>
      </Field>
      <Field label="Tracking units">
        <div className="flex flex-wrap gap-2">
          {(['weight', 'bodyweight', 'assisted', 'time', 'weight_distance', 'treadmill', 'cardio_machine', 'rowing'] as ExerciseType[]).map((t) => (
            <Chip key={t} active={type === t} onClick={() => setType(t)}>{TYPE_LABEL[t]}</Chip>
          ))}
        </div>
      </Field>
      <Field label="Equipment (optional)"><input value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="e.g. Smith machine" className="input" /></Field>
      <div className="flex gap-2 pt-2">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>Cancel</Button>
        <Button className="flex-1" disabled={!name.trim()} onClick={save}>Create</Button>
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="block">
      <div className="mb-1.5 text-sm text-muted">{label}</div>
      {children}
    </div>
  );
}
