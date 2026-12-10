import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { useColors } from '../theme/ThemeContext';
import { LicensesModal } from '../components/LicensesModal';
import { useI18n } from '../i18n/I18nContext';
import { detectDeviceLanguageCode } from '../i18n/languages';
import { TRANSLATIONS } from '../i18n/translations';

import {
  PROVIDERS,
  PROVIDER_INFO,
  checkApiKey,
  deleteProviderKey,
  getProviderKey,
  saveProviderKey,
} from '../services/ai/keyStore';

// Rechtstexte (GitHub Pages, Repository linguaflow-recht, Ordner marketingos-ai):
// deutsche Seiten bei deutscher Systemsprache, sonst die englischen.
const LEGAL_BASE =
  'https://' + 'linguaflowai' + '.github.io/' + 'linguaflow-recht/' + 'marketingos-ai/';
const PRIVACY_URL_DE = LEGAL_BASE + 'datenschutz';
const IMPRINT_URL_DE = LEGAL_BASE + 'impressum';
const PRIVACY_URL_EN = LEGAL_BASE + 'privacy';
const IMPRINT_URL_EN = LEGAL_BASE + 'imprint';

function getCheckFeedback(status, providerName) {
  switch (status) {
    case 'ok':
      return {
        title: 'Verbindung erfolgreich',
        message: `${providerName} hat deinen API-Schlüssel akzeptiert.`,
      };
    case 'invalid':
      return {
        title: 'API-Schlüssel ungültig',
        message: `Der eingegebene API-Schlüssel wurde von ${providerName} abgelehnt.`,
      };
    case 'limit':
      return {
        title: 'Kontingent oder Rate-Limit erreicht',
        message: `${providerName} hat die Anfrage wegen eines Nutzungslimits abgewiesen.`,
      };
    case 'region':
      return {
        title: 'Region nicht unterstützt',
        message: `${providerName} ist für diesen API-Schlüssel in der aktuellen Region nicht verfügbar.`,
      };
    case 'network':
      return {
        title: 'Keine Verbindung',
        message: `${providerName} konnte nicht erreicht werden. Bitte prüfe deine Internetverbindung.`,
      };
    default:
      return {
        title: 'Prüfung nicht abgeschlossen',
        message: `Die Antwort von ${providerName} konnte nicht eindeutig ausgewertet werden.`,
      };
  }
}

