import React, { useMemo, useState } from 'react';
import { Maximize2, Minimize2, Activity } from 'lucide-react';
import { MeasurementUnits, PidCode, SensorReading, TelemetrySample } from '../types/ramti';
import { convertMetricValue, getDisplayUnit, PID_CATALOG } from '../services/obd2/pidCatalog';

interface LiveChartsProps {
  history: TelemetrySample[];
  readings: Record<PidCode, SensorReading>;
  supportedPids: PidCode[];
  units: MeasurementUnits;
  durationSec: number;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

const SERIES_COLORS = ['#38BDF8', '#2563EB', '#10B981', '#F59E0B'];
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
  const height = 280;
  const padX = 44;
  const padY = 20;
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
  }, [recentSamples, selectedPids, units, plotW, plotH]);

  const activeSample =
    hoverIdx !== null && recentSamples[hoverIdx] ? recentSamples[hoverIdx] : null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="h-5 w-5 text-cyan-500" />
            <span>Live Multi-Sensor Telemetry Oscilloscope</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
            Window: {recentSamples.length} validated frames · Session elapsed: {durationSec}s
          </p>
        </div>
        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>
        )}
      </div>

      {/* Sensor selector bar */}
      <div className="flex flex-wrap gap-2">
        {GRAPHABLE_PIDS.map((pid) => {
          const active = selectedPids.includes(pid);
          const colorIdx = selectedPids.indexOf(pid);
          const isSupported = supportedPids.includes(pid);
          return (
            <button
              key={pid}
              type="button"
              onClick={() => togglePid(pid)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'border-blue-500/70 bg-blue-600/15 text-blue-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              {active && (
                <span
                  className="inline-block w-2 h-2 rounded-full mr-1.5"
                  style={{ backgroundColor: SERIES_COLORS[colorIdx % SERIES_COLORS.length] }}
                />
              )}
              {PID_CATALOG[pid].shortName}
              {!isSupported && ' (N/A)'}
            </button>
          );
        })}
      </div>

      {/* SVG Graph Canvas */}
      <div className="relative rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-[#070A0F] p-3">
        {recentSamples.length === 0 ? (
          <div className="h-[260px] flex flex-col items-center justify-center text-center px-4">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              No validated telemetry frames recorded yet.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Connect a BLE OBD2 adapter or launch Demo Mode to stream live engine waveforms.
            </p>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-[260px] sm:h-[310px] select-none"
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * width - padX;
              const frac = Math.min(1, Math.max(0, relX / plotW));
              const idx = Math.round(frac * (recentSamples.length - 1));
              setHoverIdx(idx);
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
                    stroke="currentColor"
                    strokeDasharray="3 4"
                    className="text-slate-200 dark:text-slate-800"
                  />
                  <text
                    x={padX - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono-tabular"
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
                stroke="#94A3B8"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            )}
          </svg>
        )}

        {activeSample && (
          <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
            <span className="text-slate-400">
              {new Date(activeSample.ts).toLocaleTimeString()}
            </span>
            {selectedPids.map((pid, idx) => {
              const raw = activeSample.values[pid];
              const val =
                typeof raw === 'number'
                  ? convertMetricValue(pid, raw, units).toFixed(PID_CATALOG[pid].decimals)
                  : 'N/A';
              return (
                <span key={pid} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                  />
                  {PID_CATALOG[pid].shortName}: <strong>{val}</strong> {getDisplayUnit(pid, units)}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Min / Avg / Max Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {seriesPaths.map((s) => {
          const def = PID_CATALOG[s.pid];
          const reading = readings[s.pid];
          const unit = getDisplayUnit(s.pid, units);
          return (
            <div
              key={s.pid}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-3"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                  {def.shortName}
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {reading.status === 'VALID' ? 'LIVE' : reading.status.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                <div>
                  <div>MIN</div>
                  <div className="text-slate-900 dark:text-slate-100 font-semibold">
                    {s.minObserved !== null ? s.minObserved.toFixed(def.decimals) : '—'}
                  </div>
                </div>
                <div>
                  <div>AVG</div>
                  <div className="text-slate-900 dark:text-slate-100 font-semibold">
                    {s.avgObserved !== null ? s.avgObserved.toFixed(def.decimals) : '—'}
                  </div>
                </div>
                <div>
                  <div>MAX</div>
                  <div className="text-slate-900 dark:text-slate-100 font-semibold">
                    {s.maxObserved !== null ? s.maxObserved.toFixed(def.decimals) : '—'}
                  </div>
                </div>
              </div>
              <div className="mt-1 text-[10px] text-slate-400">{unit}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
