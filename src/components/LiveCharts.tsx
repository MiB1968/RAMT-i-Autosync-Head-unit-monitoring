import React, { useMemo, useState } from 'react';
import { Activity, Maximize2, Minimize2 } from 'lucide-react';
import { MeasurementUnits, PidCode, SensorReading, TelemetrySample } from '../types/ramti';
import { convertMetricValue, getDisplayUnit, PID_CATALOG } from '../services/obd2/pidCatalog';
import { Button, Card, Chip, cn, SectionHeader, StatusPill } from '../ui';

interface LiveChartsProps {
  history: TelemetrySample[];
  readings: Record<PidCode, SensorReading>;
  supportedPids: PidCode[];
  units: MeasurementUnits;
  durationSec: number;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  compact?: boolean;
  embedded?: boolean;
  className?: string;
}

const SERIES_COLORS = [
  'var(--color-series-1)',
  'var(--color-series-2)',
  'var(--color-series-3)',
  'var(--color-series-4)',
];

const GRAPHABLE_PIDS: PidCode[] = [
  '010C',
  '010D',
  '0105',
  '0111',
  '0104',
  '0142',
  '010F',
  '010B',
  '0110',
  '0106',
  '0107',
];

export const LiveCharts: React.FC<LiveChartsProps> = ({
  history,
  readings,
  supportedPids,
  units,
  durationSec,
  isFullscreen = false,
  onToggleFullscreen,
  compact = false,
  embedded = false,
  className,
}) => {
  const [selectedPids, setSelectedPids] = useState<PidCode[]>(['010C', '010D', '0105']);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const togglePid = (pid: PidCode) => {
    setSelectedPids((prev) => {
      if (prev.includes(pid)) {
        return prev.length > 1 ? prev.filter((p) => p !== pid) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), pid];
      }
      return [...prev, pid];
    });
  };

  const recentSamples = useMemo(() => history.slice(-90), [history]);

  const width = 880;
  const height = compact ? 220 : 280;
  const padX = 44;
  const padY = compact ? 16 : 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const seriesPaths = useMemo(() => {
    return selectedPids.map((pid, idx) => {
      const def = PID_CATALOG[pid];
      const minVal = convertMetricValue(pid, def.min, units);
      const maxVal = convertMetricValue(pid, def.max, units);
      const pts: Array<{ x: number; y: number; val: number }> = [];

      recentSamples.forEach((sample, i) => {
        const raw = sample.values[pid];
        if (typeof raw !== 'number' || !Number.isFinite(raw)) return;
        const val = convertMetricValue(pid, raw, units);
        const x =
          recentSamples.length <= 1
            ? padX + plotW
            : padX + (i / (recentSamples.length - 1)) * plotW;
        const norm = Math.min(1, Math.max(0, (val - minVal) / (maxVal - minVal || 1)));
        const y = padY + plotH - norm * plotH;
        pts.push({ x, y, val });
      });

      const d =
        pts.length > 0
          ? pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
          : '';

      const values = pts.map((p) => p.val);
      const minObserved = values.length ? Math.min(...values) : null;
      const maxObserved = values.length ? Math.max(...values) : null;
      const avgObserved = values.length
        ? values.reduce((a, b) => a + b, 0) / values.length
        : null;

      return {
        pid,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        d,
        pts,
        minObserved,
        maxObserved,
        avgObserved,
      };
    });
  }, [recentSamples, selectedPids, units, padY, plotW, plotH]);

  const activeSample =
    hoverIdx !== null && recentSamples[hoverIdx] ? recentSamples[hoverIdx] : null;

  const updateHoverFromPointer = (clientX: number, target: SVGSVGElement) => {
    if (recentSamples.length === 0) return;
    const rect = target.getBoundingClientRect();
    const relX = ((clientX - rect.left) / (rect.width || 1)) * width - padX;
    const frac = Math.min(1, Math.max(0, relX / plotW));
    const idx = Math.round(frac * (recentSamples.length - 1));
    setHoverIdx(idx);
  };

  return (
    <Card
      padded={!compact}
      className={cn(
        'flex flex-col',
        compact ? 'gap-2.5 p-3' : 'gap-4',
        className,
      )}
    >
      <SectionHeader
        title={embedded ? 'Live Telemetry Oscilloscope' : 'Live Multi-Sensor Telemetry Oscilloscope'}
        subtitle={
          compact
            ? `${recentSamples.length} frames · ${durationSec}s elapsed`
            : `Window: ${recentSamples.length} validated frames · Session elapsed: ${durationSec}s`
        }
        icon={Activity}
        dense={compact}
        actions={
          onToggleFullscreen && (
            <Button
              variant="secondary"
              size="sm"
              icon={isFullscreen ? Minimize2 : Maximize2}
              onClick={onToggleFullscreen}
            >
              {isFullscreen ? 'Exit' : 'Fullscreen'}
            </Button>
          )
        }
      />

      {/* Sensor selector bar — single horizontal scroll row in compact/embedded mode */}
      <div
        className={cn(
          'no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5',
          !compact && 'sm:flex-wrap sm:overflow-visible sm:pb-0',
        )}
      >
        {GRAPHABLE_PIDS.map((pid) => {
          const active = selectedPids.includes(pid);
          const colorIdx = selectedPids.indexOf(pid);
          const isSupported = supportedPids.includes(pid);
          return (
            <Chip
              key={pid}
              label={`${PID_CATALOG[pid].shortName}${!isSupported ? ' (N/A)' : ''}`}
              active={active}
              swatch={active ? SERIES_COLORS[colorIdx % SERIES_COLORS.length] : undefined}
              onClick={() => togglePid(pid)}
            />
          );
        })}
      </div>

      {/* SVG Graph Canvas */}
      <Card
        tone="inset"
        padded={false}
        className={cn('flex flex-1 flex-col justify-center', compact ? 'p-2' : 'p-3')}
      >
        {recentSamples.length === 0 ? (
          <div
            className={cn(
              'flex flex-col items-center justify-center px-4 text-center',
              embedded
                ? 'h-[150px] sm:h-[170px] lg:h-[190px]'
                : compact
                  ? 'h-[170px] sm:h-[210px]'
                  : 'h-[210px] sm:h-[260px]',
            )}
          >
            <p className="font-display text-body font-semibold text-ink-2">
              No validated telemetry frames yet.
            </p>
            <p className="mt-1 text-micro normal-case tracking-normal text-ink-3">
              Connect a BLE OBD2 adapter or launch Demo Mode to stream live waveforms.
            </p>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className={cn(
              'w-full select-none',
              embedded
                ? 'h-[150px] sm:h-[170px] lg:h-[190px] xl:h-[215px] [@media(max-height:520px)]:h-[130px]'
                : compact
                  ? 'h-[175px] sm:h-[220px] lg:h-[250px] [@media(max-height:520px)]:h-[150px]'
                  : 'h-[210px] sm:h-[280px] lg:h-[310px] [@media(max-height:520px)]:h-[190px]',
            )}
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => updateHoverFromPointer(e.clientX, e.currentTarget)}
            onTouchMove={(e) => {
              const touch = e.touches[0];
              if (touch) updateHoverFromPointer(touch.clientX, e.currentTarget);
            }}
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((g) => {
              const y = padY + g * plotH;
              return (
                <g key={g}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={padX + plotW}
                    y2={y}
                    className="stroke-line"
                    strokeDasharray="3 4"
                  />
                  <text
                    x={padX - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="tabular fill-ink-3 text-[10px]"
                  >
                    {Math.round((1 - g) * 100)}%
                  </text>
                </g>
              );
            })}

            {/* Waveform lines */}
            {seriesPaths.map(
              (s) =>
                s.d && (
                  <path
                    key={s.pid}
                    d={s.d}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ),
            )}

            {/* Hover crosshair */}
            {hoverIdx !== null && recentSamples.length > 1 && (
              <line
                x1={padX + (hoverIdx / (recentSamples.length - 1)) * plotW}
                y1={padY}
                x2={padX + (hoverIdx / (recentSamples.length - 1)) * plotW}
                y2={padY + plotH}
                className="stroke-ink-3"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            )}
          </svg>
        )}

        {activeSample && (
          <div className="tabular mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-1.5 text-micro normal-case tracking-normal text-ink-2">
            <span className="text-ink-3">{new Date(activeSample.ts).toLocaleTimeString()}</span>
            {selectedPids.map((pid, idx) => {
              const raw = activeSample.values[pid];
              const val =
                typeof raw === 'number'
                  ? convertMetricValue(pid, raw, units).toFixed(PID_CATALOG[pid].decimals)
                  : 'N/A';
              return (
                <span key={pid} className="inline-flex items-center gap-1">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                  />
                  {PID_CATALOG[pid].shortName}: <strong className="text-ink">{val}</strong>{' '}
                  {getDisplayUnit(pid, units)}
                </span>
              );
            })}
          </div>
        )}
      </Card>

      {/* Min / Avg / Max Stats */}
      <div
        className={cn(
          'grid',
          embedded
            ? 'grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4'
            : compact
              ? 'grid-cols-2 gap-2 sm:grid-cols-4'
              : 'grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4',
        )}
      >
        {seriesPaths.map((s) => {
          const def = PID_CATALOG[s.pid];
          const reading = readings[s.pid];
          const unit = getDisplayUnit(s.pid, units);
          const isValid = reading.status === 'VALID';
          return (
            <Card
              key={s.pid}
              tone="inset"
              padded={false}
              className={compact ? 'p-2' : 'p-3'}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-micro font-semibold normal-case tracking-normal text-ink">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="truncate">{def.shortName}</span>
                </span>
                <StatusPill
                  label={isValid ? 'LIVE' : reading.status === 'STALE_DATA' ? 'STALE' : 'N/A'}
                  tone={isValid ? 'ok' : reading.status === 'STALE_DATA' ? 'warn' : 'neutral'}
                  dot={isValid}
                  mono
                />
              </div>
              <div
                className={cn(
                  'tabular grid grid-cols-3 gap-1 border-t border-line text-micro tracking-normal text-ink-3',
                  compact ? 'mt-1.5 pt-1.5' : 'mt-2.5 pt-2',
                )}
              >
                <div>
                  <div className={compact ? 'text-[9px]' : undefined}>MIN</div>
                  <div className={cn('font-semibold text-ink', compact ? 'text-[11px]' : 'mt-0.5 text-body')}>
                    {s.minObserved !== null ? s.minObserved.toFixed(def.decimals) : '—'}
                  </div>
                </div>
                <div>
                  <div className={compact ? 'text-[9px]' : undefined}>AVG</div>
                  <div className={cn('font-semibold text-ink', compact ? 'text-[11px]' : 'mt-0.5 text-body')}>
                    {s.avgObserved !== null ? s.avgObserved.toFixed(def.decimals) : '—'}
                  </div>
                </div>
                <div>
                  <div className={compact ? 'text-[9px]' : undefined}>MAX</div>
                  <div className={cn('font-semibold text-ink', compact ? 'text-[11px]' : 'mt-0.5 text-body')}>
                    {s.maxObserved !== null ? s.maxObserved.toFixed(def.decimals) : '—'}
                  </div>
                </div>
              </div>
              {!compact && (
                <div className="mt-1 text-micro normal-case tracking-normal text-ink-3">{unit}</div>
              )}
            </Card>
          );
        })}
      </div>
    </Card>
  );
};
