import { Check, ChevronRight, X } from 'lucide-react';
import { useState } from 'react';
import { Card, cx } from './ui';

export interface SetupItem {
  key: string;
  label: string;
  sub?: string;
  done: boolean;
  onClick?: () => void;
}

/**
 * First-run "Get started" checklist. Shows until every step is done (or the user hides it).
 * The weekly-goal step expands inline so it can be set without leaving Home.
 */
export function GetStarted({
  items,
  goal,
  onPickGoal,
  collapsed,
  onToggleCollapse,
  onDismiss,
}: {
  items: SetupItem[];
  goal: number;
  onPickGoal: (n: number) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onDismiss: () => void;
}) {
  const [goalOpen, setGoalOpen] = useState(false);
  const doneCount = items.filter((i) => i.done).length;
  const left = items.length - doneCount;

  if (collapsed) {
    return (
      <div className="mt-4 flex items-center gap-2 rounded-2xl border border-accent/40 bg-card px-3 py-2.5">
        <button type="button" onClick={onToggleCollapse} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <span>🌱</span>
          <span className="truncate text-sm font-semibold">
            Finish setup <span className="font-normal text-muted">· {left} step{left === 1 ? '' : 's'} left</span>
          </span>
          <ChevronRight size={18} className="ml-auto shrink-0 text-muted" />
        </button>
        <button type="button" onClick={onDismiss} className="shrink-0 rounded-full p-1 text-muted active:bg-card2" aria-label="Don't show setup again">
          <X size={16} />
        </button>
      </div>
    );
  }

  return (
    <Card className="mt-4 border-accent/40 bg-gradient-to-br from-accent/12 via-card to-card">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-base font-bold">🌱 Let's set you up</div>
          <div className="text-xs text-muted">A few quick steps to make every number personal</div>
        </div>
        <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-bold tabular-nums text-accent">
          {doneCount}/{items.length}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-card2">
        <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${(doneCount / items.length) * 100}%` }} />
      </div>

      <div className="mt-3 space-y-1.5">
        {items.map((it) => {
          const isGoal = it.key === 'goal';
          return (
            <div key={it.key}>
              <button
                type="button"
                disabled={it.done && !isGoal}
                onClick={() => (isGoal ? setGoalOpen((o) => !o) : it.onClick?.())}
                className={cx(
                  'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition',
                  it.done ? 'opacity-60' : 'bg-card2/70 active:bg-card2',
                )}
              >
                <span
                  className={cx(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                    it.done ? 'border-accent bg-accent text-black' : 'border-zinc-500/70',
                  )}
                >
                  {it.done && <Check size={14} strokeWidth={3} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cx('text-sm font-semibold', it.done && 'line-through decoration-white/40')}>{it.label}</div>
                  {it.sub && !it.done && <div className="text-[11px] text-muted">{it.sub}</div>}
                </div>
                {!it.done && <ChevronRight size={18} className={cx('shrink-0 text-muted transition', isGoal && goalOpen && 'rotate-90')} />}
              </button>

              {isGoal && goalOpen && (
                <div className="animate-fade-in px-2.5 pb-1 pt-2">
                  <div className="mb-1.5 text-[11px] text-muted">How many days a week do you want to train?</div>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          onPickGoal(n);
                          setGoalOpen(false);
                        }}
                        className={cx(
                          'h-9 flex-1 rounded-lg border text-sm font-bold tabular-nums',
                          n === goal ? 'border-accent bg-accent-dim text-accent' : 'border-line bg-card2',
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <div className="mt-1.5 text-[11px] text-muted">3–4 is a great start — rest days build muscle too.</div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button type="button" onClick={onToggleCollapse} className="mt-2 w-full text-center text-[11px] text-muted">
        Minimise
      </button>
    </Card>
  );
}
