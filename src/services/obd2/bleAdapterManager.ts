import {
  AdapterLogEntry,
  ConnectionState,
  EcuStatus,
  PidCode,
  SensorReading,
} from '../../types/ramti';
import { cleanElmResponse, parseAndDecodePid, parseSupportedBitmapResponse } from './elm327Protocol';
import { createInitialReadings, PID_CATALOG } from './pidCatalog';

// Standard BLE ELM327 / UART GATT Service UUIDs (exclusively OBD2 data, never A2DP/HFP audio)
const KNOWN_OBD_BLE_PROFILES: Array<{
  service: string;
  rx?: string;
  tx?: string;
}> = [
  // Veepeak / Vgate / Common ELM327 BLE GATT
  {
    service: '0000fff0-0000-1000-8000-00805f9b34fb',
    rx: '0000fff1-0000-1000-8000-00805f9b34fb',
    tx: '0000fff2-0000-1000-8000-00805f9b34fb',
  },
  // HM-10 / FFE0 transparent UART
  {
    service: '0000ffe0-0000-1000-8000-00805f9b34fb',
    rx: '0000ffe1-0000-1000-8000-00805f9b34fb',
    tx: '0000ffe1-0000-1000-8000-00805f9b34fb',
  },
  // Nordic UART Service (NUS)
  {
    service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    rx: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
    tx: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  },
  // Microchip ISSC BLE
  {
    service: '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    rx: '49535343-1e4d-4bd9-ba61-23c647249616',
    tx: '49535343-8841-43f4-a8d4-ecbe34729bb3',
  },
  // Vgate iCar Pro / OBDLink CX (18F0 / E7810A71)
  {
    service: '000018f0-0000-1000-8000-00805f9b34fb',
    rx: '00002af0-0000-1000-8000-00805f9b34fb',
    tx: '00002af1-0000-1000-8000-00805f9b34fb',
  },
  {
    service: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    rx: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
    tx: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  },
];

export interface BleAdapterEvents {
  onConnectionStateChange: (state: ConnectionState) => void;
  onEcuStatusChange: (status: EcuStatus) => void;
  onAdapterInfo: (info: { name: string | null; protocol: string | null }) => void;
  onSupportedPids: (pids: PidCode[]) => void;
  onReadingUpdate: (reading: SensorReading) => void;
  onErrorMessage: (msg: string | null) => void;
  onLog: (entry: AdapterLogEntry) => void;
  onMonitoringReady: (isReconnect: boolean) => void;
}

export class BleObd2Manager {
  private device: BluetoothDevice | null = null;
  private txChar: BluetoothRemoteGATTCharacteristic | null = null;
  private rxChar: BluetoothRemoteGATTCharacteristic | null = null;
  private events: BleAdapterEvents;
  private rxBuffer = '';
  private pendingResolve: ((resp: string) => void) | null = null;
  private pendingReject: ((err: Error) => void) | null = null;
  private pendingTimer: number | null = null;
  private pollTimer: number | null = null;
  private isPolling = false;
  private isPaused = false;
  private supportedPids: PidCode[] = [];
  private manualDisconnect = false;
  private reconnectAttempts = 0;
  private pollingIntervalMs = 500;
  private commandQueue: Promise<unknown> = Promise.resolve();

  constructor(events: BleAdapterEvents) {
    this.events = events;
  }

