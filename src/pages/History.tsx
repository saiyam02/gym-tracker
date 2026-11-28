import { ChevronLeft, ChevronRight, Filter, Flame, Search, Trophy, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExercisePicker } from '../components/ExercisePicker';
import { Card, Empty, Header, MUSCLE_EMOJI, Page, cx } from '../components/ui';
import { dayKey, fmtDuration, fmtSet, fmtVolume, isWorking, workoutSetCount, workoutVolume } from '../lib/stats';
import { useStats } from '../lib/useStats';
import type { WorkoutRow } from '../types';

export default function History() {
  const nav = useNavigate();
  const { workouts, loaded, prsByWorkout, settings, ex, calories } = useStats();
  const unit = settings.unit;
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });
  const [day, setDay] = useState<string | null>(null);
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [picker, setPicker] = useState(false);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return workouts.filter((w) => {
      if (day && dayKey(w.started_at) !== day) return false;
      if (exerciseId && !w.exercises.some((e) => e.exerciseId === exerciseId)) return false;
      if (s && !w.name.toLowerCase().includes(s) && !w.exercises.some((e) => ex.get(e.exerciseId).name.toLowerCase().includes(s))) return false;
      return true;
    });
  }, [workouts, day, exerciseId, q, ex]);

  const groups = useMemo(() => {
    const m = new Map<string, WorkoutRow[]>();
    for (const w of filtered) {
      const k = new Date(w.started_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(w);
    }
    return [...m.entries()];
  }, [filtered]);

  const byDay = useMemo(() => {
    const m = new Map<string, WorkoutRow[]>();
    workouts.forEach((w) => { const k = dayKey(w.started_at); if (!m.has(k)) m.set(k, []); m.get(k)!.push(w); });
    return m;
  }, [workouts]);

  const tapDay = (k: string) => {
    const ws = byDay.get(k);
    if (!ws) return;
    if (ws.length === 1) nav(`/history/${ws[0].id}`);
    else setDay(day === k ? null : k);
  };

  if (!loaded) return null;

  return (
    <Page>
      <Header title="History" sub={`${workouts.length} workout${workouts.length === 1 ? '' : 's'} logged`} />

      {workouts.length === 0 ? (
        <Empty emoji="📅" title="No workouts yet">Every workout you finish shows up here with all its exercises, sets and weights.</Empty>
      ) : (
        <>
          <MonthCalendar month={month} setMonth={setMonth} byDay={byDay} selected={day} onTap={tapDay} />

          <div className="mt-3 flex gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-card px-3">
              <Search size={16} className="text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search workouts or exercises" className="w-full bg-transparent py-2 text-sm outline-none" />
            </div>
            <button onClick={() => setPicker(true)} className={cx('flex items-center gap-1.5 rounded-xl border px-3 text-sm', exerciseId ? 'border-accent text-accent' : 'border-line bg-card text-muted')}>
              <Filter size={16} /> Exercise
            </button>
          </div>
          {(exerciseId || day) && (
            <div className="mt-2 flex flex-wrap gap-2">
              {exerciseId && (
                <button onClick={() => setExerciseId(null)} className="flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-sm font-medium text-black">
                  {ex.get(exerciseId).name} <X size={14} />
                </button>
              )}
              {day && (
                <button onClick={() => setDay(null)} className="flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-sm font-medium text-black">
                  {new Date(day + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} <X size={14} />
                </button>
              )}
            </div>
          )}

          {groups.length === 0 && <div className="py-8 text-center text-muted">No workouts match.</div>}

          {groups.map(([label, ws]) => {
            const vol = ws.reduce((a, w) => a + workoutVolume(w), 0);
            const kcal = ws.reduce((a, w) => a + (calories.get(w.id)?.mid ?? 0), 0);
            return (
              <div key={label}>
                <div className="mb-2 mt-6 flex items-baseline justify-between">
                  <h2 className="font-bold">{label}</h2>
                  <div className="text-xs text-muted">{ws.length} workouts · {fmtVolume(vol, unit)} · {Math.round(kcal).toLocaleString()} kcal</div>
                </div>
                <div className="space-y-2">
                  {ws.map((w) => (
                    <WorkoutCard key={w.id} w={w} onClick={() => nav(`/history/${w.id}`)} highlight={exerciseId} />
                  ))}
                </div>
              </div>
            );
          })}
        </>
      )}

      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={(ids) => ids[0] && setExerciseId(ids[0])} />
    </Page>
  );

  function WorkoutCard({ w, onClick, highlight }: { w: WorkoutRow; onClick: () => void; highlight: string | null }) {
    const prs = prsByWorkout.get(w.id)?.length ?? 0;
    const kcal = calories.get(w.id);
    const mins = (new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 1000;
    const muscles = [...new Set(w.exercises.map((e) => ex.get(e.exerciseId).muscle))];
    const d = new Date(w.started_at);
    return (
      <Card onClick={onClick} className="p-3">
        <div className="flex items-start gap-3">
          <div className="w-11 shrink-0 rounded-xl bg-card2 py-1.5 text-center">
            <div className="text-[10px] uppercase text-muted">{d.toLocaleDateString(undefined, { weekday: 'short' })}</div>
            <div className="text-lg font-bold leading-none">{d.getDate()}</div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <div className="truncate font-semibold">{w.name}</div>
              {prs > 0 && <span className="flex shrink-0 items-center gap-0.5 text-xs text-yellow-400"><Trophy size={12} /> {prs}</span>}
            </div>
            <div className="text-xs text-muted">
              {fmtDuration(mins)} · {workoutSetCount(w)} sets · {fmtVolume(workoutVolume(w), unit)}
              {kcal && kcal.mid > 0 && <> · <Flame size={11} className="-mt-0.5 inline text-orange-400" /> ~{Math.round(kcal.mid)} kcal</>}
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {muscles.map((m) => <span key={m} className="rounded-full bg-card2 px-2 py-0.5 text-[11px] text-muted">{MUSCLE_EMOJI[m]} {m}</span>)}
            </div>
          </div>
          <ChevronRight size={18} className="mt-1 text-muted" />
        </div>
        <div className="mt-2 space-y-1 border-t border-line pt-2">
          {w.exercises.map((e, i) => {
            const exercise = ex.get(e.exerciseId);
            const working = e.sets.filter(isWorking);
            const best = [...working].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0) || (b.distance ?? 0) - (a.distance ?? 0) || (b.speed ?? 0) - (a.speed ?? 0) || (b.height ?? 0) - (a.height ?? 0) || (b.reps ?? 0) - (a.reps ?? 0) || (b.duration ?? 0) - (a.duration ?? 0))[0];
            const on = highlight === e.exerciseId;
            return (
              <div key={i} className={cx('flex items-center gap-2 text-sm', highlight && !on && 'opacity-40')}>
                <span className={cx('min-w-0 flex-1 truncate', on && 'font-semibold text-accent')}>{exercise.name}</span>
                <span className="shrink-0 text-xs text-muted">{working.length} × </span>
                <span className="shrink-0 text-xs tabular-nums">{best ? fmtSet(best, unit, exercise.type) : '–'}</span>
              </div>
            );
          })}
        </div>
      </Card>
    );
  }
}

