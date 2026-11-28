import { ArrowDown, ArrowUp, Copy, MoreVertical, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ExercisePicker, Field, usePickerOpen } from '../components/ExercisePicker';
import { Stepper } from '../components/Stepper';
import { Button, Card, Empty, Header, Page, Sheet } from '../components/ui';
import { db, deleteRow, saveRow, uid } from '../lib/db';
import { useActive, useExercises, useRoutines, useWorkouts } from '../lib/hooks';
import { startWorkout } from '../lib/workout';
import type { RoutineExercise, RoutineRow } from '../types';

export function Routines() {
  const nav = useNavigate();
  const routines = useRoutines();
  const history = useWorkouts() ?? [];
  const active = useActive();
  const ex = useExercises();
  const [menu, setMenu] = useState<RoutineRow | null>(null);

  const start = async (r: RoutineRow) => {
    if (!active) await startWorkout({ routine: r, history });
    nav('/workout');
  };

  return (
    <Page>
      <Header title="Routines" right={<Button size="sm" onClick={() => nav('/routines/new')}><Plus size={16} /> New</Button>} />
      {routines && routines.length === 0 && (
        <Empty emoji="📋" title="No routines yet">
          Create one now, or finish any workout and tap <b>Save as routine</b>. Perfect while you're still figuring out your split.
        </Empty>
      )}
      <div className="space-y-3">
        {routines?.map((r) => (
          <Card key={r.id} className="p-3">
            <div className="flex items-start gap-2">
              <button className="min-w-0 flex-1 text-left" onClick={() => nav(`/routines/${r.id}`)}>
                <div className="font-semibold">{r.name}</div>
                <div className="mt-0.5 line-clamp-2 text-sm text-muted">
                  {r.exercises.map((e) => `${e.sets}× ${ex.get(e.exerciseId).name}`).join(' · ') || 'No exercises'}
                </div>
              </button>
              <button onClick={() => setMenu(r)} className="rounded-full p-1.5 text-muted active:bg-card2" aria-label="Routine options"><MoreVertical size={20} /></button>
            </div>
            <Button className="mt-3 w-full" onClick={() => start(r)}><Play size={16} /> {active ? 'Continue current workout' : 'Start'}</Button>
          </Card>
        ))}
      </div>

      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.name}>
        {menu && (
          <div className="space-y-1">
            <button className="flex w-full items-center gap-3 rounded-xl px-3 py-3 active:bg-card2" onClick={() => { nav(`/routines/${menu.id}`); setMenu(null); }}>
              <Pencil size={18} /> Edit
            </button>
            <button
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 active:bg-card2"
              onClick={async () => { await saveRow<RoutineRow>('routines', { id: uid(), name: `${menu.name} (copy)`, exercises: menu.exercises }); setMenu(null); }}
            >
              <Copy size={18} /> Duplicate
            </button>
            <button className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-red-400 active:bg-card2" onClick={async () => { await deleteRow('routines', menu.id); setMenu(null); }}>
              <Trash2 size={18} /> Delete
            </button>
          </div>
        )}
      </Sheet>
    </Page>
  );
}

export function RoutineEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const ex = useExercises();
  const [name, setName] = useState('');
  const [items, setItems] = useState<RoutineExercise[]>([]);
  const [picker, setPicker] = usePickerOpen();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const draftKey = `routine-draft:${id}`;
    const raw = sessionStorage.getItem(draftKey);
    if (raw) {
      sessionStorage.removeItem(draftKey);
      try {
        const d = JSON.parse(raw) as { name: string; items: RoutineExercise[] };
        setName(d.name);
        setItems(d.items);
        setLoaded(true);
        return;
      } catch {
        /* ignore */
      }
    }
    if (isNew || !id) {
      setLoaded(true);
      return;
    }
    db.routines.get(id).then((r) => {
      if (r) {
        setName(r.name);
        setItems(r.exercises);
      }
      setLoaded(true);
    });
  }, [id, isNew]);

  const save = async () => {
    await saveRow<RoutineRow>('routines', { id: isNew ? uid() : id!, name: name.trim(), exercises: items });
    nav('/routines', { replace: true });
  };

  const move = (i: number, d: -1 | 1) => {
    const arr = [...items];
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    setItems(arr);
  };

  if (!loaded) return null;

  return (
    <Page>
      <Header back title={isNew ? 'New routine' : 'Edit routine'} right={<Button size="sm" disabled={!name.trim()} onClick={save}>Save</Button>} />
      <Field label="Name">
        <input className="input" autoFocus={isNew} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Push Day, Day A, Monday" />
      </Field>

      <div className="mt-5 space-y-2">
        {items.map((it, i) => (
          <Card key={`${it.exerciseId}-${i}`} className="flex items-center gap-2 p-3">
            <div className="flex flex-col">
              <button disabled={i === 0} onClick={() => move(i, -1)} className="p-1 text-muted disabled:opacity-20" aria-label="Move up"><ArrowUp size={16} /></button>
              <button disabled={i === items.length - 1} onClick={() => move(i, 1)} className="p-1 text-muted disabled:opacity-20" aria-label="Move down"><ArrowDown size={16} /></button>
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{ex.get(it.exerciseId).name}</div>
              <div className="text-xs text-muted">{ex.get(it.exerciseId).muscle}</div>
            </div>
            <div className="w-28">
              <Stepper value={it.sets} step={1} min={1} decimals={false} onChange={(v) => setItems(items.map((x, j) => (j === i ? { ...x, sets: Math.max(1, v ?? 1) } : x)))} />
              <div className="mt-0.5 text-center text-[10px] text-muted">sets</div>
            </div>
            <button onClick={() => setItems(items.filter((_, j) => j !== i))} className="p-1.5 text-muted" aria-label="Remove"><X size={18} /></button>
          </Card>
        ))}
      </div>

      <Button variant="secondary" size="lg" className="mt-4 w-full" onClick={() => setPicker(true)}>
        <Plus size={20} /> Add exercises
      </Button>

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        onInspect={() => sessionStorage.setItem(`routine-draft:${id}`, JSON.stringify({ name, items }))}
        onPick={(ids) => setItems([...items, ...ids.map((exerciseId) => ({ exerciseId, sets: 3 }))])}
      />
    </Page>
  );
}
