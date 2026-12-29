/**
 * The colours of the app's own screens (home, lobby, sheets). Each game keeps
 * its own look. The choice is kept on the phone.
 */
export const THEMES = ["sand", "coral", "nile", "copper", "henna", "neon"] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = "sand";

/** What each choice looks like in the picker: background and button colour. */
export const THEME_SWATCH: Record<Theme, { bg: string; accent: string; ink: string }> = {
  sand: { bg: "#f3dcb2", accent: "#c4532b", ink: "#2c1a0e" },
  coral: { bg: "#17181c", accent: "#ff6a4d", ink: "#f6f6f8" },
  nile: { bg: "#0f322d", accent: "#f0b94a", ink: "#f1f6ee" },
  copper: { bg: "#12223a", accent: "#e3894f", ink: "#f2f5fa" },
  henna: { bg: "#33101a", accent: "#f2c46b", ink: "#fbf1e3" },
  neon: { bg: "#101010", accent: "#ffd60a", ink: "#ffffff" },
};

const KEY = "arhkaka.theme";

export function loadTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    if (v && (THEMES as readonly string[]).includes(v)) return v as Theme;
  } catch {
    /* storage blocked: use the default */
  }
  return DEFAULT_THEME;
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.shell = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_SWATCH[theme].bg);
}

export function saveTheme(theme: Theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* storage blocked: it still applies for this visit */
  }
}
