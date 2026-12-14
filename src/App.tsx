import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Activity,
  Bluetooth,
  Car,
  FlaskConical,
  Gauge,
  History,
  LayoutDashboard,
  Loader2,
  Mail,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Settings as SettingsIcon,
  SlidersHorizontal,
} from 'lucide-react';
import {
  auth,
  clearCachedGmailAccessToken,
  connectGmailToCurrentAccount,
  getCachedGmailAccessToken,
} from './firebase';
import {
  appendTelemetryChunk,
  createVehicleProfile,
  deleteMonitoringSession,
  deleteVehicleProfile,
  ensureUserProfile,
  listMonitoringSessions,
  listVehicles,
  loadSessionTelemetry,
  startMonitoringSession,
  updateSessionProgress,
  updateUserSettings,
} from './services/firestoreService';
import {
  clearCustomBrandLogo,
  getCustomBrandLogo,
  saveCustomBrandLogo,
} from './services/brandLogoStore';
import { BleObd2Manager } from './services/obd2/bleAdapterManager';
import { DEMO_SUPPORTED_PIDS, DemoTelemetrySimulator } from './services/obd2/demoSimulator';
import {
  ALL_PIDS,
  createInitialReadings,
  EXTENDED_PIDS,
  formatDuration,
  formatReadingDisplay,
  PID_CATALOG,
} from './services/obd2/pidCatalog';
import { processVoiceCommand } from './services/voice/commandParser';
import { SpeechController } from './services/voice/speechController';
import {
  AdapterLogEntry,
  AppLanguage,
  ConnectionState,
  EcuStatus,
  FuelType,
  MonitoringMode,
  MonitoringSession,
  NavTab,
  PidCode,
  SensorReading,
  TelemetrySample,
  UserSettings,
  VehicleProfile,
  VoiceMessage,
  VoiceState,
} from './types/ramti';
import { AuthMode, AuthScreen } from './components/AuthScreen';
import { BluetoothConnectModal } from './components/BluetoothConnectModal';
import { CockpitGauges } from './components/CockpitGauges';
import { GmailComposeDraft, GmailWorkspaceView } from './components/GmailWorkspaceView';
import { IntroPanel } from './components/IntroPanel';
import { LiveCharts } from './components/LiveCharts';
import { LiveDataGrid } from './components/LiveDataGrid';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RamtiLogo } from './components/RamtiLogo';
import { SessionHistoryView } from './components/SessionHistoryView';
import { SettingsView } from './components/SettingsView';
import { VehicleManagerView } from './components/VehicleManagerView';
import { VoiceAssistantView } from './components/VoiceAssistantView';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'vehicle', label: 'Vehicle', icon: Car },
  { id: 'live-data', label: 'Live Data', icon: Gauge },
  { id: 'graphs', label: 'Graphs', icon: Activity },
  { id: 'voice', label: 'Voice AI', icon: Mic },
  { id: 'history', label: 'History', icon: History },
  { id: 'gmail', label: 'Gmail', icon: Mail },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  // --- Auth & Entry Routing ---
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [entryScreen, setEntryScreen] = useState<'intro' | 'auth'>('intro');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(() => getCustomBrandLogo());

  // --- Gmail In-Memory OAuth Token State ---
  const [gmailToken, setGmailToken] = useState<string | null>(() => getCachedGmailAccessToken());
  const [gmailConnecting, setGmailConnecting] = useState(false);
  const [gmailAuthNotice, setGmailAuthNotice] = useState<string | null>(null);
  const [gmailDraft, setGmailDraft] = useState<GmailComposeDraft | null>(null);

  // --- Cloud-Backed State ---
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [vehicles, setVehicles] = useState<VehicleProfile[]>([]);
  const [sessions, setSessions] = useState<MonitoringSession[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);

  // --- Navigation & Layout ---
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [connectModalOpen, setConnectModalOpen] = useState(false);

  // --- OBD2 & Monitoring State ---
  const [connectionState, setConnectionState] = useState<ConnectionState>(() =>
    BleObd2Manager.isWebBluetoothSupported() ? 'DISCONNECTED' : 'UNSUPPORTED',
  );
  const [ecuStatus, setEcuStatus] = useState<EcuStatus>('IDLE');
  const [monitoringMode, setMonitoringMode] = useState<MonitoringMode | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [adapterName, setAdapterName] = useState<string | null>(null);
  const [protocolName, setProtocolName] = useState<string | null>(null);
  const [supportedPids, setSupportedPids] = useState<PidCode[]>([]);
  const [readings, setReadings] = useState<Record<PidCode, SensorReading>>(() =>
    createInitialReadings(),
  );
  const [historyBuffer, setHistoryBuffer] = useState<TelemetrySample[]>([]);
  const [adapterError, setAdapterError] = useState<string | null>(null);
  const [adapterLogs, setAdapterLogs] = useState<AdapterLogEntry[]>([]);
  const [monitoringElapsedSec, setMonitoringElapsedSec] = useState(0);

  // --- Recording Session State ---
  const [activeSession, setActiveSession] = useState<MonitoringSession | null>(null);
  const sessionSamplesBufferRef = useRef<TelemetrySample[]>([]);
  const chunkSeqRef = useRef(0);
  const totalSavedSamplesRef = useRef(0);
  const sessionMetricsRef = useRef({
    maxRpm: 0,
    maxSpeedKmh: 0,
    maxCoolantC: -40,
    voltageSum: 0,
    voltageCount: 0,
    loadSum: 0,
    loadCount: 0,
  });

  // --- Voice Assistant State ---
  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceMessages, setVoiceMessages] = useState<VoiceMessage[]>([]);

  // --- Service Refs ---
  const bleManagerRef = useRef<BleObd2Manager | null>(null);
  const demoSimulatorRef = useRef<DemoTelemetrySimulator>(new DemoTelemetrySimulator());
  const demoTimerRef = useRef<number | null>(null);
  const speechCtrlRef = useRef<SpeechController>(new SpeechController());
  const welcomeSpokenForSessionRef = useRef(false);

  // Keep latest state accessible in callbacks
  const readingsRef = useRef(readings);
  readingsRef.current = readings;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const supportedPidsRef = useRef(supportedPids);
  supportedPidsRef.current = supportedPids;
  const connectionStateRef = useRef(connectionState);
  connectionStateRef.current = connectionState;
  const ecuStatusRef = useRef(ecuStatus);
  ecuStatusRef.current = ecuStatus;
  const monitoringModeRef = useRef(monitoringMode);
  monitoringModeRef.current = monitoringMode;

  // --- Theme Sync ---
  useEffect(() => {
    const theme = settings?.theme || 'dark';
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings?.theme]);

  // --- Firebase Auth State Gate ---
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          setStorageError(null);
          const profile = await ensureUserProfile(firebaseUser);
          setSettings(profile);
          const [vehList, sessList] = await Promise.all([
            listVehicles(firebaseUser.uid),
            listMonitoringSessions(firebaseUser.uid),
          ]);
          setVehicles(vehList);
          setSessions(sessList);
        } catch (err) {
          setStorageError(
            err instanceof Error ? err.message : 'Failed to load profile from Firestore.',
          );
        }
      } else {
        clearCachedGmailAccessToken();
        setGmailToken(null);
        setSettings(null);
        setVehicles([]);
        setSessions([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // --- Fullscreen listener ---
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  // --- Welcome Announcement (STRICT: only after BLE connect + init + valid ECU response + non-reconnect) ---
  const triggerWelcomeAnnouncement = useCallback((isReconnect: boolean) => {
    if (isReconnect || welcomeSpokenForSessionRef.current) return;
    const cfg = settingsRef.current;
    if (!cfg?.spokenWelcome || !cfg?.voiceEnabled) return;

    welcomeSpokenForSessionRef.current = true;
    const text =
      cfg.language === 'fil-PH'
        ? 'Welcome sa RAMTi AUTOSYNC. Nakakonekta na ang sasakyan at handa na ang live monitoring.'
        : 'Welcome to RAMTi AUTOSYNC. Vehicle communication established. Live monitoring is ready.';

    speechCtrlRef.current.speak(text, {
      language: cfg.language,
      rate: cfg.voiceRate,
      pitch: cfg.voicePitch,
      onStart: () => setVoiceState('SPEAKING'),
      onEnd: () => setVoiceState('IDLE'),
      onError: () => setVoiceState('IDLE'),
    });
  }, []);

  // --- Initialize BleObd2Manager once ---
  useEffect(() => {
    const manager = new BleObd2Manager({
      onConnectionStateChange: (state) => {
        setConnectionState(state);
        if (state === 'DISCONNECTED') {
          setIsPaused(false);
        }
      },
      onEcuStatusChange: setEcuStatus,
      onAdapterInfo: ({ name, protocol }) => {
        setAdapterName(name);
        setProtocolName(protocol);
      },
      onSupportedPids: setSupportedPids,
      onReadingUpdate: (reading) => {
        setReadings((prev) => ({ ...prev, [reading.pid]: reading }));
      },
      onErrorMessage: setAdapterError,
      onLog: (entry) => setAdapterLogs((prev) => [...prev.slice(-60), entry]),
      onMonitoringReady: (isReconnect) => {
        setMonitoringMode('real');
        setIsPaused(false);
        triggerWelcomeAnnouncement(isReconnect);
      },
    });
    bleManagerRef.current = manager;
    return () => {
      manager.disconnect();
      if (demoTimerRef.current !== null) {
        window.clearInterval(demoTimerRef.current);
      }
      speechCtrlRef.current.dispose();
    };
  }, [triggerWelcomeAnnouncement]);

  // Sync polling interval into BLE manager
  useEffect(() => {
    if (settings && bleManagerRef.current) {
      bleManagerRef.current.setPollingInterval(settings.pollingIntervalMs);
    }
  }, [settings?.pollingIntervalMs]);

  // --- Real-Mode Stale Data Watchdog ---
  useEffect(() => {
    if (monitoringMode !== 'real' || connectionState !== 'MONITORING' || isPaused) return;
    const staleMs = settings?.staleThresholdMs || 3500;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setReadings((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const pid of ALL_PIDS) {
          const r = prev[pid];
          if (r.status === 'VALID' && r.lastUpdated && now - r.lastUpdated > staleMs) {
            next[pid] = { ...r, status: 'STALE_DATA' };
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [monitoringMode, connectionState, isPaused, settings?.staleThresholdMs]);

  // --- Telemetry Frame Sampler (Graphs + Recording Buffer + Elapsed Timer) ---
  useEffect(() => {
    const isActive =
      (monitoringMode === 'demo' ||
        (monitoringMode === 'real' && connectionState === 'MONITORING')) &&
      !isPaused;
    if (!isActive) return;

    const timer = window.setInterval(() => {
      setMonitoringElapsedSec((s) => s + 1);
      const current = readingsRef.current;
      const values: Partial<Record<PidCode, number>> = {};
      let hasAnyValid = false;

      for (const pid of ALL_PIDS) {
        const r = current[pid];
        if (r.status === 'VALID' && r.numericValue !== null && Number.isFinite(r.numericValue)) {
          values[pid] = r.numericValue;
          hasAnyValid = true;
        }
      }

      if (hasAnyValid) {
        const sample: TelemetrySample = { ts: Date.now(), values };
        setHistoryBuffer((prev) => [...prev.slice(-179), sample]);

        if (activeSession) {
          sessionSamplesBufferRef.current.push(sample);
          totalSavedSamplesRef.current += 1;
          const m = sessionMetricsRef.current;
          if (typeof values['010C'] === 'number') m.maxRpm = Math.max(m.maxRpm, values['010C']);
          if (typeof values['010D'] === 'number')
            m.maxSpeedKmh = Math.max(m.maxSpeedKmh, values['010D']);
          if (typeof values['0105'] === 'number')
            m.maxCoolantC = Math.max(m.maxCoolantC, values['0105']);
          if (typeof values['0142'] === 'number') {
            m.voltageSum += values['0142'];
            m.voltageCount += 1;
          }
          if (typeof values['0104'] === 'number') {
            m.loadSum += values['0104'];
            m.loadCount += 1;
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [monitoringMode, connectionState, isPaused, activeSession]);

  // --- Periodic Chunk Flush While Recording (bounded Firestore writes) ---
  useEffect(() => {
    if (!activeSession || !user) return;
    const flushTimer = window.setInterval(() => {
      const pending = sessionSamplesBufferRef.current;
      if (pending.length >= 15) {
        const batch = pending.splice(0, 100);
        const seq = chunkSeqRef.current;
        chunkSeqRef.current += 1;
        const m = sessionMetricsRef.current;
        void appendTelemetryChunk(user.uid, activeSession.id, seq, activeSession.mode, batch).catch(
          (err) => setStorageError(err instanceof Error ? err.message : 'Chunk save failed.'),
        );
        void updateSessionProgress(
          user.uid,
          activeSession.id,
          {
            durationSec: monitoringElapsedSec,
            sampleCount: totalSavedSamplesRef.current,
            supportedPids: supportedPidsRef.current,
            maxRpm: m.maxRpm,
            maxSpeedKmh: m.maxSpeedKmh,
            maxCoolantC: m.maxCoolantC > -40 ? m.maxCoolantC : undefined,
            avgVoltage: m.voltageCount > 0 ? m.voltageSum / m.voltageCount : undefined,
            avgLoadPct: m.loadCount > 0 ? m.loadSum / m.loadCount : undefined,
          },
          false,
        ).catch(() => undefined);
      }
    }, 15000);
    return () => window.clearInterval(flushTimer);
  }, [activeSession, user, monitoringElapsedSec]);

  // --- Vehicle Helpers ---
  const activeVehicle = useMemo(() => {
    if (vehicles.length === 0) return null;
    return vehicles.find((v) => v.id === settings?.activeVehicleId) || vehicles[0];
  }, [vehicles, settings?.activeVehicleId]);

  const ensureActiveVehicleExists = useCallback(async (): Promise<VehicleProfile> => {
    if (activeVehicle) return activeVehicle;
    if (!user) throw new Error('User not signed in.');
    const created = await createVehicleProfile(user.uid, {
      manufacturer: 'RAMTi',
      model: 'Test Vehicle',
      year: 2024,
      engineType: '2.0L DOHC I4',
      fuelType: 'Gasoline',
      notes: 'Created for monitoring session',
    });
    setVehicles((prev) => [created, ...prev]);
    await updateUserSettings(user.uid, { activeVehicleId: created.id });
    setSettings((prev) => (prev ? { ...prev, activeVehicleId: created.id } : prev));
    return created;
  }, [activeVehicle, user]);

  // --- Demo Mode Control (Strictly Isolated from Real ECU) ---
  const stopDemoMode = useCallback(() => {
    if (demoTimerRef.current !== null) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    setMonitoringMode(null);
    setIsPaused(false);
    setMonitoringElapsedSec(0);
    setSupportedPids([]);
    setReadings(createInitialReadings());
    setHistoryBuffer([]);
    setAdapterName(null);
    setProtocolName(null);
    setEcuStatus('IDLE');
    setConnectionState(BleObd2Manager.isWebBluetoothSupported() ? 'DISCONNECTED' : 'UNSUPPORTED');
  }, []);

  const startDemoMode = useCallback(() => {
    // Disconnect real BLE adapter if connected
    bleManagerRef.current?.disconnect();
    if (demoTimerRef.current !== null) {
      window.clearInterval(demoTimerRef.current);
    }
    demoSimulatorRef.current.reset();
    welcomeSpokenForSessionRef.current = false;

    setAdapterError(null);
    setMonitoringMode('demo');
    setIsPaused(false);
    setMonitoringElapsedSec(0);
    setHistoryBuffer([]);
    setAdapterName('RAMTi Virtual OBD2 Simulator');
    setProtocolName('ISO 15765-4 CAN (Simulated)');
    setEcuStatus('VALIDATED');
    setSupportedPids(DEMO_SUPPORTED_PIDS);
    setReadings(demoSimulatorRef.current.generateFrame());
    setConnectModalOpen(false);

    demoTimerRef.current = window.setInterval(() => {
      setReadings((prev) => {
        if (monitoringModeRef.current !== 'demo') return prev;
        return demoSimulatorRef.current.generateFrame();
      });
    }, settingsRef.current?.pollingIntervalMs || 500);
  }, []);

  const handleConnectBle = useCallback(async (): Promise<{ ok: boolean; reason?: string }> => {
    if (monitoringModeRef.current === 'demo') {
      stopDemoMode();
    }
    welcomeSpokenForSessionRef.current = false;
    setMonitoringElapsedSec(0);
    setHistoryBuffer([]);
    setReadings(createInitialReadings());
    const ok = await bleManagerRef.current!.connect();
    if (ok) {
      setConnectModalOpen(false);
      return { ok: true };
    }
    return {
      ok: false,
      reason: adapterError || 'Unable to establish BLE OBD2 ECU communication.',
    };
  }, [adapterError, stopDemoMode]);

  const handleDisconnect = useCallback(async () => {
    if (activeSession && user) {
      // Finalize open session cleanly
      const pending = sessionSamplesBufferRef.current.splice(0, 100);
      if (pending.length > 0) {
        await appendTelemetryChunk(
          user.uid,
          activeSession.id,
          chunkSeqRef.current,
          activeSession.mode,
          pending,
        ).catch(() => undefined);
      }
      const m = sessionMetricsRef.current;
      await updateSessionProgress(
        user.uid,
        activeSession.id,
        {
          durationSec: monitoringElapsedSec,
          sampleCount: totalSavedSamplesRef.current,
          supportedPids: supportedPidsRef.current,
          maxRpm: m.maxRpm,
          maxSpeedKmh: m.maxSpeedKmh,
          maxCoolantC: m.maxCoolantC > -40 ? m.maxCoolantC : undefined,
          avgVoltage: m.voltageCount > 0 ? m.voltageSum / m.voltageCount : undefined,
          avgLoadPct: m.loadCount > 0 ? m.loadSum / m.loadCount : undefined,
        },
        true,
      ).catch(() => undefined);
      setActiveSession(null);
      const updated = await listMonitoringSessions(user.uid).catch(() => sessions);
      setSessions(updated);
    }

    if (monitoringModeRef.current === 'demo') {
      stopDemoMode();
    } else {
      bleManagerRef.current?.disconnect();
      setMonitoringMode(null);
      setIsPaused(false);
      setMonitoringElapsedSec(0);
      setReadings(createInitialReadings());
      setHistoryBuffer([]);
    }
  }, [activeSession, monitoringElapsedSec, sessions, stopDemoMode, user]);

  // --- Pause / Resume ---
  const handlePause = useCallback((): { ok: boolean; reason?: string } => {
    if (monitoringModeRef.current === 'demo') {
      if (demoTimerRef.current !== null) {
        window.clearInterval(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      setIsPaused(true);
      return { ok: true };
    }
    if (connectionStateRef.current === 'MONITORING' && bleManagerRef.current) {
      bleManagerRef.current.pauseMonitoring();
      setIsPaused(true);
      return { ok: true };
    }
    return { ok: false, reason: 'No active monitoring session to pause.' };
  }, []);

  const handleResume = useCallback((): { ok: boolean; reason?: string } => {
    if (monitoringModeRef.current === 'demo') {
      setIsPaused(false);
      if (demoTimerRef.current === null) {
        demoTimerRef.current = window.setInterval(() => {
          setReadings(demoSimulatorRef.current.generateFrame());
        }, settingsRef.current?.pollingIntervalMs || 500);
      }
      return { ok: true };
    }
    if (bleManagerRef.current?.resumeMonitoring()) {
      setIsPaused(false);
      return { ok: true };
    }
    return { ok: false, reason: 'No active vehicle connection to resume.' };
  }, []);

  // --- Session Recording ---
  const handleStartRecording = async () => {
    if (!user || !monitoringMode) return;
    try {
      setStorageError(null);
      const vehicle = await ensureActiveVehicleExists();
      sessionSamplesBufferRef.current = [];
      chunkSeqRef.current = 0;
      totalSavedSamplesRef.current = 0;
      sessionMetricsRef.current = {
        maxRpm: 0,
        maxSpeedKmh: 0,
        maxCoolantC: -40,
        voltageSum: 0,
        voltageCount: 0,
        loadSum: 0,
        loadCount: 0,
      };
      const sess = await startMonitoringSession(
        user.uid,
        vehicle,
        monitoringMode,
        supportedPids,
      );
      setActiveSession(sess);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Unable to start recording session.');
    }
  };

  const handleStopRecording = async () => {
    if (!user || !activeSession) return;
    try {
      setStorageError(null);
      while (sessionSamplesBufferRef.current.length > 0) {
        const batch = sessionSamplesBufferRef.current.splice(0, 100);
        const seq = chunkSeqRef.current;
        chunkSeqRef.current += 1;
        await appendTelemetryChunk(user.uid, activeSession.id, seq, activeSession.mode, batch);
      }
      const m = sessionMetricsRef.current;
      await updateSessionProgress(
        user.uid,
        activeSession.id,
        {
          durationSec: monitoringElapsedSec,
          sampleCount: totalSavedSamplesRef.current,
          supportedPids,
          maxRpm: m.maxRpm,
          maxSpeedKmh: m.maxSpeedKmh,
          maxCoolantC: m.maxCoolantC > -40 ? m.maxCoolantC : undefined,
          avgVoltage: m.voltageCount > 0 ? m.voltageSum / m.voltageCount : undefined,
          avgLoadPct: m.loadCount > 0 ? m.loadSum / m.loadCount : undefined,
        },
        true,
      );
      setActiveSession(null);
      const updated = await listMonitoringSessions(user.uid);
      setSessions(updated);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to save session.');
    }
  };

  // --- Voice Assistant Command Execution ---
  const handleVoiceCommandText = useCallback(async (text: string) => {
    const lang = settingsRef.current?.language || 'en-US';
    setVoiceError(null);
    setVoiceMessages((prev) => [
      ...prev,
      {
        id: `u_${Date.now()}`,
        role: 'user',
        text,
        timestamp: Date.now(),
        language: lang,
      },
    ]);
    setVoiceState('PROCESSING');

    const result = await processVoiceCommand(text, {
      language: lang,
      units: settingsRef.current?.units || 'metric',
      connectionState: connectionStateRef.current,
      ecuStatus: ecuStatusRef.current,
      mode: monitoringModeRef.current,
      supportedPids: supportedPidsRef.current,
      readings: readingsRef.current,
      actions: {
        startMonitoring: async () => {
          if (monitoringModeRef.current === 'real' && connectionStateRef.current === 'MONITORING') {
            return { ok: true };
          }
          setConnectModalOpen(true);
          return handleConnectBle();
        },
        pauseMonitoring: handlePause,
        resumeMonitoring: handleResume,
        disconnectVehicle: () => {
          if (!monitoringModeRef.current && connectionStateRef.current !== 'MONITORING') {
            return { ok: false, reason: 'No vehicle is connected.' };
          }
          void handleDisconnect();
          return { ok: true };
        },
        navigate: (tab) => setActiveTab(tab),
      },
    });

    setVoiceMessages((prev) => [
      ...prev,
      {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        role: 'assistant',
        text: result.reply,
        timestamp: Date.now(),
        language: lang,
      },
    ]);

    if (settingsRef.current?.voiceEnabled) {
      speechCtrlRef.current.speak(result.reply, {
        language: lang,
        rate: settingsRef.current.voiceRate,
        pitch: settingsRef.current.voicePitch,
        onStart: () => setVoiceState('SPEAKING'),
        onEnd: () => setVoiceState('IDLE'),
        onError: (errMsg) => {
          setVoiceError(errMsg);
          setVoiceState('IDLE');
        },
      });
    } else {
      setVoiceState('IDLE');
    }
  }, [handleConnectBle, handleDisconnect, handlePause, handleResume]);

  const handleToggleListening = async () => {
    if (voiceState === 'LISTENING') {
      speechCtrlRef.current.stopListening();
      setVoiceState('IDLE');
      return;
    }

    setVoiceError(null);
    const perm = await speechCtrlRef.current.requestMicPermission();
    if (!perm.ok) {
      setVoiceState('ERROR');
      setVoiceError(perm.error || 'Microphone permission denied.');
      return;
    }

    const lang = settings?.language || 'en-US';
    speechCtrlRef.current.startListening(lang, {
      onStart: () => {
        setVoiceState('LISTENING');
        setInterimTranscript('');
      },
      onInterim: setInterimTranscript,
      onFinal: (transcript) => {
        setInterimTranscript('');
        void handleVoiceCommandText(transcript);
      },
      onError: (msg) => {
        setVoiceState('ERROR');
        setVoiceError(msg);
      },
      onEnd: () => {
        setInterimTranscript('');
        setVoiceState((prev) => (prev === 'LISTENING' ? 'IDLE' : prev));
      },
    });
  };

  // --- Settings & Profile Updaters ---
  const handleUpdateSettings = async (
    patch: Partial<Omit<UserSettings, 'uid' | 'createdAt' | 'updatedAt'>>,
  ) => {
    if (!user) return;
    setSettings((prev) => (prev ? { ...prev, ...patch } : prev));
    try {
      await updateUserSettings(user.uid, patch);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleAddVehicle = async (input: {
    manufacturer: string;
    model: string;
    year: number;
    engineType: string;
    fuelType: FuelType;
    notes: string;
  }) => {
    if (!user) return;
    const created = await createVehicleProfile(user.uid, input);
    setVehicles((prev) => [created, ...prev]);
    await handleUpdateSettings({ activeVehicleId: created.id });
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    if (!user) return;
    await deleteVehicleProfile(user.uid, vehicleId);
    setVehicles((prev) => prev.filter((v) => v.id !== vehicleId));
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!user) return;
    await deleteMonitoringSession(user.uid, sessionId);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  };

  const handleConnectGmail = async () => {
    setGmailConnecting(true);
    setGmailAuthNotice(null);
    try {
      const token = await connectGmailToCurrentAccount();
      setGmailToken(token);
    } catch (err) {
      setGmailAuthNotice(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked. Allow pop-ups and try again.',
      );
    } finally {
      setGmailConnecting(false);
    }
  };

  const handleEmailSessionReport = (sess: MonitoringSession) => {
    const provenance = sess.mode === 'demo' ? 'DEMO SIMULATION' : 'REAL VEHICLE ECU';
    const reportLines = [
      'RAMTi AUTOSYNC — Vehicle Monitoring Report',
      'Ruben AutoMotive Modern Technology Innovation',
      '--------------------------------------------------',
      `Vehicle: ${sess.vehicleLabel}`,
      `Data Provenance: ${provenance}`,
      `Session Duration: ${formatDuration(sess.durationSec)}`,
      `Validated Samples: ${sess.sampleCount}`,
      `Peak RPM: ${sess.maxRpm !== undefined ? `${Math.round(sess.maxRpm)} rpm` : 'N/A'}`,
      `Peak Speed: ${sess.maxSpeedKmh !== undefined ? `${Math.round(sess.maxSpeedKmh)} km/h` : 'N/A'}`,
      `Peak Coolant Temp: ${sess.maxCoolantC !== undefined ? `${Math.round(sess.maxCoolantC)} °C` : 'N/A'}`,
      `Average Control Voltage: ${sess.avgVoltage !== undefined ? `${sess.avgVoltage.toFixed(2)} V` : 'N/A'}`,
      `Supported PIDs: ${sess.supportedPids.join(', ') || 'None recorded'}`,
    ];

    setGmailDraft({
      to: user?.email || '',
      subject: `RAMTi AUTOSYNC Report — ${sess.vehicleLabel} (${provenance})`,
      body: reportLines.join('\n'),
    });
    setActiveTab('gmail');
  };

  const handleLogout = async () => {
    await handleDisconnect();
    clearCachedGmailAccessToken();
    setGmailToken(null);
    await signOut(auth);
    setEntryScreen('intro');
  };

  // --- Loading Gate ---
  if (!authReady) {
    return (
      <div className="min-h-screen carbon-surface flex flex-col items-center justify-center text-slate-200 gap-4">
        <RamtiLogo customLogoUrl={customLogoUrl} size="lg" />
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
          <span>Initializing RAMTi AUTOSYNC...</span>
        </div>
      </div>
    );
  }

  // --- Unauthenticated Sequence: Intro -> Auth ---
  if (!user) {
    if (entryScreen === 'intro') {
      return (
        <>
          <IntroPanel
            customLogoUrl={customLogoUrl}
            onGetStarted={() => {
              setAuthMode('register');
              setEntryScreen('auth');
            }}
            onLogin={() => {
              setAuthMode('login');
              setEntryScreen('auth');
            }}
          />
          <OfflineIndicator />
        </>
      );
    }
    return (
      <>
        <AuthScreen
          initialMode={authMode}
          customLogoUrl={customLogoUrl}
          onBackToIntro={() => setEntryScreen('intro')}
          onGoogleAuthenticated={(token) => setGmailToken(token)}
        />
        <OfflineIndicator />
      </>
    );
  }

  const units = settings?.units || 'metric';
  const language: AppLanguage = settings?.language || 'en-US';
  const isMonitoringLive =
    monitoringMode === 'demo' ||
    (monitoringMode === 'real' && connectionState === 'MONITORING');

  return (
    <div
      className={`min-h-screen flex flex-col md:flex-row transition-colors ${
        settings?.theme === 'light'
          ? 'light-surface text-slate-900'
          : 'carbon-surface text-slate-100'
      }`}
    >
      {/* Tablet/Desktop Left Navigation Rail */}
      <aside className="hidden md:flex md:w-60 lg:w-64 shrink-0 flex-col justify-between border-r border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-[#0B1018]/95 backdrop-blur-md">
        <div className="p-4 space-y-6">
          <RamtiLogo customLogoUrl={customLogoUrl} size="sm" showWordmark />

          <nav className="space-y-1" aria-label="Primary Cockpit Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
          <PWAInstallButton compact />
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            <div className="font-semibold text-slate-700 dark:text-slate-300 truncate">
              {settings?.displayName || user.email}
            </div>
            <div className="truncate">{user.email}</div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Permanent Visible DEMO MODE Banner whenever simulation is active */}
        {monitoringMode === 'demo' && (
          <div
            role="status"
            className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-bold tracking-wide flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-2">
              <FlaskConical className="h-4 w-4 shrink-0" />
              DEMO MODE ACTIVE — SIMULATED VEHICLE TELEMETRY (NOT REAL ECU DATA)
            </span>
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              className="rounded-md bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-slate-900 whitespace-nowrap cursor-pointer"
            >
              Exit Demo
            </button>
          </div>
        )}

        {/* Top Cockpit Status Area */}
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-[#0B1018]/90 backdrop-blur-md px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="md:hidden">
                <RamtiLogo customLogoUrl={customLogoUrl} size="sm" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                  <span className="truncate">
                    {activeVehicle
                      ? `${activeVehicle.year} ${activeVehicle.manufacturer} ${activeVehicle.model}`
                      : 'No Vehicle Selected'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  <span>
                    Adapter:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {monitoringMode === 'demo' ? 'SIMULATOR' : connectionState}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    ECU:{' '}
                    <strong
                      className={
                        ecuStatus === 'VALIDATED'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }
                    >
                      {ecuStatus}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Session: <strong>{formatDuration(monitoringElapsedSec)}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isMonitoringLive && (
                <button
                  type="button"
                  onClick={() => (isPaused ? handleResume() : handlePause())}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setConnectModalOpen(true)}
                className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer ${
                  isMonitoringLive
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-blue-600 hover:bg-blue-500'
                }`}
              >
                <Bluetooth className="h-4 w-4 shrink-0" />
                <span>{isMonitoringLive ? 'Connection' : 'Connect Vehicle'}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="hidden sm:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Toggle fullscreen cockpit"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Open settings"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Active Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {!isMonitoringLive && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      Cockpit Standby — Ready for Vehicle Connection
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Connect a compatible BLE ELM327 adapter to discover ECU-supported sensors, or start isolated Demo Mode to test gauges and voice commands.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConnectModalOpen(true)}
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
                    >
                      <Bluetooth className="h-4 w-4" />
                      <span>Connect BLE Adapter</span>
                    </button>
                    <button
                      type="button"
                      onClick={startDemoMode}
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                    >
                      <FlaskConical className="h-4 w-4" />
                      <span>Start Demo Mode</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Main 6 Automotive Gauges */}
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Primary Instrumentation
                  </h2>
                  <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                    {supportedPids.length > 0
                      ? `${supportedPids.length} ECU PIDs Active`
                      : 'Awaiting ECU Discovery'}
                  </span>
                </div>
                <CockpitGauges readings={readings} units={units} />
              </section>

              {/* Compact Extended Sensors Strip */}
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Extended Engine Sensors
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('live-data')}
                    className="text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline cursor-pointer"
                  >
                    Open Full Matrix
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {EXTENDED_PIDS.slice(0, 5).map((pid) => {
                    const def = PID_CATALOG[pid];
                    const r = readings[pid];
                    const formatted = formatReadingDisplay(r, units);
                    return (
                      <div
                        key={pid}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-3"
                      >
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                          {def.shortName}
                        </div>
                        <div className="mt-1 font-mono-tabular text-sm font-bold text-slate-900 dark:text-white truncate">
                          {formatted.valueText}{' '}
                          <span className="text-[11px] font-normal text-slate-400">
                            {formatted.unitText}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Quick Live Waveform Preview */}
              <LiveCharts
                history={historyBuffer}
                readings={readings}
                supportedPids={supportedPids}
                units={units}
                durationSec={monitoringElapsedSec}
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => void toggleFullscreen()}
              />
            </div>
          )}

          {activeTab === 'vehicle' && (
            <VehicleManagerView
              vehicles={vehicles}
              activeVehicleId={activeVehicle?.id || ''}
              discoveredPids={supportedPids}
              onSelectVehicle={(id) => void handleUpdateSettings({ activeVehicleId: id })}
              onAddVehicle={handleAddVehicle}
              onDeleteVehicle={handleDeleteVehicle}
            />
          )}

          {activeTab === 'live-data' && (
            <LiveDataGrid
              readings={readings}
              supportedPids={supportedPids}
              units={units}
            />
          )}

          {activeTab === 'graphs' && (
            <LiveCharts
              history={historyBuffer}
              readings={readings}
              supportedPids={supportedPids}
              units={units}
              durationSec={monitoringElapsedSec}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => void toggleFullscreen()}
            />
          )}

          {activeTab === 'voice' && (
            <VoiceAssistantView
              voiceState={voiceState}
              voiceError={voiceError}
              interimTranscript={interimTranscript}
              messages={voiceMessages}
              language={language}
              voiceEnabled={settings?.voiceEnabled ?? true}
              onToggleListening={() => void handleToggleListening()}
              onStopSpeaking={() => {
                speechCtrlRef.current.stopSpeaking();
                setVoiceState('IDLE');
              }}
              onSubmitTextCommand={(txt) => void handleVoiceCommandText(txt)}
              onChangeLanguage={(lang) => void handleUpdateSettings({ language: lang })}
              onToggleVoiceOutput={() =>
                void handleUpdateSettings({ voiceEnabled: !(settings?.voiceEnabled ?? true) })
              }
            />
          )}

          {activeTab === 'history' && (
            <SessionHistoryView
              sessions={sessions}
              activeSession={activeSession}
              canRecord={isMonitoringLive}
              recordingMode={monitoringMode}
              units={units}
              storageError={storageError}
              onStartRecording={handleStartRecording}
              onStopRecording={handleStopRecording}
              onLoadTelemetry={(sessionId) => loadSessionTelemetry(user.uid, sessionId)}
              onDeleteSession={handleDeleteSession}
              onEmailSession={handleEmailSessionReport}
            />
          )}

          {activeTab === 'gmail' && (
            <GmailWorkspaceView
              accessToken={gmailToken}
              isConnecting={gmailConnecting}
              authNotice={gmailAuthNotice}
              initialDraft={gmailDraft}
              onClearInitialDraft={() => setGmailDraft(null)}
              onConnectGmail={handleConnectGmail}
              onTokenExpired={() => {
                clearCachedGmailAccessToken();
                setGmailToken(null);
              }}
            />
          )}

          {activeTab === 'settings' && settings && (
            <SettingsView
              user={user}
              settings={settings}
              customLogoUrl={customLogoUrl}
              onUpdateSettings={handleUpdateSettings}
              onUploadLogo={async (file) => {
                const url = await saveCustomBrandLogo(file);
                setCustomLogoUrl(url);
              }}
              onResetLogo={() => {
                clearCustomBrandLogo();
                setCustomLogoUrl(null);
              }}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Ergonomic Navigation Bar (<= 15% viewport height) */}
      <nav
        aria-label="Mobile Cockpit Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1018]/95 backdrop-blur-md grid grid-cols-8 items-center h-16 px-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
                active ? 'text-blue-600 dark:text-cyan-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="text-[9px] font-medium truncate max-w-full px-0.5">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Connect Vehicle Modal */}
      <BluetoothConnectModal
        isOpen={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        connectionState={connectionState}
        ecuStatus={ecuStatus}
        mode={monitoringMode}
        adapterName={adapterName}
        protocolName={protocolName}
        supportedPids={supportedPids}
        errorMessage={adapterError}
        logs={adapterLogs}
        onConnectBle={() => void handleConnectBle()}
        onStartDemo={startDemoMode}
        onDisconnect={() => void handleDisconnect()}
      />

      <OfflineIndicator />
    </div>
  );
}
