import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { MeasurementUnits, PidCode, SensorReading } from '../types/ramti';
import {
  convertMetricValue,
  formatReadingDisplay,
  getDisplayUnit,
  PID_CATALOG,
} from '../services/obd2/pidCatalog';

interface RadialGaugeProps {
  pid: PidCode;
  reading: SensorReading;
  units: MeasurementUnits;
}

const PRIMARY_GAUGE_PIDS: PidCode[] = ['010C', '010D', '0105', '0111', '0104', '0142'];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export const RadialGauge: React.FC<RadialGaugeProps> = ({ pid, reading, units }) => {
  const def = PID_CATALOG[pid];
  const display = formatReadingDisplay(reading, units);
  const isValid = reading.status === 'VALID' && reading.numericValue !== null;

  const minVal = convertMetricValue(pid, def.min, units);
  const maxVal = convertMetricValue(pid, def.max, units);
  const currentVal = isValid
    ? convertMetricValue(pid, reading.numericValue as number, units)
    : minVal;
  const pct = isValid ? clamp((currentVal - minVal) / (maxVal - minVal || 1), 0, 1) : 0;

  // 240-degree sweep from 150deg to 390deg
  const radius = 58;
  const cx = 80;
  const cy = 80;
  const startAngle = 150;
  const sweepAngle = 240;
  const endAngle = startAngle + sweepAngle * pct;

  const polarToCartesian = (angleDeg: number, r: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeArc = (start: number, end: number, r: number) => {
    const s = polarToCartesian(end, r);
    const e = polarToCartesian(start, r);
    const largeArc = end - start <= 180 ? '0' : '1';
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${largeArc} 0 ${e.x} ${e.y}`;
  };

  const trackPath = describeArc(startAngle, startAngle + sweepAngle, radius);
  const activePath = pct > 0.005 ? describeArc(startAngle, endAngle, radius) : '';
  const needleTip = polarToCartesian(startAngle + sweepAngle * pct, radius - 8);

  const strokeColor = display.isAlert
    ? '#EF4444'
    : pid === '010C'
      ? '#38BDF8'
      : pid === '010D'
        ? '#2563EB'
        : pid === '0105'
          ? '#06B6D4'
          : '#3B82F6';

  return (
    <div
      className={`rounded-2xl border p-4 transition-colors flex flex-col justify-between ${
        display.isAlert
          ? 'border-red-500/60 bg-red-950/20 dark:bg-red-950/25'
          : 'border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0F1520]/95'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-300">
            {def.name}
          </h3>
          <p className="text-[11px] font-mono-tabular text-slate-400 dark:text-slate-500 mt-0.5">
            PID {pid} · {getDisplayUnit(pid, units)}
          </p>
        </div>
        {display.isAlert && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-500 dark:text-red-400 whitespace-nowrap">
            <AlertTriangle className="h-3.5 w-3.5" />
            Threshold
          </span>
        )}
      </div>

      <div className="relative flex items-center justify-center my-2">
        <svg viewBox="0 0 160 132" className="w-full max-w-[190px] h-auto overflow-visible">
          {/* Background track */}
          <path
            d={trackPath}
            fill="none"
            stroke="currentColor"
            strokeWidth="10"
            strokeLinecap="round"
            className="text-slate-200 dark:text-slate-800"
          />

          {/* Active arc */}
          {isValid && activePath && (
            <path
              d={activePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="10"
              strokeLinecap="round"
              className="transition-all duration-150"
            />
          )}

          {/* Needle indicator */}
          {isValid && (
            <line
              x1={cx}
              y1={cy}
              x2={needleTip.x}
              y2={needleTip.y}
              stroke={display.isAlert ? '#EF4444' : '#E2E8F0'}
              strokeWidth="2.5"
              strokeLinecap="round"
              className="transition-all duration-150"
            />
          )}
          <circle cx={cx} cy={cy} r="4" className="fill-slate-400 dark:fill-slate-300" />
        </svg>

        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center text-center">
          {isValid ? (
            <>
              <span
                className={`font-mono-tabular text-2xl sm:text-3xl font-bold leading-none ${
                  display.isAlert
                    ? 'text-red-500 dark:text-red-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {display.valueText}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                {display.unitText}
              </span>
            </>
          ) : (
            <span className="font-mono-tabular text-[11px] font-semibold px-2 py-1 rounded bg-slate-100 dark:bg-slate-900/90 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
              {display.valueText}
            </span>
          )}
        </div>
      </div>

      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
        <span>
          {Math.round(minVal)}–{Math.round(maxVal)}
        </span>
        <span>
          {reading.lastUpdated
            ? `${Math.max(0, Math.round((Date.now() - reading.lastUpdated) / 100) / 10)}s ago`
            : 'No data'}
        </span>
      </div>
    </div>
  );
};

interface CockpitGaugesProps {
  readings: Record<PidCode, SensorReading>;
  units: MeasurementUnits;
}

export const CockpitGauges: React.FC<CockpitGaugesProps> = ({ readings, units }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {PRIMARY_GAUGE_PIDS.map((pid) => (
        <RadialGauge key={pid} pid={pid} reading={readings[pid]} units={units} />
      ))}
    </div>
  );
};
