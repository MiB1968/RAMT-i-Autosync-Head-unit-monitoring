import React, { useId } from 'react';
import { cn } from './cn';
import { StatusPill, type StatusTone } from './StatusPill';

export interface GaugeProps {
  label: string;
  /** already-converted display value, or null when no valid frame exists */
  value: number | null;
  min: number;
  max: number;
  unit?: string;
  decimals?: number;
  /** text rendered when value is null (e.g., "NOT SUPPORTED", "STALE DATA") */
  emptyLabel?: string;
  /** small line under the label, e.g. "PID 010C · rpm" */
  meta?: string;
  /** footer left text, defaults to the min–max range */
  rangeLabel?: string;
  /** footer right text, e.g. "1.2s ago" */
  footer?: string;
  /** optional 0..1 threshold where redline arc & crimson ticks begin */
  redlineRatio?: number;
  /** whether to render major tick scale numerals (auto-enabled on md/lg dials) */
  showScaleLabels?: boolean;
  status?: string;
  statusTone?: StatusTone;
  tone?: 'accent' | 'warn' | 'danger' | 'neutral';
  /** dial width: sm = 116–146px (compact viewport), md = 190px (standard), lg = 240px (hero) */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const START = -132;
const SWEEP = 264;
const CX = 110;
const CY = 104;
const R_ARC = 84;

function polar(angleDeg: number, radius: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: CX + radius * Math.sin(rad), y: CY - radius * Math.cos(rad) };
}

