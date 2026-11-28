import { dayKey, weekStart } from '../lib/stats';
import type { WorkoutRow } from '../types';

/** GitHub-style consistency calendar: columns = weeks (Mon→Sun), last N weeks. */
export function Heatmap({ workouts, weeks = 16 }: { workouts: WorkoutRow[]; weeks?: number }) {
  const counts = new Map<string, number>();
  workouts.forEach((w) => counts.set(dayKey(w.started_at), (counts.get(dayKey(w.started_at)) ?? 0) + 1));
  const start = weekStart(new Date());
  start.setDate(start.getDate() - (weeks - 1) * 7);
  const today = dayKey(new Date());
  const cols = Array.from({ length: weeks }, (_, c) =>
    Array.from({ length: 7 }, (_, r) => {
      const d = new Date(start);
      d.setDate(d.getDate() + c * 7 + r);
      return d;
    }),
  );
  return (
    <div>
      <div className="flex gap-[3px]">
        {cols.map((col, i) => (
          <div key={i} className="flex flex-1 flex-col gap-[3px]">
            {col.map((d) => {
              const k = dayKey(d);
              const n = counts.get(k) ?? 0;
              const future = d.getTime() > Date.now();
              return (
                <div
                  key={k}
                  title={`${k}: ${n} workout${n === 1 ? '' : 's'}`}
                  className={`aspect-square rounded-[3px] ${future ? 'bg-transparent' : n ? 'bg-accent' : 'bg-card2'} ${k === today ? 'ring-1 ring-white/60' : ''}`}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-muted">
        <span>{weeks} weeks ago</span>
        <span>Today</span>
      </div>
    </div>
  );
}
