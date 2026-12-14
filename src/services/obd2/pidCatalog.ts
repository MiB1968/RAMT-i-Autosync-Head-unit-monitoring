import { MeasurementUnits, PidCode, PidDefinition, SensorReading } from '../../types/ramti';

export const PID_CATALOG: Record<PidCode, PidDefinition> = {
  '010C': {
    pid: '010C',
    name: 'Engine RPM',
    shortName: 'RPM',
    category: 'primary',
    metricUnit: 'rpm',
    imperialUnit: 'rpm',
    min: 0,
    max: 8000,
    warningHigh: 6500,
    decimals: 0,
    description: 'Crankshaft rotational speed reported by ECU.',
  },
  '010D': {
    pid: '010D',
    name: 'Vehicle Speed',
    shortName: 'Speed',
    category: 'primary',
    metricUnit: 'km/h',
    imperialUnit: 'mph',
    min: 0,
    max: 260,
    decimals: 0,
    description: 'Road speed from vehicle speed sensor.',
  },
  '0105': {
    pid: '0105',
    name: 'Engine Coolant Temp',
    shortName: 'Coolant',
    category: 'primary',
    metricUnit: '°C',
    imperialUnit: '°F',
    min: -40,
    max: 140,
    warningHigh: 108,
    decimals: 0,
    description: 'Engine coolant temperature threshold monitor.',
  },
  '0111': {
    pid: '0111',
    name: 'Throttle Position',
    shortName: 'Throttle',
    category: 'primary',
    metricUnit: '%',
    imperialUnit: '%',
    min: 0,
    max: 100,
    decimals: 1,
    description: 'Absolute throttle plate position.',
  },
  '0104': {
    pid: '0104',
    name: 'Calculated Engine Load',
    shortName: 'Load',
    category: 'primary',
    metricUnit: '%',
    imperialUnit: '%',
    min: 0,
    max: 100,
    warningHigh: 92,
    decimals: 1,
    description: 'Percentage of peak available engine torque.',
  },
  '0142': {
    pid: '0142',
    name: 'Control Module Voltage',
    shortName: 'Voltage',
    category: 'primary',
    metricUnit: 'V',
    imperialUnit: 'V',
    min: 8,
    max: 16,
    warningLow: 11.8,
    warningHigh: 15.2,
    decimals: 2,
    description: 'ECU battery / alternator charging rail voltage.',
  },
  '010F': {
    pid: '010F',
    name: 'Intake Air Temp',
    shortName: 'IAT',
    category: 'extended',
    metricUnit: '°C',
    imperialUnit: '°F',
    min: -40,
    max: 100,
    decimals: 0,
    description: 'Temperature of air entering the intake manifold.',
  },
  '010B': {
    pid: '010B',
    name: 'Intake Manifold Pressure',
    shortName: 'MAP',
    category: 'extended',
    metricUnit: 'kPa',
    imperialUnit: 'psi',
    min: 0,
    max: 255,
    decimals: 1,
    description: 'Absolute intake manifold pressure.',
  },
  '0110': {
    pid: '0110',
    name: 'Mass Airflow (MAF)',
    shortName: 'MAF',
    category: 'extended',
    metricUnit: 'g/s',
    imperialUnit: 'g/s',
    min: 0,
    max: 300,
    decimals: 2,
    description: 'Air mass flow rate entering engine intake.',
  },
  '012F': {
    pid: '012F',
    name: 'Fuel Tank Level',
    shortName: 'Fuel',
    category: 'extended',
    metricUnit: '%',
    imperialUnit: '%',
    min: 0,
    max: 100,
    warningLow: 12,
    decimals: 1,
    description: 'Fuel tank level input percentage.',
  },
  '0103': {
    pid: '0103',
    name: 'Fuel System Status',
    shortName: 'Fuel Sys',
    category: 'extended',
    metricUnit: '',
    imperialUnit: '',
    min: 0,
    max: 16,
    decimals: 0,
    isTextValue: true,
    description: 'Open/closed loop fuel injection control state.',
  },
  '0106': {
    pid: '0106',
    name: 'Short-Term Fuel Trim B1',
    shortName: 'STFT B1',
    category: 'extended',
    metricUnit: '%',
    imperialUnit: '%',
    min: -100,
    max: 99.2,
    warningHigh: 15,
    warningLow: -15,
    decimals: 1,
    description: 'Short-term Bank 1 fuel trim correction.',
  },
  '0107': {
    pid: '0107',
    name: 'Long-Term Fuel Trim B1',
    shortName: 'LTFT B1',
    category: 'extended',
    metricUnit: '%',
    imperialUnit: '%',
    min: -100,
    max: 99.2,
    warningHigh: 15,
    warningLow: -15,
    decimals: 1,
    description: 'Long-term Bank 1 fuel trim adaptation.',
  },
  '0114': {
    pid: '0114',
    name: 'O2 Sensor B1S1',
    shortName: 'O2 B1S1',
    category: 'extended',
    metricUnit: 'V',
    imperialUnit: 'V',
    min: 0,
    max: 1.275,
    decimals: 3,
    description: 'Bank 1 Sensor 1 oxygen sensor voltage.',
  },
  '011F': {
    pid: '011F',
    name: 'Engine Runtime',
    shortName: 'Runtime',
    category: 'extended',
    metricUnit: 's',
    imperialUnit: 's',
    min: 0,
    max: 65535,
    decimals: 0,
    description: 'Seconds elapsed since engine start.',
  },
};

export const ALL_PIDS: PidCode[] = Object.keys(PID_CATALOG) as PidCode[];
export const PRIMARY_PIDS: PidCode[] = ALL_PIDS.filter(
  (p) => PID_CATALOG[p].category === 'primary',
);
export const EXTENDED_PIDS: PidCode[] = ALL_PIDS.filter(
  (p) => PID_CATALOG[p].category === 'extended',
);

