import { NativeModules, Platform } from 'react-native';

export type TranslatorLanguage = {
  code: string;
  speech: string;
  enName: string;
  nativeName: string;
  isRTL?: boolean;
};

export const translatorLanguages: TranslatorLanguage[] = [
  { code: 'de', speech: 'de-DE', enName: 'German', nativeName: 'Deutsch' },
  { code: 'en', speech: 'en-US', enName: 'English', nativeName: 'English' },
  { code: 'es', speech: 'es-ES', enName: 'Spanish', nativeName: 'Español' },
  { code: 'fr', speech: 'fr-FR', enName: 'French', nativeName: 'Français' },
  { code: 'it', speech: 'it-IT', enName: 'Italian', nativeName: 'Italiano' },
  { code: 'pt', speech: 'pt-BR', enName: 'Portuguese', nativeName: 'Português' },
  { code: 'vi', speech: 'vi-VN', enName: 'Vietnamese', nativeName: 'Tiếng Việt' },
  { code: 'ja', speech: 'ja-JP', enName: 'Japanese', nativeName: '日本語' },
  { code: 'ko', speech: 'ko-KR', enName: 'Korean', nativeName: '한국어' },
  { code: 'zh', speech: 'zh-CN', enName: 'Mandarin Chinese', nativeName: '中文' },
  { code: 'yue', speech: 'yue-HK', enName: 'Cantonese', nativeName: '廣東話' },
  { code: 'ru', speech: 'ru-RU', enName: 'Russian', nativeName: 'Русский' },
  { code: 'tr', speech: 'tr-TR', enName: 'Turkish', nativeName: 'Türkçe' },
  { code: 'ar', speech: 'ar', enName: 'Arabic', nativeName: 'العربية', isRTL: true },
  { code: 'hi', speech: 'hi-IN', enName: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'tl', speech: 'fil-PH', enName: 'Tagalog / Filipino', nativeName: 'Filipino' },
  { code: 'th', speech: 'th-TH', enName: 'Thai', nativeName: 'ไทย' },
  { code: 'id', speech: 'id-ID', enName: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  { code: 'ms', speech: 'ms-MY', enName: 'Malay', nativeName: 'Bahasa Melayu' },
  { code: 'nl', speech: 'nl-NL', enName: 'Dutch', nativeName: 'Nederlands' },
  { code: 'pl', speech: 'pl-PL', enName: 'Polish', nativeName: 'Polski' },
  { code: 'uk', speech: 'uk-UA', enName: 'Ukrainian', nativeName: 'Українська' },
  { code: 'sv', speech: 'sv-SE', enName: 'Swedish', nativeName: 'Svenska' },
  { code: 'el', speech: 'el-GR', enName: 'Greek', nativeName: 'Ελληνικά' },
  { code: 'da', speech: 'da-DK', enName: 'Danish', nativeName: 'Dansk' },
  { code: 'no', speech: 'nb-NO', enName: 'Norwegian', nativeName: 'Norsk' },
  { code: 'fi', speech: 'fi-FI', enName: 'Finnish', nativeName: 'Suomi' },
  { code: 'cs', speech: 'cs-CZ', enName: 'Czech', nativeName: 'Čeština' },
  { code: 'hu', speech: 'hu-HU', enName: 'Hungarian', nativeName: 'Magyar' },
  { code: 'ro', speech: 'ro-RO', enName: 'Romanian', nativeName: 'Română' },
  { code: 'hr', speech: 'hr-HR', enName: 'Croatian', nativeName: 'Hrvatski' },
  { code: 'sr', speech: 'sr-RS', enName: 'Serbian', nativeName: 'Српски' },
  { code: 'sk', speech: 'sk-SK', enName: 'Slovak', nativeName: 'Slovenčina' },
  { code: 'sl', speech: 'sl-SI', enName: 'Slovenian', nativeName: 'Slovenščina' },
  { code: 'bg', speech: 'bg-BG', enName: 'Bulgarian', nativeName: 'Български' },
  { code: 'he', speech: 'he-IL', enName: 'Hebrew', nativeName: 'עברית', isRTL: true },
  { code: 'fa', speech: 'fa-IR', enName: 'Persian', nativeName: 'فارسی', isRTL: true },
  { code: 'sw', speech: 'sw-KE', enName: 'Swahili', nativeName: 'Kiswahili' },
  { code: 'am', speech: 'am-ET', enName: 'Amharic', nativeName: 'አማርኛ' },
  { code: 'yo', speech: 'yo-NG', enName: 'Yoruba', nativeName: 'Yorùbá' },
  { code: 'zu', speech: 'zu-ZA', enName: 'Zulu', nativeName: 'isiZulu' },
  { code: 'af', speech: 'af-ZA', enName: 'Afrikaans', nativeName: 'Afrikaans' },
  { code: 'bn', speech: 'bn-BD', enName: 'Bengali', nativeName: 'বাংলা' },
  { code: 'ur', speech: 'ur-PK', enName: 'Urdu', nativeName: 'اردو', isRTL: true },
  { code: 'ta', speech: 'ta-IN', enName: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te', speech: 'te-IN', enName: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'pa', speech: 'pa-IN', enName: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'my', speech: 'my-MM', enName: 'Burmese', nativeName: 'မြန်မာ' },
  { code: 'km', speech: 'km-KH', enName: 'Khmer', nativeName: 'ខ្មែរ' },
  { code: 'lo', speech: 'lo-LA', enName: 'Lao', nativeName: 'ລາວ' },
  { code: 'mn', speech: 'mn-MN', enName: 'Mongolian', nativeName: 'Монгол' },
  { code: 'ka', speech: 'ka-GE', enName: 'Georgian', nativeName: 'ქართული' },
  { code: 'hy', speech: 'hy-AM', enName: 'Armenian', nativeName: 'Հայերեն' },
  { code: 'sq', speech: 'sq-AL', enName: 'Albanian', nativeName: 'Shqip' },
  { code: 'lt', speech: 'lt-LT', enName: 'Lithuanian', nativeName: 'Lietuvių' },
  { code: 'lv', speech: 'lv-LV', enName: 'Latvian', nativeName: 'Latviešu' },
  { code: 'et', speech: 'et-EE', enName: 'Estonian', nativeName: 'Eesti' },
  { code: 'eu', speech: 'eu-ES', enName: 'Basque', nativeName: 'Euskara' },
  { code: 'ca', speech: 'ca-ES', enName: 'Catalan', nativeName: 'Català' },
  { code: 'ga', speech: 'ga-IE', enName: 'Irish', nativeName: 'Gaeilge' },
  { code: 'is', speech: 'is-IS', enName: 'Icelandic', nativeName: 'Íslenska' },
  { code: 'qu', speech: 'qu', enName: 'Quechua', nativeName: 'Runasimi' },
  { code: 'gn', speech: 'gn-PY', enName: 'Guarani', nativeName: "Avañe'ẽ" },
  { code: 'nv', speech: 'nv-US', enName: 'Navajo', nativeName: 'Diné bizaad' },
  { code: 'eo', speech: 'eo', enName: 'Esperanto', nativeName: 'Esperanto' },
  { code: 'la', speech: 'la', enName: 'Latin', nativeName: 'Latina' },
  { code: 'sa', speech: 'sa-IN', enName: 'Sanskrit', nativeName: 'संस्कृतम्' },
  { code: 'grc', speech: 'grc', enName: 'Ancient Greek', nativeName: 'Ἀρχαία ἑλληνική' },
];

export function findLanguage(code: string): TranslatorLanguage {
  const normalized = String(code || '').trim().toLowerCase();
  const short = normalized.split(/[-_]/)[0];
  return (
    translatorLanguages.find((l) => l.code.toLowerCase() === normalized) ??
    translatorLanguages.find((l) => l.code.toLowerCase() === short) ??
    translatorLanguages[0]
  );
}

export function detectDeviceLanguageCode(): string {
  try {
    const rawLocale =
      Platform.OS === 'ios'
        ? NativeModules.SettingsManager?.settings?.AppleLocale ||
          NativeModules.SettingsManager?.settings?.AppleLanguages?.[0]
        : NativeModules.I18nManager?.localeIdentifier ||
          Intl.DateTimeFormat().resolvedOptions().locale;

    if (typeof rawLocale === 'string' && rawLocale.trim()) {
      return findLanguage(rawLocale).code;
    }
  } catch {
    // Fallback auf Deutsch
  }
  return 'de';
}
