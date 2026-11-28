import React, { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Linking,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { useColors } from '../theme/ThemeContext';

import {
  getProviderKey,
  saveProviderKey,
  deleteProviderKey,
} from '../services/ai/keyStore';

const PROVIDER_LIST = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    description: 'KI-Texte und kreative Inhalte',
    keyUrl: 'https://aistudio.google.com/apikey',
  },
  {
    id: 'groq',
    name: 'Groq',
    description: 'Alternativer KI-Anbieter',
    keyUrl: 'https://console.groq.com/keys',
  },
];

export default function AISettingsScreen({ onBack }) {
  const C = useColors();

  const [selectedProvider, setSelectedProvider] = useState('gemini');
  const [keys, setKeys] = useState({
    gemini: '',
    groq: '',
  });

  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const colors = {
    background: C.background,
    surface: C.card,
    text: C.text,
    muted: C.textMuted,
    border: C.cardBorder,
    primary: C.accent,
    selected: C.accentSoft,
    selectedText: C.accentText,
    danger: '#E76B78',
  };

  const styles = createStyles(colors);

  const currentProvider = PROVIDER_LIST.find(
    item => item.id === selectedProvider
  );

  useEffect(() => {
    loadKeys();
  }, []);

  const loadKeys = async () => {
    try {
      setLoading(true);

      const geminiKey = await getProviderKey('gemini');
      const groqKey = await getProviderKey('groq');

      setKeys({
        gemini: geminiKey || '',
        groq: groqKey || '',
      });
    } catch (error) {
      console.error('[AISettings] Load error:', error);

      Alert.alert(
        'Fehler',
        'Die gespeicherten API-Schlüssel konnten nicht geladen werden.'
      );
    } finally {
      setLoading(false);
    }
  };

  const saveKey = async () => {
    const key = keys[selectedProvider].trim();

    if (!key) {
      Alert.alert(
        'API-Schlüssel fehlt',
        'Bitte gib zuerst deinen API-Schlüssel ein.'
      );
      return;
    }

    try {
      setSaving(true);

      await saveProviderKey(selectedProvider, key);

      Alert.alert(
        'Gespeichert',
        `Dein ${currentProvider.name}-Schlüssel wurde sicher auf diesem Gerät gespeichert.`
      );
    } catch (error) {
      console.error('[AISettings] Save error:', error);

      Alert.alert(
        'Speichern fehlgeschlagen',
        'Der API-Schlüssel konnte nicht gespeichert werden.'
      );
    } finally {
      setSaving(false);
    }
  };

  const removeKey = () => {
    Alert.alert(
      'API-Schlüssel löschen',
      `Möchtest du deinen ${currentProvider.name}-Schlüssel wirklich löschen?`,
      [
        {
          text: 'Abbrechen',
          style: 'cancel',
        },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteProviderKey(selectedProvider);

              setKeys(previous => ({
                ...previous,
                [selectedProvider]: '',
              }));

              Alert.alert(
                'Gelöscht',
                'Der API-Schlüssel wurde von diesem Gerät entfernt.'
              );
            } catch (error) {
              console.error('[AISettings] Delete error:', error);

              Alert.alert(
                'Fehler',
                'Der API-Schlüssel konnte nicht gelöscht werden.'
              );
            }
          },
        },
      ]
    );
  };
  
  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={styles.safeArea}
    >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backButton}
        >
          <Text style={styles.backText}>Zurück</Text>
        </TouchableOpacity>

        <View>
          <Text style={styles.headerTitle}>KI-Einstellungen</Text>
          <Text style={styles.headerSubtitle}>
            Deine eigenen API-Schlüssel
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>
            Eigene KI-Verbindungen
          </Text>

          <Text style={styles.infoText}>
            Verbinde MarketingOS AI mit deinem eigenen KI-Konto.
            Dein API-Schlüssel wird lokal auf deinem Gerät gespeichert
            und nicht in die APK eingebaut.
          </Text>
        </View>

        <Text style={styles.sectionTitle}>
          KI-Anbieter auswählen
        </Text>

        {PROVIDER_LIST.map(provider => {
          const selected = selectedProvider === provider.id;
          const configured = Boolean(keys[provider.id]);

          return (
            <TouchableOpacity
              key={provider.id}
              style={[
                styles.providerCard,
                selected && styles.providerCardSelected,
              ]}
              onPress={() => {
                setSelectedProvider(provider.id);
                setVisible(false);
              }}
              activeOpacity={0.85}
            >
              <View style={styles.providerInfo}>
                <Text style={styles.providerName}>
                  {provider.name}
                </Text>

                <Text style={styles.providerDescription}>
                  {provider.description}
                </Text>
              </View>

              <View style={styles.providerStatus}>
                <View
                  style={[
                    styles.statusDot,
                    configured
                      ? styles.statusActive
                      : styles.statusInactive,
                  ]}
                />

                <Text style={styles.statusText}>
                  {configured ? 'Eingerichtet' : 'Nicht eingerichtet'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}

        <View style={styles.keyCard}>
          <Text style={styles.keyTitle}>
            {currentProvider.name}
          </Text>

          <Text style={styles.keyDescription}>
            {currentProvider.description}
          </Text>

          <Text style={styles.fieldLabel}>
            API-Schlüssel
          </Text>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.loadingText}>
                Schlüssel werden geladen...
              </Text>
            </View>
          ) : (
            <TextInput
              style={styles.keyInput}
              value={keys[selectedProvider]}
              onChangeText={value =>
                setKeys(previous => ({
                  ...previous,
                  [selectedProvider]: value,
                }))
              }
              placeholder="API-Schlüssel hier eingeben"
              placeholderTextColor={colors.muted}
              secureTextEntry={!visible}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              multiline={false}
            />
          )}

          <TouchableOpacity
            style={styles.visibilityButton}
            onPress={() => setVisible(previous => !previous)}
          >
            <Text style={styles.visibilityText}>
              {visible ? 'Schlüssel verbergen' : 'Schlüssel anzeigen'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => Linking.openURL(currentProvider.keyUrl)}
          >
            <Text style={styles.linkText}>
              API-Schlüssel beim Anbieter erstellen
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.saveButton,
              (saving || loading) && styles.disabledButton,
            ]}
            onPress={saveKey}
            disabled={saving || loading}
            activeOpacity={0.85}
          >
            <Text style={styles.saveButtonText}>
              {saving ? 'Wird gespeichert...' : 'API-Schlüssel speichern'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.deleteButton}
            onPress={removeKey}
            disabled={loading || saving || !keys[selectedProvider]}
          >
            <Text
              style={[
                styles.deleteButtonText,
                !keys[selectedProvider] && styles.disabledText,
              ]}
            >
              Gespeicherten Schlüssel löschen
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>
            Hinweis zur Sicherheit
          </Text>

          <Text style={styles.noticeText}>
            Die Schlüssel werden mit Expo SecureStore auf dem Gerät
            gespeichert. Sie sind dadurch im Ruhezustand geschützt.
            Während einer KI-Anfrage verwendet die App den jeweiligen
            Schlüssel zur Verbindung mit dem Anbieter.
          </Text>
        </View>

        <Text style={styles.footer}>
          MarketingOS AI · KI-Verbindungen
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
function createStyles(C) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: C.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 18,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
    },
    backButton: {
      paddingVertical: 8,
      paddingRight: 18,
    },
    backText: {
      color: C.primary,
      fontSize: 14,
      fontWeight: '700',
    },
    headerTitle: {
      color: C.text,
      fontSize: 20,
      fontWeight: '800',
    },
    headerSubtitle: {
      color: C.muted,
      fontSize: 12,
      marginTop: 3,
    },
    content: {
      padding: 18,
      paddingBottom: 45,
    },
    infoCard: {
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 15,
      padding: 17,
      marginBottom: 24,
    },
    infoTitle: {
      color: C.text,
      fontSize: 18,
      fontWeight: '800',
      marginBottom: 9,
    },
    infoText: {
      color: C.muted,
      fontSize: 13,
      lineHeight: 21,
    },
    sectionTitle: {
      color: C.text,
      fontSize: 16,
      fontWeight: '800',
      marginBottom: 12,
    },
    providerCard: {
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 13,
      padding: 15,
      marginBottom: 10,
    },
    providerCardSelected: {
      borderColor: C.primary,
      backgroundColor: C.selected,
    },
    providerInfo: {
      marginBottom: 12,
    },
    providerName: {
      color: C.text,
      fontSize: 15,
      fontWeight: '800',
    },
    providerDescription: {
      color: C.muted,
      fontSize: 12,
      marginTop: 4,
    },
    providerStatus: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginRight: 7,
    },
    statusActive: {
      backgroundColor: '#35B779',
    },
    statusInactive: {
      backgroundColor: C.muted,
    },
    statusText: {
      color: C.muted,
      fontSize: 11,
      fontWeight: '600',
    },
    keyCard: {
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 15,
      padding: 17,
      marginTop: 15,
    },
    keyTitle: {
      color: C.text,
      fontSize: 19,
      fontWeight: '800',
    },
    keyDescription: {
      color: C.muted,
      fontSize: 12,
      marginTop: 5,
      marginBottom: 22,
    },
    fieldLabel: {
      color: C.text,
      fontSize: 13,
      fontWeight: '700',
      marginBottom: 9,
    },
    keyInput: {
      backgroundColor: C.background,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 10,
      padding: 14,
      color: C.text,
      fontSize: 13,
      minHeight: 49,
    },
    loadingContainer: {
      minHeight: 55,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    loadingText: {
      color: C.muted,
      fontSize: 12,
    },
    visibilityButton: {
      alignSelf: 'flex-end',
      paddingVertical: 10,
    },
    visibilityText: {
      color: C.primary,
      fontSize: 12,
      fontWeight: '700',
    },
    linkButton: {
      paddingVertical: 12,
    },
    linkText: {
      color: C.primary,
      fontSize: 13,
      fontWeight: '700',
      textDecorationLine: 'underline',
    },
    saveButton: {
      backgroundColor: C.primary,
      borderRadius: 11,
      padding: 15,
      alignItems: 'center',
      marginTop: 12,
    },
    saveButtonText: {
      color: C.text,
      fontSize: 14,
      fontWeight: '800',
    },
    disabledButton: {
      opacity: 0.55,
    },
    deleteButton: {
      alignItems: 'center',
      padding: 14,
      marginTop: 7,
    },
    deleteButtonText: {
      color: C.danger,
      fontSize: 12,
      fontWeight: '700',
    },
    disabledText: {
      opacity: 0.35,
    },
    noticeCard: {
      backgroundColor: C.surface,
      borderRadius: 13,
      padding: 16,
      marginTop: 20,
      borderWidth: 1,
      borderColor: C.border,
    },
    noticeTitle: {
      color: C.text,
      fontSize: 13,
      fontWeight: '800',
      marginBottom: 8,
    },
    noticeText: {
      color: C.muted,
      fontSize: 12,
      lineHeight: 19,
    },
    footer: {
      color: C.muted,
      textAlign: 'center',
      fontSize: 11,
      marginTop: 25,
    },
  });
}
