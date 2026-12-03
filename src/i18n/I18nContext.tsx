import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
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
  language: TranslatorLanguage;
  languages: TranslatorLanguage[];
  setLocale: (code: string) => void;
  t: (key: TranslationKey) => string;
};

const I18nContext = createContext<I18nContextValue>({
  locale: 'de',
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
  const [locale, setLocaleState] = useState<string>(() =>
    detectDeviceLanguageCode()
  );

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (stored) {
          setLocaleState(findLanguage(stored).code);
        }
      })
      .catch(() => {});
  }, []);

  const setLocale = (code: string) => {
    const valid = findLanguage(code).code;
    setLocaleState(valid);
    AsyncStorage.setItem(STORAGE_KEY, valid).catch(() => {});
  };

  const value = useMemo<I18nContextValue>(() => {
    const language = findLanguage(locale);
    const activeDict = ALL_TRANSLATIONS[language.code] || en;

    return {
      locale: language.code,
      language,
      languages: translatorLanguages,
      setLocale,
      t: (key: TranslationKey) =>
        activeDict[key] || en[key] || de[key] || String(key),
    };
  }, [locale]);

  return (
    <I18nContext.Provider value={value}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
