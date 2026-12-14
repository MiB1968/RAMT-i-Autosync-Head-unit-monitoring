import {
  AppLanguage,
  ConnectionState,
  EcuStatus,
  MeasurementUnits,
  MonitoringMode,
  NavTab,
  PidCode,
  SensorReading,
} from '../../types/ramti';
import { formatReadingDisplay, PID_CATALOG } from '../obd2/pidCatalog';

export interface VoiceCommandContext {
  language: AppLanguage;
  units: MeasurementUnits;
  connectionState: ConnectionState;
  ecuStatus: EcuStatus;
  mode: MonitoringMode | null;
  supportedPids: PidCode[];
  readings: Record<PidCode, SensorReading>;
  actions: {
    startMonitoring: () => Promise<{ ok: boolean; reason?: string }>;
    pauseMonitoring: () => { ok: boolean; reason?: string };
    resumeMonitoring: () => { ok: boolean; reason?: string };
    disconnectVehicle: () => { ok: boolean; reason?: string };
    navigate: (tab: NavTab) => void;
  };
}

export interface VoiceCommandResult {
  reply: string;
  matchedIntent: string;
  succeeded: boolean;
}

function formatSensorReply(
  pid: PidCode,
  ctx: VoiceCommandContext,
  taglish: boolean,
): VoiceCommandResult {
  const def = PID_CATALOG[pid];
  const reading = ctx.readings[pid];
  const modePrefix = ctx.mode === 'demo' ? (taglish ? '[Demo Mode] ' : '[Demo Mode] ') : '';

  if (!reading || reading.status === 'UNAVAILABLE') {
    return {
      matchedIntent: `sensor_${pid}`,
      succeeded: false,
      reply: taglish
        ? `${modePrefix}Hindi pa available ang ${def.name}. Kumonekta muna sa sasakyan o simulan ang monitoring.`
        : `${modePrefix}${def.name} is currently unavailable. Connect to a vehicle and confirm ECU monitoring first.`,
    };
  }

  if (reading.status === 'NOT_SUPPORTED') {
    return {
      matchedIntent: `sensor_${pid}`,
      succeeded: false,
      reply: taglish
        ? `${modePrefix}Hindi suportado ng ECU ng sasakyan ang ${def.name}.`
        : `${modePrefix}${def.name} is not supported by this vehicle's ECU.`,
    };
  }

  if (reading.status === 'STALE_DATA') {
    return {
      matchedIntent: `sensor_${pid}`,
      succeeded: false,
      reply: taglish
        ? `${modePrefix}Lumang data (stale) na ang ${def.name} at naghihintay ng bagong sagot mula sa ECU.`
        : `${modePrefix}${def.name} data is stale and awaiting a fresh ECU response.`,
    };
  }

  if (reading.status !== 'VALID') {
    return {
      matchedIntent: `sensor_${pid}`,
      succeeded: false,
      reply: taglish
        ? `${modePrefix}Walang valid na sagot mula sa ECU para sa ${def.name} (${reading.status.replace(/_/g, ' ')}).`
        : `${modePrefix}No valid ECU response is available for ${def.name} (${reading.status.replace(/_/g, ' ')}).`,
    };
  }

  const formatted = formatReadingDisplay(reading, ctx.units);
  const unitStr = formatted.unitText ? ` ${formatted.unitText}` : '';
  const alertNote = formatted.isAlert
    ? taglish
      ? ' Paalala: lampas ito sa karaniwang threshold.'
      : ' Note: this reading is outside the configured threshold.'
    : '';

  return {
    matchedIntent: `sensor_${pid}`,
    succeeded: true,
    reply: taglish
      ? `${modePrefix}Ang kasalukuyang ${def.name} ay ${formatted.valueText}${unitStr}.${alertNote}`
      : `${modePrefix}Current ${def.name} is ${formatted.valueText}${unitStr}.${alertNote}`,
  };
}