  public static isWebBluetoothSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.bluetooth !== 'undefined';
  }

  public setPollingInterval(ms: number): void {
    this.pollingIntervalMs = Math.max(150, Math.min(10000, ms));
  }

  private log(level: AdapterLogEntry['level'], message: string): void {
    this.events.onLog({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ts: Date.now(),
      level,
      message,
    });
  }

  public async connect(): Promise<boolean> {
    if (!BleObd2Manager.isWebBluetoothSupported()) {
      this.events.onConnectionStateChange('UNSUPPORTED');
      this.events.onEcuStatusChange('IDLE');
      this.events.onErrorMessage(
        'Web Bluetooth is not supported in this browser. Use Chrome or Edge on Android/Desktop with a BLE OBD2 adapter, or try Demo Mode.',
      );
      return false;
    }

    this.manualDisconnect = false;
    this.reconnectAttempts = 0;
    this.events.onErrorMessage(null);
    this.events.onConnectionStateChange('CONNECTING');
    this.events.onEcuStatusChange('IDLE');
    this.log('info', 'Requesting compatible BLE OBD2 adapter...');

    try {
      const optionalServices = KNOWN_OBD_BLE_PROFILES.map((p) => p.service);
      const device = await navigator.bluetooth!.requestDevice({
        acceptAllDevices: true,
        optionalServices,
      });

      this.device = device;
      device.addEventListener('gattserverdisconnected', this.handleGattDisconnected);
      this.events.onAdapterInfo({ name: device.name || 'BLE OBD2 Adapter', protocol: null });
      this.log('info', `Selected adapter: ${device.name || device.id}`);

      return await this.establishAndInitialize(false);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Adapter selection cancelled.';
      if (msg.toLowerCase().includes('cancel')) {
        this.events.onConnectionStateChange('DISCONNECTED');
        this.log('warn', 'Adapter discovery cancelled by user.');
      } else {
        this.events.onConnectionStateChange('ERROR');
        this.events.onErrorMessage(msg);
        this.log('error', msg);
      }
      return false;
    }
  }

  private async establishAndInitialize(isReconnect: boolean): Promise<boolean> {
    if (!this.device?.gatt) {
      this.events.onConnectionStateChange('ERROR');
      this.events.onErrorMessage('Selected Bluetooth device does not expose a GATT server.');
      return false;
    }

    try {
      this.events.onConnectionStateChange(isReconnect ? 'RECONNECTING' : 'CONNECTING');
      const server = await this.device.gatt.connect();

      // Step 4: Adapter GATT connection established (NOT ECU ready yet!)
      this.events.onConnectionStateChange('CONNECTED');
      this.log('success', 'BLE adapter GATT link connected. Searching for OBD2 UART characteristics...');

      const bound = await this.bindGattCharacteristics(server);
      if (!bound) {
        this.events.onConnectionStateChange('ERROR');
        this.events.onEcuStatusChange('ERROR');
        this.events.onErrorMessage(
          'Connected to Bluetooth device, but no compatible BLE ELM327 GATT service (FFF0/FFE0/NUS/18F0) was found.',
        );
        this.log('error', 'No compatible BLE OBD2 GATT characteristics found.');
        return false;
      }

      // Step 5: ELM327 Initialization
      this.events.onConnectionStateChange('INITIALIZING');
      this.events.onEcuStatusChange('INITIALIZING');
      this.log('info', 'Initializing ELM327 protocol (ATZ, ATE0, ATL0, ATS0, ATH0, ATSP0)...');

      const resetResp = await this.sendCommand('ATZ', 3000);
      this.log('info', `ATZ → ${cleanElmResponse(resetResp) || 'OK'}`);
      await this.sendCommand('ATE0', 1500);
      await this.sendCommand('ATL0', 1500);
      await this.sendCommand('ATS0', 1500);
      await this.sendCommand('ATH0', 1500);
      await this.sendCommand('ATSP0', 2000);

      // Step 6 & 7: Request supported PIDs & validate ECU communication
      this.log('info', 'Querying vehicle ECU for supported PIDs (0100)...');
      const pid0100Raw = await this.sendCommand('0100', 5500);
      const parsed0100 = parseSupportedBitmapResponse(pid0100Raw, '0100');

      if (!parsed0100.ok) {
        this.events.onEcuStatusChange('NO_RESPONSE');
        this.events.onConnectionStateChange('ERROR');
        this.events.onErrorMessage(
          'OBD2 adapter is connected, but vehicle ECU did not respond to 0100. Ensure ignition is ON and adapter is seated in the OBD2 port.',
        );
        this.log('error', `ECU validation failed (0100 response: "${cleanElmResponse(pid0100Raw) || 'timeout'}").`);
        return false;
      }

      let discovered: PidCode[] = [...parsed0100.pids];

      if (parsed0100.hasNextBlock) {
        const pid0120Raw = await this.sendCommand('0120', 4000).catch(() => '');
        const parsed0120 = parseSupportedBitmapResponse(pid0120Raw, '0120');
        if (parsed0120.ok) {
          discovered = [...discovered, ...parsed0120.pids];
          if (parsed0120.hasNextBlock) {
            const pid0140Raw = await this.sendCommand('0140', 4000).catch(() => '');
            const parsed0140 = parseSupportedBitmapResponse(pid0140Raw, '0140');
            if (parsed0140.ok) {
              discovered = [...discovered, ...parsed0140.pids];
            }
          }
        }
      }

      // Query detected protocol name
      const protoRaw = await this.sendCommand('ATDP', 1500).catch(() => '');
      const protoName = cleanElmResponse(protoRaw) || 'Auto OBD2';
      this.events.onAdapterInfo({
        name: this.device.name || 'BLE OBD2 Adapter',
        protocol: protoName,
      });

      this.supportedPids = Array.from(new Set(discovered));
      this.events.onSupportedPids(this.supportedPids);
      this.events.onEcuStatusChange('VALIDATED');
      this.log('success', `ECU communication validated (${protoName}). Discovered ${this.supportedPids.length} monitored PIDs.`);

      // Mark unsupported PIDs explicitly
      const initial = createInitialReadings();
      for (const pid of Object.keys(initial) as PidCode[]) {
        if (!this.supportedPids.includes(pid)) {
          this.events.onReadingUpdate({
            ...initial[pid],
            status: 'NOT_SUPPORTED',
            source: 'real',
          });
        }
      }

      // Step 8: Start live monitoring ONLY after valid ECU responses are confirmed
      this.isPaused = false;
      this.events.onConnectionStateChange('MONITORING');
      this.events.onMonitoringReady(isReconnect);
      this.startPollingLoop();
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'OBD2 initialization failed.';
      this.events.onEcuStatusChange('ERROR');
      this.events.onConnectionStateChange('ERROR');
      this.events.onErrorMessage(msg);
      this.log('error', msg);
      return false;
    }
  }

  private async bindGattCharacteristics(server: BluetoothRemoteGATTServer): Promise<boolean> {
    const services = await server.getPrimaryServices();
    for (const profile of KNOWN_OBD_BLE_PROFILES) {
      const svc = services.find((s) => s.uuid.toLowerCase() === profile.service.toLowerCase());
      if (!svc) continue;
      try {
        const chars = await svc.getCharacteristics();
        const notifyChar =
          (profile.rx && chars.find((c) => c.uuid.toLowerCase() === profile.rx)) ||
          chars.find((c) => c.properties.notify || c.properties.indicate);
        const writeChar =
          (profile.tx && chars.find((c) => c.uuid.toLowerCase() === profile.tx)) ||
          chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);

        if (notifyChar && writeChar) {
          this.rxChar = notifyChar;
          this.txChar = writeChar;
          this.rxChar.addEventListener('characteristicvaluechanged', this.handleCharacteristicChanged);
          await this.rxChar.startNotifications();
          return true;
        }
      } catch {
        // Try next profile
      }
    }

    // Fallback scan across discovered services for notify + write characteristics
    for (const svc of services) {
      try {
        const chars = await svc.getCharacteristics();
        const notifyChar = chars.find((c) => c.properties.notify || c.properties.indicate);
        const writeChar = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
        if (notifyChar && writeChar) {
          this.rxChar = notifyChar;
          this.txChar = writeChar;
          this.rxChar.addEventListener('characteristicvaluechanged', this.handleCharacteristicChanged);
          await this.rxChar.startNotifications();
          return true;
        }
      } catch {
        // Continue scanning
      }
    }

    return false;
  }

  private handleCharacteristicChanged = (event: Event) => {
    const char = event.target as BluetoothRemoteGATTCharacteristic;
    if (!char.value) return;
    const chunk = new TextDecoder().decode(char.value);
    this.rxBuffer += chunk;

    if (this.rxBuffer.includes('>') && this.pendingResolve) {
      const complete = this.rxBuffer;
      this.rxBuffer = '';
      if (this.pendingTimer) {
        window.clearTimeout(this.pendingTimer);
        this.pendingTimer = null;
      }
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      this.pendingReject = null;
      resolve(complete);
    }
  };

  private sendCommand(cmd: string, timeoutMs = 2500): Promise<string> {
    const run = async () => {
      if (!this.txChar || !this.device?.gatt?.connected) {
        throw new Error('BLE adapter is not connected.');
      }

      this.rxBuffer = '';
      const payload = new TextEncoder().encode(`${cmd}\r`);

      return await new Promise<string>((resolve, reject) => {
        this.pendingResolve = resolve;
        this.pendingReject = reject;
        this.pendingTimer = window.setTimeout(() => {
          this.pendingResolve = null;
          this.pendingReject = null;
          reject(new Error(`Timeout waiting for adapter response to ${cmd}`));
        }, timeoutMs);

        const writePromise = this.txChar!.properties.writeWithoutResponse && this.txChar!.writeValueWithoutResponse
          ? this.txChar!.writeValueWithoutResponse(payload)
          : this.txChar!.writeValue(payload);

        writePromise.catch((err) => {
          if (this.pendingTimer) window.clearTimeout(this.pendingTimer);
          this.pendingResolve = null;
          this.pendingReject = null;
          reject(err instanceof Error ? err : new Error(String(err)));
        });
      });
    };

    const next = this.commandQueue.then(run, run);
    this.commandQueue = next.catch(() => undefined);
    return next;
  }

  private startPollingLoop(): void {
    this.stopPollingLoop();
    if (this.supportedPids.length === 0) return;
    this.isPolling = true;
    void this.pollCycle();
  }

  private stopPollingLoop(): void {
    this.isPolling = false;
    if (this.pollTimer !== null) {
      window.clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async pollCycle(): Promise<void> {
    if (!this.isPolling || !this.device?.gatt?.connected) return;

    if (!this.isPaused) {
      for (const pid of this.supportedPids) {
        if (!this.isPolling || this.isPaused || !this.device?.gatt?.connected) break;
        try {
          const raw = await this.sendCommand(pid, 2000);
          const decoded = parseAndDecodePid(raw, pid);
          if (decoded.ok) {
            this.events.onReadingUpdate({
              pid,
              status: 'VALID',
              numericValue: decoded.numericValue,
              textValue: decoded.textValue,
              rawHex: decoded.rawHex,
              lastUpdated: Date.now(),
              source: 'real',
            });
          } else {
            this.events.onReadingUpdate({
              pid,
              status: 'NO_VALID_RESPONSE',
              numericValue: null,
              textValue: null,
              rawHex: decoded.rawHex,
              lastUpdated: Date.now(),
              source: 'real',
            });
          }
        } catch {
          this.events.onReadingUpdate({
            pid,
            status: 'COMMUNICATION_ERROR',
            numericValue: null,
            textValue: null,
            rawHex: null,
            lastUpdated: Date.now(),
            source: 'real',
          });
        }
      }
    }

    if (this.isPolling) {
      this.pollTimer = window.setTimeout(() => {
        void this.pollCycle();
      }, this.pollingIntervalMs);
    }
  }

  public pauseMonitoring(): void {
    this.isPaused = true;
    this.log('info', 'Live PID polling paused.');
  }

  public resumeMonitoring(): boolean {
    if (!this.device?.gatt?.connected || this.supportedPids.length === 0) {
      return false;
    }
    this.isPaused = false;
    this.events.onConnectionStateChange('MONITORING');
    this.log('info', 'Live PID polling resumed.');
    if (!this.isPolling) {
      this.startPollingLoop();
    }
    return true;
  }

  private handleGattDisconnected = () => {
    this.stopPollingLoop();
    if (this.pendingTimer) {
      window.clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    if (this.pendingReject) {
      this.pendingReject(new Error('Bluetooth GATT link dropped.'));
      this.pendingResolve = null;
      this.pendingReject = null;
    }

    if (this.manualDisconnect) {
      this.events.onConnectionStateChange('DISCONNECTED');
      this.events.onEcuStatusChange('IDLE');
      return;
    }

    if (this.reconnectAttempts < 3) {
      this.reconnectAttempts += 1;
      this.events.onConnectionStateChange('RECONNECTING');
      this.events.onEcuStatusChange('IDLE');
      this.log('warn', `Adapter disconnected unexpectedly. Attempting reconnect (${this.reconnectAttempts}/3)...`);
      window.setTimeout(() => {
        if (!this.manualDisconnect) {
          void this.establishAndInitialize(true);
        }
      }, 1500);
    } else {
      this.events.onConnectionStateChange('ERROR');
      this.events.onEcuStatusChange('ERROR');
      this.events.onErrorMessage('Bluetooth connection to OBD2 adapter lost after 3 reconnect attempts.');
      this.log('error', 'Reconnect attempts exhausted.');
    }
  };

  public disconnect(): void {
    this.manualDisconnect = true;
    this.stopPollingLoop();
    if (this.rxChar) {
      this.rxChar.removeEventListener('characteristicvaluechanged', this.handleCharacteristicChanged);
      this.rxChar.stopNotifications().catch(() => undefined);
    }
    if (this.device) {
      this.device.removeEventListener('gattserverdisconnected', this.handleGattDisconnected);
      if (this.device.gatt?.connected) {
        this.device.gatt.disconnect();
      }
    }
    this.rxChar = null;
    this.txChar = null;
    this.device = null;
    this.supportedPids = [];
    this.events.onConnectionStateChange('DISCONNECTED');
    this.events.onEcuStatusChange('IDLE');
    this.events.onAdapterInfo({ name: null, protocol: null });
    this.events.onSupportedPids([]);
    this.log('info', 'Vehicle adapter disconnected.');
  }

  public getStatusSummary() {
    return {
      isConnected: Boolean(this.device?.gatt?.connected),
      isPaused: this.isPaused,
      supportedCount: this.supportedPids.length,
      pidNames: this.supportedPids.map((p) => PID_CATALOG[p]?.shortName || p),
    };
  }
}
