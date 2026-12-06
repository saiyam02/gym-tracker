import { ArrowDown, ArrowUp, Check, Info, Lightbulb, MoreVertical, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExercisePicker, usePickerOpen } from '../components/ExercisePicker';
import { Stepper } from '../components/Stepper';
import { Button, Card, cx, Empty, Page, Sheet } from '../components/ui';
import { setActive } from '../lib/db';
import { fieldsForType } from '../lib/exerciseFields';
import { useActive, useExercises, useSettings, useWorkouts } from '../lib/hooks';
import { restTimer } from '../lib/restTimer';
import { fmtClock, fmtSession, lastSession, overloadHint } from '../lib/stats';
import { discardWorkout, emptySet, finishWorkout, prefillNextSet } from '../lib/workout';
import type { ActiveWorkout, Exercise, WorkoutRow, WorkoutSet } from '../types';

export default function Workout() {
  const stored = useActive();
  const nav = useNavigate();
  const [w, setW] = useState<ActiveWorkout | null>(null);

  // initialise local state once from storage
  useEffect(() => {
    if (stored === undefined) return;
    if (stored === null && !w) nav('/', { replace: true });
    else if (stored && (!w || w.id !== stored.id)) setW(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored]);

  if (!w) return null;
  return <WorkoutEditor w={w} setW={setW} />;
}

function WorkoutEditor({ w, setW }: { w: ActiveWorkout; setW: (w: ActiveWorkout) => void }) {
  const nav = useNavigate();
  const settings = useSettings();
  const allHistory = useWorkouts();
  // when editing a past workout, "last time" means sessions before it (not itself)
  const history = useMemo(
    () => (allHistory ?? []).filter((h) => h.id !== w.id && (!w.editing_finished_at || h.started_at < w.started_at)),
    [allHistory, w.id, w.editing_finished_at, w.started_at],
  );
  const ex = useExercises();
  const [picker, setPicker] = usePickerOpen();
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const tick = () => setElapsed((Date.now() - new Date(w.started_at).getTime()) / 1000);
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [w.started_at]);

  const update = (next: ActiveWorkout) => {
    setW(next);
    void setActive(next);
  };
  const updateEx = (i: number, fn: (sets: WorkoutSet[]) => WorkoutSet[]) =>
    update({ ...w, exercises: w.exercises.map((e, j) => (j === i ? { ...e, sets: fn(e.sets) } : e)) });

  // Start each newly added exercise with 1 clean set (pre-filled from last session if any)
  const addExercises = (ids: string[]) =>
    update({
      ...w,
      exercises: [
        ...w.exercises,
        ...ids.map((id) => ({
          exerciseId: id,
          sets: [prefillNextSet(id, [], history, ex.get(id).type)],
        })),
      ],
    });

  const move = (i: number, d: -1 | 1) => {
    const arr = [...w.exercises];
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    update({ ...w, exercises: arr });
  };

  const doneSets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const totalSets = w.exercises.reduce((a, e) => a + e.sets.length, 0);

  // Unticked sets that have values (typed or carried over from last time) → could be lost on finish
  const pending = w.exercises.flatMap((e, ei) => {
    const exercise = ex.get(e.exerciseId);
    const prevSets = lastSession(history, e.exerciseId)?.sets ?? [];
    return e.sets.flatMap((s, si) => {
      if (s.done) return [];
      const filled = fillForDone(s, si, exercise.type, prevSets, settings.unit);
      if (!filled) return [];
      const setNo = e.sets.slice(0, si + 1).filter((x) => !x.warmup).length;
      return [{ ei, si, filled, name: exercise.name, label: s.warmup ? 'Warm-up' : `Set ${setNo}`, summary: setSummary(filled, exercise.type, settings.unit) }];
    });
  });
  const emptyCount = totalSets - doneSets - pending.length;

  const finish = async (source: ActiveWorkout = w) => {
    restTimer.stop();
    const res = await finishWorkout(source, history, (id) => ex.get(id).type);
    if (res && source.editing_finished_at) nav(`/history/${res.workout.id}`, { replace: true });
    else if (res) nav(`/history/${res.workout.id}`, { replace: true, state: { justFinished: true, prs: res.prs } });
    else nav('/', { replace: true });
  };

  // Keys ("ei-si") of pending sets the user unchecked in the finish sheet (everything is kept by default)
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const keepCount = pending.filter((p) => !skipped.has(`${p.ei}-${p.si}`)).length;
  const toggleSkip = (key: string) =>
    setSkipped((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const saveSelectedAndFinish = () => {
    const next: ActiveWorkout = {
      ...w,
      exercises: w.exercises.map((e, ei) => ({
        ...e,
        sets: e.sets.map((s, si) => {
          if (skipped.has(`${ei}-${si}`)) return s;
          return pending.find((p) => p.ei === ei && p.si === si)?.filled ?? s;
        }),
      })),
    };
    void setActive(next);
    void finish(next);
  };

  const onFinishTap = () => {
    setSkipped(new Set());
    if (doneSets === 0 && pending.length === 0) setConfirmDiscard(true);
    else setConfirmFinish(true);
  };

  return (
    <Page>
      <div className="sticky top-0 z-20 -mx-4 mb-3 border-b border-line bg-bg/95 px-4 pb-3 pt-safe backdrop-blur">
        <div className="flex items-center gap-2 pt-2">
          <div className="min-w-0 flex-1">
            <input value={w.name} onChange={(e) => update({ ...w, name: e.target.value })} className="w-full bg-transparent text-xl font-bold outline-none" />
            <div className="text-sm text-muted tabular-nums">
              {w.editing_finished_at ? '✏️ Editing past workout' : `⏱ ${fmtClock(elapsed)}`} · {doneSets}/{totalSets} sets
            </div>
          </div>
          {w.editing_finished_at ? (
            <Button onClick={() => { setSkipped(new Set()); if (pending.length) setConfirmFinish(true); else void finish(); }} disabled={doneSets === 0 && pending.length === 0}>Save</Button>
          ) : (
            <Button onClick={onFinishTap}>Finish</Button>
          )}
        </div>
      </div>

      {w.exercises.length === 0 && (
        <Empty emoji="🏋️" title="Empty workout">Add any exercises you want. You can save this as a routine at the end.</Empty>
      )}

      <div className="space-y-3">
        {w.exercises.map((we, i) => (
          <ExerciseCard
            key={`${we.exerciseId}-${i}`}
            exercise={ex.get(we.exerciseId)}
            sets={we.sets}
            targetSets={we.targetSets}
            history={history}
            unit={settings.unit}
            restSeconds={settings.rest_seconds}
            onSets={(fn) => updateEx(i, fn)}
            onMove={(d) => move(i, d)}
            onRemove={() => update({ ...w, exercises: w.exercises.filter((_, j) => j !== i) })}
            first={i === 0}
            last={i === w.exercises.length - 1}
          />
        ))}
      </div>

      <Button variant="secondary" size="lg" className="mt-4 w-full" onClick={() => setPicker(true)}>
        <Plus size={20} /> Add exercises
      </Button>
      <Button variant="ghost" className="mt-2 w-full text-red-400" onClick={() => setConfirmDiscard(true)}>
        {w.editing_finished_at ? 'Cancel editing' : 'Discard workout'}
      </Button>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={addExercises} />

      <Sheet
        open={confirmFinish}
        onClose={() => setConfirmFinish(false)}
        title={pending.length ? `${pending.length} set${pending.length === 1 ? '' : 's'} not marked done` : w.editing_finished_at ? 'Save changes?' : 'Finish workout?'}
      >
        {pending.length > 0 ? (
          <>
            <p className="text-sm text-muted">Did you do these? Untick any you want to leave out.</p>
            <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
              {pending.map((p) => {
                const key = `${p.ei}-${p.si}`;
                const keep = !skipped.has(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleSkip(key)}
                    className={cx('flex w-full items-center gap-3 rounded-xl bg-card2 px-3 py-2 text-left text-sm transition', !keep && 'opacity-45')}
                  >
                    <span
                      className={cx(
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border',
                        keep ? 'border-accent bg-accent text-black' : 'border-zinc-500/70 text-transparent',
                      )}
                    >
                      <Check size={14} strokeWidth={3} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className={cx('truncate font-medium', !keep && 'line-through')}>{p.name}</div>
                      <div className="text-xs text-muted">{p.label}</div>
                    </div>
                    <div className={cx('shrink-0 text-right text-xs tabular-nums text-white/80', !keep && 'line-through')}>{p.summary}</div>
                  </button>
                );
              })}
            </div>
            {emptyCount > 0 && <p className="mt-2 text-xs text-muted">{emptyCount} empty set{emptyCount === 1 ? '' : 's'} will be removed.</p>}
            <div className="mt-5 space-y-2">
              <Button className="w-full" onClick={saveSelectedAndFinish} disabled={keepCount === 0 && doneSets === 0}>
                {keepCount === 0 && doneSets === 0
                  ? 'Select at least 1 set to save'
                  : keepCount === 0
                    ? `${w.editing_finished_at ? 'Save' : 'Finish'} without these sets`
                    : keepCount === pending.length
                      ? <><Check size={18} strokeWidth={3} /> Mark all done & {w.editing_finished_at ? 'save' : 'finish'}</>
                      : <><Check size={18} strokeWidth={3} /> {w.editing_finished_at ? `Save with ${keepCount} of ${pending.length}` : `Mark ${keepCount} of ${pending.length} done & finish`}</>}
              </Button>
              <Button variant="ghost" className="w-full" onClick={() => setConfirmFinish(false)}>Keep going</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-muted">
              All {doneSets} set{doneSets === 1 ? '' : 's'} marked done.
              {emptyCount > 0 ? ` ${emptyCount} empty set${emptyCount === 1 ? '' : 's'} will be removed.` : ''} Ready to save?
            </p>
            <div className="mt-5 flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setConfirmFinish(false)}>Keep going</Button>
              <Button className="flex-1" onClick={() => finish()}>Finish 🎉</Button>
            </div>
          </>
        )}
      </Sheet>

      <Sheet open={confirmDiscard} onClose={() => setConfirmDiscard(false)} title={w.editing_finished_at ? 'Cancel editing?' : 'Discard workout?'}>
        <p className="text-muted">
          {w.editing_finished_at
            ? 'Your changes will be thrown away. The original workout stays as it was.'
            : doneSets === 0
              ? 'No sets are marked done yet, so there is nothing to save.'
              : 'All sets from this session will be lost.'}
        </p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirmDiscard(false)}>Cancel</Button>
          <Button variant="danger" className="flex-1" onClick={async () => { restTimer.stop(); await discardWorkout(); nav('/', { replace: true }); }}>
            Discard
          </Button>
        </div>
      </Sheet>
    </Page>
  );
}

