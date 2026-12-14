import React from 'react';
import {
  AlertTriangle,
  Bluetooth,
  CheckCircle2,
  Cpu,
  FlaskConical,
  Loader2,
  Terminal,
  X,
} from 'lucide-react';
import {
  AdapterLogEntry,
  ConnectionState,
  EcuStatus,
  MonitoringMode,
  PidCode,
} from '../types/ramti';
import { BleObd2Manager } from '../services/obd2/bleAdapterManager';
import { Button, Card, cn, SectionHeader, StatTile, StatusPill } from '../ui';

interface BluetoothConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  connectionState: ConnectionState;
  ecuStatus: EcuStatus;
  mode: MonitoringMode | null;
  adapterName: string | null;
  protocolName: string | null;
  supportedPids: PidCode[];
  errorMessage: string | null;
  logs: AdapterLogEntry[];
  onConnectBle: () => void;
  onStartDemo: () => void;
  onDisconnect: () => void;
}

export const BluetoothConnectModal: React.FC<BluetoothConnectModalProps> = ({
  isOpen,
  onClose,
  connectionState,
  ecuStatus,
  mode,
  adapterName,
  protocolName,
  supportedPids,
  errorMessage,
  logs,
  onConnectBle,
  onStartDemo,
  onDisconnect,
}) => {
  if (!isOpen) return null;

  const bleSupported = BleObd2Manager.isWebBluetoothSupported();
  const isBusy =
    connectionState === 'CONNECTING' ||
    connectionState === 'INITIALIZING' ||
    connectionState === 'RECONNECTING';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <Card
        glass
        padded={false}
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto shadow-e2"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface/95 px-5 py-4 backdrop-blur-md">
          <SectionHeader
            title="Vehicle OBD2 Connectivity"
            subtitle="Dedicated OBD2 BLE adapter telemetry only — vehicle Head Unit audio remains independent."
            icon={Bluetooth}
            className="min-w-0 flex-1"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={X}
            onClick={onClose}
            aria-label="Close connectivity modal"
          />
        </div>

        <div className="space-y-4 p-5">
          {/* Separated Adapter vs ECU Status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <StatTile
              label="Adapter Bluetooth State"
              value={connectionState}
              hint={adapterName ? `Device: ${adapterName}` : 'No OBD2 adapter linked'}
              icon={isBusy ? Loader2 : Bluetooth}
              tone={
                connectionState === 'MONITORING'
                  ? 'ok'
                  : connectionState === 'ERROR'
                    ? 'danger'
                    : isBusy
                      ? 'accent'
                      : 'default'
              }
            />

            <StatTile
              label="ECU Communication State"
              value={ecuStatus}
              hint={
                protocolName
                  ? `${protocolName} · ${supportedPids.length} PIDs`
                  : 'Awaiting valid 0100 ECU response'
              }
              icon={ecuStatus === 'VALIDATED' ? CheckCircle2 : Cpu}
              tone={
                ecuStatus === 'VALIDATED'
                  ? 'ok'
                  : ecuStatus === 'ERROR' || ecuStatus === 'NO_RESPONSE'
                    ? 'danger'
                    : 'default'
              }
            />
          </div>

          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-md border border-danger/35 bg-danger-soft p-3 text-body text-danger">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            {connectionState === 'MONITORING' || mode === 'demo' ? (
              <Button variant="danger" fullWidth onClick={onDisconnect}>
                {mode === 'demo' ? 'Exit Demo Mode' : 'Disconnect Vehicle'}
              </Button>
            ) : (
              <>
                <Button
                  variant="primary"
                  icon={Bluetooth}
                  loading={isBusy}
                  disabled={!bleSupported}
                  onClick={onConnectBle}
                  className="flex-1"
                >
                  {isBusy ? 'Connecting...' : 'Scan BLE OBD2 Adapter'}
                </Button>
                <Button
                  variant="secondary"
                  icon={FlaskConical}
                  disabled={isBusy}
                  onClick={onStartDemo}
                  className="border-warn/40 text-warn"
                >
                  Launch Demo Mode
                </Button>
              </>
            )}
          </div>

          {/* Honest Compatibility & Platform Limitations */}
          <Card tone="inset" className="space-y-1.5 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-body font-semibold text-ink">
                Adapter &amp; Browser Compatibility
              </span>
              <StatusPill
                label={bleSupported ? 'Web BLE Ready' : 'BLE Unsupported'}
                tone={bleSupported ? 'ok' : 'warn'}
              />
            </div>
            <p className="text-body text-ink-2">
              <strong className="text-ink">Supported:</strong> Bluetooth Low Energy (BLE 4.0+) ELM327
              adapters (e.g., Veepeak OBDCheck BLE+, Vgate iCar Pro BLE, OBDLink CX) via Chrome/Edge
              on Android, Windows, macOS, or Linux.
            </p>
            <p className="text-body text-warn">
              <strong>Limitations:</strong> Older Bluetooth Classic SPP-only dongles (RFCOMM) and iOS
              Safari WebKit cannot be accessed via Web Bluetooth API. Use Demo Mode on unsupported
              browsers.
            </p>
          </Card>

          {/* Live Initialization Sequence Log */}
          <div>
            <div className="mb-2 flex items-center gap-2 text-micro text-ink-3">
              <Terminal className="h-3.5 w-3.5 text-accent" />
              <span>Protocol Initialization Log</span>
            </div>
            <Card
              tone="inset"
              className="tabular h-32 space-y-1 overflow-y-auto p-3 text-micro normal-case tracking-normal sm:h-36"
            >
              {logs.length === 0 ? (
                <div className="text-ink-3">Ready for adapter connection sequence.</div>
              ) : (
                logs.slice(-25).map((entry) => (
                  <div
                    key={entry.id}
                    className={cn(
                      entry.level === 'error'
                        ? 'text-danger'
                        : entry.level === 'warn'
                          ? 'text-warn'
                          : entry.level === 'success'
                            ? 'text-ok'
                            : 'text-ink-2',
                    )}
                  >
                    <span className="mr-2 text-ink-3">
                      [{new Date(entry.ts).toLocaleTimeString()}]
                    </span>
                    {entry.message}
                  </div>
                ))
              )}
            </Card>
          </div>
        </div>
      </Card>
    </div>
  );
};