function arcPath(fromDeg: number, toDeg: number, radius: number) {
  const start = polar(fromDeg, radius);
  const end = polar(toDeg, radius);
  const largeArc = Math.abs(toDeg - fromDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const TONE_STROKE: Record<NonNullable<GaugeProps['tone']>, string> = {
  accent: 'stroke-accent',
  warn: 'stroke-warn',
  danger: 'stroke-danger',
  neutral: 'stroke-ink-3',
};

const TONE_FILL: Record<NonNullable<GaugeProps['tone']>, string> = {
  accent: 'fill-accent',
  warn: 'fill-warn',
  danger: 'fill-danger',
  neutral: 'fill-ink-3',
};

/**
 * Vector automotive instrument gauge:
 * metallic bezel ring, glass sheen, calibrated ticks + optional crimson redline band,
 * glowing active arc, smooth animated needle, and unobstructed bottom tabular readout.
 */
export const Gauge: React.FC<GaugeProps> = ({
  label,
  value,
  min,
  max,
  unit,
  decimals = 0,
  emptyLabel = '—',
  meta,
  rangeLabel,
  footer,
  redlineRatio,
  showScaleLabels,
  status,
  statusTone = 'neutral',
  tone = 'accent',
  size = 'md',
  className,
}) => {
  const uid = useId().replace(/:/g, '');
  const bzId = `bz-${uid}`;
  const ndId = `nd-${uid}`;
  const glId = `gl-${uid}`;
  const shId = `sh-${uid}`;

  const isCompact = size === 'sm';
  const renderScaleLabels = showScaleLabels ?? !isCompact;
  const valid = value !== null && Number.isFinite(value);
  const span = max - min || 1;
  const pct = valid ? Math.min(1, Math.max(0, ((value as number) - min) / span)) : 0;
  const endAngle = START + SWEEP * pct;

  const majors = 5;
  const perMinor = isCompact ? 3 : 4;
  const totalTicks = majors * perMinor;
  const hasRedline = redlineRatio !== undefined && redlineRatio > 0 && redlineRatio < 1;

  const ticks = Array.from({ length: totalTicks + 1 }, (_, i) => {
    const t = i / totalTicks;
    const angle = START + SWEEP * t;
    const major = i % perMinor === 0;
    const isRed = hasRedline && t >= (redlineRatio as number);
    const outer = polar(angle, 79);
    const inner = polar(angle, major ? 68 : 73);
    const labelPos = major ? polar(angle, 57) : null;
    const labelNum = Math.round(min + span * t);
    return { angle, major, isRed, outer, inner, labelPos, labelNum };
  });

  return (
    <div className={cn('flex min-w-0 flex-col', className)}>
      <div
        className={cn(
          'flex items-start justify-between gap-1.5',
          isCompact ? 'min-h-[1.85rem]' : 'min-h-[2.65rem]',
        )}
      >
        <div className="min-w-0">
          <div
            className={cn(
              'micro text-ink-2',
              isCompact ? 'truncate tracking-[0.09em]' : '[text-wrap:pretty]',
            )}
          >
            {label}
          </div>
          {meta && (
            <div
              className={cn(
                'micro truncate tracking-normal normal-case text-ink-3',
                isCompact ? 'mt-0 text-[10px]' : 'mt-0.5',
              )}
            >
              {meta}
            </div>
          )}
        </div>
        {status && statusTone !== 'neutral' && statusTone !== 'ok' && (
          <StatusPill label={status} tone={statusTone} mono className="shrink-0" />
        )}
      </div>

      <div
        className={cn(
          'relative mx-auto w-full',
          isCompact
            ? 'mt-0.5 max-w-[116px] sm:max-w-[132px] xl:max-w-[144px]'
            : size === 'lg'
              ? 'mt-1 max-w-[240px]'
              : 'mt-1 max-w-[192px]',
        )}
      >
        <svg viewBox="0 0 220 198" className="h-auto w-full overflow-visible" role="img" aria-label={`${label} gauge`}>
          <defs>
            <linearGradient id={bzId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--skin-bezel-1)" />
              <stop offset="100%" stopColor="var(--skin-bezel-2)" />
            </linearGradient>
            <linearGradient id={ndId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--skin-needle)" stopOpacity="0.6" />
              <stop offset="100%" stopColor="var(--skin-needle)" />
            </linearGradient>
            <linearGradient id={glId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.14" />
              <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <filter id={shId} x="-35%" y="-35%" width="170%" height="170%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000000" floodOpacity="0.45" />
            </filter>
          </defs>

          {/* Outer metallic bezel + inner dial sheen */}
          <circle cx={CX} cy={CY} r={96} fill="none" stroke={`url(#${bzId})`} strokeWidth="6" />
          <circle cx={CX} cy={CY} r={90} className="fill-none stroke-line" strokeWidth="1" />
          <circle cx={CX} cy={CY} r={86} fill={`url(#${glId})`} opacity="0.75" />

          {/* Base arc track */}
          <path
            d={arcPath(START, START + SWEEP, R_ARC)}
            className="fill-none stroke-line-strong"
            strokeWidth={isCompact ? '6' : '5'}
            strokeLinecap="round"
            opacity="0.38"
          />

          {/* Redline warning arc */}
          {hasRedline && (
            <path
              d={arcPath(START + SWEEP * (redlineRatio as number), START + SWEEP, 90)}
              fill="none"
              stroke="#e5483f"
              strokeOpacity="0.65"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}

          {/* Calibrated ticks & scale numerals */}
          {ticks.map((tick) => (
            <g key={tick.angle}>
              <line
                x1={tick.inner.x}
                y1={tick.inner.y}
                x2={tick.outer.x}
                y2={tick.outer.y}
                stroke={
                  tick.isRed
                    ? '#e5483f'
                    : tick.major
                      ? 'var(--skin-tick-major)'
                      : 'var(--skin-tick)'
                }
                strokeWidth={tick.major ? 2 : 1}
                strokeLinecap="round"
                opacity={tick.major ? 0.92 : 0.6}
              />
              {renderScaleLabels && tick.labelPos && (
                <text
                  x={tick.labelPos.x}
                  y={tick.labelPos.y + 3}
                  textAnchor="middle"
                  className="tabular fill-ink-3 text-[8.5px] font-medium"
                >
                  {tick.labelNum}
                </text>
              )}
            </g>
          ))}

          {/* Active progress arc + soft under-glow */}
          {valid && pct > 0.004 && (
            <>
              <path
                d={arcPath(START, endAngle, R_ARC)}
                className={cn('fill-none', TONE_STROKE[tone])}
                strokeWidth="12"
                strokeLinecap="round"
                opacity="0.18"
              />
              <path
                d={arcPath(START, endAngle, R_ARC)}
                className={cn('fill-none', TONE_STROKE[tone])}
                strokeWidth={isCompact ? '5.5' : '4.5'}
                strokeLinecap="round"
              />
            </>
          )}

          {/* Smooth animated needle (only rendered when telemetry reading is valid) */}
          {valid && (
            <g
              filter={`url(#${shId})`}
              style={{
                transform: `rotate(${endAngle.toFixed(2)}deg)`,
                transformOrigin: `${CX}px ${CY}px`,
                transition: 'transform 0.45s cubic-bezier(0.22, 1.12, 0.36, 1)',
              }}
            >
              <path
                d={`M ${CX - 3.4} ${CY + 8} L ${CX} ${CY - 68} L ${CX + 3.4} ${CY + 8} Z`}
                fill={`url(#${ndId})`}
              />
              <path
                d={`M ${CX - 1.6} ${CY + 6} L ${CX} ${CY - 62} L ${CX + 1.6} ${CY + 6} Z`}
                fill="#ffffff"
                opacity="0.35"
              />
            </g>
          )}

          {/* Metallic center hub (subtle when offline so status text stays unobstructed) */}
          <g opacity={valid ? 1 : 0.3}>
            <circle
              cx={CX}
              cy={CY}
              r={isCompact ? 9 : 10.5}
              fill={`url(#${bzId})`}
              className="stroke-line-strong"
              strokeWidth="1"
            />
            <circle
              cx={CX}
              cy={CY}
              r={isCompact ? 3 : 3.4}
              className={valid ? TONE_FILL[tone] : 'fill-ink-3'}
            />
          </g>
        </svg>

        {/* Unobstructed bottom arc readout when valid; clean centered status pill when unavailable */}
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 flex flex-col items-center text-center',
            valid
              ? isCompact
                ? 'bottom-[3%] px-2'
                : 'bottom-[4%] px-4'
              : 'top-1/2 -translate-y-1/2 px-2',
          )}
        >
          {valid ? (
            <>
              <span
                className={cn(
                  'tabular max-w-full truncate font-bold',
                  isCompact
                    ? 'text-[1.08rem] leading-none sm:text-[1.22rem] xl:text-[1.35rem]'
                    : 'text-[1.45rem] leading-none',
                  tone === 'danger' ? 'text-danger' : 'text-ink',
                )}
              >
                {(value as number).toFixed(decimals)}
              </span>
              {unit && (
                <span className={cn('micro text-ink-3', isCompact ? 'mt-0.5 text-[9.5px]' : 'mt-0.5')}>
                  {unit}
                </span>
              )}
            </>
          ) : (
            <span
              className={cn(
                'tabular max-w-full truncate rounded-sm border border-line bg-inset/90 font-semibold text-ink-3',
                isCompact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-micro',
              )}
            >
              {emptyLabel}
            </span>
          )}
        </div>
      </div>

      <div
        className={cn(
          'flex items-center justify-between gap-1.5 border-t border-line',
          isCompact ? 'mt-0.5 pt-1.5' : 'mt-1 pt-2',
        )}
      >
        <span className={cn('tabular truncate text-ink-3', isCompact ? 'text-[10px]' : 'text-micro')}>
          {rangeLabel ?? `${Math.round(min)}–${Math.round(max)}`}
        </span>
        <span className={cn('tabular shrink-0 text-ink-3', isCompact ? 'text-[10px]' : 'text-micro')}>
          {footer ?? ''}
        </span>
      </div>
    </div>
  );
};
