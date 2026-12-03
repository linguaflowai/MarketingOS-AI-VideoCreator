import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  translatorLanguages,
  TranslatorLanguage,
  findLanguage,
  detectDeviceLanguageCode,
} from './languages';
import { TRANSLATIONS, TranslationDict } from './translations';

const STORAGE_KEY = 'marketingos_app_language_v1';

function resolveDictionary(code: string): TranslationDict {
  const normalized = String(code || '').trim().toLowerCase();
  if (TRANSLATIONS[normalized]) return TRANSLATIONS[normalized];
  const base = normalized.split(/[-_]/)[0];
  if (TRANSLATIONS[base]) return TRANSLATIONS[base];
  return TRANSLATIONS.en;
}

interface I18nContextValue {
  languageMode: string;
  language: TranslatorLanguage;
  languages: TranslatorLanguage[];
  setLocale: (code: string) => Promise<void>;
  t: (key: keyof TranslationDict) => string;
}

const DEFAULT_LANG = findLanguage('de');

const I18nContext = createContext<I18nContextValue>({
  languageMode: 'system',
  language: DEFAULT_LANG,
  languages: translatorLanguages,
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
    if (languageMode === 'system') return detectDeviceLanguageCode();
    return languageMode;
  }, [languageMode]);

  const language = useMemo(() => {
    return findLanguage(resolvedCode);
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
        languages: translatorLanguages,
        setLocale,
        t,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => useContext(I18nContext);
