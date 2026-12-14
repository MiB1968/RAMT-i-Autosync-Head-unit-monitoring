import React, { useState } from 'react';
import { Car, Check, Plus, Trash2 } from 'lucide-react';
import { FuelType, PidCode, VehicleProfile } from '../types/ramti';
import { ALL_PIDS, PID_CATALOG } from '../services/obd2/pidCatalog';

interface VehicleManagerViewProps {
  vehicles: VehicleProfile[];
  activeVehicleId: string;
  discoveredPids: PidCode[];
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Vehicle Profiles List & Form */}
      <div className="lg:col-span-7 space-y-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <Car className="h-5 w-5 text-cyan-500" />
            <span>Registered Vehicles</span>
          </h2>

          {vehicles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-sm text-slate-500">
              No vehicles registered yet. Add your vehicle profile below to track sessions.
            </div>
          ) : (
            <div className="space-y-2.5">
              {vehicles.map((v) => {
                const isSelected = v.id === activeVehicleId;
                return (
                  <div
                    key={v.id}
                    className={`rounded-xl border p-4 flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'border-blue-500 bg-blue-600/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectVehicle(v.id)}
                      className="flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          {v.year} {v.manufacturer} {v.model}
                        </span>
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-500">
                            <Check className="h-3.5 w-3.5" /> Active
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {v.engineType} · {v.fuelType}
                        {v.notes ? ` · ${v.notes}` : ''}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeleteVehicle(v.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                      aria-label={`Delete ${v.manufacturer} ${v.model}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add Vehicle Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 space-y-4"
        >
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="h-4 w-4 text-blue-500" />
            <span>Add Vehicle Profile</span>
          </h3>

          {formError && (
            <div className="text-xs text-red-400 bg-red-950/30 border border-red-500/40 rounded-lg p-3">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Manufacturer
              </label>
              <input
                type="text"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder="e.g., Toyota, Honda, Ford"
                maxLength={60}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Model
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g., Fortuner, Civic, Ranger"
                maxLength={60}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Model Year
              </label>
              <input
                type="number"
                min={1996}
                max={2035}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Fuel Type
              </label>
              <select
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value as FuelType)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              >
                {FUEL_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {ft}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Engine Type / Displacement
              </label>
              <input
                type="text"
                value={engineType}
                onChange={(e) => setEngineType(e.target.value)}
                placeholder="e.g., 2.8L 1GD-FTV Turbo Diesel"
                maxLength={80}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Additional Notes (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., OBD2 port under steering column, Veepeak BLE+"
                maxLength={300}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? 'Saving Profile...' : 'Save Vehicle Profile'}</span>
          </button>
        </form>
      </div>

      {/* Right: ECU Capability Discovery Summary */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            ECU Supported PID Discovery
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Selecting a vehicle profile updates cockpit metadata only. Actual sensor availability is discovered live from the vehicle ECU via Mode 01 bitmasks (0100/0120/0140).
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[420px] overflow-y-auto">
          {ALL_PIDS.map((pid) => {
            const def = PID_CATALOG[pid];
            const supported = discoveredPids.includes(pid);
            return (
              <div key={pid} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {def.name}
                  </span>
                  <span className="ml-2 font-mono-tabular text-slate-400">({pid})</span>
                </div>
                <span
                  className={`font-mono-tabular font-semibold ${
                    supported
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {supported ? 'SUPPORTED' : 'NOT VERIFIED'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
