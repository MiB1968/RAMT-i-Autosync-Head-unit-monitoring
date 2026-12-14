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
  const isBusy = connectionState === 'CONNECTING' || connectionState === 'INITIALIZING' || connectionState === 'RECONNECTING';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-[#0F1520] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Bluetooth className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-lg font-semibold">Vehicle OBD2 Connectivity</h2>
              <p className="text-xs text-slate-400">
                Dedicated OBD2 BLE adapter telemetry only — vehicle Head Unit audio remains independent.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close connectivity modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Separated Adapter vs ECU Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-800 bg-[#080C14] p-4">
              <div className="text-[11px] font-medium text-slate-400">Adapter Bluetooth State</div>
              <div className="mt-1 font-mono-tabular text-base font-bold text-white flex items-center gap-2">
                {isBusy && <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />}
                <span>{connectionState}</span>
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {adapterName ? `Device: ${adapterName}` : 'No OBD2 adapter linked'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#080C14] p-4">
              <div className="text-[11px] font-medium text-slate-400">ECU Communication State</div>
              <div className="mt-1 font-mono-tabular text-base font-bold text-white flex items-center gap-2">
                {ecuStatus === 'VALIDATED' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Cpu className="h-4 w-4 text-slate-400" />
                )}
                <span>{ecuStatus}</span>
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {protocolName
                  ? `${protocolName} · ${supportedPids.length} PIDs`
                  : 'Awaiting valid 0100 ECU response'}
              </div>
            </div>
          </div>

          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-950/40 p-3.5 text-xs text-red-200">
              <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3">
            {connectionState === 'MONITORING' || mode === 'demo' ? (
              <button
                type="button"
                onClick={onDisconnect}
                className="flex-1 min-h-[46px] rounded-xl bg-red-600/90 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors cursor-pointer"
              >
                {mode === 'demo' ? 'Exit Demo Mode' : 'Disconnect Vehicle'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onConnectBle}
                  disabled={isBusy || !bleSupported}
                  className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Bluetooth className="h-4 w-4" />
                  <span>{isBusy ? 'Connecting...' : 'Scan BLE OBD2 Adapter'}</span>
                </button>
                <button
                  type="button"
                  onClick={onStartDemo}
                  disabled={isBusy}
                  className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/50 bg-amber-950/30 px-5 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-900/40 transition-colors cursor-pointer"
                >
                  <FlaskConical className="h-4 w-4 text-amber-400" />
                  <span>Launch Demo Mode</span>
                </button>
              </>
            )}
          </div>

          {/* Honest Compatibility & Platform Limitations */}
          <div className="rounded-xl border border-slate-800 bg-[#080C14] p-4 text-xs text-slate-300 space-y-1.5">
            <div className="font-semibold text-slate-100">Adapter &amp; Browser Compatibility</div>
            <p>
              <strong>Supported:</strong> Bluetooth Low Energy (BLE 4.0+) ELM327 adapters (e.g., Veepeak OBDCheck BLE+, Vgate iCar Pro BLE, OBDLink CX) via Chrome/Edge on Android, Windows, macOS, or Linux.
            </p>
            <p className="text-amber-300/90">
              <strong>Limitations:</strong> Older Bluetooth Classic SPP-only dongles (RFCOMM) and iOS Safari WebKit cannot be accessed via Web Bluetooth API. Use Demo Mode on unsupported browsers.
            </p>
          </div>

          {/* Live Initialization Sequence Log */}
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 mb-2">
              <Terminal className="h-3.5 w-3.5 text-cyan-400" />
              <span>Protocol Initialization Log</span>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#06090F] p-3 h-36 overflow-y-auto font-mono-tabular text-[11px] space-y-1">
              {logs.length === 0 ? (
                <div className="text-slate-500">Ready for adapter connection sequence.</div>
              ) : (
                logs.slice(-25).map((entry) => (
                  <div
                    key={entry.id}
                    className={
                      entry.level === 'error'
                        ? 'text-red-400'
                        : entry.level === 'warn'
                          ? 'text-amber-300'
                          : entry.level === 'success'
                            ? 'text-emerald-400'
                            : 'text-slate-300'
                    }
                  >
                    <span className="text-slate-500 mr-2">
                      [{new Date(entry.ts).toLocaleTimeString()}]
                    </span>
                    {entry.message}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
