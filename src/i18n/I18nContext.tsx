import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TRANSLATIONS, TranslationDict } from './translations';

const STORAGE_KEY = 'marketingos_app_language_v1';

interface I18nContextValue {
  language: string;
  setLanguage: (code: string) => Promise<void>;
  t: (key: keyof TranslationDict) => string;
}

const I18nContext = createContext<I18nContextValue>({
  language: 'de',
  setLanguage: async () => {},
  t: (key) => TRANSLATIONS.de[key] || String(key),
});

function resolveDictionary(code: string): TranslationDict {
  if (TRANSLATIONS[code]) return TRANSLATIONS[code];
  const base = code.split('-')[0];
  if (TRANSLATIONS[base]) return TRANSLATIONS[base];
  return TRANSLATIONS.en;
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<string>('de');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved) setLanguageState(saved);
      })
      .catch(() => {});
  }, []);

  const setLanguage = async (code: string) => {
    setLanguageState(code);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, code);
    } catch {}
  };

  const t = (key: keyof TranslationDict): string => {
    const dict = resolveDictionary(language);
    return dict[key] ?? TRANSLATIONS.en[key] ?? TRANSLATIONS.de[key] ?? String(key);
  };

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => useContext(I18nContext);
