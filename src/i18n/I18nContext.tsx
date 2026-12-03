import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  detectDeviceLanguageCode,
  findLanguage,
  translatorLanguages,
  type TranslatorLanguage,
} from './languages';
import { de } from './translations/de';
import { en } from './translations/en';
import { pack1, pack1Part2 } from './translations/pack1';
import { pack2, pack2Part2 } from './translations/pack2';
import { pack3, pack3Part2 } from './translations/pack3';
import { pack4, pack4Part2 } from './translations/pack4';
import { pack5, pack5Part2 } from './translations/pack5';
import { pack6, pack6Part2 } from './translations/pack6';

export type TranslationKey = keyof typeof de;

const STORAGE_KEY = 'marketingos:app-language';

const ALL_TRANSLATIONS: Record<string, Record<string, string>> = {
  de,
  en,
  ...pack1,
  ...pack1Part2,
  ...pack2,
  ...pack2Part2,
  ...pack3,
  ...pack3Part2,
  ...pack4,
  ...pack4Part2,
  ...pack5,
  ...pack5Part2,
  ...pack6,
  ...pack6Part2,
};

type I18nContextValue = {
  locale: string;
  languageMode: 'system' | string;
  language: TranslatorLanguage;
  languages: TranslatorLanguage[];
  setLocale: (code: 'system' | string) => void;
  t: (key: TranslationKey) => string;
};

const I18nContext = createContext<I18nContextValue>({
  locale: 'de',
  languageMode: 'system',
  language: translatorLanguages[0],
  languages: translatorLanguages,
  setLocale: () => {},
  t: (key) => de[key] || en[key] || String(key),
});

export function I18nProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [languageMode, setLanguageMode] = useState<'system' | string>('system');
  const [systemLocale, setSystemLocale] = useState<string>(() =>
    detectDeviceLanguageCode()
  );

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (stored && stored !== 'system') {
          setLanguageMode(findLanguage(stored).code);
        }
      })
      .catch(() => {});

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setSystemLocale(detectDeviceLanguageCode());
      }
    });

    return () => subscription.remove();
  }, []);

  const setLocale = (code: 'system' | string) => {
    if (code === 'system') {
      setLanguageMode('system');
      setSystemLocale(detectDeviceLanguageCode());
      AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
      return;
    }

    const valid = findLanguage(code).code;
    setLanguageMode(valid);
    AsyncStorage.setItem(STORAGE_KEY, valid).catch(() => {});
  };

  const activeLocale =
    languageMode === 'system' ? systemLocale : languageMode;

  const value = useMemo<I18nContextValue>(() => {
    const language = findLanguage(activeLocale);
    const activeDict = ALL_TRANSLATIONS[language.code] || en;

    return {
      locale: language.code,
      languageMode,
      language,
      languages: translatorLanguages,
      setLocale,
      t: (key: TranslationKey) =>
        activeDict[key] || en[key] || de[key] || String(key),
    };
  }, [activeLocale, languageMode]);

  return (
    <I18nContext.Provider value={value}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
