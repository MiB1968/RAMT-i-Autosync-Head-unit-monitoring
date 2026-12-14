import React, { useState } from 'react';
import {
  AlertCircle,
  Clock,
  Download,
  Eye,
  FileJson,
  History,
  Mail,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import {
  MeasurementUnits,
  MonitoringSession,
  TelemetrySample,
} from '../types/ramti';
import {
  convertMetricValue,
  formatDuration,
  getDisplayUnit,
  PID_CATALOG,
} from '../services/obd2/pidCatalog';
import {
  Button,
  Card,
  CardList,
  cn,
  SectionHeader,
  SegmentedControl,
  StatTile,
  StatusPill,
} from '../ui';

interface SessionHistoryViewProps {
  sessions: MonitoringSession[];
  activeSession: MonitoringSession | null;
  canRecord: boolean;
  recordingMode: 'real' | 'demo' | null;
  units: MeasurementUnits;
  storageError: string | null;
  compact?: boolean;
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
  compact = false,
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
      const header = [
        'timestamp_iso',
        'provenance',
        ...pids.map((p) => PID_CATALOG[p].shortName),
      ].join(',');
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
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* Recording Controls Banner */}
      <Card
        padded={!compact}
        className={cn(
          'flex flex-col justify-between gap-3 sm:flex-row sm:items-center',
          compact && 'p-3',
        )}
      >
        <SectionHeader
          title="Monitoring Session History"
          subtitle={
            compact
              ? 'Real ECU and Demo sessions are stored in isolated provenances.'
              : 'Real ECU sessions and Demo simulations are stored in separate provenances and never combined.'
          }
          icon={History}
          dense={compact}
          className="min-w-0 flex-1"
        />

        <div className="shrink-0">
          {activeSession ? (
            <Button
              variant="danger"
              size={compact ? 'sm' : 'md'}
              icon={Square}
              onClick={() => void onStopRecording()}
            >
              Stop &amp; Save Session
            </Button>
          ) : (
            <Button
              variant="primary"
              size={compact ? 'sm' : 'md'}
              icon={Play}
              disabled={!canRecord}
              onClick={() => void onStartRecording()}
            >
              {canRecord
                ? `Record ${recordingMode === 'demo' ? 'Demo' : 'Live ECU'} Session`
                : 'Connect Vehicle to Record'}
            </Button>
          )}
        </div>
      </Card>

      {storageError && (
        <div className="flex items-start gap-2.5 rounded-md border border-danger/35 bg-danger-soft p-3.5 text-body text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{storageError}</span>
        </div>
      )}

      {/* Filter + Sessions List & Replay Split */}
      <div
        className={cn(
          'grid grid-cols-1 items-stretch lg:grid-cols-12',
          compact ? 'gap-3' : 'gap-4',
        )}
      >
        <Card
          padded={!compact}
          className={cn('flex flex-col lg:col-span-7', compact ? 'gap-3 p-3.5' : 'gap-4')}
        >
          <SectionHeader
            title={`Saved Sessions (${visibleSessions.length})`}
            dense
            actions={
              <SegmentedControl
                ariaLabel="Session provenance filter"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'real', label: 'Real ECU' },
                  { value: 'demo', label: 'Demo' },
                ]}
              />
            }
          />

          {visibleSessions.length === 0 ? (
            <Card tone="inset" className="border-dashed p-8 text-center text-body text-ink-3">
              No saved monitoring sessions match this filter yet.
            </Card>
          ) : (
            <CardList className="max-h-[500px] overflow-y-auto [@media(max-height:520px)]:max-h-[280px]">
              {visibleSessions.map((sess) => {
                const isSelected = selectedSession?.id === sess.id;
                return (
                  <div
                    key={sess.id}
                    className={cn(
                      'flex flex-col justify-between gap-3 px-3.5 py-3 transition-colors sm:flex-row sm:items-center',
                      isSelected ? 'bg-accent-soft/60' : 'bg-inset hover:bg-raised/60',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-body font-semibold text-ink">
                          {sess.vehicleLabel}
                        </span>
                        <StatusPill
                          label={sess.mode === 'demo' ? 'DEMO SIMULATION' : 'REAL ECU'}
                          tone={sess.mode === 'demo' ? 'warn' : 'ok'}
                          mono
                        />
                      </div>
                      <div className="tabular mt-1 flex flex-wrap items-center gap-3 text-micro normal-case tracking-normal text-ink-3">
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

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Eye}
                        onClick={() => void handleInspect(sess)}
                        title="Review session graph"
                        aria-label={`Inspect ${sess.vehicleLabel}`}
                        className={cn(isSelected && 'text-accent')}
                      />
                      {onEmailSession && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Mail}
                          onClick={() => onEmailSession(sess)}
                          title="Send report via Gmail"
                          aria-label={`Email report for ${sess.vehicleLabel}`}
                        />
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Download}
                        onClick={() => void exportSession(sess, 'csv')}
                        title="Export CSV"
                        aria-label={`Export CSV for ${sess.vehicleLabel}`}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={FileJson}
                        onClick={() => void exportSession(sess, 'json')}
                        title="Export JSON"
                        aria-label={`Export JSON for ${sess.vehicleLabel}`}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Trash2}
                        onClick={() => void onDeleteSession(sess.id)}
                        title="Delete session"
                        aria-label={`Delete session for ${sess.vehicleLabel}`}
                        className="text-ink-3 hover:text-danger"
                      />
                    </div>
                  </div>
                );
              })}
            </CardList>
          )}
        </Card>

        {/* Historical Review Panel */}
        <Card
          padded={!compact}
          className={cn('flex flex-col lg:col-span-5', compact ? 'gap-3 p-3.5' : 'gap-4')}
        >
          <SectionHeader title="Session Replay & Summary" dense />

          {!selectedSession ? (
            <div className="flex flex-1 items-center justify-center py-10 text-center text-body text-ink-3">
              Select the eye icon on any recorded session to review its summary metrics and
              historical RPM/Speed curve.
            </div>
          ) : loadingSamples ? (
            <div className="flex flex-1 items-center justify-center py-10 text-center text-body text-ink-2">
              Loading session telemetry chunks...
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-body font-medium text-ink">
                  {selectedSession.vehicleLabel}
                </span>
                <StatusPill
                  label={selectedSession.mode === 'demo' ? 'Demo Simulation' : 'Validated Real ECU'}
                  tone={selectedSession.mode === 'demo' ? 'warn' : 'ok'}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <StatTile
                  label="Peak RPM"
                  size="sm"
                  value={
                    selectedSession.maxRpm !== undefined
                      ? `${Math.round(selectedSession.maxRpm)}`
                      : '—'
                  }
                  unit={selectedSession.maxRpm !== undefined ? 'rpm' : undefined}
                />
                <StatTile
                  label="Peak Speed"
                  size="sm"
                  value={
                    selectedSession.maxSpeedKmh !== undefined
                      ? convertMetricValue('010D', selectedSession.maxSpeedKmh, units).toFixed(0)
                      : '—'
                  }
                  unit={
                    selectedSession.maxSpeedKmh !== undefined
                      ? getDisplayUnit('010D', units)
                      : undefined
                  }
                />
                <StatTile
                  label="Peak Coolant"
                  size="sm"
                  value={
                    selectedSession.maxCoolantC !== undefined
                      ? convertMetricValue('0105', selectedSession.maxCoolantC, units).toFixed(0)
                      : '—'
                  }
                  unit={
                    selectedSession.maxCoolantC !== undefined
                      ? getDisplayUnit('0105', units)
                      : undefined
                  }
                />
                <StatTile
                  label="Avg Voltage"
                  size="sm"
                  value={
                    selectedSession.avgVoltage !== undefined
                      ? selectedSession.avgVoltage.toFixed(2)
                      : '—'
                  }
                  unit={selectedSession.avgVoltage !== undefined ? 'V' : undefined}
                />
              </div>

              {/* Historical RPM & Speed Sparkline */}
              <Card tone="inset" className="p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-micro normal-case tracking-normal text-ink-3">
                  <span className="tabular">
                    Historical RPM &amp; Speed Profile ({loadedSamples.length} points)
                  </span>
                  <span className="inline-flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 text-ink-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: 'var(--color-series-1)' }}
                      />
                      RPM
                    </span>
                    <span className="inline-flex items-center gap-1 text-ink-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: 'var(--color-series-2)' }}
                      />
                      Speed
                    </span>
                  </span>
                </div>
                {loadedSamples.length < 2 ? (
                  <div className="flex h-28 items-center justify-center text-body text-ink-3">
                    Not enough samples recorded in this session for chart rendering.
                  </div>
                ) : (
                  <svg
                    viewBox="0 0 360 110"
                    className="h-32 w-full [@media(max-height:520px)]:h-24"
                  >
                    {[20, 55, 90].map((y) => (
                      <line
                        key={y}
                        x1={10}
                        y1={y}
                        x2={350}
                        y2={y}
                        className="stroke-line"
                        strokeDasharray="3 4"
                      />
                    ))}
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
                              stroke="var(--color-series-1)"
                              strokeWidth="2.2"
                              strokeLinejoin="round"
                              strokeLinecap="round"
                              points={rpmPts}
                            />
                          )}
                          {spdPts && (
                            <polyline
                              fill="none"
                              stroke="var(--color-series-2)"
                              strokeWidth="2.2"
                              strokeLinejoin="round"
                              strokeLinecap="round"
                              points={spdPts}
                            />
                          )}
                        </>
                      );
                    })()}
                  </svg>
                )}
              </Card>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
