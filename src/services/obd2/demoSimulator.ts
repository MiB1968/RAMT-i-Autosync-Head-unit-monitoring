import { PidCode, SensorReading } from '../../types/ramti';
import { ALL_PIDS } from './pidCatalog';

// Isolated Demo Mode telemetry generator.
// Never mixes with real vehicle ECU readings.
export const DEMO_SUPPORTED_PIDS: PidCode[] = ALL_PIDS;

export class DemoTelemetrySimulator {
  private tick = 0;
  private startTs = Date.now();

  public reset(): void {
    this.tick = 0;
    this.startTs = Date.now();
  }

  public generateFrame(): Record<PidCode, SensorReading> {
    this.tick += 1;
    const now = Date.now();
    const t = (now - this.startTs) / 1000;

    // Realistic smooth driving cycle (idle -> moderate acceleration -> cruise)
    const cycle = (Math.sin(t * 0.25) + 1) / 2; // 0..1
    const micro = Math.sin(t * 1.7) * 0.04;

    const speed = Math.max(0, Math.round(cycle * 88 + Math.sin(t * 0.13) * 14));
    const throttle = Math.min(100, Math.max(11, Number((14 + cycle * 42 + micro * 35).toFixed(1))));
    const rpm = Math.round(760 + cycle * 2450 + micro * 280);
    const load = Math.min(100, Math.max(16, Number((20 + cycle * 56 + micro * 25).toFixed(1))));
    const coolant = Math.min(96, Math.round(78 + Math.min(1, t / 45) * 12 + Math.sin(t * 0.08) * 2));
    const voltage = Number((14.18 + Math.sin(t * 0.6) * 0.12).toFixed(2));
    const iat = Math.round(32 + cycle * 7 + Math.sin(t * 0.2) * 1.5);
    const mapKpa = Math.round(31 + cycle * 68);
    const maf = Number((3.8 + (rpm / 3200) * 24.5 + micro * 2).toFixed(2));
    const fuelLevel = Number(Math.max(18, 68.4 - t * 0.004).toFixed(1));
    const stft = Number((Math.sin(t * 0.9) * 3.2).toFixed(1));
    const ltft = Number((1.6 + Math.sin(t * 0.05) * 0.4).toFixed(1));
    const o2 = Number((0.45 + Math.sin(t * 2.4) * 0.32).toFixed(3));
    const runtime = Math.floor(t) + 125;

    const make = (
      pid: PidCode,
      numericValue: number | null,
      textValue: string | null = null,
    ): SensorReading => ({
      pid,
      status: 'VALID',
      numericValue,
      textValue,
      rawHex: 'SIMULATED',
      lastUpdated: now,
      source: 'demo',
    });

    return {
      '010C': make('010C', rpm),
      '010D': make('010D', speed),
      '0105': make('0105', coolant),
      '0111': make('0111', throttle),
      '0104': make('0104', load),
      '0142': make('0142', voltage),
      '010F': make('010F', iat),
      '010B': make('010B', mapKpa),
      '0110': make('0110', maf),
      '012F': make('012F', fuelLevel),
      '0103': make('0103', 2, 'Closed loop (O2 feedback)'),
      '0106': make('0106', stft),
      '0107': make('0107', ltft),
      '0114': make('0114', o2),
      '011F': make('011F', runtime),
    };
  }
}
