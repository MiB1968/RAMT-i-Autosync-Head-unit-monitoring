import React, { useRef, useState } from 'react';
import { User, sendEmailVerification } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  ImagePlus,
  LayoutGrid,
  LogOut,
  Moon,
  Palette,
  RotateCcw,
  Rows3,
  Shield,
  Sliders,
  Sun,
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
import {
  Button,
  Card,
  CardList,
  cn,
  SectionHeader,
  SegmentedControl,
  Select,
  SettingRow,
  StatusPill,
  THEMES,
  type CockpitDensity,
  ThemeId,
} from '../ui';

interface SettingsViewProps {
  user: User;
  settings: UserSettings;
  themeSkin: ThemeId;
  onChangeThemeSkin: (skin: ThemeId) => void;
  density: CockpitDensity;
  onChangeDensity: (density: CockpitDensity) => void;
  customLogoUrl: string | null;
  onUpdateSettings: (
    patch: Partial<Omit<UserSettings, 'uid' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  onUploadLogo: (file: File) => Promise<void>;
  onResetLogo: () => void;
  onLogout: () => Promise<void>;
}

const SKIN_PREVIEW_ACCENT: Record<ThemeId, string> = {
  premium: '#2563EB',
  cockpit: '#06B6D4',
  glass: '#38BDF8',
  minimal: '#64748B',
  racing: '#E11D48',
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  settings,
  themeSkin,
  onChangeThemeSkin,
  density,
  onChangeDensity,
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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Left Column: Account & Trademark Branding */}
      <div className="space-y-4">
        <Card className="space-y-4">
          <SectionHeader
            title="Account & Security"
            icon={Shield}
            actions={<PWAInstallButton compact />}
          />

