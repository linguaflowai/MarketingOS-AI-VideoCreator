
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';

export type ThemeMode = 'dark' | 'light' | 'system';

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

export const colors: Palette = dark;

type ThemeValue = {
  colors: Palette;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeValue>({
  colors: dark,
  mode: 'system',
  setMode: () => {},
});

const MODE_KEY = 'theme:mode';

export function ThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const scheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(MODE_KEY)
      .then(raw => {
        if (raw === 'dark' || raw === 'light' || raw === 'system') {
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

  const resolved: Palette =
    mode === 'light' ||
    (mode === 'system' && scheme === 'light')
      ? light
      : dark;

  const value = useMemo<ThemeValue>(
    () => ({ colors: resolved, mode, setMode }),
    [resolved, mode, setMode]
  );

  if (!loaded) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: dark.background,
        }}
      />
    );
  }

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useColors(): Palette {
  return useContext(ThemeContext).colors;
}

export function useThemeMode() {
  const { mode, setMode } = useContext(ThemeContext);
  return { mode, setMode };
}
