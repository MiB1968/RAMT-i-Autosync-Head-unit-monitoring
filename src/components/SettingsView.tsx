import React, { useRef, useState } from 'react';
import { User, sendEmailVerification } from 'firebase/auth';
import {
  CheckCircle2,
  ImagePlus,
  LogOut,
  RotateCcw,
  Shield,
  Sliders,
  Sun,
  Moon,
  Volume2,
} from 'lucide-react';
import {
  AppLanguage,
  MeasurementUnits,
  ThemeMode,
  UserSettings,
} from '../types/ramti';
import { PWAInstallButton } from './PWAInstallButton';
import { RamtiLogo } from './RamtiLogo';

interface SettingsViewProps {
  user: User;
  settings: UserSettings;
  customLogoUrl: string | null;
  onUpdateSettings: (
    patch: Partial<Omit<UserSettings, 'uid' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  onUploadLogo: (file: File) => Promise<void>;
  onResetLogo: () => void;
  onLogout: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  settings,
  customLogoUrl,
  onUpdateSettings,
  onUploadLogo,
  onResetLogo,
  onLogout,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [logoStatus, setLogoStatus] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoStatus(null);
    try {
      await onUploadLogo(file);
      setLogoStatus('Original RAMTi trademark logo updated.');
    } catch (err) {
      setLogoStatus(err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  const handleResendVerification = async () => {
    try {
      await sendEmailVerification(user);
      setVerifyNotice('Verification email sent. Check your inbox.');
    } catch (err) {
      setVerifyNotice(err instanceof Error ? err.message : 'Could not send verification email.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Account & Trademark Branding */}
      <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="h-5 w-5 text-blue-500" />
              <span>Account &amp; Security</span>
            </h2>
            <PWAInstallButton compact />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Driver Name</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {settings.displayName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Email</span>
              <span className="font-mono-tabular text-slate-900 dark:text-white">
                {user.email}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-500">Email Verification</span>
              {user.emailVerified ? (
                <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  className="text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer"
                >
                  Unverified — Resend Link
                </button>
              )}
            </div>
            {verifyNotice && <p className="text-cyan-400 pt-1">{verifyNotice}</p>}
          </div>

          <button
            type="button"
            onClick={() => void onLogout()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-950/20 px-4 py-2.5 text-sm font-semibold text-red-500 dark:text-red-300 hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out of RAMTi AUTOSYNC</span>
          </button>
        </section>

        {/* Official RAMTi Trademark Logo Upload */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Official RAMTi Trademark Logo
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Upload your original RAMTi trademark emblem (PNG, SVG, JPG, or WebP) to replace the default metallic badge across the intro screen and cockpit.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <RamtiLogo customLogoUrl={customLogoUrl} size="lg" />
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors cursor-pointer"
              >
                <ImagePlus className="h-4 w-4" />
                <span>Upload RAMTi Logo</span>
              </button>
              {customLogoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onResetLogo();
                    setLogoStatus('Restored default metallic RAMTi badge.');
                  }}
                  className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
          {logoStatus && <p className="text-xs text-cyan-400">{logoStatus}</p>}
        </section>
      </div>

      {/* Cockpit, Voice & Adapter Preferences */}
      <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-cyan-500" />
            <span>Voice Assistant &amp; Announcements</span>
          </h2>

          <div className="space-y-3 text-sm">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Automatic Welcome Announcement
                </div>
                <div className="text-xs text-slate-500">
                  Speaks only once after BLE connect, ELM327 init, and valid ECU response.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.spokenWelcome}
                onChange={(e) => void onUpdateSettings({ spokenWelcome: e.target.checked })}
                className="h-5 w-5 accent-blue-600"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Voice Synthesis Output
                </div>
                <div className="text-xs text-slate-500">
                  Speak replies from RAMTi Voice Assistant aloud.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.voiceEnabled}
                onChange={(e) => void onUpdateSettings({ voiceEnabled: e.target.checked })}
                className="h-5 w-5 accent-blue-600"
              />
            </label>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Assistant Language
              </span>
              <select
                value={settings.language}
                onChange={(e) =>
                  void onUpdateSettings({ language: e.target.value as AppLanguage })
                }
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="en-US">English (en-US)</option>
                <option value="fil-PH">Filipino / Taglish (fil-PH)</option>
              </select>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="h-5 w-5 text-blue-500" />
            <span>Dashboard, Units &amp; Adapter Timing</span>
          </h2>

          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Measurement Units
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#080C14] p-0.5 text-xs">
                {(['metric', 'imperial'] as MeasurementUnits[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => void onUpdateSettings({ units: u })}
                    className={`px-3 py-1.5 rounded-md font-medium capitalize cursor-pointer ${
                      settings.units === u
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {u === 'metric' ? 'Metric (km/h, °C)' : 'Imperial (mph, °F)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Cockpit Theme
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#080C14] p-0.5 text-xs">
                {(['dark', 'light'] as ThemeMode[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => void onUpdateSettings({ theme: t })}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium capitalize cursor-pointer ${
                      settings.theme === t
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                    <span>{t === 'dark' ? 'Carbon Dark' : 'Daylight'}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  OBD2 Polling Interval
                </span>
                <span className="font-mono-tabular text-cyan-500">
                  {settings.pollingIntervalMs} ms
                </span>
              </div>
              <input
                type="range"
                min={200}
                max={2000}
                step={100}
                value={settings.pollingIntervalMs}
                onChange={(e) =>
                  void onUpdateSettings({ pollingIntervalMs: Number(e.target.value) })
                }
                className="w-full accent-blue-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Stale-Data Watchdog Threshold
                </span>
                <span className="font-mono-tabular text-cyan-500">
                  {(settings.staleThresholdMs / 1000).toFixed(1)} s
                </span>
              </div>
              <input
                type="range"
                min={1500}
                max={10000}
                step={500}
                value={settings.staleThresholdMs}
                onChange={(e) =>
                  void onUpdateSettings({ staleThresholdMs: Number(e.target.value) })
                }
                className="w-full accent-blue-600"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