          <CardList>
            <div className="flex items-center justify-between gap-3 bg-inset px-3.5 py-2.5 text-body">
              <span className="text-ink-3">Driver Name</span>
              <span className="truncate font-semibold text-ink">{settings.displayName}</span>
            </div>
            <div className="flex items-center justify-between gap-3 bg-inset px-3.5 py-2.5 text-body">
              <span className="text-ink-3">Email</span>
              <span className="tabular truncate text-ink">{user.email}</span>
            </div>
            <div className="flex items-center justify-between gap-3 bg-inset px-3.5 py-2.5 text-body">
              <span className="text-ink-3">Email Verification</span>
              {user.emailVerified ? (
                <StatusPill label="Verified" tone="ok" icon={CheckCircle2} />
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleResendVerification()}
                  className="text-accent"
                >
                  Unverified — Resend Link
                </Button>
              )}
            </div>
          </CardList>

          {verifyNotice && <p className="text-body text-accent">{verifyNotice}</p>}

          <Button
            variant="danger"
            fullWidth
            icon={LogOut}
            onClick={() => void onLogout()}
          >
            Sign Out of RAMTi AUTOSYNC
          </Button>
        </Card>

        {/* Official RAMTi Trademark Logo Upload */}
        <Card className="space-y-4">
          <SectionHeader
            title="Official RAMTi Trademark Logo"
            subtitle="Upload your original RAMTi trademark emblem (PNG, SVG, JPG, or WebP) to replace the default metallic badge across the intro screen and cockpit."
            dense
          />

          <div className="flex flex-wrap items-center gap-4">
            <RamtiLogo customLogoUrl={customLogoUrl} size="lg" />
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleFileChange}
                className="hidden"
              />
              <Button
                variant="primary"
                size="sm"
                icon={ImagePlus}
                onClick={() => fileRef.current?.click()}
              >
                Upload RAMTi Logo
              </Button>
              {customLogoUrl && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RotateCcw}
                  onClick={() => {
                    onResetLogo();
                    setLogoStatus('Restored default metallic RAMTi badge.');
                  }}
                >
                  Reset
                </Button>
              )}
            </div>
          </div>
          {logoStatus && <p className="text-body text-accent">{logoStatus}</p>}
        </Card>

        {/* Cockpit Skin Selector (5 Visual Palettes) */}
        <Card className="space-y-4">
          <SectionHeader
            title="Cockpit Skin & Palette"
            subtitle="Switch surface finish, glow depth, and highlight polarity without changing any instrument layout."
            icon={Palette}
            dense
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {THEMES.map((skin) => {
              const active = themeSkin === skin.id;
              return (
                <button
                  key={skin.id}
                  type="button"
                  onClick={() => onChangeThemeSkin(skin.id)}
                  aria-pressed={active}
                  className={cn(
                    'flex cursor-pointer flex-col items-start gap-1 rounded-md border p-3 text-left transition-colors',
                    active
                      ? 'border-accent-line bg-accent-soft/60 shadow-[var(--shadow-glow)]'
                      : 'border-line bg-inset hover:border-line-strong hover:bg-raised/60',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-display text-body font-semibold text-ink">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: SKIN_PREVIEW_ACCENT[skin.id] }}
                      />
                      <span>{skin.label}</span>
                    </span>
                    {active && <Check className="h-4 w-4 shrink-0 text-accent" />}
                  </div>
                  <span className="text-micro normal-case tracking-normal text-ink-3 [text-wrap:pretty]">
                    {skin.description}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Right Column: Voice, Units, Theme & Adapter Preferences */}
      <div className="space-y-4">
        <Card className="space-y-4">
          <SectionHeader title="Voice Assistant & Announcements" icon={Volume2} />

          <div className="divide-y divide-line">
            <SettingRow
              title="Automatic Welcome Announcement"
              description="Speaks only once after BLE connect, ELM327 init, and valid ECU response."
            >
              <input
                type="checkbox"
                checked={settings.spokenWelcome}
                onChange={(e) => void onUpdateSettings({ spokenWelcome: e.target.checked })}
                className="switch"
                aria-label="Automatic Welcome Announcement"
              />
            </SettingRow>

            <SettingRow
              title="Voice Synthesis Output"
              description="Speak replies from RAMTi Voice Assistant aloud."
            >
              <input
                type="checkbox"
                checked={settings.voiceEnabled}
                onChange={(e) => void onUpdateSettings({ voiceEnabled: e.target.checked })}
                className="switch"
                aria-label="Voice Synthesis Output"
              />
            </SettingRow>

            <SettingRow title="Assistant Language">
              <Select
                value={settings.language}
                onChange={(e) =>
                  void onUpdateSettings({ language: e.target.value as AppLanguage })
                }
                aria-label="Assistant Language"
                className="h-9 min-w-[180px]"
              >
                <option value="en-US">English (en-US)</option>
                <option value="fil-PH">Filipino / Taglish (fil-PH)</option>
              </Select>
            </SettingRow>
          </div>
        </Card>

        <Card className="space-y-4">
          <SectionHeader title="Dashboard, Units & Adapter Timing" icon={Sliders} />

          <div className="divide-y divide-line">
            <div className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-body font-medium text-ink">Display Density</div>
                <div className="text-micro normal-case tracking-normal text-ink-3">
                  Compact fits all cockpit monitoring in one viewport across mobile, tablet, and desktop.
                </div>
              </div>
              <SegmentedControl
                ariaLabel="Display Density"
                value={density}
                onChange={onChangeDensity}
                options={[
                  { value: 'compact', label: 'Compact', icon: LayoutGrid },
                  { value: 'standard', label: 'Standard', icon: Rows3 },
                ]}
              />
            </div>

            <div className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-body font-medium text-ink">Measurement Units</span>
              <SegmentedControl
                ariaLabel="Measurement Units"
                value={settings.units}
                onChange={(u: MeasurementUnits) => void onUpdateSettings({ units: u })}
                options={[
                  { value: 'metric', label: 'Metric (km/h, °C)' },
                  { value: 'imperial', label: 'Imperial (mph, °F)' },
                ]}
              />
            </div>

            <div className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-body font-medium text-ink">Lighting Polarity</span>
              <SegmentedControl
                ariaLabel="Lighting Polarity"
                value={settings.theme}
                onChange={(t: ThemeMode) => void onUpdateSettings({ theme: t })}
                options={[
                  { value: 'dark', label: 'Carbon Dark', icon: Moon },
                  { value: 'light', label: 'Daylight', icon: Sun },
                ]}
              />
            </div>

            <div className="space-y-2 py-3">
              <div className="flex items-center justify-between gap-2 text-body">
                <span className="font-medium text-ink">OBD2 Polling Interval</span>
                <span className="tabular text-micro font-semibold text-accent">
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
                aria-label="OBD2 Polling Interval"
                className="w-full"
              />
            </div>

            <div className="space-y-2 pt-3">
              <div className="flex items-center justify-between gap-2 text-body">
                <span className="font-medium text-ink">Stale-Data Watchdog Threshold</span>
                <span className="tabular text-micro font-semibold text-accent">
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
                aria-label="Stale-Data Watchdog Threshold"
                className="w-full"
              />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
