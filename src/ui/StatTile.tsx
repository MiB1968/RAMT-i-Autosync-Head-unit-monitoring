import type { LucideIcon } from 'lucide-react';
import React, { useId } from 'react';
import { cn } from './cn';

export interface StatTileProps {
  label: string;
  value: string;
  unit?: string;
  /** supporting line, e.g. "PID 010C · ECU supported" */
  hint?: string;
  /** optional inline sparkline values from validated telemetry history */
  sparklinePoints?: number[];
  /** optional normalized 0..100 fill bar for live level/load/pressure cues */
  progressPct?: number | null;
  icon?: LucideIcon;
  tone?: 'default' | 'accent' | 'ok' | 'warn' | 'danger';
  /** compact = dense grid cell; default = standard readout */
  size?: 'sm' | 'md';
  className?: string;
}

const TONES: Record<NonNullable<StatTileProps['tone']>, string> = {
  default: 'text-ink',
  accent: 'text-accent',
  ok: 'text-ok',
  warn: 'text-warn',
  danger: 'text-danger',
};

const ICON_TONES: Record<NonNullable<StatTileProps['tone']>, string> = {
  default: 'text-ink-3',
  accent: 'text-accent',
  ok: 'text-ok',
  warn: 'text-warn',
  danger: 'text-danger',
};

const STROKE_TONES: Record<NonNullable<StatTileProps['tone']>, string> = {
  default: 'var(--color-accent)',
  accent: 'var(--color-accent)',
  ok: 'var(--color-ok)',
  warn: 'var(--color-warn)',
  danger: 'var(--color-danger)',
};

const BAR_TONES: Record<NonNullable<StatTileProps['tone']>, string> = {
  default: 'bg-accent',
  accent: 'bg-accent',
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
};

/** Compact numeric readout inside panels: label / value / unit / sparkline & progress bar. */
export const StatTile: React.FC<StatTileProps> = ({
  label,
  value,
  unit,
  hint,
  sparklinePoints,
  progressPct,
  icon: Icon,
  tone = 'default',
  size = 'md',
  className,
}) => {
  const uid = useId().replace(/:/g, '');
  const validSpark = sparklinePoints && sparklinePoints.length >= 2 ? sparklinePoints : null;

  let linePath = '';
  let areaPath = '';
  if (validSpark) {
    const min = Math.min(...validSpark);
    const max = Math.max(...validSpark);
    const span = max - min || 1;
    const w = 100;
    const h = 22;
    const coords = validSpark.map((v, i) => {
      const x = (i / (validSpark.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    linePath = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt}`).join(' ');
    areaPath = `${linePath} L ${w} ${h} L 0 ${h} Z`;
  }

  const clampedPct =
    progressPct !== null && progressPct !== undefined && Number.isFinite(progressPct)
      ? Math.min(100, Math.max(0, progressPct))
      : null;

  return (
    <div
      className={cn(
        'relative min-w-0 overflow-hidden rounded-md border border-line bg-inset',
        size === 'sm' ? 'p-2' : 'p-3',
        tone === 'danger' && 'border-danger/35 bg-danger-soft',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="micro truncate text-ink-3">{label}</span>
        {Icon && <Icon className={cn('h-3.5 w-3.5 shrink-0', ICON_TONES[tone])} aria-hidden="true" />}
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className={cn('tabular font-semibold', size === 'sm' ? 'text-body' : 'text-title', TONES[tone])}>
          {value}
        </span>
        {unit && <span className="text-micro text-ink-3">{unit}</span>}
      </div>

      {clampedPct !== null && (
        <div
          className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-line"
          aria-hidden="true"
        >
          <div
            className={cn('h-full rounded-full transition-[width] duration-300', BAR_TONES[tone])}
            style={{ width: `${clampedPct.toFixed(1)}%` }}
          />
        </div>
      )}

      {validSpark && (
        <svg
          viewBox="0 0 100 22"
          preserveAspectRatio="none"
          className="mt-1.5 h-4 w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`spk-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={STROKE_TONES[tone]} stopOpacity="0.28" />
              <stop offset="100%" stopColor={STROKE_TONES[tone]} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#spk-${uid})`} />
          <path
            d={linePath}
            fill="none"
            stroke={STROKE_TONES[tone]}
            strokeWidth="1.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      )}

      {hint && <div className="mt-1 truncate text-micro text-ink-3">{hint}</div>}
    </div>
  );
};
