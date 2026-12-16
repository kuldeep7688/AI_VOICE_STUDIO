import { useRef } from 'react';

interface Props {
  /** Position 0–100. */
  value: number;
  label: string;
  display: string;
  onChange?: (value: number) => void;
  /** Double-click resets to this position. */
  defaultValue?: number;
  disabled?: boolean;
}

const START_ANGLE = -135; // degrees from 12 o'clock, clockwise — dial's 0% position
const SWEEP = 270; // degrees the dial travels from 0% to 100%
const SIZE = 48;
const STROKE = 4;
const DRAG_PX_FOR_FULL_RANGE = 150;

const clamp = (v: number) => Math.min(100, Math.max(0, v));

export function Knob({ value, label, display, onChange, defaultValue, disabled }: Props) {
  const pct = clamp(value) / 100;
  const r = (SIZE - STROKE) / 2;
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const circumference = 2 * Math.PI * r;
  const trackLength = circumference * (SWEEP / 360);
  const fillLength = trackLength * pct;
  // <circle> dashes start at the 3 o'clock point; rotate so they start at START_ANGLE instead.
  const rotation = START_ANGLE - 90;
  // Pointer line from centre toward the current angle.
  const angleRad = ((START_ANGLE + SWEEP * pct - 90) * Math.PI) / 180;
  const px = cx + (r - 6) * Math.cos(angleRad);
  const py = cy + (r - 6) * Math.sin(angleRad);

  const drag = useRef<{ y: number; start: number } | null>(null);
  const interactive = !!onChange && !disabled;
  const set = (v: number) => onChange?.(Math.round(clamp(v)));

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
        aria-valuetext={display}
        aria-disabled={disabled || undefined}
        tabIndex={interactive ? 0 : -1}
        className={`rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${
          interactive ? 'cursor-ns-resize touch-none' : 'opacity-60'
        }`}
        onPointerDown={e => {
          if (!interactive) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, start: value };
        }}
        onPointerMove={e => {
          if (!drag.current) return;
          set(drag.current.start + ((drag.current.y - e.clientY) / DRAG_PX_FOR_FULL_RANGE) * 100);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onWheel={e => {
          if (!interactive) return;
          set(value + (e.deltaY < 0 ? 2 : -2));
        }}
        onKeyDown={e => {
          if (!interactive) return;
          const step = e.shiftKey ? 10 : 2;
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); set(value + step); }
          else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); set(value - step); }
          else if (e.key === 'Home') { e.preventDefault(); set(0); }
          else if (e.key === 'End') { e.preventDefault(); set(100); }
        }}
        onDoubleClick={() => {
          if (interactive && defaultValue !== undefined) set(defaultValue);
        }}
      >
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--surface-container-highest)"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${trackLength} ${circumference - trackLength}`}
          transform={`rotate(${rotation} ${cx} ${cy})`}
        />
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${fillLength} ${circumference - fillLength}`}
          transform={`rotate(${rotation} ${cx} ${cy})`}
        />
        <line x1={cx} y1={cy} x2={px} y2={py} stroke="var(--on-surface)" strokeWidth={2} strokeLinecap="round" />
      </svg>
      <span className="text-[10px] font-mono text-on-surface-variant">{label}</span>
      <span className="text-[11px] font-mono text-on-surface tabular-nums">{display}</span>
    </div>
  );
}
