import { BookmarkPlus, Pencil, Repeat, Trash2, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Field } from '../components/ExercisePicker';
import { Button, Card, Header, Page, SectionTitle, Sheet, Stat } from '../components/ui';
import { celebrate } from '../lib/celebrate';
import { deleteRow } from '../lib/db';
import { fmtDuration, fmtSet, fmtVolume, fmtW, PR_LABEL, volumeComparison, workoutSetCount, workoutVolume, type PR } from '../lib/stats';
import { useStats } from '../lib/useStats';
import { useActive } from '../lib/hooks';
import { editWorkout, saveAsRoutine, startWorkout } from '../lib/workout';

export default function WorkoutDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const loc = useLocation();
  const state = loc.state as { justFinished?: boolean; prs?: PR[] } | null;
  const { workouts, loaded, prsByWorkout, settings, ex, calories, hasWeight } = useStats();
  const active = useActive();
  const w = workouts.find((x) => x.id === id);
  const [saveOpen, setSaveOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [routineName, setRoutineName] = useState('');
  const [saved, setSaved] = useState(false);
  const celebrated = useRef(false);

  const prs = (state?.justFinished ? state.prs : prsByWorkout.get(id ?? '')) ?? [];
  const totalVolume = workouts.reduce((a, x) => a + workoutVolume(x), 0);

  useEffect(() => {
    if (state?.justFinished && !celebrated.current) {
      celebrated.current = true;
      setTimeout(celebrate, 300);
    }
  }, [state?.justFinished]);

  useEffect(() => {
    if (w) setRoutineName(w.name);
  }, [w]);

  if (!loaded) return null;
  if (!w) return <Page><Header back title="Workout not found" /></Page>;

  const duration = (new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 1000;
  const volume = workoutVolume(w);
  const workoutNumber = workouts.length - workouts.findIndex((x) => x.id === w.id);
  const shownPRs = prs.filter((p) => p.kind !== 'e1rm' || !prs.some((q) => q.exerciseId === p.exerciseId && q.kind === 'weight'));

  return (
    <Page>
      {state?.justFinished ? (
        <div className="animate-pop pt-6 text-center">
          <div className="text-6xl">{shownPRs.length ? '🏆' : '💪'}</div>
          <h1 className="mt-2 text-2xl font-bold">Workout #{workoutNumber} done!</h1>
          <p className="text-muted">{shownPRs.length ? `You set ${shownPRs.length} new PR${shownPRs.length > 1 ? 's' : ''}!` : 'Showing up is what counts. See you next time.'}</p>
        </div>
      ) : (
        <Header back title={w.name} sub={new Date(w.started_at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} />
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat label="Duration" value={fmtDuration(duration)} />
        <Stat label="Volume" value={fmtVolume(volume, settings.unit)} />
        <Stat label="Sets" value={workoutSetCount(w)} />
        <Stat
          label="🔥 Calories (est.)"
          value={`${Math.round(calories.get(w.id)?.low ?? 0)}–${Math.round(calories.get(w.id)?.high ?? 0)}`}
          sub={hasWeight ? 'active kcal' : <Link to="/body" className="text-accent">log your weight for accuracy</Link>}
        />
      </div>

      {state?.justFinished && (
        <Card className="mt-3 text-center text-sm">
          Lifetime volume: <b>{fmtVolume(totalVolume, settings.unit)}</b>
          <div className="text-muted">{volumeComparison(totalVolume)}</div>
        </Card>
      )}

      {shownPRs.length > 0 && (
        <>
          <SectionTitle>New personal records</SectionTitle>
          <Card className="divide-y divide-line border-yellow-400/30 p-0">
            {shownPRs.map((p, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <Trophy size={18} className="text-yellow-400" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{ex.get(p.exerciseId).name}</div>
                  <div className="text-xs text-muted">{PR_LABEL[p.kind]}</div>
                </div>
                <div className="font-semibold">
                  {p.kind === 'weight' || p.kind === 'e1rm' ? fmtW(p.value, settings.unit) : p.kind === 'duration' ? fmtDuration(p.value) : `${p.value} reps`}
                </div>
              </div>
            ))}
          </Card>
        </>
      )}

      <SectionTitle>Exercises</SectionTitle>
      <div className="space-y-2">
        {w.exercises.map((e, i) => {
          const exercise = ex.get(e.exerciseId);
          return (
            <Card key={i} className="p-3">
              <Link to={`/exercises/${e.exerciseId}`} className="font-semibold">{exercise.name}</Link>
              <div className="mt-1.5 space-y-0.5 text-sm">
                {e.sets.map((s, j) => (
                  <div key={j} className="flex gap-3">
                    <span className={`w-5 text-center ${s.warmup ? 'text-yellow-400' : 'text-muted'}`}>{s.warmup ? 'W' : j + 1}</span>
                    <span>{fmtSet(s, settings.unit, exercise.type)}</span>
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="mt-6 space-y-2">
        {!state?.justFinished && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={!!active} onClick={async () => { await startWorkout({ repeat: w, history: workouts }); nav('/workout'); }}>
              <Repeat size={18} /> Repeat
            </Button>
            <Button variant="secondary" disabled={!!active} onClick={async () => { if (await editWorkout(w)) nav('/workout'); }}>
              <Pencil size={18} /> Edit
            </Button>
          </div>
        )}
        {!!active && !state?.justFinished && <p className="text-center text-xs text-muted">Finish your current workout to repeat or edit this one.</p>}
        {!w.routine_id && (
          <Button variant="secondary" className="w-full" onClick={() => setSaveOpen(true)} disabled={saved}>
            <BookmarkPlus size={18} /> {saved ? 'Saved as routine ✓' : 'Save as routine'}
          </Button>
        )}
        {state?.justFinished && <Button className="w-full" size="lg" onClick={() => nav('/', { replace: true })}>Done</Button>}
        {!state?.justFinished && (
          <Button variant="ghost" className="w-full text-red-400" onClick={() => setDelOpen(true)}>
            <Trash2 size={18} /> Delete workout
          </Button>
        )}
      </div>

      <Sheet open={saveOpen} onClose={() => setSaveOpen(false)} title="Save as routine">
        <Field label="Routine name">
          <input autoFocus className="input" value={routineName} onChange={(e) => setRoutineName(e.target.value)} />
        </Field>
        <p className="mt-2 text-sm text-muted">{w.exercises.length} exercises with the same number of sets. Weights are pre-filled from your history each time.</p>
        <Button
          className="mt-4 w-full"
          disabled={!routineName.trim()}
          onClick={async () => {
            await saveAsRoutine(routineName.trim(), w.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => !s.warmup) })));
            setSaved(true);
            setSaveOpen(false);
          }}
        >
          Save routine
        </Button>
      </Sheet>

      <Sheet open={delOpen} onClose={() => setDelOpen(false)} title="Delete workout?">
        <p className="text-muted">This removes it from your history, stats and PRs. This can't be undone.</p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setDelOpen(false)}>Cancel</Button>
          <Button variant="danger" className="flex-1" onClick={async () => { await deleteRow('workouts', w.id); nav(-1); }}>Delete</Button>
        </div>
      </Sheet>
    </Page>
  );
}
