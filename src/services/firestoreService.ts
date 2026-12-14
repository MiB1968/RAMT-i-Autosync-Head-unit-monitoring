import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  FuelType,
  MonitoringMode,
  MonitoringSession,
  TelemetryChunk,
  TelemetrySample,
  UserSettings,
  VehicleProfile,
} from '../types/ramti';

const ALLOWED_FUEL_TYPES: FuelType[] = [
  'Gasoline',
  'Diesel',
  'Hybrid',
  'Plug-in Hybrid',
  'Flex Fuel',
  'LPG',
];

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function clampStr(val: string, maxLen: number, fallback = ''): string {
  const clean = val.trim();
  if (!clean) return fallback;
  return clean.slice(0, maxLen);
}

export async function ensureUserProfile(user: User): Promise<UserSettings> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as UserSettings;
      return {
        uid: data.uid,
        email: data.email || user.email || '',
        displayName: data.displayName || user.displayName || 'Driver',
        language: data.language === 'fil-PH' ? 'fil-PH' : 'en-US',
        units: data.units === 'imperial' ? 'imperial' : 'metric',
        spokenWelcome: Boolean(data.spokenWelcome),
        voiceEnabled: Boolean(data.voiceEnabled),
        voiceRate: typeof data.voiceRate === 'number' ? data.voiceRate : 1.0,
        voicePitch: typeof data.voicePitch === 'number' ? data.voicePitch : 1.0,
        pollingIntervalMs: typeof data.pollingIntervalMs === 'number' ? data.pollingIntervalMs : 500,
        staleThresholdMs: typeof data.staleThresholdMs === 'number' ? data.staleThresholdMs : 3500,
        theme: data.theme === 'light' ? 'light' : 'dark',
        activeVehicleId: typeof data.activeVehicleId === 'string' ? data.activeVehicleId : '',
      };
    }

    const email = clampStr(user.email || 'user@ramti.local', 254, 'user@ramti.local');
    const fallbackName = email.split('@')[0] || 'Driver';
    const displayName = clampStr(user.displayName || fallbackName, 80, 'Driver');

    const initialProfile: UserSettings = {
      uid: user.uid,
      email,
      displayName,
      language: 'en-US',
      units: 'metric',
      spokenWelcome: true,
      voiceEnabled: true,
      voiceRate: 1.0,
      voicePitch: 1.0,
      pollingIntervalMs: 500,
      staleThresholdMs: 3500,
      theme: 'dark',
      activeVehicleId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, initialProfile);
    return initialProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserSettings(
  uid: string,
  patch: Partial<Omit<UserSettings, 'uid' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const sanitized: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.displayName !== undefined) {
      sanitized.displayName = clampStr(patch.displayName, 80, 'Driver');
    }
    if (patch.email !== undefined) {
      sanitized.email = clampStr(patch.email, 254, 'user@ramti.local');
    }
    if (patch.language !== undefined) {
      sanitized.language = patch.language === 'fil-PH' ? 'fil-PH' : 'en-US';
    }
    if (patch.units !== undefined) {
      sanitized.units = patch.units === 'imperial' ? 'imperial' : 'metric';
    }
    if (patch.spokenWelcome !== undefined) {
      sanitized.spokenWelcome = Boolean(patch.spokenWelcome);
    }
    if (patch.voiceEnabled !== undefined) {
      sanitized.voiceEnabled = Boolean(patch.voiceEnabled);
    }
    if (patch.voiceRate !== undefined) {
      sanitized.voiceRate = clampNum(patch.voiceRate, 0.5, 2.0);
    }
    if (patch.voicePitch !== undefined) {
      sanitized.voicePitch = clampNum(patch.voicePitch, 0.5, 2.0);
    }
    if (patch.pollingIntervalMs !== undefined) {
      sanitized.pollingIntervalMs = Math.round(clampNum(patch.pollingIntervalMs, 150, 10000));
    }
    if (patch.staleThresholdMs !== undefined) {
      sanitized.staleThresholdMs = Math.round(clampNum(patch.staleThresholdMs, 1000, 30000));
    }
    if (patch.theme !== undefined) {
      sanitized.theme = patch.theme === 'light' ? 'light' : 'dark';
    }
    if (patch.activeVehicleId !== undefined) {
      sanitized.activeVehicleId = clampStr(patch.activeVehicleId, 128, '');
    }

    await updateDoc(doc(db, 'users', uid), sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listVehicles(uid: string): Promise<VehicleProfile[]> {
  const path = `users/${uid}/vehicles`;
  try {
    const q = query(
      collection(db, 'users', uid, 'vehicles'),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VehicleProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createVehicleProfile(
  uid: string,
  input: {
    id?: string;
    manufacturer: string;
    model: string;
    year: number;
    engineType: string;
    fuelType: FuelType;
    notes?: string;
    supportedPids?: string[];
  },
): Promise<VehicleProfile> {
  const id = input.id ? clampStr(input.id, 128) : makeSafeId('veh');
  const path = `users/${uid}/vehicles/${id}`;
  try {
    const fuelType: FuelType = ALLOWED_FUEL_TYPES.includes(input.fuelType)
      ? input.fuelType
      : 'Gasoline';
    const payload: VehicleProfile = {
      id,
      userId: uid,
      manufacturer: clampStr(input.manufacturer, 60, 'Generic'),
      model: clampStr(input.model, 60, 'OBD2 Vehicle'),
      year: Math.round(clampNum(input.year, 1996, 2035)),
      engineType: clampStr(input.engineType, 80, 'Standard ICE'),
      fuelType,
      notes: clampStr(input.notes || '', 300, ''),
      supportedPids: (input.supportedPids || []).slice(0, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'vehicles', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVehicleProfile(
  uid: string,
  vehicleId: string,
  patch: Partial<
    Pick<
      VehicleProfile,
      'manufacturer' | 'model' | 'year' | 'engineType' | 'fuelType' | 'notes' | 'supportedPids'
    >
  >,
): Promise<void> {
  const path = `users/${uid}/vehicles/${vehicleId}`;
  try {
    const sanitized: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.manufacturer !== undefined) {
      sanitized.manufacturer = clampStr(patch.manufacturer, 60, 'Generic');
    }
    if (patch.model !== undefined) {
      sanitized.model = clampStr(patch.model, 60, 'Vehicle');
    }
    if (patch.year !== undefined) {
      sanitized.year = Math.round(clampNum(patch.year, 1996, 2035));
    }
    if (patch.engineType !== undefined) {
      sanitized.engineType = clampStr(patch.engineType, 80, 'Standard');
    }
    if (patch.fuelType !== undefined) {
      sanitized.fuelType = ALLOWED_FUEL_TYPES.includes(patch.fuelType)
        ? patch.fuelType
        : 'Gasoline';
    }
    if (patch.notes !== undefined) {
      sanitized.notes = clampStr(patch.notes, 300, '');
    }
    if (patch.supportedPids !== undefined) {
      sanitized.supportedPids = patch.supportedPids.slice(0, 64);
    }

    await updateDoc(doc(db, 'users', uid, 'vehicles', vehicleId), sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVehicleProfile(uid: string, vehicleId: string): Promise<void> {
  const path = `users/${uid}/vehicles/${vehicleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'vehicles', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function startMonitoringSession(
  uid: string,
  vehicle: VehicleProfile,
  mode: MonitoringMode,
  supportedPids: string[],
): Promise<MonitoringSession> {
  const sessionId = makeSafeId(mode === 'demo' ? 'demo' : 'sess');
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    const vehicleLabel = clampStr(
      `${vehicle.year} ${vehicle.manufacturer} ${vehicle.model}`,
      140,
      'Selected Vehicle',
    );
    const payload: MonitoringSession = {
      id: sessionId,
      userId: uid,
      vehicleId: vehicle.id,
      vehicleLabel,
      mode,
      status: 'active',
      durationSec: 0,
      sampleCount: 0,
      supportedPids: supportedPids.slice(0, 64),
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'sessions', sessionId), payload);
    return {
      ...payload,
      startedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function appendTelemetryChunk(
  uid: string,
  sessionId: string,
  seq: number,
  mode: MonitoringMode,
  samples: TelemetrySample[],
): Promise<void> {
  if (samples.length === 0) return;
  const bounded = samples.slice(0, 100).map((s) => {
    const cleanValues: Record<string, number> = {};
    for (const [k, v] of Object.entries(s.values)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        cleanValues[k] = Number(v.toFixed(2));
      }
    }
    return {
      ts: Math.round(s.ts),
      values: cleanValues,
    };
  });
  const chunkId = makeSafeId(`chk_${seq}`);
  const path = `users/${uid}/sessions/${sessionId}/chunks/${chunkId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'sessions', sessionId, 'chunks', chunkId), {
      id: chunkId,
      userId: uid,
      sessionId,
      seq: Math.round(clampNum(seq, 0, 100000)),
      mode,
      sampleCount: bounded.length,
      samples: bounded,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionProgress(
  uid: string,
  sessionId: string,
  summary: {
    durationSec: number;
    sampleCount: number;
    supportedPids: string[];
    maxRpm?: number;
    maxSpeedKmh?: number;
    maxCoolantC?: number;
    avgVoltage?: number;
    avgLoadPct?: number;
  },
  complete = false,
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    const payload: Record<string, unknown> = {
      durationSec: Math.round(clampNum(summary.durationSec, 0, 864000)),
      sampleCount: Math.round(clampNum(summary.sampleCount, 0, 1000000)),
      supportedPids: summary.supportedPids.slice(0, 64),
      updatedAt: serverTimestamp(),
    };
    if (summary.maxRpm !== undefined && Number.isFinite(summary.maxRpm)) {
      payload.maxRpm = Number(clampNum(summary.maxRpm, 0, 20000).toFixed(1));
    }
    if (summary.maxSpeedKmh !== undefined && Number.isFinite(summary.maxSpeedKmh)) {
      payload.maxSpeedKmh = Number(clampNum(summary.maxSpeedKmh, 0, 500).toFixed(1));
    }
    if (summary.maxCoolantC !== undefined && Number.isFinite(summary.maxCoolantC)) {
      payload.maxCoolantC = Number(clampNum(summary.maxCoolantC, -60, 250).toFixed(1));
    }
    if (summary.avgVoltage !== undefined && Number.isFinite(summary.avgVoltage)) {
      payload.avgVoltage = Number(clampNum(summary.avgVoltage, 0, 48).toFixed(2));
    }
    if (summary.avgLoadPct !== undefined && Number.isFinite(summary.avgLoadPct)) {
      payload.avgLoadPct = Number(clampNum(summary.avgLoadPct, 0, 100).toFixed(1));
    }
    if (complete) {
      payload.status = 'completed';
      payload.endedAt = serverTimestamp();
    }
    await updateDoc(doc(db, 'users', uid, 'sessions', sessionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listMonitoringSessions(uid: string): Promise<MonitoringSession[]> {
  const path = `users/${uid}/sessions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'sessions'),
      where('userId', '==', uid),
      orderBy('startedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as MonitoringSession;
      const startedAtMs =
        data.startedAt instanceof Timestamp ? data.startedAt.toMillis() : Date.now();
      return { ...data, startedAtMs };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadSessionTelemetry(
  uid: string,
  sessionId: string,
): Promise<TelemetrySample[]> {
  const path = `users/${uid}/sessions/${sessionId}/chunks`;
  try {
    const q = query(
      collection(db, 'users', uid, 'sessions', sessionId, 'chunks'),
      where('userId', '==', uid),
      orderBy('seq', 'asc'),
      limit(200),
    );
    const snap = await getDocs(q);
    const samples: TelemetrySample[] = [];
    for (const docSnap of snap.docs) {
      const chunk = docSnap.data() as TelemetryChunk;
      if (Array.isArray(chunk.samples)) {
        samples.push(...chunk.samples);
      }
    }
    return samples;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteMonitoringSession(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    const chunksQuery = query(
      collection(db, 'users', uid, 'sessions', sessionId, 'chunks'),
      where('userId', '==', uid),
      limit(200),
    );
    const chunkSnap = await getDocs(chunksQuery);
    const batch = writeBatch(db);
    chunkSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'sessions', sessionId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
