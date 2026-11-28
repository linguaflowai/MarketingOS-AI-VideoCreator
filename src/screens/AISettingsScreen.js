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
    description: 'KI für Texte und Videos',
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
  const colors = useColors();

  const [selectedProvider, setSelectedProvider] = useState('gemini');
  const [apiKey, setApiKey] = useState('');
  const [visible, setVisible] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const C = {
    background: colors.background,
    surface: colors.surface,
    text: colors.text,
    muted: colors.muted,
    primary: colors.primary,
    border: colors.border,
    input: colors.input || colors.surface,
  };

  useEffect(() => {
    loadKeys();
  }, []);

  async function loadKeys() {
    setLoading(true);

    try {
      const storedKey = await getProviderKey(selectedProvider);
      setApiKey(storedKey || '');
    } catch (error) {
      Alert.alert(
        'Fehler',
        'Der gespeicherte API-Schlüssel konnte nicht geladen werden.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function selectProvider(providerId) {
    setSelectedProvider(providerId);
    setApiKey('');
    setVisible(false);
    setLoading(true);

    try {
      const storedKey = await getProviderKey(providerId);
      setApiKey(storedKey || '');
    } catch (error) {
      Alert.alert(
        'Fehler',
        'Der API-Schlüssel konnte nicht geladen werden.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function saveKey() {
    const trimmedKey = apiKey.trim();

    if (!trimmedKey) {
      Alert.alert(
        'API-Schlüssel fehlt',
        'Bitte gib zuerst deinen API-Schlüssel ein.'
      );
      return;
    }

    setSaving(true);

    try {
      await saveProviderKey(selectedProvider, trimmedKey);

      Alert.alert(
        'Gespeichert',
        'Dein API-Schlüssel wurde sicher auf diesem Gerät gespeichert.'
      );
    } catch (error) {
      Alert.alert(
        'Speichern fehlgeschlagen',
        'Der API-Schlüssel konnte nicht gespeichert werden.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeKey() {
    Alert.alert(
      'API-Schlüssel löschen',
      'Möchtest du den gespeicherten API-Schlüssel wirklich löschen?',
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
              setApiKey('');

              Alert.alert(
                'Gelöscht',
                'Der gespeicherte API-Schlüssel wurde entfernt.'
              );
            } catch (error) {
              Alert.alert(
                'Fehler',
                'Der API-Schlüssel konnte nicht gelöscht werden.'
              );
            }
          },
        },
      ]
    );
  }
    async function testConnection() {
    const trimmedKey = apiKey.trim();

    if (!trimmedKey) {
      Alert.alert(
        'API-Schlüssel fehlt',
        'Bitte gib zuerst deinen API-Schlüssel ein.'
      );
      return;
    }

    setTesting(true);

    try {
      let response;

      if (selectedProvider === 'gemini') {
        response = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',
          {
            method: 'GET',
            headers: {
              'x-goog-api-key': trimmedKey,
            },
          }
        );
      } else if (selectedProvider === 'groq') {
        response = await fetch(
          'https://api.groq.com/openai/v1/models',
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${trimmedKey}`,
            },
          }
        );
      } else {
        throw new Error('Dieser Anbieter wird nicht unterstützt.');
      }

      if (response.ok) {
        Alert.alert(
          'Verbindung erfolgreich',
          `Die Verbindung zu ${
            PROVIDER_LIST.find(
              provider => provider.id === selectedProvider
            )?.name || selectedProvider
          } funktioniert. Dein API-Schlüssel wurde akzeptiert.`
        );
      } else {
        let errorMessage = '';

        try {
          const data = await response.json();
          errorMessage =
            data?.error?.message ||
            data?.message ||
            '';
        } catch (error) {
          errorMessage = '';
        }

        if (response.status === 401 || response.status === 403) {
          Alert.alert(
            'API-Schlüssel nicht akzeptiert',
            'Der Anbieter hat den Schlüssel abgelehnt. Bitte überprüfe ihn.'
          );
        } else if (response.status === 429) {
          Alert.alert(
            'Limit erreicht',
            'Der Anbieter meldet ein Rate-Limit oder ein ausgeschöpftes Kontingent. Das bedeutet nicht automatisch, dass dein API-Schlüssel falsch ist.'
          );
        } else {
          Alert.alert(
            `Verbindung fehlgeschlagen (${response.status})`,
            errorMessage ||
              'Der Anbieter konnte die Anfrage nicht erfolgreich bearbeiten.'
          );
        }
      }
    } catch (error) {
      Alert.alert(
        'Verbindungsfehler',
        error?.message ||
          'Bitte überprüfe deine Internetverbindung und versuche es erneut.'
      );
    } finally {
      setTesting(false);
    }
  }

  async function openKeyWebsite() {
    const provider = PROVIDER_LIST.find(
      item => item.id === selectedProvider
    );

    if (!provider) return;

    try {
      await Linking.openURL(provider.keyUrl);
    } catch (error) {
      Alert.alert(
        'Fehler',
        'Die Webseite konnte nicht geöffnet werden.'
      );
    }
  }

  const selectedProviderInfo = PROVIDER_LIST.find(
    provider => provider.id === selectedProvider
  );

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        { backgroundColor: C.background },
      ]}
    >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          style={[
            styles.backButton,
            { backgroundColor: C.surface },
          ]}
        >
          <Text style={[styles.backText, { color: C.text }]}>
            Zurück
          </Text>
        </TouchableOpacity>

        <Text style={[styles.headerTitle, { color: C.text }]}>
          KI-Einstellungen
        </Text>

        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.intro}>
          <Text style={[styles.title, { color: C.text }]}>
            KI-Anbieter verbinden
          </Text>

          <Text style={[styles.description, { color: C.muted }]}>
            Verbinde deinen eigenen KI-Account mit MarketingOS AI.
            Du verwendest deinen persönlichen API-Schlüssel.
          </Text>
        </View>

        <Text style={[styles.sectionTitle, { color: C.text }]}>
          Anbieter auswählen
        </Text>

        {PROVIDER_LIST.map(provider => {
          const active = selectedProvider === provider.id;

          return (
            <TouchableOpacity
              key={provider.id}
              onPress={() => selectProvider(provider.id)}
              style={[
                styles.providerCard,
                {
                  backgroundColor: C.surface,
                  borderColor: active ? C.primary : C.border,
                  borderWidth: active ? 2 : 1,
                },
              ]}
            >
              <View style={styles.providerInfo}>
                <Text
                  style={[
                    styles.providerName,
                    { color: C.text },
                  ]}
                >
                  {provider.name}
                </Text>

                <Text
                  style={[
                    styles.providerDescription,
                    { color: C.muted },
                  ]}
                >
                  {provider.description}
                </Text>
              </View>

              <View
                style={[
                  styles.radioOuter,
                  {
                    borderColor: active ? C.primary : C.muted,
                  },
                ]}
              >
                {active && (
                  <View
                    style={[
                      styles.radioInner,
                      { backgroundColor: C.primary },
                    ]}
                  />
                )}
              </View>
            </TouchableOpacity>
          );
        })}

        <Text style={[styles.sectionTitle, { color: C.text }]}>
          API-Schlüssel
        </Text>

        <View
          style={[
            styles.keyCard,
            {
              backgroundColor: C.surface,
              borderColor: C.border,
            },
          ]}
        >
          <Text
            style={[
              styles.selectedProvider,
              { color: C.text },
            ]}
          >
            {selectedProviderInfo?.name || 'KI-Anbieter'}
          </Text>

          <Text
            style={[
              styles.fieldLabel,
              { color: C.muted },
            ]}
          >
            Persönlicher API-Schlüssel
          </Text>

          {loading ? (
            <ActivityIndicator
              color={C.primary}
              style={styles.loader}
            />
          ) : (
            <View
              style={[
                styles.inputContainer,
                {
                  backgroundColor: C.input,
                  borderColor: C.border,
                },
              ]}
            >
              <TextInput
                value={apiKey}
                onChangeText={setApiKey}
                placeholder="API-Schlüssel eingeben"
                placeholderTextColor={C.muted}
                secureTextEntry={!visible}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.keyInput,
                  { color: C.text },
                ]}
              />

              <TouchableOpacity
                onPress={() => setVisible(!visible)}
                style={styles.visibilityButton}
              >
                <Text
                  style={[
                    styles.visibilityText,
                    { color: C.primary },
                  ]}
                >
                  {visible ? 'Verbergen' : 'Anzeigen'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity
            onPress={openKeyWebsite}
            style={styles.websiteButton}
          >
            <Text
              style={[
                styles.websiteText,
                { color: C.primary },
              ]}
            >
              API-Schlüssel erstellen oder abrufen
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={testConnection}
            disabled={testing || saving || loading}
            style={[
              styles.testButton,
              {
                backgroundColor: C.surface,
                borderColor: C.primary,
                opacity: testing || saving || loading ? 0.6 : 1,
              },
            ]}
          >
            {testing ? (
              <ActivityIndicator color={C.primary} />
            ) : (
              <Text
                style={[
                  styles.testButtonText,
                  { color: C.primary },
                ]}
              >
                Verbindung testen
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={saveKey}
            disabled={saving || testing || loading}
            style={[
              styles.saveButton,
              {
                backgroundColor: C.primary,
                opacity: saving || testing || loading ? 0.6 : 1,
              },
            ]}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveButtonText}>
                API-Schlüssel speichern
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={removeKey}
            disabled={saving || testing || loading}
            style={styles.deleteButton}
          >
            <Text style={styles.deleteButtonText}>
              Gespeicherten Schlüssel löschen
            </Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.infoCard,
            {
              backgroundColor: C.surface,
              borderColor: C.border,
            },
          ]}
        >
          <Text style={[styles.infoTitle, { color: C.text }]}>
            Datenschutz und Kosten
          </Text>

          <Text style={[styles.infoText, { color: C.muted }]}>
            Dein API-Schlüssel wird lokal auf deinem Gerät mit
            Expo SecureStore gespeichert. Er wird nicht in die
            App eingebaut oder an unser eigenes Backend übertragen.
          </Text>

          <Text style={[styles.infoText, { color: C.muted }]}>
            Die Nutzung erfolgt über deinen persönlichen Account
            beim jeweiligen Anbieter. Je nach Anbieter, Modell und
            Nutzung können Kosten oder Nutzungslimits entstehen.
          </Text>

          <Text style={[styles.infoText, { color: C.muted }]}>
            Ein erfolgreicher Verbindungstest bestätigt nur, dass
            der Anbieter den Schlüssel für diese Anfrage akzeptiert.
            Er garantiert keinen kostenlosen Tarif oder ein
            verfügbares Nutzungskontingent.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },

  header: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 8,
  },

  backButton: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },

  backText: {
    fontSize: 14,
    fontWeight: '600',
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },

  headerSpacer: {
    width: 55,
  },

  content: {
    padding: 18,
    paddingBottom: 40,
  },

  intro: {
    marginBottom: 24,
  },

  title: {
    fontSize: 25,
    fontWeight: '800',
    marginBottom: 9,
  },

  description: {
    fontSize: 14,
    lineHeight: 21,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 12,
    marginTop: 10,
  },

  providerCard: {
    minHeight: 76,
    borderRadius: 14,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  providerInfo: {
    flex: 1,
    paddingRight: 12,
  },

  providerName: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 5,
  },

  providerDescription: {
    fontSize: 13,
  },

  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
  },

  keyCard: {
    borderWidth: 1,
    borderRadius: 15,
    padding: 16,
    marginBottom: 18,
  },

  selectedProvider: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 18,
  },

  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 9,
  },

  inputContainer: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },

  keyInput: {
    flex: 1,
    minHeight: 48,
    fontSize: 14,
    paddingVertical: 8,
  },

  visibilityButton: {
    paddingHorizontal: 7,
    paddingVertical: 10,
  },

  visibilityText: {
    fontSize: 12,
    fontWeight: '700',
  },

  websiteButton: {
    alignSelf: 'flex-start',
    paddingVertical: 14,
  },

  websiteText: {
    fontSize: 13,
    fontWeight: '600',
  },

  testButton: {
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 10,
  },

  testButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },

  saveButton: {
    minHeight: 50,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },

  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  deleteButton: {
    minHeight: 43,
    alignItems: 'center',
    justifyContent: 'center',
  },

  deleteButtonText: {
    color: '#E05252',
    fontSize: 13,
    fontWeight: '600',
  },

  loader: {
    padding: 18,
  },

  infoCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginTop: 8,
  },

  infoTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },

  infoText: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 9,
  },
});
