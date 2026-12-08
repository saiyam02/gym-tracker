import { ChevronRight, X } from 'lucide-react';
import { useState } from 'react';
import { saveRow, uid } from '../lib/db';
import { LIFE_EVENTS, snoozeToday, type CheckinKind } from '../lib/checkins';
import { dayKey, round, toDisplay } from '../lib/stats';
import type { BodyLogRow, LifeEventRow, LifeEventType, SettingsRow } from '../types';
import { Card, cx } from './ui';

const CHECKIN_META: Record<CheckinKind, { emoji: string; title: string; sub: string }> = {
  morning: { emoji: '☀️', title: 'Morning check-in', sub: 'Weight, sleep & energy · 10 sec' },
  weekly: { emoji: '📏', title: 'Weekly check-in', sub: 'Waist, steps & your week · 45 sec' },
  monthly: { emoji: '📸', title: 'Monthly progress', sub: 'Measurements + photos · 3 min' },
};

/** One compact card listing the check-ins due right now. ✕ snoozes an item until tomorrow. */
export function CheckinNudges({ due, onOpen }: { due: CheckinKind[]; onOpen: (k: CheckinKind) => void }) {
  const [hidden, setHidden] = useState<CheckinKind[]>([]);
  const items = due.filter((k) => !hidden.includes(k));
  if (!items.length) return null;
  return (
    <Card className="mt-4 divide-y divide-line/70 p-0">
      {items.map((k) => {
        const m = CHECKIN_META[k];
        return (
          <div key={k} className="flex items-center gap-3 px-4 py-3">
            <button type="button" onClick={() => onOpen(k)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-lg">{m.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{m.title}</span>
                <span className="block truncate text-xs text-muted">{m.sub}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-muted" />
            </button>
            <button
              type="button"
              onClick={() => {
                snoozeToday(k);
                setHidden((h) => [...h, k]);
              }}
              className="shrink-0 rounded-full p-1 text-muted active:bg-card2"
              aria-label={`Not today: ${m.title}`}
            >
              <X size={16} />
            </button>
          </div>
        );
      })}
    </Card>
  );
}

const JUMP_REASONS: LifeEventType[] = ['creatine_start', 'salty_meal', 'period', 'travel', 'ill'];

/** Shown after a ≥1.5 kg jump in 3 days: tagging a reason excludes the water weight from fat-loss maths. */
export function WeightJumpPrompt({ jump, settings, preview }: { jump: { log: BodyLogRow; jump: number }; settings: SettingsRow; preview?: boolean }) {
  const [done, setDone] = useState<string | null>(null);
  if (done) {
    return (
      <Card className="mt-4 text-sm">
        <span className="text-accent">✓ {done}</span> <span className="text-muted">— we won't count this as fat.</span>
      </Card>
    );
  }
  const dismiss = () => {
    localStorage.setItem(`jump:dismissed:${jump.log.id}`, '1');
    setDone('Got it');
  };
  const tag = async (t: LifeEventType) => {
    if (!preview) {
      await saveRow<LifeEventRow>('life_events', { id: uid(), date: dayKey(jump.log.date), end_date: null, type: t, note: 'Tagged from weight jump' });
    }
    setDone(LIFE_EVENTS[t].label);
  };
  return (
    <Card className="mt-4 border-sky-400/40 bg-sky-500/10">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">
            ⚖️ Up {round(toDisplay(jump.jump, settings.unit)!, 1)} {settings.unit} in 3 days — anything going on?
          </div>
          <div className="mt-0.5 text-xs text-muted">Quick jumps are almost always water, not fat. Tag it and we'll keep your trend honest.</div>
        </div>
        <button onClick={dismiss} className="shrink-0 rounded-full p-1 text-muted" aria-label="Dismiss"><X size={16} /></button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {JUMP_REASONS.filter((t) => !LIFE_EVENTS[t].femaleOnly || settings.sex !== 'male').map((t) => (
          <button key={t} onClick={() => void tag(t)} className="rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold active:bg-card2">
            {LIFE_EVENTS[t].emoji} {LIFE_EVENTS[t].label}
          </button>
        ))}
        <button onClick={dismiss} className={cx('rounded-full border border-dashed border-line px-3 py-1.5 text-xs text-muted')}>Not sure</button>
      </div>
    </Card>
  );
}
