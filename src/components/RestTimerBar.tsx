import { Minus, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { restTimer, useRestTimer } from '../lib/restTimer';
import { fmtClock } from '../lib/stats';

const REST_TIPS = [
  "Don't rush — proper rest lets you lift heavier and build more muscle.",
  '1–2 min of rest helps your muscles recharge so your next set actually counts.',
  "Resting isn't slacking — it's how you hit more quality reps.",
  'Catch your breath, shake it out, and come back stronger for the next set.',
  'Take the full rest — rushing cuts your strength on the next set.',
];

/** Floating rest timer shown above the bottom nav while resting. */
export function RestTimerBar() {
  const { endAt, total, tipIndex } = useRestTimer();
  const [now, setNow] = useState(Date.now());
  const fired = useRef<number | null>(null);

  useEffect(() => {
    if (!endAt) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [endAt]);

  const left = endAt ? Math.max(0, Math.ceil((endAt - now) / 1000)) : 0;

  useEffect(() => {
    if (endAt && left === 0 && fired.current !== endAt) {
      fired.current = endAt;
      navigator.vibrate?.([200, 100, 200, 100, 400]);
      beep();
      const t = setTimeout(() => restTimer.stop(), 2500);
      return () => clearTimeout(t);
    }
  }, [left, endAt]);

  if (!endAt) return null;
  const pct = total ? (1 - left / total) * 100 : 100;
  const done = left === 0;

  return (
    <div className="animate-slide-up fixed inset-x-0 bottom-[76px] z-40 mx-auto max-w-lg px-3 pb-safe">
      <div className={`relative overflow-hidden rounded-2xl border ${done ? 'border-accent bg-accent text-black' : 'border-line bg-card2'} shadow-2xl`}>
        {!done && <div className="absolute inset-y-0 left-0 bg-accent-dim transition-all" style={{ width: `${pct}%` }} />}
        <div className="relative px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <div className={`text-xs ${done ? 'text-black/70' : 'text-muted'}`}>{done ? 'Rest over' : 'Resting'}</div>
              <div className="text-2xl font-bold tabular-nums">{done ? 'Go! 💪' : fmtClock(left)}</div>
            </div>
            {!done && (
              <>
                <button onClick={() => restTimer.add(-15)} className="rounded-full bg-card p-2" aria-label="Minus 15 seconds"><Minus size={18} /></button>
                <button onClick={() => restTimer.add(15)} className="rounded-full bg-card p-2" aria-label="Plus 15 seconds"><Plus size={18} /></button>
              </>
            )}
            <button onClick={() => restTimer.stop()} className={`rounded-full p-2 ${done ? 'bg-black/10' : 'bg-card'}`} aria-label="Skip rest"><X size={18} /></button>
          </div>
          {!done && (
            <p className="mt-1.5 text-[11px] leading-snug text-muted">
              {REST_TIPS[tipIndex % REST_TIPS.length]}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

let ctx: AudioContext | null = null;
function beep() {
  try {
    ctx ??= new AudioContext();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.2, ctx!.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx!.currentTime + t + 0.2);
      o.connect(g).connect(ctx!.destination);
      o.start(ctx!.currentTime + t);
      o.stop(ctx!.currentTime + t + 0.2);
    });
  } catch {
    /* audio not available */
  }
}
