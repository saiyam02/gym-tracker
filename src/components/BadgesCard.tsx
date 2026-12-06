import { useState } from 'react';
import type { Badge } from '../lib/badges';
import { Card, cx } from './ui';

/** Home badges showcase: earned badges as glowing medals + the closest "next up" badge with progress. */
export function BadgesCard({ badges, onOpen }: { badges: Badge[]; onOpen: () => void }) {
  const earned = badges.filter((b) => b.earned);
  const next = [...badges]
    .filter((b) => !b.earned && b.progress)
    .sort((a, b) => b.progress!.cur / b.progress!.target - a.progress!.cur / a.progress!.target)[0];
  // tap (mobile) or hover (desktop) a medal to see what it was earned for
  const [selected, setSelected] = useState<string | null>(null);
  const sel = earned.find((b) => b.id === selected);

  return (
    <Card onClick={onOpen} className="space-y-3">
      {earned.length > 0 ? (
        <>
          {/* vertical padding so the medal ring + glow isn't clipped by the scroll container */}
          <div className="no-scrollbar -mx-4 -my-1 flex gap-3 overflow-x-auto px-4 py-2.5">
            {[...earned].reverse().map((b) => {
              const active = b.id === selected;
              return (
                <button
                  key={b.id}
                  type="button"
                  title={`${b.name} — ${b.desc}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected(active ? null : b.id);
                  }}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setSelected(b.id)}
                  onPointerLeave={(e) => e.pointerType === 'mouse' && setSelected(null)}
                  className="flex w-[68px] shrink-0 flex-col items-center text-center"
                >
                  <Medal emoji={b.emoji} earned active={active} />
                  <div className={cx('mt-1.5 line-clamp-2 text-[11px] font-semibold leading-tight', active && 'text-accent')}>{b.name}</div>
                </button>
              );
            })}
          </div>
          {sel && (
            <div className="animate-fade-in flex items-center gap-2 rounded-xl border border-accent/40 bg-accent-dim px-3 py-2 text-xs">
              <span className="text-base">{sel.emoji}</span>
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-accent">{sel.name}</span>
                <span className="text-white/85"> — {sel.desc}</span>
              </div>
              <span className="shrink-0 font-bold text-accent">✓ Earned</span>
            </div>
          )}
        </>
      ) : (
        <div className="flex items-center gap-3">
          <Medal emoji="🌱" />
          <div className="text-sm">
            <div className="font-semibold">Earn your first badge</div>
            <div className="text-xs text-muted">Finish a workout to unlock 🌱 First Step</div>
          </div>
        </div>
      )}

      {next && (
        <div className="flex items-center gap-3 rounded-xl border border-line/80 bg-card2/60 p-2.5">
          <Medal emoji={next.emoji} small />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-semibold"><span className="font-normal text-muted">Next:</span> {next.name}</span>
              <span className="shrink-0 text-[11px] tabular-nums text-muted">
                {next.progress!.cur.toLocaleString()}/{next.progress!.target.toLocaleString()}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-card2">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(next.progress!.cur / next.progress!.target) * 100}%` }} />
            </div>
            <div className="mt-1 truncate text-[11px] text-muted">{next.desc}</div>
          </div>
        </div>
      )}
    </Card>
  );
}

function Medal({ emoji, earned, small, active }: { emoji: string; earned?: boolean; small?: boolean; active?: boolean }) {
  return (
    <div
      className={cx(
        'flex shrink-0 items-center justify-center rounded-full transition-transform',
        small ? 'h-10 w-10 text-xl' : 'h-14 w-14 text-[28px]',
        earned
          ? 'bg-gradient-to-br from-accent/35 via-accent/10 to-transparent ring-2 ring-accent/70 shadow-[0_0_14px_rgba(198,244,50,0.28)]'
          : 'bg-card2 ring-1 ring-line grayscale-[0.6] opacity-80',
        active && 'scale-110 ring-accent',
      )}
    >
      {emoji}
    </div>
  );
}
