import React, { useState } from 'react';
import { Gauge, Search } from 'lucide-react';
import { MeasurementUnits, PidCode, SensorReading } from '../types/ramti';
import { ALL_PIDS, formatReadingDisplay, PID_CATALOG } from '../services/obd2/pidCatalog';

interface LiveDataGridProps {
  readings: Record<PidCode, SensorReading>;
  supportedPids: PidCode[];
  units: MeasurementUnits;
}

export const LiveDataGrid: React.FC<LiveDataGridProps> = ({
  readings,
  supportedPids,
  units,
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
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Gauge className="h-5 w-5 text-blue-500" />
            <span>OBD2 Live Parameter Matrix</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Unsupported or stale parameters are never substituted with zero.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Filter PID or sensor..."
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#080C14] p-0.5 text-xs">
            {(['all', 'primary', 'supported'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 rounded-md font-medium capitalize transition-colors cursor-pointer ${
                  filter === tab
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {filtered.map((pid) => {
          const def = PID_CATALOG[pid];
          const reading = readings[pid];
          const formatted = formatReadingDisplay(reading, units);
          const isValid = reading.status === 'VALID';
          const isSupported = supportedPids.includes(pid);

          return (
            <div
              key={pid}
              className={`rounded-xl border p-4 transition-colors ${
                formatted.isAlert
                  ? 'border-red-500/60 bg-red-950/15'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {def.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                    PID {pid} · {isSupported ? 'ECU Supported' : 'Unverified / Unsupported'}
                  </div>
                </div>
                <span
                  className={`text-[11px] font-mono-tabular font-semibold ${
                    isValid
                      ? formatted.isAlert
                        ? 'text-red-500'
                        : 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {isValid ? 'VALID' : reading.status.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <div className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                  {formatted.valueText}
                  {formatted.unitText && (
                    <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                      {formatted.unitText}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400">
                  {reading.rawHex ? `HEX: ${reading.rawHex}` : 'No frame'}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
