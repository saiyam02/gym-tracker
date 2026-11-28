import { Check, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TYPE_LABEL } from '../lib/exerciseFields';
import { saveRow, uid } from '../lib/db';
import { useExercises, useWorkouts } from '../lib/hooks';
import { matchesQuery } from '../data/exercises';
import { MUSCLES, type CustomExerciseRow, type ExerciseType, type Muscle } from '../types';
import { Button, Chip, cx, MUSCLE_EMOJI, Sheet } from './ui';

/** Bottom sheet to pick one or more exercises (library + custom), or create a new custom one. */
export function ExercisePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (ids: string[]) => void }) {
  const { list, get } = useExercises();
  const history = useWorkouts();
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(60);
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => list.filter((e) => (!muscle || e.muscle === muscle) && matchesQuery(e, q)), [list, q, muscle]);

  // exercises you've done recently, shown first when not searching
  const recent = useMemo(() => {
    const seen: string[] = [];
    for (const w of history ?? []) for (const e of w.exercises) if (!seen.includes(e.exerciseId)) seen.push(e.exerciseId);
    return seen.slice(0, 12).map(get).filter((e) => !muscle || e.muscle === muscle);
  }, [history, get, muscle]);
  const showRecent = !q.trim() && recent.length > 0;

  const close = () => {
    setSelected([]);
    setQ('');
    setLimit(60);
    setCreating(false);
    onClose();
  };
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const row = (e: (typeof list)[number], key: string) => {
    const on = selected.includes(e.id);
    return (
      <button key={key} onClick={() => toggle(e.id)} className="flex w-full items-center gap-3 px-2 py-3 text-left active:bg-card2">
        <span className="text-xl">{MUSCLE_EMOJI[e.muscle]}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{e.name}</span>
          <span className="block truncate text-xs text-muted">{e.muscle} · {e.equipment || (e.custom ? 'Custom' : '')}{e.info?.detailed ? ' · ⭐ Guide' : ''}</span>
        </span>
        <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border', on ? 'border-accent bg-accent text-black' : 'border-line')}>
          {on && <Check size={16} strokeWidth={3} />}
        </span>
      </button>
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
          {showRecent && <div className="px-2 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">Recently used</div>}
          <div className="divide-y divide-line">
            {(showRecent ? recent : []).map((e) => row(e, `r-${e.id}`))}
          </div>
          <div className="px-2 pt-3 text-xs font-semibold uppercase tracking-wider text-muted">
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
            <div className="sticky bottom-0 -mx-4 bg-card px-4 pt-3">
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
