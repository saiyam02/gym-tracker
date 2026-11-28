import { ChevronRight, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExerciseThumb } from '../components/ExerciseThumb';
import { Card, Chip, Header, Page } from '../components/ui';
import { matchesQuery } from '../data/exercises';
import { useExercises, useSettings, useWorkouts } from '../lib/hooks';
import { fmtSession, lastSession } from '../lib/stats';
import { MUSCLES, type Muscle } from '../types';

const EQUIPMENT = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Kettlebell', 'Bands', 'EZ bar', 'Other'];

export default function Library() {
  const nav = useNavigate();
  const { list } = useExercises();
  const history = useWorkouts() ?? [];
  const { unit } = useSettings();
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [limit, setLimit] = useState(80);

  const filtered = useMemo(
    () => list.filter((e) => (!muscle || e.muscle === muscle) && (!equipment || e.equipment.toLowerCase().includes(equipment.toLowerCase())) && matchesQuery(e, q)),
    [list, q, muscle, equipment],
  );

  const reset = () => setLimit(80);

  return (
    <Page>
      <Header title="Exercises" sub={`${list.length} exercises · tap for how-to`} />
      <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3">
        <Search size={18} className="text-muted" />
        <input value={q} onChange={(e) => { setQ(e.target.value); reset(); }} placeholder="Search (e.g. db curl, incline press)" className="w-full bg-transparent py-2.5 outline-none" />
      </div>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        <Chip active={!muscle} onClick={() => { setMuscle(null); reset(); }}>All</Chip>
        {MUSCLES.map((m) => <Chip key={m} active={muscle === m} onClick={() => { setMuscle(muscle === m ? null : m); reset(); }}>{m}</Chip>)}
      </div>
      <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
        {EQUIPMENT.map((eq) => <Chip key={eq} active={equipment === eq} onClick={() => { setEquipment(equipment === eq ? null : eq); reset(); }}>{eq}</Chip>)}
      </div>
      <div className="mt-3 px-1 text-xs text-muted">{filtered.length} exercise{filtered.length === 1 ? '' : 's'} · ⭐ = detailed guide with form cues & common mistakes</div>
      <Card className="mt-2 divide-y divide-line p-0">
        {filtered.slice(0, limit).map((e) => {
          const last = lastSession(history, e.id);
          return (
            <button key={e.id} onClick={() => nav(`/exercises/${e.id}`)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-card2">
              <ExerciseThumb images={e.info?.images} name={e.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{e.info?.detailed && '⭐ '}{e.name}</span>
                <span className="block truncate text-xs text-muted">
                  {last ? <span className="text-accent">Last: {fmtSession(last, unit, e.type)}</span> : `${e.muscle} · ${e.equipment}${e.custom ? ' · Custom' : ''}`}
                </span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-muted" />
            </button>
          );
        })}
        {filtered.length === 0 && <div className="p-6 text-center text-muted">No matches. You can create a custom exercise from inside a workout.</div>}
      </Card>
      {filtered.length > limit && (
        <button onClick={() => setLimit(limit + 150)} className="mt-2 w-full py-3 text-sm text-accent">Show more ({filtered.length - limit} left)</button>
      )}
    </Page>
  );
}
