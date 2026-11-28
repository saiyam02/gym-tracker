import { ChevronRight, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Chip, Header, MUSCLE_EMOJI, Page } from '../components/ui';
import { useExercises, useSettings, useWorkouts } from '../lib/hooks';
import { fmtSession, lastSession } from '../lib/stats';
import { MUSCLES, type Muscle } from '../types';

export default function Library() {
  const nav = useNavigate();
  const { list } = useExercises();
  const history = useWorkouts() ?? [];
  const { unit } = useSettings();
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return list.filter((e) => (!muscle || e.muscle === muscle) && (!s || e.name.toLowerCase().includes(s)));
  }, [list, q, muscle]);

  return (
    <Page>
      <Header title="Exercises" sub={`${list.length} exercises · tap for how-to & video`} />
      <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3">
        <Search size={18} className="text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-full bg-transparent py-2.5 outline-none" />
      </div>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        <Chip active={!muscle} onClick={() => setMuscle(null)}>All</Chip>
        {MUSCLES.map((m) => <Chip key={m} active={muscle === m} onClick={() => setMuscle(m)}>{MUSCLE_EMOJI[m]} {m}</Chip>)}
      </div>
      <Card className="mt-3 divide-y divide-line p-0">
        {filtered.map((e) => {
          const last = lastSession(history, e.id);
          return (
            <button key={e.id} onClick={() => nav(`/exercises/${e.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-card2">
              <span className="text-xl">{MUSCLE_EMOJI[e.muscle]}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{e.name}</span>
                <span className="block truncate text-xs text-muted">
                  {last ? <span className="text-accent">Last: {fmtSession(last, unit, e.type)}</span> : `${e.muscle}${e.custom ? ' · Custom' : ''}`}
                </span>
              </span>
              <ChevronRight size={18} className="text-muted" />
            </button>
          );
        })}
        {filtered.length === 0 && <div className="p-6 text-center text-muted">No matches. Add custom exercises from inside a workout.</div>}
      </Card>
    </Page>
  );
}
