export type ConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'INITIALIZING'
  | 'MONITORING'
  | 'RECONNECTING'
  | 'ERROR'
  | 'UNSUPPORTED';

export type EcuStatus =
  | 'IDLE'
  | 'INITIALIZING'
  | 'VALIDATED'
  | 'NO_RESPONSE'
  | 'ERROR';

export type SensorDataStatus =
  | 'VALID'
  | 'NOT_SUPPORTED'
  | 'UNAVAILABLE'
  | 'NO_VALID_RESPONSE'
  | 'STALE_DATA'
  | 'COMMUNICATION_ERROR';

export type MonitoringMode = 'real' | 'demo';

export type PidCode =
  | '010C' // Engine RPM
  | '010D' // Vehicle Speed
  | '0105' // Coolant Temp
  | '0111' // Throttle Position
  | '0104' // Calculated Engine Load
  | '0142' // Control Module Voltage
  | '010F' // Intake Air Temp
  | '010B' // Intake Manifold Pressure
  | '0110' // Mass Airflow
  | '012F' // Fuel Level
  | '0103' // Fuel System Status
  | '0106' // Short-Term Fuel Trim Bank 1
  | '0107' // Long-Term Fuel Trim Bank 1
  | '0114' // O2 Sensor B1S1
  | '011F'; // Engine Runtime

export type NavTab =
  | 'dashboard'
  | 'vehicle'
  | 'live-data'
  | 'graphs'
  | 'voice'
  | 'history'
  | 'gmail'
  | 'calendar'
  | 'settings';

export type AppLanguage = 'en-US' | 'fil-PH';
export type MeasurementUnits = 'metric' | 'imperial';
export type ThemeMode = 'dark' | 'light';
export type FuelType = 'Gasoline' | 'Diesel' | 'Hybrid' | 'Plug-in Hybrid' | 'Flex Fuel' | 'LPG';

export interface PidDefinition {
  pid: PidCode;
  name: string;
  shortName: string;
  category: 'primary' | 'extended';
  metricUnit: string;
  imperialUnit: string;
  min: number;
  max: number;
  warningHigh?: number;
  warningLow?: number;
  decimals: number;
  isTextValue?: boolean;
  description: string;
}

export interface SensorReading {
  pid: PidCode;
  status: SensorDataStatus;
  numericValue: number | null;
  textValue: string | null;
  rawHex: string | null;
  lastUpdated: number | null;
  source: MonitoringMode | 'none';
}

export interface TelemetrySample {
  ts: number;
  values: Partial<Record<PidCode, number>>;
}

export interface UserSettings {
  uid: string;
  email: string;
  displayName: string;
  language: AppLanguage;
  units: MeasurementUnits;
  spokenWelcome: boolean;
  voiceEnabled: boolean;
  voiceRate: number;
  voicePitch: number;
  pollingIntervalMs: number;
  staleThresholdMs: number;
  theme: ThemeMode;
  activeVehicleId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VehicleProfile {
  id: string;
  userId: string;
  manufacturer: string;
  model: string;
  year: number;
  engineType: string;
  fuelType: FuelType;
  notes?: string;
  supportedPids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MonitoringSession {
  id: string;
  userId: string;
  vehicleId: string;
  vehicleLabel: string;
  mode: MonitoringMode;
  status: 'active' | 'completed';
  durationSec: number;
  sampleCount: number;
  supportedPids: string[];
  maxRpm?: number;
  maxSpeedKmh?: number;
  maxCoolantC?: number;
  avgVoltage?: number;
  avgLoadPct?: number;
  startedAt: unknown;
  endedAt?: unknown;
  updatedAt: unknown;
  startedAtMs?: number;
}

export interface TelemetryChunk {
  id: string;
  userId: string;
  sessionId: string;
  seq: number;
  mode: MonitoringMode;
  sampleCount: number;
  samples: TelemetrySample[];
  createdAt?: unknown;
}

export type VoiceState = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'SPEAKING' | 'ERROR';

export interface VoiceMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: number;
  language: AppLanguage;
}

export interface AdapterLogEntry {
  id: string;
  ts: number;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
}
