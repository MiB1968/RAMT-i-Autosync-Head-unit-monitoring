import React, { useState } from 'react';
import {
  Clock,
  Download,
  FileJson,
  History,
  Mail,
  Play,
  Square,
  Trash2,
  Eye,
  AlertCircle,
} from 'lucide-react';
import {
  MeasurementUnits,
  MonitoringSession,
  TelemetrySample,
} from '../types/ramti';
import { convertMetricValue, formatDuration, getDisplayUnit, PID_CATALOG } from '../services/obd2/pidCatalog';

interface SessionHistoryViewProps {
  sessions: MonitoringSession[];
  activeSession: MonitoringSession | null;
  canRecord: boolean;
  recordingMode: 'real' | 'demo' | null;
  units: MeasurementUnits;
  storageError: string | null;
  onStartRecording: () => Promise<void>;
  onStopRecording: () => Promise<void>;
  onLoadTelemetry: (sessionId: string) => Promise<TelemetrySample[]>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onEmailSession?: (session: MonitoringSession) => void;
}

export const SessionHistoryView: React.FC<SessionHistoryViewProps> = ({
  sessions,
  activeSession,
  canRecord,
  recordingMode,
  units,
  storageError,
  onStartRecording,
  onStopRecording,
  onLoadTelemetry,
  onDeleteSession,
  onEmailSession,
}) => {
  const [filter, setFilter] = useState<'all' | 'real' | 'demo'>('all');
  const [selectedSession, setSelectedSession] = useState<MonitoringSession | null>(null);
  const [loadedSamples, setLoadedSamples] = useState<TelemetrySample[]>([]);
  const [loadingSamples, setLoadingSamples] = useState(false);

  const visibleSessions = sessions.filter((s) =>
    filter === 'all' ? true : s.mode === filter,
  );

  const handleInspect = async (session: MonitoringSession) => {
    setSelectedSession(session);
    setLoadingSamples(true);
    try {
      const samples = await onLoadTelemetry(session.id);
      setLoadedSamples(samples);
    } finally {
      setLoadingSamples(false);
    }
  };

  const exportSession = async (session: MonitoringSession, format: 'csv' | 'json') => {
    const samples =
      selectedSession?.id === session.id && loadedSamples.length > 0
        ? loadedSamples
        : await onLoadTelemetry(session.id);

    const provenance = session.mode === 'demo' ? 'DEMO_SIMULATION' : 'REAL_ECU';
    let blob: Blob;
    let filename: string;

    if (format === 'json') {
      blob = new Blob(
        [
          JSON.stringify(
            {
              brand: 'RAMTi AUTOSYNC',
              provenance,
              session,
              samples,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      );
      filename = `ramti_${session.mode}_${session.id}.json`;
    } else {
      const pids = ['010C', '010D', '0105', '0111', '0104', '0142'] as const;
      const header = ['timestamp_iso', 'provenance', ...pids.map((p) => PID_CATALOG[p].shortName)].join(',');
      const rows = samples.map((s) =>
        [
          new Date(s.ts).toISOString(),
          provenance,
          ...pids.map((p) => {
            const v = s.values[p];
            return typeof v === 'number' ? convertMetricValue(p, v, units).toFixed(2) : '';
          }),
        ].join(','),
      );
      blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
      filename = `ramti_${session.mode}_${session.id}.csv`;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Recording Controls Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="h-5 w-5 text-cyan-500" />
            <span>Monitoring Session History</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real ECU sessions and Demo simulations are stored in separate provenances and never combined.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {activeSession ? (
            <button
              type="button"
              onClick={() => void onStopRecording()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors cursor-pointer"
            >
              <Square className="h-4 w-4" />
              <span>Stop &amp; Save Session</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!canRecord}
              onClick={() => void onStartRecording()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Play className="h-4 w-4" />
              <span>
                {canRecord
                  ? `Record ${recordingMode === 'demo' ? 'Demo' : 'Live ECU'} Session`
                  : 'Connect Vehicle to Record'}
              </span>
            </button>
          )}
        </div>
      </div>

      {storageError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-xs text-red-200">
          <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
          <span>{storageError}</span>
        </div>
      )}

      {/* Filter & Sessions Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              Saved Sessions ({visibleSessions.length})
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#080C14] p-0.5 text-xs">
              {(['all', 'real', 'demo'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 rounded-md font-medium capitalize cursor-pointer ${
                    filter === tab
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'real' ? 'Real ECU' : 'Demo'}
                </button>
              ))}
            </div>
          </div>

          {visibleSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
              No saved monitoring sessions match this filter yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleSessions.map((sess) => (
                <div
                  key={sess.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    selectedSession?.id === sess.id
                      ? 'border-blue-500 bg-blue-600/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <span>{sess.vehicleLabel}</span>
                        <span
                          className={`text-[10px] font-mono-tabular px-2 py-0.5 rounded font-semibold ${
                            sess.mode === 'demo'
                              ? 'bg-amber-500/20 text-amber-500 dark:text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                          }`}
                        >
                          {sess.mode === 'demo' ? 'DEMO SIMULATION' : 'REAL ECU'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDuration(sess.durationSec)}
                        </span>
                        <span>{sess.sampleCount} samples</span>
                        {sess.startedAtMs && (
                          <span>{new Date(sess.startedAtMs).toLocaleString()}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleInspect(sess)}
                        className="p-2 rounded-lg text-slate-500 hover:text-blue-500 hover:bg-blue-500/10 transition-colors cursor-pointer"
                        title="Review session graph"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      {onEmailSession && (
                        <button
                          type="button"
                          onClick={() => onEmailSession(sess)}
                          className="p-2 rounded-lg text-slate-500 hover:text-blue-400 hover:bg-blue-500/10 transition-colors cursor-pointer"
                          title="Send report via Gmail"
                        >
                          <Mail className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void exportSession(sess, 'csv')}
                        className="p-2 rounded-lg text-slate-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors cursor-pointer"
                        title="Export CSV"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void exportSession(sess, 'json')}
                        className="p-2 rounded-lg text-slate-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors cursor-pointer"
                        title="Export JSON"
                      >
                        <FileJson className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSession(sess.id)}
                        className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                        title="Delete session"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Historical Review Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Session Replay &amp; Summary
          </h3>

          {!selectedSession ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Select the eye icon on any recorded session to review its summary metrics and historical RPM/Speed curve.
            </div>
          ) : loadingSamples ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Loading session telemetry chunks...
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {selectedSession.vehicleLabel} ·{' '}
                <strong>
                  {selectedSession.mode === 'demo' ? 'Demo Simulation' : 'Validated Real ECU'}
                </strong>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono-tabular">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-3">
                  <div className="text-slate-400">Peak RPM</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedSession.maxRpm !== undefined ? `${Math.round(selectedSession.maxRpm)} rpm` : '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-3">
                  <div className="text-slate-400">Peak Speed</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedSession.maxSpeedKmh !== undefined
                      ? `${convertMetricValue('010D', selectedSession.maxSpeedKmh, units).toFixed(0)} ${getDisplayUnit('010D', units)}`
                      : '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-3">
                  <div className="text-slate-400">Peak Coolant</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedSession.maxCoolantC !== undefined
                      ? `${convertMetricValue('0105', selectedSession.maxCoolantC, units).toFixed(0)} ${getDisplayUnit('0105', units)}`
                      : '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-3">
                  <div className="text-slate-400">Avg Voltage</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedSession.avgVoltage !== undefined ? `${selectedSession.avgVoltage.toFixed(2)} V` : '—'}
                  </div>
                </div>
              </div>

              {/* Historical RPM Sparkline */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070A0F] p-3">
                <div className="text-[11px] font-mono-tabular text-slate-400 mb-2">
                  Historical RPM &amp; Speed Profile ({loadedSamples.length} points)
                </div>
                {loadedSamples.length < 2 ? (
                  <div className="h-28 flex items-center justify-center text-xs text-slate-500">
                    Not enough samples recorded in this session for chart rendering.
                  </div>
                ) : (
                  <svg viewBox="0 0 360 110" className="w-full h-32">
                    {(() => {
                      const rpmPts = loadedSamples
                        .map((s, i) => {
                          const v = s.values['010C'];
                          if (typeof v !== 'number') return null;
                          const x = (i / (loadedSamples.length - 1)) * 340 + 10;
                          const y = 100 - Math.min(1, v / 7000) * 85;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .filter(Boolean)
                        .join(' ');
                      const spdPts = loadedSamples
                        .map((s, i) => {
                          const v = s.values['010D'];
                          if (typeof v !== 'number') return null;
                          const x = (i / (loadedSamples.length - 1)) * 340 + 10;
                          const y = 100 - Math.min(1, v / 180) * 85;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <>
                          {rpmPts && (
                            <polyline
                              fill="none"
                              stroke="#38BDF8"
                              strokeWidth="2"
                              points={rpmPts}
                            />
                          )}
                          {spdPts && (
                            <polyline
                              fill="none"
                              stroke="#2563EB"
                              strokeWidth="2"
                              points={spdPts}
                            />
                          )}
                        </>
                      );
                    })()}
                  </svg>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
