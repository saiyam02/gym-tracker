import { cx } from './ui';

/** Calories-left ring shared by the Food page and the Home nutrition card. */
export function CalorieRing({ pct, remaining, size = 96 }: { pct: number; remaining: number; size?: number }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const over = remaining < 0;
  const clamped = Math.min(1, Math.max(0, pct));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 92 92" className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx="46" cy="46" r={r} fill="none" stroke="var(--color-card2)" strokeWidth="8" />
        <circle
          cx="46"
          cy="46"
          r={r}
          fill="none"
          stroke={over ? '#f87171' : 'var(--color-accent)'}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={cx('text-lg font-bold leading-none tabular-nums', over && 'text-red-400')}>
          {Math.abs(Math.round(remaining)).toLocaleString()}
        </span>
        <span className="mt-0.5 text-[10px] text-muted">{over ? 'kcal over' : 'kcal left'}</span>
      </div>
    </div>
  );
}
