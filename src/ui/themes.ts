/**
 * Theme registry.
 *
 * Only `data-theme` on <html> changes. Components never read this file, so a
 * new skin (Concept 2-5) is a palette in index.css plus one line here.
 */
export type ThemeId = 'premium' | 'cockpit' | 'glass' | 'minimal' | 'racing';

export interface ThemeDefinition {
  id: ThemeId;
  label: string;
  description: string;
  swatch: string;
}

export const THEMES: ReadonlyArray<ThemeDefinition> = [
  {
    id: 'premium',
    label: 'Premium Automotive',
    description: 'Carbon layers, one blue accent, condensed labels. Shipped default.',
    swatch: 'linear-gradient(135deg, #2f6bff 0%, #36b5ff 100%)',
  },
  {
    id: 'cockpit',
    label: 'Futuristic Cockpit',
    description: 'Cyan-forward instrument glow with precision technical grid.',
    swatch: 'linear-gradient(135deg, #06b6d4 0%, #67e8f9 100%)',
  },
  {
    id: 'glass',
    label: 'Glass Technology',
    description: 'Translucent frosted panels with atmospheric depth and specular edges.',
    swatch: 'linear-gradient(135deg, #3b82f6 0%, #818cf8 100%)',
  },
  {
    id: 'minimal',
    label: 'Professional Minimal',
    description: 'Flat architectural elevation, quiet surfaces, zero visual clutter.',
    swatch: 'linear-gradient(135deg, #e2e8f0 0%, #1f5ae0 100%)',
  },
  {
    id: 'racing',
    label: 'Digital Racing',
    description: 'Red telemetry accent, chamfered bezels, carbon crosshatch.',
    swatch: 'linear-gradient(135deg, #e5342e 0%, #ff7870 100%)',
  },
];

export const DEFAULT_THEME: ThemeId = 'premium';

const THEME_STORAGE_KEY = 'ramti_autosync_theme_skin_v1';

const VALID_THEME_IDS = new Set<ThemeId>(THEMES.map((t) => t.id));

export function getSavedThemeSkin(): ThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
    if (raw && VALID_THEME_IDS.has(raw)) {
      return raw;
    }
  } catch {
    // Ignore storage read restrictions
  }
  return DEFAULT_THEME;
}

export function saveThemeSkin(theme: ThemeId): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage write restrictions
  }
}

/** Apply a skin at runtime without re-rendering any component. */
export function applyTheme(theme: ThemeId): void {
  document.documentElement.setAttribute('data-theme', theme);
}

export type CockpitDensity = 'compact' | 'standard';

export const DEFAULT_DENSITY: CockpitDensity = 'compact';

const DENSITY_STORAGE_KEY = 'ramti_autosync_density_v1';

export function getSavedDensity(): CockpitDensity {
  try {
    const raw = window.localStorage.getItem(DENSITY_STORAGE_KEY);
    if (raw === 'compact' || raw === 'standard') {
      return raw;
    }
  } catch {
    // Ignore storage read restrictions
  }
  return DEFAULT_DENSITY;
}

export function saveDensity(density: CockpitDensity): void {
  try {
    window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
  } catch {
    // Ignore storage write restrictions
  }
}

