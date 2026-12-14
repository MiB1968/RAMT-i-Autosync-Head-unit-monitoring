import React, { useState } from 'react';
import { Car, Check, Plus, Trash2 } from 'lucide-react';
import { FuelType, PidCode, VehicleProfile } from '../types/ramti';
import { ALL_PIDS, PID_CATALOG } from '../services/obd2/pidCatalog';
import {
  Button,
  Card,
  CardList,
  cn,
  Field,
  Input,
  SectionHeader,
  Select,
  StatusPill,
} from '../ui';

interface VehicleManagerViewProps {
  vehicles: VehicleProfile[];
  activeVehicleId: string;
  discoveredPids: PidCode[];
  compact?: boolean;
  onSelectVehicle: (vehicleId: string) => void;
  onAddVehicle: (input: {
    manufacturer: string;
    model: string;
    year: number;
    engineType: string;
    fuelType: FuelType;
    notes: string;
  }) => Promise<void>;
  onDeleteVehicle: (vehicleId: string) => Promise<void>;
}

const FUEL_TYPES: FuelType[] = [
  'Gasoline',
  'Diesel',
  'Hybrid',
  'Plug-in Hybrid',
  'Flex Fuel',
  'LPG',
];

export const VehicleManagerView: React.FC<VehicleManagerViewProps> = ({
  vehicles,
  activeVehicleId,
  discoveredPids,
  compact = false,
  onSelectVehicle,
  onAddVehicle,
  onDeleteVehicle,
}) => {
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [engineType, setEngineType] = useState('');
  const [fuelType, setFuelType] = useState<FuelType>('Gasoline');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!manufacturer.trim() || !model.trim() || !engineType.trim()) {
      setFormError('Manufacturer, model, and engine type are required.');
      return;
    }
    setSaving(true);
    try {
      await onAddVehicle({
        manufacturer: manufacturer.trim(),
        model: model.trim(),
        year: Number(year),
        engineType: engineType.trim(),
        fuelType,
        notes: notes.trim(),
      });
      setManufacturer('');
      setModel('');
      setEngineType('');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save vehicle.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={cn(
        'grid grid-cols-1 items-stretch lg:grid-cols-12',
        compact ? 'gap-3' : 'gap-4',
      )}
    >
      {/* Left: Registered Vehicles & Add Form */}
      <div className={cn('flex flex-col lg:col-span-7', compact ? 'gap-3' : 'gap-4')}>
        <Card padded={!compact} className={cn(compact ? 'space-y-3 p-3.5' : 'space-y-4')}>
          <SectionHeader
            title="Registered Vehicles"
            icon={Car}
            meta={`${vehicles.length} profile${vehicles.length === 1 ? '' : 's'}`}
          />

          {vehicles.length === 0 ? (
            <Card tone="inset" className="border-dashed p-6 text-center text-body text-ink-3">
              No vehicles registered yet. Add your vehicle profile below to track sessions.
            </Card>
          ) : (
            <CardList>
              {vehicles.map((v) => {
                const isSelected = v.id === activeVehicleId;
                return (
                  <div
                    key={v.id}
                    className={cn(
                      'flex items-center justify-between gap-3 px-3.5 py-3 transition-colors',
                      isSelected ? 'bg-accent-soft/60' : 'bg-inset hover:bg-raised/60',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectVehicle(v.id)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-body font-semibold text-ink">
                          {v.year} {v.manufacturer} {v.model}
                        </span>
                        {isSelected && (
                          <StatusPill label="Active" tone="accent" icon={Check} />
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-micro normal-case tracking-normal text-ink-2">
                        {v.engineType} · {v.fuelType}
                        {v.notes ? ` · ${v.notes}` : ''}
                      </div>
                    </button>

                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      onClick={() => void onDeleteVehicle(v.id)}
                      aria-label={`Delete ${v.manufacturer} ${v.model}`}
                      className="text-ink-3 hover:text-danger"
                    />
                  </div>
                );
              })}
            </CardList>
          )}
        </Card>

        {/* Add Vehicle Form */}
        <Card padded={!compact} className={cn(compact ? 'space-y-3 p-3.5' : 'space-y-4')}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <SectionHeader title="Add Vehicle Profile" icon={Plus} dense />

            {formError && (
              <div className="rounded-md border border-danger/35 bg-danger-soft p-3 text-body text-danger">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Manufacturer" htmlFor="vehicle-manufacturer">
                <Input
                  id="vehicle-manufacturer"
                  type="text"
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  placeholder="e.g., Toyota, Honda, Ford"
                  maxLength={60}
                />
              </Field>

              <Field label="Model" htmlFor="vehicle-model">
                <Input
                  id="vehicle-model"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g., Fortuner, Civic, Ranger"
                  maxLength={60}
                />
              </Field>

              <Field label="Model Year" htmlFor="vehicle-year">
                <Input
                  id="vehicle-year"
                  type="number"
                  min={1996}
                  max={2035}
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="tabular"
                />
              </Field>

              <Field label="Fuel Type" htmlFor="vehicle-fuel">
                <Select
                  id="vehicle-fuel"
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value as FuelType)}
                >
                  {FUEL_TYPES.map((ft) => (
                    <option key={ft} value={ft}>
                      {ft}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field
                label="Engine Type / Displacement"
                htmlFor="vehicle-engine"
                className="sm:col-span-2"
              >
                <Input
                  id="vehicle-engine"
                  type="text"
                  value={engineType}
                  onChange={(e) => setEngineType(e.target.value)}
                  placeholder="e.g., 2.8L 1GD-FTV Turbo Diesel"
                  maxLength={80}
                />
              </Field>

              <Field
                label="Additional Notes (Optional)"
                htmlFor="vehicle-notes"
                className="sm:col-span-2"
              >
                <Input
                  id="vehicle-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., OBD2 port under steering column, Veepeak BLE+"
                  maxLength={300}
                />
              </Field>
            </div>

            <Button type="submit" variant="primary" icon={Plus} loading={saving}>
              {saving ? 'Saving Profile...' : 'Save Vehicle Profile'}
            </Button>
          </form>
        </Card>
      </div>

      {/* Right: ECU Capability Discovery Summary */}
      <Card
        padded={!compact}
        className={cn('flex flex-col lg:col-span-5', compact ? 'gap-3 p-3.5' : 'gap-4')}
      >
        <SectionHeader
          title="ECU Supported PID Discovery"
          subtitle="Selecting a vehicle profile updates cockpit metadata only. Actual sensor availability is discovered live from the vehicle ECU via Mode 01 bitmasks (0100/0120/0140)."
          meta={`${discoveredPids.length} / ${ALL_PIDS.length} active`}
          dense
        />

        <CardList
          className={cn(
            'flex-1 overflow-y-auto [@media(max-height:520px)]:max-h-[240px]',
            compact ? 'max-h-[400px]' : 'max-h-[460px]',
          )}
        >
          {ALL_PIDS.map((pid) => {
            const def = PID_CATALOG[pid];
            const supported = discoveredPids.includes(pid);
            return (
              <div
                key={pid}
                className="flex items-center justify-between gap-2 bg-inset px-3 py-2.5"
              >
                <div className="min-w-0">
                  <span className="text-body font-medium text-ink">{def.name}</span>
                  <span className="tabular ml-2 text-micro text-ink-3">({pid})</span>
                </div>
                <StatusPill
                  label={supported ? 'SUPPORTED' : 'NOT VERIFIED'}
                  tone={supported ? 'ok' : 'neutral'}
                  dot={supported}
                  mono
                />
              </div>
            );
          })}
        </CardList>
      </Card>
    </div>
  );
};