function MonthCalendar({ month, setMonth, byDay, selected, onTap }: {
  month: Date; setMonth: (d: Date) => void; byDay: Map<string, WorkoutRow[]>; selected: string | null; onTap: (k: string) => void;
}) {
  const first = new Date(month);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: offset + daysInMonth }, (_, i) => (i < offset ? null : new Date(first.getFullYear(), first.getMonth(), i - offset + 1)));
  const today = dayKey(new Date());
  const count = cells.filter((d) => d && byDay.has(dayKey(d))).length;
  const shift = (n: number) => setMonth(new Date(first.getFullYear(), first.getMonth() + n, 1));
  return (
    <Card className="p-3">
      <div className="mb-2 flex items-center">
        <button onClick={() => shift(-1)} className="rounded-full p-1.5 active:bg-card2" aria-label="Previous month"><ChevronLeft size={20} /></button>
        <div className="flex-1 text-center">
          <div className="font-semibold">{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div>
          <div className="text-xs text-muted">{count} training day{count === 1 ? '' : 's'}</div>
        </div>
        <button onClick={() => shift(1)} className="rounded-full p-1.5 active:bg-card2" aria-label="Next month"><ChevronRight size={20} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i}>{d}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const k = dayKey(d);
          const has = byDay.has(k);
          return (
            <button
              key={i}
              onClick={() => onTap(k)}
              className={cx(
                'aspect-square rounded-lg text-sm',
                has ? 'bg-accent font-bold text-black' : 'text-muted',
                k === today && !has && 'ring-1 ring-white/50',
                selected === k && 'ring-2 ring-white',
              )}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
