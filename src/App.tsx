import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Activity,
  Bluetooth,
  Calendar,
  Car,
  FlaskConical,
  Gauge,
  History,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  Mail,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Rows3,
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
  convertMetricValue,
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
import { CalendarWorkspaceView } from './components/CalendarWorkspaceView';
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
import {
  applyTheme,
  Button,
  Card,
  cn,
  getSavedDensity,
  getSavedThemeSkin,
  saveDensity,
  saveThemeSkin,
  SectionHeader,
  StatTile,
  StatusPill,
  TabBar,
  THEMES,
  type CockpitDensity,
  type ThemeId,
} from './ui';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: LucideIcon }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'vehicle', label: 'Vehicle', icon: Car },
  { id: 'live-data', label: 'Live Data', icon: Gauge },
  { id: 'graphs', label: 'Graphs', icon: Activity },
  { id: 'voice', label: 'Voice AI', icon: Mic },
  { id: 'history', label: 'History', icon: History },
  { id: 'gmail', label: 'Gmail', icon: Mail },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  // --- Auth & Entry Routing ---
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [entryScreen, setEntryScreen] = useState<'intro' | 'auth'>('intro');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(() => getCustomBrandLogo());
  const [themeSkin, setThemeSkin] = useState<ThemeId>(() => getSavedThemeSkin());
  const [density, setDensity] = useState<CockpitDensity>(() => getSavedDensity());
  const [clockNow, setClockNow] = useState<Date>(() => new Date());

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

  // --- Theme & Skin Sync ---
  useEffect(() => {
    const theme = settings?.theme || 'dark';
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings?.theme]);

  useEffect(() => {
    applyTheme(themeSkin);
    saveThemeSkin(themeSkin);
  }, [themeSkin]);

  useEffect(() => {
    saveDensity(density);
  }, [density]);

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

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
  const handleVoiceCommandText = useCallback(
    async (text: string) => {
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
            if (
              monitoringModeRef.current === 'real' &&
              connectionStateRef.current === 'MONITORING'
            ) {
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
    },
    [handleConnectBle, handleDisconnect, handlePause, handleResume],
  );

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

  const units = settings?.units || 'metric';
  const extendedSparklines = useMemo(() => {
    const map = {} as Partial<Record<PidCode, number[]>>;
    const recent = historyBuffer.slice(-24);
    for (const pid of EXTENDED_PIDS.slice(0, 5)) {
      const pts: number[] = [];
      for (const sample of recent) {
        const val = sample.values[pid];
        if (typeof val === 'number' && Number.isFinite(val)) {
          pts.push(convertMetricValue(pid, val, units));
        }
      }
      if (pts.length >= 2) {
        map[pid] = pts;
      }
    }
    return map;
  }, [historyBuffer, units]);

  // --- Loading Gate ---
  if (!authReady) {
    return (
      <div className="app-bg app-weave flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-ink">
        <RamtiLogo customLogoUrl={customLogoUrl} size="lg" />
        <div className="flex items-center gap-2 text-body text-ink-2">
          <Loader2 className="h-4 w-4 animate-spin text-accent" />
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

  const language: AppLanguage = settings?.language || 'en-US';
  const isMonitoringLive =
    monitoringMode === 'demo' ||
    (monitoringMode === 'real' && connectionState === 'MONITORING');

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];
  const vehicleLabel = activeVehicle
    ? `${activeVehicle.year} ${activeVehicle.manufacturer} ${activeVehicle.model}`
    : 'No Vehicle Selected';
  const adapterLabel = monitoringMode === 'demo' ? 'SIMULATOR' : connectionState;
  const connectionTone = isMonitoringLive
    ? 'ok'
    : connectionState === 'UNSUPPORTED'
      ? 'neutral'
      : connectionState === 'ERROR'
        ? 'danger'
        : 'neutral';
  const connectionLabel = isMonitoringLive
    ? isPaused
      ? 'Paused'
      : 'Connected'
    : connectionState === 'UNSUPPORTED'
      ? 'No BLE'
      : monitoringMode === null && connectionState === 'DISCONNECTED'
        ? 'Offline'
        : connectionState.charAt(0) + connectionState.slice(1).toLowerCase();

  const isCompact = density === 'compact';

  const clockTime = clockNow.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const clockDate = clockNow
    .toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short' })
    .toUpperCase();

  const activeAlertCount = ALL_PIDS.reduce((count, pid) => {
    const r = readings[pid];
    if (r.status !== 'VALID') return count;
    return formatReadingDisplay(r, units).isAlert ? count + 1 : count;
  }, 0);

  return (
    <div className="app-bg app-weave min-h-dvh text-ink">
      <div className="relative z-10 flex min-h-dvh">
        {/* Adaptive Rail: Compact keeps 68px icon rail through lg (tablet landscape) & 212px at xl; Standard uses 76px/240px */}
        <aside
          className={cn(
            'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface/70 backdrop-blur-md md:flex',
            isCompact ? 'w-[68px] xl:w-[212px]' : 'w-[76px] lg:w-[240px]',
          )}
        >
          <div
            className={cn(
              'flex shrink-0 items-center justify-center border-b border-line px-3 [@media(max-height:520px)]:h-12',
              isCompact ? 'h-13 xl:justify-start xl:px-4' : 'h-16 lg:justify-start lg:px-4',
            )}
          >
            <div className={isCompact ? 'xl:hidden' : 'lg:hidden'}>
              <RamtiLogo customLogoUrl={customLogoUrl} size="sm" />
            </div>
            <div className={isCompact ? 'hidden xl:block' : 'hidden lg:block'}>
              <RamtiLogo customLogoUrl={customLogoUrl} size="sm" showWordmark />
            </div>
          </div>

          <div
            className={cn(
              'flex-1 overflow-y-auto px-2',
              isCompact ? 'py-2 xl:px-3' : 'py-3 lg:px-3',
            )}
          >
            <div
              className={cn(
                'micro mb-2 hidden px-2 text-ink-3',
                isCompact ? 'xl:block' : 'lg:block',
              )}
            >
              Cockpit
            </div>
            <TabBar
              variant="rail"
              ariaLabel="Primary Cockpit Navigation"
              items={NAV_ITEMS}
              value={activeTab}
              onChange={(id) => setActiveTab(id as NavTab)}
              className={cn(
                'px-0 [&>button]:justify-center [&>button>span]:hidden',
                isCompact
                  ? 'xl:[&>button]:justify-start xl:[&>button>span]:inline'
                  : 'lg:[&>button]:justify-start lg:[&>button>span]:inline',
              )}
            />
          </div>

          <div className="shrink-0 border-t border-line p-2.5 [@media(max-height:520px)]:p-2">
            <div className={isCompact ? 'hidden xl:block' : 'hidden lg:block'}>
              <PWAInstallButton compact />
            </div>
            <div
              className={cn(
                'mt-2.5 hidden [@media(max-height:520px)]:mt-1.5',
                isCompact ? 'xl:block' : 'lg:block',
              )}
            >
              <div className="truncate text-micro text-ink-3">Signed in</div>
              <div className="truncate text-body font-medium text-ink">
                {settings?.displayName || user.email}
              </div>
              <div className="truncate text-micro normal-case tracking-normal text-ink-3">
                {user.email}
              </div>
            </div>
          </div>
        </aside>

        {/* Content column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Demo provenance banner */}
          {monitoringMode === 'demo' && (
            <div
              role="status"
              className={cn(
                'flex items-center justify-between gap-3 border-b border-warn/30 bg-warn-soft px-3.5 text-warn',
                isCompact ? 'py-1.5' : 'py-2',
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate text-micro font-semibold uppercase leading-snug tracking-[0.04em]">
                  DEMO MODE — SIMULATED TELEMETRY (NOT REAL ECU)
                </span>
              </span>
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0 border-warn/40 bg-surface text-warn"
                onClick={() => void handleDisconnect()}
              >
                Exit Demo
              </Button>
            </div>
          )}

          {/* Top cockpit status bar */}
          <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md">
            <div
              className={cn(
                'mx-auto w-full [@media(max-height:520px)]:py-1',
                isCompact
                  ? 'max-w-[1400px] px-3 py-1.5 sm:px-4'
                  : 'max-w-[1240px] px-4 py-2',
              )}
            >
              <div className="flex items-center gap-2">
                <div className="shrink-0 md:hidden">
                  <RamtiLogo customLogoUrl={customLogoUrl} size="sm" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="micro shrink-0 text-ink-3">{activeNav.label}</span>
                    {!isCompact && <span className="hidden text-ink-3 sm:inline">·</span>}
                    <span
                      className={cn(
                        'truncate font-display font-semibold text-ink',
                        isCompact ? 'text-body sm:text-title' : 'block text-title',
                      )}
                    >
                      {vehicleLabel}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  {/* Live cockpit clock on wider screens */}
                  <div className="hidden flex-col items-end pr-1 leading-tight lg:flex">
                    <span className="tabular text-body font-semibold text-ink">{clockTime}</span>
                    <span className="tabular text-[9px] tracking-[0.12em] text-ink-3">
                      {clockDate}
                    </span>
                  </div>

                  {/* Instant 5-Skin Swatch Switcher */}
                  <div
                    role="group"
                    aria-label="Cockpit Skin Preset"
                    className="hidden items-center gap-1 rounded-full border border-line bg-inset p-1 md:flex"
                  >
                    {THEMES.map((t) => {
                      const active = themeSkin === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setThemeSkin(t.id)}
                          title={t.label}
                          aria-label={`Select ${t.label} skin`}
                          aria-pressed={active}
                          className={cn(
                            'h-4 w-4 rounded-full border transition-transform duration-150 focus-visible:outline-none',
                            active
                              ? 'scale-110 border-ink shadow-e1'
                              : 'border-line-strong opacity-75 hover:scale-105 hover:opacity-100',
                          )}
                          style={{ background: t.swatch }}
                        />
                      );
                    })}
                  </div>

                  {/* Instant Compact / Standard density toggle */}
                  <Button
                    variant="secondary"
                    size={isCompact ? 'sm' : 'md'}
                    icon={isCompact ? LayoutGrid : Rows3}
                    onClick={() => setDensity((d) => (d === 'compact' ? 'standard' : 'compact'))}
                    aria-label={isCompact ? 'Switch to Standard view' : 'Switch to Compact view'}
                    title={
                      isCompact
                        ? 'Compact layout active — switch to Standard'
                        : 'Standard layout active — switch to Compact'
                    }
                    className="sm:hidden"
                  />
                  <Button
                    variant="secondary"
                    size={isCompact ? 'sm' : 'md'}
                    icon={isCompact ? LayoutGrid : Rows3}
                    onClick={() => setDensity((d) => (d === 'compact' ? 'standard' : 'compact'))}
                    title={
                      isCompact
                        ? 'Compact layout active — switch to Standard'
                        : 'Standard layout active — switch to Compact'
                    }
                    className="hidden sm:inline-flex"
                  >
                    {isCompact ? 'Compact' : 'Standard'}
                  </Button>

                  {isMonitoringLive && (
                    <>
                      <span className="sm:hidden">
                        <Button
                          variant="secondary"
                          size={isCompact ? 'sm' : 'md'}
                          icon={isPaused ? Play : Pause}
                          aria-label={isPaused ? 'Resume monitoring' : 'Pause monitoring'}
                          title={isPaused ? 'Resume' : 'Pause'}
                          onClick={() => (isPaused ? handleResume() : handlePause())}
                        />
                      </span>
                      <span className="hidden sm:inline-flex">
                        <Button
                          variant="secondary"
                          size={isCompact ? 'sm' : 'md'}
                          icon={isPaused ? Play : Pause}
                          onClick={() => (isPaused ? handleResume() : handlePause())}
                        >
                          {isPaused ? 'Resume' : 'Pause'}
                        </Button>
                      </span>
                    </>
                  )}

                  <span className="sm:hidden">
                    <Button
                      variant="primary"
                      size={isCompact ? 'sm' : 'md'}
                      icon={Bluetooth}
                      onClick={() => setConnectModalOpen(true)}
                      aria-label={isMonitoringLive ? 'Connection' : 'Connect Vehicle'}
                    />
                  </span>
                  <span className="hidden sm:inline-flex">
                    <Button
                      variant="primary"
                      size={isCompact ? 'sm' : 'md'}
                      icon={Bluetooth}
                      onClick={() => setConnectModalOpen(true)}
                    >
                      {isMonitoringLive ? 'Connection' : 'Connect Vehicle'}
                    </Button>
                  </span>

                  <span className="hidden md:inline-flex">
                    <Button
                      variant="secondary"
                      size={isCompact ? 'sm' : 'md'}
                      icon={isFullscreen ? Minimize2 : Maximize2}
                      aria-label="Toggle fullscreen cockpit"
                      title="Toggle fullscreen cockpit"
                      onClick={() => void toggleFullscreen()}
                    />
                  </span>

                  <span className="hidden sm:inline-flex">
                    <Button
                      variant="secondary"
                      size={isCompact ? 'sm' : 'md'}
                      icon={SlidersHorizontal}
                      aria-label="Open settings"
                      title="Open settings"
                      onClick={() => setActiveTab('settings')}
                    />
                  </span>
                </div>
              </div>

              {/* Connection + adapter readout */}
              <div
                className={cn(
                  'flex flex-wrap items-center gap-x-3 gap-y-0.5 [@media(max-height:520px)]:mt-0.5',
                  isCompact ? 'mt-1' : 'mt-1.5',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="hidden sm:inline-flex">
                    <StatusPill label={connectionLabel} tone={connectionTone} />
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-1.5 w-1.5 shrink-0 rounded-full sm:hidden',
                      connectionTone === 'ok'
                        ? 'bg-ok'
                        : connectionTone === 'danger'
                          ? 'bg-danger'
                          : 'bg-ink-3',
                    )}
                  />
                  <span className="tabular whitespace-nowrap text-micro tracking-normal text-ink-3 sm:hidden">
                    {connectionLabel}
                  </span>
                  <span className="tabular whitespace-nowrap text-micro tracking-normal text-ink-3">
                    Adapter {adapterLabel}
                  </span>
                </span>

                <span className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      'tabular whitespace-nowrap text-micro tracking-normal',
                      ecuStatus === 'VALIDATED' ? 'text-ok' : 'text-ink-3',
                    )}
                  >
                    ECU {ecuStatus}
                  </span>
                  <span className="tabular whitespace-nowrap text-micro tracking-normal text-ink-3">
                    Session {formatDuration(monitoringElapsedSec)}
                  </span>
                </span>
              </div>
            </div>
          </header>

          {/* Active workspace viewport */}
          <main
            className={cn(
              'mx-auto w-full flex-1',
              isCompact
                ? 'max-w-[1400px] px-2.5 py-2.5 sm:px-4 sm:py-3'
                : 'max-w-[1240px] px-4 py-4',
            )}
          >
            <div className={cn('grid grid-cols-12', isCompact ? 'gap-2.5 sm:gap-3' : 'gap-4')}>
              {activeTab === 'dashboard' && isCompact && (
                <>
                  {!isMonitoringLive && (
                    <Card
                      padded={false}
                      className="col-span-12 flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-display text-body font-semibold text-ink">
                          Cockpit Standby
                        </span>
                        <span className="ml-2 hidden text-micro normal-case tracking-normal text-ink-2 sm:inline">
                          Connect a BLE ELM327 adapter or launch isolated Demo Mode.
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          variant="primary"
                          size="sm"
                          icon={Bluetooth}
                          onClick={() => setConnectModalOpen(true)}
                        >
                          Connect BLE
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={FlaskConical}
                          onClick={startDemoMode}
                        >
                          Demo Mode
                        </Button>
                      </div>
                    </Card>
                  )}

                  {/* Left Column (7/12 on lg+): Primary 6 Arc Gauges (2×3 mobile, 3×2 tablet/desktop) */}
                  <section className="col-span-12 flex flex-col gap-2 lg:col-span-7">
                    <SectionHeader
                      title="Primary Instrumentation"
                      icon={Gauge}
                      dense
                      meta={
                        supportedPids.length > 0
                          ? activeAlertCount > 0
                            ? `${supportedPids.length} ECU PIDs · ${activeAlertCount} Alert`
                            : `${supportedPids.length} ECU PIDs Active`
                          : 'Awaiting ECU Discovery'
                      }
                    />
                    <CockpitGauges
                      readings={readings}
                      units={units}
                      history={historyBuffer}
                      compact
                    />
                  </section>

                  {/* Right Column (5/12 on lg+): Extended Engine Sensors + Live Oscilloscope Split */}
                  <div className="col-span-12 flex flex-col gap-2.5 lg:col-span-5">
                    <Card padded={false} className="space-y-2 p-3">
                      <SectionHeader
                        title="Extended Sensors"
                        dense
                        actions={
                          <Button variant="ghost" size="sm" onClick={() => setActiveTab('live-data')}>
                            Full Matrix
                          </Button>
                        }
                      />
                      <div className="grid grid-cols-2 gap-1.5 min-[420px]:grid-cols-3 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
                        {EXTENDED_PIDS.slice(0, 5).map((pid) => {
                          const def = PID_CATALOG[pid];
                          const r = readings[pid];
                          const formatted = formatReadingDisplay(r, units);
                          const isValid =
                            r.status === 'VALID' &&
                            r.numericValue !== null &&
                            Number.isFinite(r.numericValue);
                          const pct = isValid
                            ? (((r.numericValue as number) - def.min) / (def.max - def.min || 1)) *
                              100
                            : null;
                          return (
                            <StatTile
                              key={pid}
                              size="sm"
                              label={def.shortName}
                              value={formatted.valueText}
                              unit={formatted.unitText}
                              progressPct={pct}
                              sparklinePoints={extendedSparklines[pid]}
                              tone={formatted.isAlert ? 'danger' : isValid ? 'accent' : 'default'}
                            />
                          );
                        })}
                      </div>
                    </Card>

                    <LiveCharts
                      history={historyBuffer}
                      readings={readings}
                      supportedPids={supportedPids}
                      units={units}
                      durationSec={monitoringElapsedSec}
                      isFullscreen={isFullscreen}
                      onToggleFullscreen={() => void toggleFullscreen()}
                      compact
                      embedded
                      className="flex-1"
                    />
                  </div>
                </>
              )}

              {activeTab === 'dashboard' && !isCompact && (
                <>
                  {!isMonitoringLive && (
                    <Card className="col-span-12 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <SectionHeader
                        title="Cockpit Standby — Ready for Vehicle Connection"
                        subtitle="Connect a compatible BLE ELM327 adapter to discover ECU-supported sensors, or start isolated Demo Mode to test gauges and voice commands."
                        className="min-w-0 flex-1"
                      />
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <Button
                          variant="primary"
                          icon={Bluetooth}
                          onClick={() => setConnectModalOpen(true)}
                        >
                          Connect BLE Adapter
                        </Button>
                        <Button variant="secondary" icon={FlaskConical} onClick={startDemoMode}>
                          Start Demo Mode
                        </Button>
                      </div>
                    </Card>
                  )}

                  <section className="col-span-12 space-y-3">
                    <SectionHeader
                      title="Primary Instrumentation"
                      icon={Gauge}
                      meta={
                        supportedPids.length > 0
                          ? activeAlertCount > 0
                            ? `${supportedPids.length} ECU PIDs · ${activeAlertCount} Alert`
                            : `${supportedPids.length} ECU PIDs Active`
                          : 'Awaiting ECU Discovery'
                      }
                    />
                    <CockpitGauges readings={readings} units={units} history={historyBuffer} />
                  </section>

                  <Card className="col-span-12 space-y-3">
                    <SectionHeader
                      title="Extended Engine Sensors"
                      dense
                      actions={
                        <Button variant="ghost" size="sm" onClick={() => setActiveTab('live-data')}>
                          Open Full Matrix
                        </Button>
                      }
                    />
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                      {EXTENDED_PIDS.slice(0, 5).map((pid) => {
                        const def = PID_CATALOG[pid];
                        const r = readings[pid];
                        const formatted = formatReadingDisplay(r, units);
                        const isValid =
                          r.status === 'VALID' &&
                          r.numericValue !== null &&
                          Number.isFinite(r.numericValue);
                        const pct = isValid
                          ? (((r.numericValue as number) - def.min) / (def.max - def.min || 1)) *
                            100
                          : null;
                        return (
                          <StatTile
                            key={pid}
                            label={def.shortName}
                            value={formatted.valueText}
                            unit={formatted.unitText}
                            progressPct={pct}
                            sparklinePoints={extendedSparklines[pid]}
                            tone={formatted.isAlert ? 'danger' : isValid ? 'accent' : 'default'}
                          />
                        );
                      })}
                    </div>
                  </Card>

                  <div className="col-span-12">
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
                </>
              )}

              {activeTab === 'vehicle' && (
                <div className="col-span-12">
                  <VehicleManagerView
                    vehicles={vehicles}
                    activeVehicleId={activeVehicle?.id || ''}
                    discoveredPids={supportedPids}
                    compact={isCompact}
                    onSelectVehicle={(id) => void handleUpdateSettings({ activeVehicleId: id })}
                    onAddVehicle={handleAddVehicle}
                    onDeleteVehicle={handleDeleteVehicle}
                  />
                </div>
              )}

              {activeTab === 'live-data' && (
                <div className="col-span-12">
                  <LiveDataGrid
                    readings={readings}
                    supportedPids={supportedPids}
                    units={units}
                    compact={isCompact}
                  />
                </div>
              )}

              {activeTab === 'graphs' && (
                <div className="col-span-12">
                  <LiveCharts
                    history={historyBuffer}
                    readings={readings}
                    supportedPids={supportedPids}
                    units={units}
                    durationSec={monitoringElapsedSec}
                    isFullscreen={isFullscreen}
                    onToggleFullscreen={() => void toggleFullscreen()}
                    compact={isCompact}
                  />
                </div>
              )}

              {activeTab === 'voice' && (
                <div className="col-span-12">
                  <VoiceAssistantView
                    voiceState={voiceState}
                    voiceError={voiceError}
                    interimTranscript={interimTranscript}
                    messages={voiceMessages}
                    language={language}
                    voiceEnabled={settings?.voiceEnabled ?? true}
                    compact={isCompact}
                    onToggleListening={() => void handleToggleListening()}
                    onStopSpeaking={() => {
                      speechCtrlRef.current.stopSpeaking();
                      setVoiceState('IDLE');
                    }}
                    onSubmitTextCommand={(txt) => void handleVoiceCommandText(txt)}
                    onChangeLanguage={(lang) => void handleUpdateSettings({ language: lang })}
                    onToggleVoiceOutput={() =>
                      void handleUpdateSettings({
                        voiceEnabled: !(settings?.voiceEnabled ?? true),
                      })
                    }
                  />
                </div>
              )}

              {activeTab === 'history' && (
                <div className="col-span-12">
                  <SessionHistoryView
                    sessions={sessions}
                    activeSession={activeSession}
                    canRecord={isMonitoringLive}
                    recordingMode={monitoringMode}
                    units={units}
                    storageError={storageError}
                    compact={isCompact}
                    onStartRecording={handleStartRecording}
                    onStopRecording={handleStopRecording}
                    onLoadTelemetry={(sessionId) => loadSessionTelemetry(user.uid, sessionId)}
                    onDeleteSession={handleDeleteSession}
                    onEmailSession={handleEmailSessionReport}
                  />
                </div>
              )}

              {activeTab === 'gmail' && (
                <div className="col-span-12">
                  <GmailWorkspaceView
                    accessToken={gmailToken}
                    isConnecting={gmailConnecting}
                    authNotice={gmailAuthNotice}
                    initialDraft={gmailDraft}
                    compact={isCompact}
                    onClearInitialDraft={() => setGmailDraft(null)}
                    onConnectGmail={handleConnectGmail}
                    onTokenExpired={() => {
                      clearCachedGmailAccessToken();
                      setGmailToken(null);
                    }}
                  />
                </div>
              )}

              {activeTab === 'calendar' && (
                <div className="col-span-12">
                  <CalendarWorkspaceView
                    accessToken={gmailToken}
                    isConnecting={gmailConnecting}
                    authNotice={gmailAuthNotice}
                    activeVehicleLabel={vehicleLabel}
                    compact={isCompact}
                    onConnectWorkspace={handleConnectGmail}
                    onTokenExpired={() => {
                      clearCachedGmailAccessToken();
                      setGmailToken(null);
                    }}
                  />
                </div>
              )}

              {activeTab === 'settings' && settings && (
                <div className="col-span-12">
                  <SettingsView
                    user={user}
                    settings={settings}
                    themeSkin={themeSkin}
                    onChangeThemeSkin={setThemeSkin}
                    density={density}
                    onChangeDensity={setDensity}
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
                </div>
              )}
            </div>

            {/* Bottom dock spacer: keeps the last card clear of the fixed nav */}
            <div aria-hidden="true" className="h-[calc(4.25rem+env(safe-area-inset-bottom))] md:hidden" />
          </main>
        </div>
      </div>

      {/* Mobile bottom dock */}
      <TabBar
        variant="dock"
        ariaLabel="Mobile Cockpit Navigation"
        items={NAV_ITEMS}
        value={activeTab}
        onChange={(id) => setActiveTab(id as NavTab)}
        className="md:hidden"
      />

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