export default function AISettingsScreen({ onBack }) {
  const C = useColors();
  const { t } = useI18n();

  // Deutsch nur bei deutscher Systemsprache, sonst Englisch.
  const isGerman = detectDeviceLanguageCode() === 'de';
  const legalDict = isGerman ? TRANSLATIONS.de : TRANSLATIONS.en;
  const privacyUrl = isGerman ? PRIVACY_URL_DE : PRIVACY_URL_EN;
  const imprintUrl = isGerman ? IMPRINT_URL_DE : IMPRINT_URL_EN;

  const [licensesOpen, setLicensesOpen] = useState(false);
  const [selected, setSelected] = useState(PROVIDERS[0]);
  const [inputKey, setInputKey] = useState('');
  const [stored, setStored] = useState(false);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const info = PROVIDER_INFO[selected];
    useEffect(() => {
    let active = true;

    async function loadKey() {
      setLoading(true);
      setVisible(false);

      try {
        const key = await getProviderKey(selected);

        if (!active) return;

        if (key) {
          setInputKey(key);
          setStored(true);
        } else {
          setInputKey('');
          setStored(false);
        }
      } catch {
        if (!active) return;
        setInputKey('');
        setStored(false);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadKey();

    return () => {
      active = false;
    };
  }, [selected]);

  async function handleTest() {
    const trimmed = inputKey.trim();

    if (!trimmed) {
      Alert.alert(t('noticeTitle'), t('aiApiKeyPlaceholder'));
      return;
    }

    setTesting(true);

    try {
      const status = await checkApiKey(trimmed, selected);
      const feedback = getCheckFeedback(status, info.name);

      Alert.alert(feedback.title, feedback.message);
    } finally {
      setTesting(false);
    }
  }

  async function handleSave() {
    const trimmed = inputKey.trim();

    if (!trimmed) {
      Alert.alert(t('noticeTitle'), t('aiApiKeyPlaceholder'));
      return;
    }

    setSaving(true);

    try {
      const status = await checkApiKey(trimmed, selected);

      if (status !== 'ok') {
        const feedback = getCheckFeedback(status, info.name);

        Alert.alert(feedback.title, feedback.message);
        return;
      }

      await saveProviderKey(selected, trimmed);
      setInputKey(trimmed);
      setStored(true);
      setVisible(false);

      Alert.alert(
        t('savedTitle'),
        `${info.name} – ${t('aiStoredBadge')}`
      );
    } catch {
      Alert.alert(t('errorTitle'), 'Der API-Schlüssel konnte nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    Alert.alert(
      t('aiDeleteKeyBtn'),
      `${info.name}?`,
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteProviderKey(selected);
              setInputKey('');
              setStored(false);
              setVisible(false);
            } catch {
              Alert.alert(t('errorTitle'), 'Der gespeicherte Schlüssel konnte nicht gelöscht werden.');
            }
          },
        },
      ]
    );
  }

  async function openProviderPage() {
    try {
      await Linking.openURL(info.keyUrl);
    } catch {
      Alert.alert(t('errorTitle'), 'Die Seite des Anbieters konnte nicht geöffnet werden.');
    }
  }

  const styles = createStyles(C);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Pressable onPress={onBack} style={styles.backButton}>
            <Text style={styles.backText}>{t('back')}</Text>
          </Pressable>

          <Text style={styles.eyebrow}>{t('aiHeading').toUpperCase()}</Text>
          <Text style={styles.title}>{t('aiTitle')}</Text>
          <Text style={styles.subtitle}>{t('aiDesc')}</Text>
        </View>
               <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t('aiSelectProvider')}</Text>

          {PROVIDERS.map(providerId => {
            const provider = PROVIDER_INFO[providerId];
            const active = providerId === selected;

            return (
              <Pressable
                key={providerId}
                onPress={() => setSelected(providerId)}
                style={[
                  styles.providerItem,
                  active && styles.providerItemActive,
                ]}
              >
                <View style={styles.providerRow}>
                  <Text
                    style={[
                      styles.providerName,
                      active && styles.providerNameActive,
                    ]}
                  >
                    {provider.name}
                  </Text>

                  <Text
                    style={[
                      styles.providerBadge,
                      active && styles.providerBadgeActive,
                    ]}
                  >
                    {providerId === 'gemini'
                      ? t('aiBadgePrimary')
                      : t('aiBadgeFallback')}
                  </Text>
                </View>

                <Text style={styles.providerDesc}>
                  {providerId === 'gemini'
                    ? t('aiGeminiDesc')
                    : t('aiGroqDesc')}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('aiApiKeySection')}</Text>

            <Text
              style={[
                styles.statusBadge,
                stored ? styles.statusStored : styles.statusMissing,
              ]}
            >
              {stored ? t('aiStoredBadge') : t('aiMissingBadge')}
            </Text>
          </View>

          <Text style={styles.label}>
            {t('aiApiKeyLabel')} ({info.name})
          </Text>

          {loading ? (
            <View style={styles.loaderBox}>
              <ActivityIndicator color={C.accent} />
            </View>
          ) : (
            <>
              <View style={styles.inputRow}>
                <TextInput
                  value={inputKey}
                  onChangeText={setInputKey}
                  placeholder={t('aiApiKeyPlaceholder')}
                  placeholderTextColor={C.textMuted}
                  secureTextEntry={!visible}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                />

                <Pressable
                  onPress={() => setVisible(prev => !prev)}
                  style={styles.toggleButton}
                >
                  <Text style={styles.toggleText}>
                    {visible ? t('aiHideKey') : t('aiShowKey')}
                  </Text>
                </Pressable>
              </View>

              <Pressable onPress={openProviderPage} style={styles.linkButton}>
                <Text style={styles.linkText}>
                  {t('aiGetKeyLink')}
                </Text>
              </Pressable>

              <View style={styles.actions}>
                <Pressable
                  onPress={handleTest}
                  disabled={testing || saving}
                  style={[
                    styles.secondaryButton,
                    (testing || saving) && styles.disabled,
                  ]}
                >
                  {testing ? (
                    <ActivityIndicator color={C.text} />
                  ) : (
                    <Text style={styles.secondaryButtonText}>
                      {t('aiTestBtn')}
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  onPress={handleSave}
                  disabled={saving || testing}
                  style={[
                    styles.primaryButton,
                    (saving || testing) && styles.disabled,
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator color={C.isDark ? C.background : C.text} />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {t('aiSaveKeyBtn')}
                    </Text>
                  )}
                </Pressable>

                {stored && (
                  <Pressable
                    onPress={handleDelete}
                    disabled={saving || testing}
                    style={styles.deleteButton}
                  >
                    <Text style={styles.deleteButtonText}>
                      {t('aiDeleteKeyBtn')}
                    </Text>
                  </Pressable>
                )}
              </View>
            </>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t('aiPrivacyTitle')}</Text>

          <Text style={styles.infoText}>{t('aiPrivacyText1')}</Text>

          <Text style={[styles.infoText, { marginTop: 10 }]}>
            {t('aiPrivacyText2')}
          </Text>
        </View>

        {/* Links zu Datenschutzerklärung und Impressum (deutsch oder englisch je nach Systemsprache) */}
        <View style={styles.legalRow}>
          <Pressable
            onPress={() => Linking.openURL(privacyUrl)}
            accessibilityRole="link"
            style={styles.legalChip}
          >
            <Text style={styles.legalText} numberOfLines={1}>
              {legalDict.legalPrivacyTitle} ↗
            </Text>
          </Pressable>
          <Pressable
            onPress={() => Linking.openURL(imprintUrl)}
            accessibilityRole="link"
            style={styles.legalChip}
          >
            <Text style={styles.legalText} numberOfLines={1}>
              {legalDict.legalImprintTitle} ↗
            </Text>
          </Pressable>
        </View>

        {/* Open-Source-Lizenzen: öffnet ein Fenster in der App (gleiche Sprache wie die Links darüber) */}
        <View style={[styles.legalRow, { marginTop: 8 }]}>
          <Pressable
            onPress={() => setLicensesOpen(true)}
            accessibilityRole="button"
            style={styles.legalChip}
          >
            <Text style={styles.legalText} numberOfLines={1}>
              {legalDict.licensesTitle}
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <LicensesModal
        visible={licensesOpen}
        onClose={() => setLicensesOpen(false)}
        L={{
          licensesTitle: legalDict.licensesTitle,
          licensesClose: legalDict.licensesClose,
        }}
      />
    </SafeAreaView>
  );
                  }
                  const createStyles = C => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.background,
  },
  content: {
    padding: 18,
    paddingBottom: 36,
  },
  header: {
    marginBottom: 18,
  },
  backButton: {
    alignSelf: 'flex-start',
    backgroundColor: C.card,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  backText: {
    color: C.accentText,
    fontWeight: '700',
    fontSize: 13,
  },
  eyebrow: {
    color: C.accentText,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  title: {
    color: C.text,
    fontSize: 26,
    fontWeight: '900',
    marginTop: 6,
  },
  subtitle: {
    color: C.textMuted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
  },
  card: {
    backgroundColor: C.card,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: C.text,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 10,
  },
  providerItem: {
    backgroundColor: C.background,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginTop: 8,
  },
  providerItemActive: {
    borderColor: C.accent,
    backgroundColor: C.accentSoft,
  },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  providerName: {
    color: C.text,
    fontSize: 15,
    fontWeight: '800',
  },
  providerNameActive: {
    color: C.accentText,
  },
  providerBadge: {
    color: C.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  providerBadgeActive: {
    color: C.accentText,
  },
  providerDesc: {
    color: C.textMuted,
    fontSize: 13,
    marginTop: 5,
    lineHeight: 19,
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusStored: {
    color: C.accentText,
    backgroundColor: C.accentSoft,
  },
  statusMissing: {
    color: C.textMuted,
    backgroundColor: C.background,
  },
  label: {
    color: C.textMuted,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  loaderBox: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: C.background,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: C.text,
    fontSize: 14,
  },
  toggleButton: {
    backgroundColor: C.background,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 13,
  },
  toggleText: {
    color: C.accentText,
    fontSize: 12,
    fontWeight: '800',
  },
  linkButton: {
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  linkText: {
    color: C.accentText,
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  actions: {
    marginTop: 16,
    gap: 10,
  },
  primaryButton: {
    backgroundColor: C.accent,
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: C.isDark ? C.background : C.text,
    fontSize: 14,
    fontWeight: '900',
  },
  secondaryButton: {
    backgroundColor: C.background,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: C.text,
    fontSize: 14,
    fontWeight: '800',
  },
  deleteButton: {
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.danger || '#B94A48',
  },
  deleteButtonText: {
    color: C.danger || '#E06B68',
    fontSize: 13,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.6,
  },
  infoText: {
    color: C.textMuted,
    fontSize: 13,
    lineHeight: 20,
  },
  legalRow: {
    flexDirection: 'row',
    gap: 8,
  },
  legalChip: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.cardBorder,
  },
  legalText: {
    flexShrink: 1,
    color: C.accentText,
    fontWeight: '600',
    fontSize: 13,
  },
});
                                          
