import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';

export type ThemeMode = 'dark' | 'light' | 'system' | 'custom';

// Eigenes Design: wenige Farben, der Rest wird daraus abgeleitet.
export type CustomTheme = {
  isDarkBase: boolean;
  background: string;
  card: string;
  accent: string;
};

export type Palette = {
  background: string;
  card: string;
  cardBorder: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  text: string;
  textMuted: string;
  dangerSoft: string;
  dangerText: string;
  deleteText: string;
  warnSoft: string;
  warnText: string;
  skySoft: string;
  skyText: string;
  barStyle: 'light-content' | 'dark-content';
  isDark: boolean;
};

const dark: Palette = {
  background: '#050914',
  card: '#0b1426',
  cardBorder: '#13314a',
  accent: '#10d9a5',
  accentSoft: '#0e2f33',
  accentText: '#10d9a5',
  text: '#ffffff',
  textMuted: '#94a3b8',
  dangerSoft: '#3b1219',
  dangerText: '#ef4444',
  deleteText: '#fca5a5',
  warnSoft: '#3a2a0a',
  warnText: '#f59e0b',
  skySoft: '#0b2536',
  skyText: '#38bdf8',
  barStyle: 'light-content',
  isDark: true,
};

const light: Palette = {
  background: '#f2f5fa',
  card: '#ffffff',
  cardBorder: '#d5dfec',
  accent: '#12c294',
  accentSoft: '#d7f5ec',
  accentText: '#0a7a5c',
  text: '#0d1626',
  textMuted: '#58697f',
  dangerSoft: '#fde3e5',
  dangerText: '#b42318',
  deleteText: '#b42318',
  warnSoft: '#fdf0cf',
  warnText: '#a16207',
  skySoft: '#dbeffb',
  skyText: '#0369a1',
  barStyle: 'dark-content',
  isDark: false,
};

// Feste dunkle Palette für Stellen, die noch nicht auf das Design umgestellt sind.
export const colors: Palette = dark;

// ---------- Eigenes Design ----------

export const CUSTOM_PRESETS: CustomTheme[] = [
  { isDarkBase: true, background: '#0a0716', card: '#150f2a', accent: '#a78bfa' },
  { isDarkBase: true, background: '#17110d', card: '#241b15', accent: '#f59e0b' },
  { isDarkBase: true, background: '#04121a', card: '#0a2230', accent: '#38bdf8' },
  { isDarkBase: false, background: '#fff1f2', card: '#ffffff', accent: '#e11d48' },
];

export const isValidHex = (value: string): boolean => /^#[0-9a-fA-F]{6}$/.test(value);

const isCustomTheme = (value: unknown): value is CustomTheme => {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.isDarkBase === 'boolean' &&
    typeof v.background === 'string' &&
    typeof v.card === 'string' &&
    typeof v.accent === 'string' &&
    isValidHex(v.background) &&
    isValidHex(v.card) &&
    isValidHex(v.accent)
  );
};

const parseHex = (hex: string): number[] => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

const toHex = (r: number, g: number, b: number): string =>
  '#' +
  [r, g, b]
    .map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0'))
    .join('');

// t = 0 ergibt a, t = 1 ergibt b.
const mix = (a: string, b: string, t: number): string => {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  return toHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
};

const luminance = (hex: string): number => {
  const [r, g, b] = parseHex(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: string, b: string): number => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

// Schiebt eine Farbe Schritt für Schritt Richtung "towards", bis sie auf bg gut lesbar ist.
const readable = (color: string, bg: string, towards: string): string => {
  let c = color;
  for (let i = 0; i < 10 && contrast(c, bg) < 4.5; i += 1) c = mix(c, towards, 0.15);
  return c;
};

// Textfarbe für Beschriftungen direkt auf einer Farbfläche (z. B. Knopf in Hauptfarbe).
export const textOnColor = (hex: string): string => (luminance(hex) > 0.4 ? '#0d1626' : '#ffffff');

export function buildCustomPalette(c: CustomTheme): Palette {
  const base = c.isDarkBase ? dark : light;
  const towards = c.isDarkBase ? '#ffffff' : '#000000';
  return {
    ...base,
    background: c.background,
    card: c.card,
    cardBorder: mix(c.card, towards, 0.16),
    accent: c.accent,
    accentSoft: mix(c.card, c.accent, 0.2),
    accentText: readable(c.accent, c.card, towards),
  };
}

// ---------- Provider ----------

type ThemeValue = {
  colors: Palette;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  custom: CustomTheme;
  setCustom: (custom: CustomTheme) => void;
};

const ThemeContext = createContext<ThemeValue>({
  colors: dark,
  mode: 'system',
  setMode: () => {},
  custom: CUSTOM_PRESETS[0],
  setCustom: () => {},
});

const MODE_KEY = 'theme:mode';
const CUSTOM_KEY = 'marketingos_theme_custom_v1';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [custom, setCustomState] = useState<CustomTheme>(CUSTOM_PRESETS[0]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(MODE_KEY), AsyncStorage.getItem(CUSTOM_KEY)])
      .then(([raw, rawCustom]) => {
        if (rawCustom) {
          try {
            const parsed: unknown = JSON.parse(rawCustom);
            if (isCustomTheme(parsed)) setCustomState(parsed);
          } catch {
            // Beschädigter Eintrag: Standardvorlage bleibt.
          }
        }
        if (raw === 'dark' || raw === 'light' || raw === 'system' || raw === 'custom') {
          setModeState(raw);
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(MODE_KEY, next).catch(() => {});
  }, []);

  const setCustom = useCallback((next: CustomTheme) => {
    setCustomState(next);
    setModeState('custom');
    AsyncStorage.setItem(CUSTOM_KEY, JSON.stringify(next)).catch(() => {});
    AsyncStorage.setItem(MODE_KEY, 'custom').catch(() => {});
  }, []);

  const customPalette = useMemo(() => buildCustomPalette(custom), [custom]);

  const resolved: Palette =
    mode === 'custom'
      ? customPalette
      : mode === 'light' || (mode === 'system' && scheme === 'light')
        ? light
        : dark;

  const value = useMemo<ThemeValue>(
    () => ({ colors: resolved, mode, setMode, custom, setCustom }),
    [resolved, mode, setMode, custom, setCustom]
  );

  if (!loaded) {
    return createElement(View, { style: { flex: 1, backgroundColor: dark.background } });
  }
  return createElement(ThemeContext.Provider, { value }, children);
}

export function useColors(): Palette {
  return useContext(ThemeContext).colors;
}

export function useThemeMode(): {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  custom: CustomTheme;
  setCustom: (custom: CustomTheme) => void;
} {
  const { mode, setMode, custom, setCustom } = useContext(ThemeContext);
  return { mode, setMode, custom, setCustom };
}
