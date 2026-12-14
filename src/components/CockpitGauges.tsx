import React, { useId, useMemo } from 'react';
import { MeasurementUnits, PidCode, SensorReading, TelemetrySample } from '../types/ramti';
import {
  convertMetricValue,
  formatReadingDisplay,
  getDisplayUnit,
  PID_CATALOG,
} from '../services/obd2/pidCatalog';
import { Card, cn, Gauge } from '../ui';

interface CockpitGaugesProps {
  readings: Record<PidCode, SensorReading>;
  units: MeasurementUnits;
  history?: TelemetrySample[];
  compact?: boolean;
}

const PRIMARY_GAUGE_PIDS: PidCode[] = ['010C', '010D', '0105', '0111', '0104', '0142'];

function getRedlineRatio(pid: PidCode): number | undefined {
  const def = PID_CATALOG[pid];
  if (def.warningHigh !== undefined) {
    const ratio = (def.warningHigh - def.min) / (def.max - def.min || 1);
    if (ratio > 0 && ratio < 1) return ratio;
  }
  if (pid === '010D') return 0.85;
  return undefined;
}

const LED_COUNT = 9;

export const CockpitGauges: React.FC<CockpitGaugesProps> = ({
  readings,
  units,
  history = [],
  compact = false,
}) => {
  const traceUid = useId().replace(/:/g, '');

  const rpmReading = readings['010C'];
  const rpmValid = rpmReading.status === 'VALID' && rpmReading.numericValue !== null;
  const rpmRatio = rpmValid
    ? Math.min(1, Math.max(0, (rpmReading.numericValue as number) / PID_CATALOG['010C'].max))
    : 0;
  const activeLedCount = rpmValid ? Math.round(rpmRatio * LED_COUNT) : 0;

  const throttleReading = readings['0111'];
  const throttleDisplay = formatReadingDisplay(throttleReading, units);

  const loadReading = readings['0104'];
  const loadDisplay = formatReadingDisplay(loadReading, units);

  const rpmTrace = useMemo(() => {
    const pts: number[] = [];
    for (const s of history.slice(-36)) {
      const val = s.values['010C'];
      if (typeof val === 'number' && Number.isFinite(val)) {
        pts.push(val);
      }
    }
    if (pts.length < 2) return null;
    const w = 320;
    const h = 34;
    const maxRpm = PID_CATALOG['010C'].max;
    const coords = pts.map((v, idx) => {
      const x = (idx / (pts.length - 1)) * w;
      const y = h - 3 - (Math.min(1, Math.max(0, v / maxRpm)) * (h - 6));
      return `${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    const line = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt}`).join(' ');
    const area = `${line} L ${w} ${h} L 0 ${h} Z`;
    const deltaPct =
      pts[0] > 50 ? (((pts[pts.length - 1] - pts[0]) / pts[0]) * 100).toFixed(1) : null;
    return { line, area, count: pts.length, deltaPct };
  }, [history]);

  return (
    <div className={cn('flex flex-col', compact ? 'gap-2' : 'gap-3')}>
      {/* Real-telemetry-driven RPM Shift LED & Live Trace Strip */}
      <Card
        padded={false}
        className={cn(
          'flex flex-wrap items-center justify-between gap-3',
          compact ? 'px-3 py-2' : 'px-4 py-2.5',
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="shrink-0">
            <div className="micro text-ink-3">RPM Shift Bar</div>
            <div className="mt-1 flex items-center gap-1" aria-label="Engine RPM shift bar">
              {Array.from({ length: LED_COUNT }, (_, idx) => {
                const isLit = idx < activeLedCount;
                const isRedZone = idx >= 7;
                const isWarnZone = idx >= 5 && idx < 7;
                return (
                  <span
                    key={idx}
                    className={cn(
                      'h-2.5 w-3.5 rounded-[2px] border border-line transition-colors duration-150 sm:w-4',
                      !isLit
                        ? 'bg-inset'
                        : isRedZone
                          ? 'border-danger/60 bg-danger shadow-[0_0_8px_rgba(239,68,68,0.55)]'
                          : isWarnZone
                            ? 'border-warn/60 bg-warn'
                            : 'border-accent-line bg-accent',
                    )}
                  />
                );
              })}
            </div>
          </div>

          <div className="hidden min-w-0 flex-1 sm:block">
            <div className="flex items-center justify-between text-[10px] text-ink-3">
              <span className="micro">
                {rpmTrace ? `RPM Trace (${rpmTrace.count} samples)` : 'RPM Trace'}
              </span>
              <span className="tabular font-semibold text-accent">
                {rpmValid
                  ? `${Math.round(rpmReading.numericValue as number)} rpm`
                  : rpmReading.status === 'STALE_DATA'
                    ? 'STALE'
                    : 'STANDBY'}
              </span>
            </div>
            {rpmTrace ? (
              <svg
                viewBox="0 0 320 34"
                preserveAspectRatio="none"
                className="mt-0.5 h-6 w-full overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`rpm-tr-${traceUid}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={rpmTrace.area} fill={`url(#rpm-tr-${traceUid})`} />
                <path
                  d={rpmTrace.line}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <div className="mt-2 h-[1px] w-full bg-line" />
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3 border-l border-line pl-3">
          <div className="text-right">
            <div className="micro text-ink-3">Throttle</div>
            <div className="tabular text-body font-semibold text-ink">
              {throttleReading.status === 'VALID'
                ? `${throttleDisplay.valueText}${throttleDisplay.unitText}`
                : '—'}
            </div>
          </div>
          <div className="text-right">
            <div className="micro text-ink-3">Load</div>
            <div
              className={cn(
                'tabular text-body font-semibold',
                loadDisplay.isAlert ? 'text-danger' : 'text-ink',
              )}
            >
              {loadReading.status === 'VALID'
                ? `${loadDisplay.valueText}${loadDisplay.unitText}`
                : '—'}
            </div>
          </div>
        </div>
      </Card>

      {/* Primary 6 Vector Gauges */}
      <div
        className={cn(
          'grid',
          compact
            ? 'grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5'
            : 'grid-cols-1 gap-4 min-[440px]:grid-cols-2 lg:grid-cols-3',
        )}
      >
        {PRIMARY_GAUGE_PIDS.map((pid) => {
          const def = PID_CATALOG[pid];
          const reading = readings[pid];
          const display = formatReadingDisplay(reading, units);
          const isValid = reading.status === 'VALID' && reading.numericValue !== null;
          const unitLabel = getDisplayUnit(pid, units);
          const minVal = convertMetricValue(pid, def.min, units);
          const maxVal = convertMetricValue(pid, def.max, units);
          const currentVal = isValid
            ? convertMetricValue(pid, reading.numericValue as number, units)
            : null;

          const freshnessText = reading.lastUpdated
            ? `${Math.max(0, Math.round((Date.now() - reading.lastUpdated) / 100) / 10)}s ago`
            : 'No data';

          const gaugeTone = display.isAlert
            ? 'danger'
            : reading.status === 'STALE_DATA'
              ? 'warn'
              : isValid
                ? 'accent'
                : 'neutral';

          const statusBadge = display.isAlert
            ? 'ALERT'
            : reading.status === 'STALE_DATA'
              ? 'STALE'
              : undefined;

          const statusTone = display.isAlert
            ? 'danger'
            : reading.status === 'STALE_DATA'
              ? 'warn'
              : 'neutral';

          return (
            <Card
              key={pid}
              tone="instrument"
              glass
              padded={!compact}
              className={cn(
                compact && 'p-2.5 sm:p-3',
                display.isAlert && 'border-danger/50',
              )}
            >
              <Gauge
                label={compact ? def.shortName : def.name}
                meta={compact ? `PID ${pid}` : `PID ${pid} · ${unitLabel}`}
                value={currentVal}
                min={minVal}
                max={maxVal}
                unit={unitLabel}
                decimals={def.decimals}
                redlineRatio={getRedlineRatio(pid)}
                emptyLabel={display.valueText}
                rangeLabel={`${Math.round(minVal)}–${Math.round(maxVal)}`}
                footer={freshnessText}
                tone={gaugeTone}
                status={statusBadge}
                statusTone={statusTone}
                size={compact ? 'sm' : 'md'}
              />
            </Card>
          );
        })}
      </div>
    </div>
  );
};