export async function processVoiceCommand(
  rawText: string,
  ctx: VoiceCommandContext,
): Promise<VoiceCommandResult> {
  const text = rawText.trim().toLowerCase();
  const hasTagalogWords =
    /\b(ano|anong|ilan|kamusta|kumusta|simulan|ihinto|itigil|ipagpatuloy|pakita|ipakita|sasakyan|baterya|temperatura|bilis|konekta|diskonekta)\b/.test(
      text,
    );
  const taglish = ctx.language === 'fil-PH' || hasTagalogWords;

  if (!text) {
    return {
      matchedIntent: 'empty',
      succeeded: false,
      reply: taglish
        ? 'Hindi ko narinig ang utos. Pakisabi ulit o i-type ang iyong tanong.'
        : 'I did not catch a command. Please speak again or type your request.',
    };
  }

  // 1. Start monitoring / Connect
  if (
    /\b(start monitoring|begin monitoring|connect vehicle|simulan|konekta)\b/.test(text)
  ) {
    const res = await ctx.actions.startMonitoring();
    if (res.ok) {
      return {
        matchedIntent: 'start_monitoring',
        succeeded: true,
        reply: taglish
          ? 'Handa na ang koneksyon at nagsimula na ang live monitoring.'
          : 'Vehicle communication validated. Live monitoring is active.',
      };
    }
    return {
      matchedIntent: 'start_monitoring',
      succeeded: false,
      reply:
        res.reason ||
        (taglish
          ? 'Hindi nasimulan ang monitoring. Tiyakin ang OBD2 adapter connection.'
          : 'Could not start monitoring. Check your OBD2 adapter connection.'),
    };
  }

  // 2. Pause monitoring
  if (/\b(pause monitoring|pause|ihinto muna|i-pause)\b/.test(text)) {
    const res = ctx.actions.pauseMonitoring();
    return {
      matchedIntent: 'pause_monitoring',
      succeeded: res.ok,
      reply: res.ok
        ? taglish
          ? 'Naka-pause na ang live monitoring.'
          : 'Live monitoring has been paused.'
        : res.reason ||
          (taglish
            ? 'Walang aktibong monitoring session na maaaring i-pause.'
            : 'No active monitoring session to pause.'),
    };
  }

  // 3. Resume monitoring
  if (/\b(resume monitoring|resume|continue monitoring|ipagpatuloy)\b/.test(text)) {
    const res = ctx.actions.resumeMonitoring();
    return {
      matchedIntent: 'resume_monitoring',
      succeeded: res.ok,
      reply: res.ok
        ? taglish
          ? 'Ipinagpatuloy na ang live monitoring.'
          : 'Live monitoring has resumed.'
        : res.reason ||
          (taglish
            ? 'Hindi maipagpatuloy ang monitoring dahil walang aktibong koneksyon.'
            : 'Unable to resume monitoring without an active connection.'),
    };
  }

  // 4. Disconnect vehicle
  if (/\b(disconnect vehicle|disconnect|diskonekta|i-disconnect)\b/.test(text)) {
    const res = ctx.actions.disconnectVehicle();
    return {
      matchedIntent: 'disconnect_vehicle',
      succeeded: res.ok,
      reply: res.ok
        ? taglish
          ? 'Na-disconnect na ang sasakyan at naitigil ang monitoring.'
          : 'Vehicle disconnected and monitoring stopped.'
        : res.reason ||
          (taglish
            ? 'Walang nakakonektang sasakyan sa ngayon.'
            : 'No vehicle is currently connected.'),
    };
  }

  // 5. Show available sensors
  if (/\b(available sensors|supported sensors|supported pids|anong mga sensor|mga sensor)\b/.test(text)) {
    if (ctx.supportedPids.length === 0) {
      return {
        matchedIntent: 'available_sensors',
        succeeded: false,
        reply: taglish
          ? 'Wala pang natuklasang suportadong sensor. Kumonekta muna sa ECU o subukan ang Demo Mode.'
          : 'No supported ECU sensors have been discovered yet. Connect a vehicle or start Demo Mode first.',
      };
    }
    const names = ctx.supportedPids.map((p) => PID_CATALOG[p]?.shortName || p).join(', ');
    return {
      matchedIntent: 'available_sensors',
      succeeded: true,
      reply: taglish
        ? `May ${ctx.supportedPids.length} aktibong sensor: ${names}.`
        : `There are ${ctx.supportedPids.length} supported sensors: ${names}.`,
    };
  }

  // 6. Specific PID Queries
  if (/\b(rpm|revs|engine speed)\b/.test(text)) {
    if (/\bshow\b|\bipakita\b/.test(text)) ctx.actions.navigate('dashboard');
    return formatSensorReply('010C', ctx, taglish);
  }
  if (/\b(speed|bilis|kph|km\/h|mph)\b/.test(text)) {
    if (/\bshow\b|\bipakita\b/.test(text)) ctx.actions.navigate('dashboard');
    return formatSensorReply('010D', ctx, taglish);
  }
  if (/\b(coolant|coolant temp|temperature|temperatura|init ng makina)\b/.test(text)) {
    return formatSensorReply('0105', ctx, taglish);
  }
  if (/\b(battery|voltage|boltahe|baterya|control module)\b/.test(text)) {
    return formatSensorReply('0142', ctx, taglish);
  }
  if (/\b(engine load|load)\b/.test(text)) {
    return formatSensorReply('0104', ctx, taglish);
  }
  if (/\b(throttle)\b/.test(text)) {
    return formatSensorReply('0111', ctx, taglish);
  }
  if (/\b(intake air|iat)\b/.test(text)) {
    return formatSensorReply('010F', ctx, taglish);
  }
  if (/\b(manifold|map|boost)\b/.test(text)) {
    return formatSensorReply('010B', ctx, taglish);
  }
  if (/\b(maf|mass airflow|airflow)\b/.test(text)) {
    return formatSensorReply('0110', ctx, taglish);
  }
  if (/\b(fuel level|gas|fuel tank|gasolina)\b/.test(text)) {
    return formatSensorReply('012F', ctx, taglish);
  }
  if (/\b(fuel system|fuel status)\b/.test(text)) {
    return formatSensorReply('0103', ctx, taglish);
  }
  if (/\b(short term|stft)\b/.test(text)) {
    return formatSensorReply('0106', ctx, taglish);
  }
  if (/\b(long term|ltft)\b/.test(text)) {
    return formatSensorReply('0107', ctx, taglish);
  }
  if (/\b(oxygen|o2)\b/.test(text)) {
    return formatSensorReply('0114', ctx, taglish);
  }
  if (/\b(runtime|run time|engine time)\b/.test(text)) {
    return formatSensorReply('011F', ctx, taglish);
  }

  // 7. Navigation commands
  if (/\b(graphs|charts|graph)\b/.test(text)) {
    ctx.actions.navigate('graphs');
    return {
      matchedIntent: 'nav_graphs',
      succeeded: true,
      reply: taglish ? 'Binuksan ang Live Graphs.' : 'Opening Live Graphs.',
    };
  }
  if (/\b(dashboard|cockpit|gauges)\b/.test(text)) {
    ctx.actions.navigate('dashboard');
    return {
      matchedIntent: 'nav_dashboard',
      succeeded: true,
      reply: taglish ? 'Binuksan ang Main Cockpit.' : 'Opening Main Cockpit.',
    };
  }
  if (/\b(history|sessions|logs)\b/.test(text)) {
    ctx.actions.navigate('history');
    return {
      matchedIntent: 'nav_history',
      succeeded: true,
      reply: taglish ? 'Binuksan ang Session History.' : 'Opening Session History.',
    };
  }
  if (/\b(status|connection|ecu)\b/.test(text)) {
    return {
      matchedIntent: 'status',
      succeeded: true,
      reply: taglish
        ? `Adapter state ay ${ctx.connectionState} at ang ECU status ay ${ctx.ecuStatus}.`
        : `Adapter state is ${ctx.connectionState} and ECU status is ${ctx.ecuStatus}.`,
    };
  }

  return {
    matchedIntent: 'unknown',
    succeeded: false,
    reply: taglish
      ? 'Hindi ko naintindihan ang utos. Subukan ang: "Show RPM", "Ano ang coolant temperature?", "Check battery voltage", o "Show available sensors".'
      : 'Command not recognized. Try: "Show RPM", "Ano ang coolant temperature?", "Check battery voltage", "Show engine load", or "Show available sensors".',
  };
}