export function createInitialReadings(): Record<PidCode, SensorReading> {
  const out = {} as Record<PidCode, SensorReading>;
  for (const pid of ALL_PIDS) {
    out[pid] = {
      pid,
      status: 'UNAVAILABLE',
      numericValue: null,
      textValue: null,
      rawHex: null,
      lastUpdated: null,
      source: 'none',
    };
  }
  return out;
}

export function decodeFuelSystemStatus(byteA: number): string {
  switch (byteA) {
    case 1:
      return 'Open loop (insufficient temp)';
    case 2:
      return 'Closed loop (O2 feedback)';
    case 4:
      return 'Open loop (engine load/decel)';
    case 8:
      return 'Open loop (system failure)';
    case 16:
      return 'Closed loop (fault detected)';
    default:
      return `Code 0x${byteA.toString(16).toUpperCase().padStart(2, '0')}`;
  }
}

export function decodePidBytes(
  pid: PidCode,
  bytes: number[],
): { numericValue: number | null; textValue: string | null } | null {
  if (bytes.length === 0) return null;
  const A = bytes[0];
  const B = bytes.length > 1 ? bytes[1] : 0;

  switch (pid) {
    case '010C':
      if (bytes.length < 2) return null;
      return { numericValue: (A * 256 + B) / 4, textValue: null };
    case '010D':
      return { numericValue: A, textValue: null };
    case '0105':
      return { numericValue: A - 40, textValue: null };
    case '0111':
      return { numericValue: (A * 100) / 255, textValue: null };
    case '0104':
      return { numericValue: (A * 100) / 255, textValue: null };
    case '0142':
      if (bytes.length < 2) return null;
      return { numericValue: (A * 256 + B) / 1000, textValue: null };
    case '010F':
      return { numericValue: A - 40, textValue: null };
    case '010B':
      return { numericValue: A, textValue: null };
    case '0110':
      if (bytes.length < 2) return null;
      return { numericValue: (A * 256 + B) / 100, textValue: null };
    case '012F':
      return { numericValue: (A * 100) / 255, textValue: null };
    case '0103':
      return { numericValue: A, textValue: decodeFuelSystemStatus(A) };
    case '0106':
      return { numericValue: ((A - 128) * 100) / 128, textValue: null };
    case '0107':
      return { numericValue: ((A - 128) * 100) / 128, textValue: null };
    case '0114':
      return { numericValue: A / 200, textValue: null };
    case '011F':
      if (bytes.length < 2) return null;
      return { numericValue: A * 256 + B, textValue: null };
    default:
      return null;
  }
}

export function decodeSupportedPidsBitmap(basePidNum: number, bytes: number[]): PidCode[] {
  if (bytes.length < 4) return [];
  const supported: PidCode[] = [];
  for (let byteIdx = 0; byteIdx < 4; byteIdx++) {
    const byteVal = bytes[byteIdx];
    for (let bit = 0; bit < 8; bit++) {
      const isSet = (byteVal & (1 << (7 - bit))) !== 0;
      if (isSet) {
        const pidNum = basePidNum + byteIdx * 8 + bit + 1;
        const code = `01${pidNum.toString(16).toUpperCase().padStart(2, '0')}` as PidCode;
        if (code in PID_CATALOG) {
          supported.push(code);
        }
      }
    }
  }
  return supported;
}

export function convertMetricValue(
  pid: PidCode,
  metricValue: number,
  units: MeasurementUnits,
): number {
  if (units === 'metric') return metricValue;
  switch (pid) {
    case '010D': // km/h -> mph
      return metricValue * 0.621371;
    case '0105':
    case '010F': // C -> F
      return metricValue * (9 / 5) + 32;
    case '010B': // kPa -> psi
      return metricValue * 0.145038;
    default:
      return metricValue;
  }
}

export function getDisplayUnit(pid: PidCode, units: MeasurementUnits): string {
  const def = PID_CATALOG[pid];
  return units === 'imperial' ? def.imperialUnit : def.metricUnit;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatReadingDisplay(
  reading: SensorReading,
  units: MeasurementUnits,
): { valueText: string; unitText: string; isAlert: boolean } {
  const def = PID_CATALOG[reading.pid];
  if (reading.status !== 'VALID') {
    return {
      valueText:
        reading.status === 'NOT_SUPPORTED'
          ? 'NOT SUPPORTED'
          : reading.status === 'STALE_DATA'
            ? 'STALE DATA'
            : reading.status === 'NO_VALID_RESPONSE'
              ? 'NO VALID RESPONSE'
              : reading.status === 'COMMUNICATION_ERROR'
                ? 'COMM ERROR'
                : 'UNAVAILABLE',
      unitText: '',
      isAlert: false,
    };
  }

  if (def.isTextValue && reading.textValue) {
    return { valueText: reading.textValue, unitText: '', isAlert: false };
  }

  if (reading.numericValue === null || !Number.isFinite(reading.numericValue)) {
    return { valueText: 'UNAVAILABLE', unitText: '', isAlert: false };
  }

  if (reading.pid === '011F') {
    return {
      valueText: formatDuration(reading.numericValue),
      unitText: 'hh:mm',
      isAlert: false,
    };
  }

  const converted = convertMetricValue(reading.pid, reading.numericValue, units);
  const isHigh = def.warningHigh !== undefined && reading.numericValue >= def.warningHigh;
  const isLow = def.warningLow !== undefined && reading.numericValue <= def.warningLow;

  return {
    valueText: converted.toFixed(def.decimals),
    unitText: getDisplayUnit(reading.pid, units),
    isAlert: isHigh || isLow,
  };
}
