import React, { useState } from 'react';
import { Gauge as GaugeIcon, Search } from 'lucide-react';
import { MeasurementUnits, PidCode, SensorReading } from '../types/ramti';
import { ALL_PIDS, formatReadingDisplay, PID_CATALOG } from '../services/obd2/pidCatalog';
import { Card, cn, SearchInput, SectionHeader, SegmentedControl, StatusPill, type StatusTone } from '../ui';

interface LiveDataGridProps {
  readings: Record<PidCode, SensorReading>;
  supportedPids: PidCode[];
  units: MeasurementUnits;
  compact?: boolean;
}

const FILTER_OPTIONS = [
  { value: 'all' as const, label: 'All' },
  { value: 'primary' as const, label: 'Primary' },
  { value: 'supported' as const, label: 'Supported' },
];

export const LiveDataGrid: React.FC<LiveDataGridProps> = ({
  readings,
  supportedPids,
  units,
  compact = false,
}) => {
  const [filter, setFilter] = useState<'all' | 'supported' | 'primary'>('all');
  const [queryText, setQueryText] = useState('');

  const filtered = ALL_PIDS.filter((pid) => {
    const def = PID_CATALOG[pid];
    if (filter === 'supported' && !supportedPids.includes(pid)) return false;
    if (filter === 'primary' && def.category !== 'primary') return false;
    if (queryText.trim()) {
      const q = queryText.trim().toLowerCase();
      return (
        def.name.toLowerCase().includes(q) ||
        def.shortName.toLowerCase().includes(q) ||
        pid.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      <Card padded={!compact} className={compact ? 'p-3' : undefined}>
        <SectionHeader
          title="OBD2 Live Parameter Matrix"
          subtitle={compact ? undefined : 'Unsupported or stale parameters are never substituted with zero.'}
          icon={GaugeIcon}
          meta={`${filtered.length} / ${ALL_PIDS.length} PIDs`}
          dense={compact}
          actions={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <SearchInput
                icon={Search}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Filter PID or sensor..."
                aria-label="Filter PID or sensor"
                className="sm:w-44"
              />
              <SegmentedControl
                ariaLabel="Live parameter filter"
                options={FILTER_OPTIONS}
                value={filter}
                onChange={setFilter}
              />
            </div>
          }
        />
      </Card>

      {filtered.length === 0 ? (
        <Card tone="inset" className="py-10 text-center text-body text-ink-3">
          No OBD2 parameters match the current filter.
        </Card>
      ) : (
        <div
          className={cn(
            'grid',
            compact
              ? 'grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4'
              : 'grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3',
          )}
        >
          {filtered.map((pid) => {
            const def = PID_CATALOG[pid];
            const reading = readings[pid];
            const formatted = formatReadingDisplay(reading, units);
            const isValid = reading.status === 'VALID';
            const isSupported = supportedPids.includes(pid);

            const pillTone: StatusTone = isValid
              ? formatted.isAlert
                ? 'danger'
                : 'ok'
              : reading.status === 'STALE_DATA'
                ? 'warn'
                : 'neutral';

            return (
              <Card
                key={pid}
                padded={!compact}
                className={cn(
                  compact && 'p-2.5',
                  formatted.isAlert && 'border-danger/50 bg-danger-soft',
                )}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="truncate font-display text-body font-semibold text-ink">
                      {compact ? def.shortName : def.name}
                    </div>
                    <div className="tabular mt-0.5 truncate text-micro tracking-normal text-ink-3">
                      {compact
                        ? `PID ${pid}`
                        : `PID ${pid} · ${isSupported ? 'ECU Supported' : 'Unverified / Unsupported'}`}
                    </div>
                  </div>
                  <StatusPill
                    label={
                      isValid
                        ? 'VALID'
                        : compact
                          ? reading.status === 'STALE_DATA'
                            ? 'STALE'
                            : 'N/A'
                          : reading.status.replace(/_/g, ' ')
                    }
                    tone={pillTone}
                    mono
                    className="shrink-0"
                  />
                </div>

                <div
                  className={cn(
                    'flex items-baseline justify-between gap-2 border-t border-line',
                    compact ? 'mt-2 pt-2' : 'mt-3 pt-2.5',
                  )}
                >
                  <div
                    className={cn(
                      'tabular flex min-w-0 items-baseline gap-1 font-bold leading-none text-ink',
                      compact ? 'text-[1.05rem] sm:text-[1.15rem]' : 'text-[1.25rem]',
                    )}
                  >
                    <span className="truncate">{formatted.valueText}</span>
                    {formatted.unitText && (
                      <span className="shrink-0 text-micro font-normal uppercase text-ink-3">
                        {formatted.unitText}
                      </span>
                    )}
                  </div>
                  {!compact && (
                    <div className="tabular truncate text-micro tracking-normal text-ink-3">
                      {reading.rawHex ? `HEX ${reading.rawHex}` : 'No frame'}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
