import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_LANGUAGES, AppLanguage } from './languages';
import { TRANSLATIONS, TranslationDict } from './translations';

const STORAGE_KEY = 'marketingos_app_language_v1';

function getDeviceLocaleCode(): string {
  try {
    const raw =
      Platform.OS === 'ios'
        ? NativeModules.SettingsManager?.settings?.AppleLocale ||
          NativeModules.SettingsManager?.settings?.AppleLanguages?.[0]
        : NativeModules.I18nManager?.localeIdentifier;

    if (typeof raw === 'string' && raw.trim()) {
      const normalized = raw.replace('_', '-');
      if (TRANSLATIONS[normalized]) return normalized;
      const base = normalized.split('-')[0];
      if (TRANSLATIONS[base]) return base;
    }
  } catch {}
  return 'en';
}

function resolveDictionary(code: string): TranslationDict {
  if (TRANSLATIONS[code]) return TRANSLATIONS[code];
  const base = code.split('-')[0];
  if (TRANSLATIONS[base]) return TRANSLATIONS[base];
  return TRANSLATIONS.en;
}

interface I18nContextValue {
  languageMode: string;
  language: AppLanguage;
  languages: AppLanguage[];
  setLocale: (code: string) => Promise<void>;
  t: (key: keyof TranslationDict) => string;
}

const DEFAULT_LANG = APP_LANGUAGES.find((l) => l.code === 'de') || APP_LANGUAGES[0];

const I18nContext = createContext<I18nContextValue>({
  languageMode: 'system',
  language: DEFAULT_LANG,
  languages: APP_LANGUAGES,
  setLocale: async () => {},
  t: (key) => TRANSLATIONS.de[key] || String(key),
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [languageMode, setLanguageMode] = useState<string>('system');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved) setLanguageMode(saved);
      })
      .catch(() => {});
  }, []);

  const resolvedCode = useMemo(() => {
    if (languageMode === 'system') return getDeviceLocaleCode();
    return languageMode;
  }, [languageMode]);

  const language = useMemo(() => {
    return (
      APP_LANGUAGES.find((item) => item.code === resolvedCode) ||
      APP_LANGUAGES.find((item) => item.code === resolvedCode.split('-')[0]) ||
      APP_LANGUAGES.find((item) => item.code === 'en') ||
      APP_LANGUAGES[0]
    );
  }, [resolvedCode]);

  const setLocale = async (code: string) => {
    setLanguageMode(code);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, code);
    } catch {}
  };

  const t = (key: keyof TranslationDict): string => {
    const dict = resolveDictionary(resolvedCode);
    return dict[key] ?? TRANSLATIONS.en[key] ?? TRANSLATIONS.de[key] ?? String(key);
  };

  return (
    <I18nContext.Provider
      value={{
        languageMode,
        language,
        languages: APP_LANGUAGES,
        setLocale,
        t,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => useContext(I18nContext);
