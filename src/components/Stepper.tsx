import { Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';

/** Number field with − / + buttons. Keeps a local string so typing "42." works. */
export function Stepper({
  value, onChange, step, min = 0, decimals = true, placeholder, disabled, compact = false,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  step: number;
  min?: number;
  decimals?: boolean;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [text, setText] = useState(value == null ? '' : String(value));
  useEffect(() => {
    const parsed = text === '' ? null : Number(text);
    if (parsed !== value) setText(value == null ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const bump = (d: number) => {
    const next = Math.max(min, Math.round(((value ?? 0) + d) * 100) / 100);
    onChange(next);
  };

  const btnCls = compact ? 'w-5' : 'w-8';

  return (
    <div className={`flex items-center rounded-xl bg-card2 ${disabled ? 'opacity-60' : ''}`}>
      <button type="button" tabIndex={-1} onClick={() => bump(-step)} className={`flex h-10 ${btnCls} shrink-0 items-center justify-center text-muted active:text-white`} aria-label="Decrease">
        <Minus size={compact ? 12 : 16} />
      </button>
      <input
        value={text}
        placeholder={placeholder}
        inputMode={decimals ? 'decimal' : 'numeric'}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const t = e.target.value.replace(',', '.');
          if (!/^\d*\.?\d*$/.test(t)) return;
          setText(t);
          onChange(t === '' || t === '.' ? null : Number(t));
        }}
        className={`h-10 w-full min-w-0 bg-transparent text-center ${compact ? 'text-[13px]' : 'text-base'} font-semibold tabular-nums outline-none placeholder:text-muted/50`}
      />
      <button type="button" tabIndex={-1} onClick={() => bump(step)} className={`flex h-10 ${btnCls} shrink-0 items-center justify-center text-muted active:text-white`} aria-label="Increase">
        <Plus size={compact ? 12 : 16} />
      </button>
    </div>
  );
}