function ExerciseCard({
  exercise, sets, targetSets, history, unit, restSeconds, onSets, onMove, onRemove, first, last,
}: {
  exercise: Exercise;
  sets: WorkoutSet[];
  targetSets?: number;
  history: WorkoutRow[];
  unit: 'kg' | 'lb';
  restSeconds: number;
  onSets: (fn: (s: WorkoutSet[]) => WorkoutSet[]) => void;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
  first: boolean;
  last: boolean;
}) {
  const [menu, setMenu] = useState(false);
  // { idx, n }: which set's ✓ to pulse; n changes the key so repeat taps re-trigger the animation
  const [nudge, setNudge] = useState<{ idx: number; n: number } | null>(null);
  // inline hint shown under a set when ✓ is tapped but required values are missing
  const [doneHint, setDoneHint] = useState<{ idx: number; text: string } | null>(null);
  useEffect(() => {
    if (!doneHint) return;
    const t = setTimeout(() => setDoneHint(null), 3000);
    return () => clearTimeout(t);
  }, [doneHint]);
  const prev = lastSession(history, exercise.id);
  const hint = overloadHint(prev, unit, exercise.type);
  const t = exercise.type;
  const fields = fieldsForType(t);
  const compact = fields.length >= 3;
  const gridCols =
    fields.length === 1 ? 'grid-cols-[28px_1fr_40px]'
    : fields.length === 3 ? 'grid-cols-[24px_1fr_1fr_1fr_36px] gap-1.5'
    : 'grid-cols-[28px_1fr_1fr_40px] gap-2';
  const navigate = useNavigate();

  const workingDone = sets.filter((s) => s.done && !s.warmup).length;
  const targetHit = targetSets != null && workingDone >= targetSets;

  const setField = (i: number, patch: Partial<WorkoutSet>) => onSets((ss) => ss.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const toggleDone = (i: number) => {
    const s = sets[i];
    if (s.done) {
      setField(i, { done: false });
      return;
    }
    const filled = fillForDone(s, i, t, prev?.sets ?? [], unit);
    if (!filled) {
      const missing = fields.filter((f) => f.required && f.toDisplay(s, unit) == null);
      const names = (missing.length ? missing : fields).map((f) => f.label(unit).replace(/^\+/, '').toLowerCase());
      const weightMissing = missing.some((f) => f.key === 'weight');
      setDoneHint({
        idx: i,
        text: `Add ${names.join(' & ')} to mark this set done${weightMissing ? ` (enter 0 ${unit} if bodyweight)` : ''}`,
      });
      navigator.vibrate?.([15, 40, 15]);
      return;
    }
    setDoneHint(null);
    onSets((ss) => ss.map((x, j) => (j === i ? filled : x)));
    navigator.vibrate?.(30);
    if (exercise.muscle !== 'Cardio' && exercise.muscle !== 'Stretching') restTimer.start(restSeconds);
  };

  const firstTimeHint =
    exercise.muscle === 'Cardio' ? 'First time — log your pace, settings and time'
    : exercise.muscle === 'Stretching' ? 'First time — breathe steadily and hold without bouncing'
    : 'First time — find a weight you can do with good form';

  return (
    <Card className="p-3">
      <div className="flex items-start gap-2">
        <Link to={`/exercises/${exercise.id}`} className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 font-semibold text-accent">
            <span className="truncate">{exercise.name}</span>
            <Info size={15} className="shrink-0 opacity-70" />
            {targetHit && <span className="shrink-0 rounded-full bg-accent-dim px-2 py-0.5 text-[10px] font-bold text-accent">✓ {workingDone}/{targetSets}</span>}
          </div>
          <div className="truncate text-xs text-muted">
            {targetSets && !targetHit ? `Target: ${targetSets} sets · ` : ''}
            {prev ? `Last: ${fmtSession(prev, unit, t)}` : firstTimeHint}
          </div>
        </Link>
        <button onClick={() => setMenu(true)} className="-mr-1 rounded-full p-1.5 text-muted active:bg-card2" aria-label="Exercise options">
          <MoreVertical size={20} />
        </button>
      </div>

      {hint && (
        <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-accent-dim px-2.5 py-1.5 text-xs text-accent">
          <Lightbulb size={14} className="mt-px shrink-0" /> {hint}
        </div>
      )}

      <div className={cx('mt-3 grid items-center gap-2 px-0.5 text-[11px] uppercase tracking-wide text-muted', gridCols)}>
        <div className="text-center">Set</div>
        {fields.map((f) => (
          <div key={f.key} className="truncate text-center">{f.label(unit)}</div>
        ))}
        <div className="text-center">Done</div>
      </div>

      <div className="mt-1 space-y-1.5">
        {sets.map((s, i) => {
          const prevSet = prev?.sets.filter((x) => !x.warmup)[i];
          const workingIdx = sets.slice(0, i + 1).filter((x) => !x.warmup).length;
          return (
            <div key={i} className={cx('grid items-center gap-2 rounded-xl', gridCols)}>
              <button
                onClick={() => setField(i, { warmup: !s.warmup })}
                className={cx('h-10 text-center text-sm font-bold', s.warmup ? 'text-amber-400' : s.done ? 'text-white' : 'text-muted')}
                title="Tap to toggle warm-up"
              >
                {s.warmup ? 'W' : workingIdx}
              </button>
              {fields.map((f) => (
                <Stepper
                  key={f.key}
                  value={f.toDisplay(s, unit)}
                  onChange={(v) => setField(i, f.fromDisplay(v, unit))}
                  step={f.step(unit)}
                  decimals={f.decimals}
                  placeholder={f.placeholder(prevSet, unit)}
                  compact={compact}
                />
              ))}
              <button
                key={nudge?.idx === i ? `nudge-${nudge.n}` : 'done'}
                onClick={() => toggleDone(i)}
                onAnimationEnd={() => setNudge(null)}
                className={cx(
                  'flex h-10 items-center justify-center rounded-xl border transition',
                  compact ? 'w-9' : 'w-10',
                  s.done
                    ? 'border-accent bg-accent text-black'
                    : 'border-zinc-500/70 bg-card2 text-zinc-400 active:border-accent',
                  nudge?.idx === i && !s.done && 'animate-nudge',
                )}
                aria-label={s.done ? 'Mark set not done' : 'Complete set'}
              >
                <Check size={compact ? 17 : 19} strokeWidth={3} />
              </button>
              {doneHint?.idx === i && (
                <div className="animate-fade-in col-span-full -mt-0.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-300">
                  {doneHint.text}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-2.5 flex gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="flex-1 bg-card2/60"
          onClick={() => {
            const lastIdx = sets.length - 1;
            // gentle nudge only if the set right above is still unticked — never blocks adding
            if (lastIdx >= 0 && !sets[lastIdx].done) setNudge((p) => ({ idx: lastIdx, n: (p?.n ?? 0) + 1 }));
            onSets((ss) => [...ss, ss.length ? { ...ss[ss.length - 1], done: false, warmup: false } : emptySet()]);
          }}
        >
          <Plus size={16} /> Add set
        </Button>
        {sets.length > 1 && (
          <Button variant="ghost" size="sm" className="bg-card2/60" onClick={() => onSets((ss) => ss.slice(0, -1))} aria-label="Remove last set">
            <X size={16} /> Set
          </Button>
        )}
      </div>

      <Sheet open={menu} onClose={() => setMenu(false)} title={exercise.name}>
        <div className="space-y-1">
          <MenuItem icon={<Info size={18} />} label="How to do it" onClick={() => { setMenu(false); navigate(`/exercises/${exercise.id}`); }} />
          {!first && <MenuItem icon={<ArrowUp size={18} />} label="Move up" onClick={() => { onMove(-1); setMenu(false); }} />}
          {!last && <MenuItem icon={<ArrowDown size={18} />} label="Move down" onClick={() => { onMove(1); setMenu(false); }} />}
          <MenuItem icon={<Trash2 size={18} />} label="Remove exercise" danger onClick={() => { onRemove(); setMenu(false); }} />
        </div>
      </Sheet>
    </Card>
  );
}

function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left active:bg-card2', danger && 'text-red-400')}>
      {icon} {label}
    </button>
  );
}

/**
 * Returns the set marked done with any blank fields filled from last session's values
 * (same as what the placeholders show), or null if it has nothing worth saving.
 */
function fillForDone(s: WorkoutSet, i: number, type: Exercise['type'], prevSets: WorkoutSet[], unit: 'kg' | 'lb'): WorkoutSet | null {
  const fields = fieldsForType(type);
  const prevWorking = prevSets.filter((x) => !x.warmup);
  const fallback = prevWorking[i] ?? prevWorking[0];
  const patch: Partial<WorkoutSet> = {};
  for (const f of fields) {
    if (f.toDisplay(s, unit) == null) {
      const ph = f.placeholder(fallback, unit);
      if (ph !== '–' && !isNaN(Number(ph))) Object.assign(patch, f.fromDisplay(Number(ph), unit));
    }
  }
  const merged = { ...s, ...patch };
  const reqs = fields.filter((f) => f.required);
  const ok = reqs.length ? reqs.every((f) => f.toDisplay(merged, unit) != null) : fields.some((f) => f.toDisplay(merged, unit) != null);
  return ok ? { ...merged, done: true } : null;
}

function setSummary(s: WorkoutSet, type: Exercise['type'], unit: 'kg' | 'lb'): string {
  return fieldsForType(type)
    .map((f) => {
      const v = f.toDisplay(s, unit);
      return v == null ? null : `${v} ${f.label(unit).toLowerCase()}`;
    })
    .filter(Boolean)
    .join(' · ');
}
