import React, { useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useColors } from '../theme/ThemeContext';
import { generateText } from '../services/ai/aiClients';

const STORAGE_KEY = '@marketingos_video_drafts';

const PLATFORMS = ['TikTok', 'Instagram', 'YouTube'];

const FORMATS = [
  { label: 'Hochformat', value: '9:16' },
  { label: 'Querformat', value: '16:9' },
  { label: 'Quadrat', value: '1:1' },
];

export default function VideoStudioScreen({ onBack, onSave }) {
  const C = useColors();

  const colors = {
    background: C.background,
    surface: C.card,
    surfaceLight: C.background,
    primary: C.accent,
    secondary: C.accent,
    text: C.text,
    muted: C.textMuted,
    border: C.cardBorder,
    danger: '#F06B79',
    selectedBackground: C.accentSoft,
    selectedText: C.accentText,
  };

  const styles = createStyles(colors);

  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState('TikTok');
  const [format, setFormat] = useState('9:16');
  const [script, setScript] = useState('');

  const [scenes, setScenes] = useState([
    { id: '1', title: 'Szene 1', description: '' },
  ]);

  const [saving, setSaving] = useState(false);
  const [aiAction, setAiAction] = useState(null);

  const addScene = () => {
    const nextNumber = scenes.length + 1;

    setScenes(previous => [
      ...previous,
      {
        id: `${Date.now()}-${previous.length}`,
        title: `Szene ${nextNumber}`,
        description: '',
      },
    ]);
  };

  const updateScene = (id, field, value) => {
    setScenes(previous =>
      previous.map(scene =>
        scene.id === id
          ? { ...scene, [field]: value }
          : scene
      )
    );
  };

  const removeScene = id => {
    if (scenes.length <= 1) {
      Alert.alert(
        'Hinweis',
        'Mindestens eine Szene muss vorhanden sein.'
      );
      return;
    }

    setScenes(previous =>
      previous.filter(scene => scene.id !== id)
    );
  };

  /* =====================================================
     KI: VIDEOSKRIPT ERSTELLEN
  ===================================================== */

  const generateScriptWithAI = async () => {
    if (!title.trim()) {
      Alert.alert(
        'Projektname fehlt',
        'Bitte gib zuerst einen Projektnamen ein.'
      );
      return;
    }

    if (aiAction) {
      return;
    }

    try {
      setAiAction('script');

      const result = await generateText({
        kind: 'script',
        temperature: 0.7,
        maxOutputTokens: 1400,
        messages: [
          {
            role: 'system',
            content:
              'Du bist ein professioneller Social-Media-Videotexter. Schreibe natürliche, aufmerksamkeitsstarke und sofort verwendbare Videodrehbücher. Gib ausschließlich den gesprochenen Videotext aus. Keine Erklärungen und keine zusätzlichen Überschriften.',
          },
          {
            role: 'user',
            content:
              `Erstelle ein Videodrehbuch für folgendes Projekt:\n\n` +
              `Thema: ${title.trim()}\n` +
              `Plattform: ${platform}\n` +
              `Videoformat: ${format}\n\n` +
              `Das Skript soll einen starken Einstieg, einen verständlichen Hauptteil und einen passenden Abschluss mit Handlungsaufforderung enthalten. ` +
              `Passe Länge und Sprache an die Plattform an.`,
          },
        ],
      });

      setScript(result.text);

      Alert.alert(
        'Skript erstellt',
        `Dein Skript wurde mit ${result.provider} erstellt.`
      );
    } catch (error) {
      console.error('[VideoStudio] AI script error:', error);

      Alert.alert(
        'KI-Erstellung fehlgeschlagen',
        error?.message ||
          'Das Skript konnte nicht erstellt werden. Bitte überprüfe deine KI-Einstellungen und API-Schlüssel.'
      );
    } finally {
      setAiAction(null);
    }
  };

  /* =====================================================
     KI: SZENEN ERSTELLEN
  ===================================================== */

  const generateScenesWithAI = async () => {
    if (!title.trim()) {
      Alert.alert(
        'Projektname fehlt',
        'Bitte gib zuerst einen Projektnamen ein.'
      );
      return;
    }

    if (aiAction) {
      return;
    }

    try {
      setAiAction('scenes');

      const result = await generateText({
        kind: 'ideas',
        temperature: 0.6,
        maxOutputTokens: 1800,
        messages: [
          {
            role: 'system',
            content:
              'Du bist ein professioneller Video-Regisseur und Social-Media-Content-Planer. Erstelle eine sinnvolle Szenenplanung. Antworte ausschließlich mit gültigem JSON. Verwende dieses Format: {"scenes":[{"title":"Szenentitel","description":"Bildinhalt, Kameraperspektive und Handlung"}]}. Erstelle 3 bis 6 Szenen. Verwende keine Markdown-Codeblöcke.',
          },
          {
            role: 'user',
            content:
              `Erstelle eine Szenenplanung für dieses Videoprojekt:\n\n` +
              `Thema: ${title.trim()}\n` +
              `Plattform: ${platform}\n` +
              `Videoformat: ${format}\n` +
              `Bisheriges Skript: ${script.trim() || 'Noch kein Skript vorhanden.'}\n\n` +
              `Jede Szene soll konkret beschreiben, was der Zuschauer sieht und was passiert.`,
          },
        ],
      });

      const cleaned = result.text
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();

      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');

      if (firstBrace === -1 || lastBrace === -1) {
        throw new Error(
          'Die KI hat keine gültige Szenenstruktur zurückgegeben.'
        );
      }

      const parsed = JSON.parse(
        cleaned.slice(firstBrace, lastBrace + 1)
      );

      if (
        !Array.isArray(parsed.scenes) ||
        parsed.scenes.length === 0
      ) {
        throw new Error(
          'Die KI hat keine Szenen erstellt.'
        );
      }

      const generatedScenes = parsed.scenes
        .filter(
          scene =>
            scene &&
            typeof scene.title === 'string' &&
            typeof scene.description === 'string'
        )
        .map((scene, index) => ({
          id: `${Date.now()}-${index}`,
          title: scene.title.trim() || `Szene ${index + 1}`,
          description: scene.description.trim(),
        }));

      if (generatedScenes.length === 0) {
        throw new Error(
          'Die zurückgegebenen Szenen sind unvollständig.'
        );
      }

      setScenes(generatedScenes);

      Alert.alert(
        'Szenen erstellt',
        `${generatedScenes.length} Szenen wurden mit ${result.provider} erstellt.`
      );
    } catch (error) {
      console.error('[VideoStudio] AI scenes error:', error);

      Alert.alert(
        'Szenenerstellung fehlgeschlagen',
        error?.message ||
          'Die Szenen konnten nicht erstellt werden. Bitte versuche es erneut.'
      );
    } finally {
      setAiAction(null);
    }
  };
  
  /* =====================================================
     ENTWURF SPEICHERN
  ===================================================== */

  const saveDraft = async () => {
    if (!title.trim()) {
      Alert.alert(
        'Titel fehlt',
        'Bitte gib deinem Videoprojekt einen Titel.'
      );
      return;
    }

    try {
      setSaving(true);

      const draft = {
        id: Date.now().toString(),
        title: title.trim(),
        platform,
        format,
        script,
        scenes,
        updatedAt: new Date().toISOString(),
      };

      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      const drafts = stored ? JSON.parse(stored) : [];

      const updatedDrafts = [
        draft,
        ...drafts.filter(item => item.id !== draft.id),
      ];

      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(updatedDrafts)
      );

      if (onSave) {
        onSave(draft);
      }

      Alert.alert(
        'Gespeichert',
        'Dein Videoentwurf wurde auf diesem Gerät gespeichert.'
      );
    } catch (error) {
      console.error('[VideoStudio] Save error:', error);

      Alert.alert(
        'Speichern fehlgeschlagen',
        'Der Entwurf konnte nicht gespeichert werden.'
      );
    } finally {
      setSaving(false);
    }
  };

  /* =====================================================
     UI-BAUSTEINE
  ===================================================== */

  const SectionTitle = ({ children }) => (
    <Text style={styles.sectionTitle}>{children}</Text>
  );

  const ChoiceButton = ({ label, selected, onPress }) => (
    <TouchableOpacity
      style={[
        styles.choiceButton,
        selected && styles.choiceButtonSelected,
      ]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text
        style={[
          styles.choiceText,
          selected && styles.choiceTextSelected,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  /* =====================================================
     KI-BUTTON
  ===================================================== */

  const AiButton = ({
    label,
    action,
    onPress,
  }) => {
    const loading = aiAction === action;

    return (
      <TouchableOpacity
        style={[
          styles.aiButton,
          loading && styles.disabledButton,
        ]}
        onPress={onPress}
        disabled={Boolean(aiAction)}
        activeOpacity={0.85}
      >
        <Text style={styles.aiButtonText}>
          {loading ? 'KI arbeitet...' : label}
        </Text>
      </TouchableOpacity>
    );
  };

  /* =====================================================
     HAUPTANSICHT
  ===================================================== */

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={styles.safeArea}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onBack}
            style={styles.backButton}
          >
            <Text style={styles.backText}>Zurück</Text>
          </TouchableOpacity>

          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>Video Studio</Text>
            <Text style={styles.headerSubtitle}>
              MarketingOS AI
            </Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.introCard}>
            <Text style={styles.introTitle}>
              Neues Videoprojekt
            </Text>
            <Text style={styles.introDescription}>
              Plane deine Inhalte und bereite dein Social-Media-Video vor.
            </Text>
          </View>

          <SectionTitle>1. Projektname</SectionTitle>

          <TextInput
            style={styles.input}
            placeholder="Zum Beispiel: Linguaflow Produktvideo"
            placeholderTextColor={colors.muted}
            value={title}
            onChangeText={setTitle}
            maxLength={100}
          />

          <SectionTitle>2. Social-Media-Plattform</SectionTitle>

          <View style={styles.choiceRow}>
            {PLATFORMS.map(item => (
              <ChoiceButton
                key={item}
                label={item}
                selected={platform === item}
                onPress={() => setPlatform(item)}
              />
            ))}
          </View>

          <SectionTitle>3. Videoformat</SectionTitle>

          <View style={styles.formatContainer}>
            {FORMATS.map(item => (
              <ChoiceButton
                key={item.value}
                label={`${item.label}\n${item.value}`}
                selected={format === item.value}
                onPress={() => setFormat(item.value)}
              />
            ))}
          </View>

          <SectionTitle>4. Videoskript</SectionTitle>

          <View style={styles.editorCard}>
            <Text style={styles.fieldLabel}>
              Was soll im Video gesagt werden?
            </Text>

            <TextInput
              style={styles.scriptInput}
              placeholder="Schreibe hier deinen Videotext..."
              placeholderTextColor={colors.muted}
              value={script}
              onChangeText={setScript}
              multiline
              textAlignVertical="top"
            />

            <Text style={styles.characterCount}>
              {script.length} Zeichen
            </Text>

            <AiButton
              label="Skript mit KI erstellen"
              action="script"
              onPress={generateScriptWithAI}
            />
          </View>
          <View style={styles.sceneHeader}>
            <SectionTitle>5. Szenenplanung</SectionTitle>

            <TouchableOpacity
              style={styles.addButton}
              onPress={addScene}
            >
              <Text style={styles.addButtonText}>
                + Szene
              </Text>
            </TouchableOpacity>
          </View>

          <AiButton
            label="Szenen mit KI erstellen"
            action="scenes"
            onPress={generateScenesWithAI}
          />

          {scenes.map((scene, index) => (
            <View key={scene.id} style={styles.sceneCard}>
              <View style={styles.sceneCardHeader}>
                <Text style={styles.sceneNumber}>
                  SZENE {index + 1}
                </Text>

                <TouchableOpacity
                  onPress={() => removeScene(scene.id)}
                >
                  <Text style={styles.deleteText}>
                    Entfernen
                  </Text>
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.sceneTitleInput}
                value={scene.title}
                onChangeText={value =>
                  updateScene(scene.id, 'title', value)
                }
                placeholder="Szenentitel"
                placeholderTextColor={colors.muted}
              />

              <TextInput
                style={styles.sceneDescriptionInput}
                value={scene.description}
                onChangeText={value =>
                  updateScene(scene.id, 'description', value)
                }
                placeholder="Was soll in dieser Szene passieren?"
                placeholderTextColor={colors.muted}
                multiline
                textAlignVertical="top"
              />
            </View>
          ))}

          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>
              Projektübersicht
            </Text>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Plattform</Text>
              <Text style={styles.summaryValue}>{platform}</Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Format</Text>
              <Text style={styles.summaryValue}>{format}</Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Szenen</Text>
              <Text style={styles.summaryValue}>
                {scenes.length}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.saveButton,
              saving && styles.disabledButton,
            ]}
            onPress={saveDraft}
            disabled={saving}
            activeOpacity={0.85}
          >
            <Text style={styles.saveButtonText}>
              {saving ? 'Wird gespeichert...' : 'Entwurf speichern'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.footerText}>
            MarketingOS AI · Video Studio
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
function createStyles(COLORS) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    container: {
      flex: 1,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 18,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
    },
    backButton: {
      paddingVertical: 8,
      paddingRight: 12,
    },
    backText: {
      color: COLORS.secondary,
      fontSize: 14,
      fontWeight: '600',
    },
    headerTitleContainer: {
      marginLeft: 8,
    },
    headerTitle: {
      color: COLORS.text,
      fontSize: 20,
      fontWeight: '800',
    },
    headerSubtitle: {
      color: COLORS.muted,
      fontSize: 12,
      marginTop: 2,
    },
    content: {
      padding: 18,
      paddingBottom: 45,
    },
    introCard: {
      backgroundColor: COLORS.surface,
      borderRadius: 16,
      padding: 20,
      marginBottom: 25,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    introTitle: {
      color: COLORS.text,
      fontSize: 22,
      fontWeight: '800',
      marginBottom: 8,
    },
    introDescription: {
      color: COLORS.muted,
      fontSize: 14,
      lineHeight: 21,
    },
    sectionTitle: {
      color: COLORS.text,
      fontSize: 16,
      fontWeight: '700',
      marginBottom: 12,
      marginTop: 8,
    },
    input: {
      backgroundColor: COLORS.surface,
      color: COLORS.text,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 12,
      padding: 15,
      fontSize: 14,
      marginBottom: 22,
    },
    choiceRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 9,
      marginBottom: 22,
    },
    formatContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 9,
      marginBottom: 22,
    },
    choiceButton: {
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 11,
      paddingVertical: 12,
      paddingHorizontal: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    choiceButtonSelected: {
      backgroundColor: COLORS.selectedBackground,
      borderColor: COLORS.primary,
    },
    choiceText: {
      color: COLORS.muted,
      fontSize: 13,
      fontWeight: '600',
      textAlign: 'center',
      lineHeight: 19,
    },
    choiceTextSelected: {
      color: COLORS.selectedText,
    },
    editorCard: {
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 14,
      padding: 15,
      marginBottom: 22,
    },
    fieldLabel: {
      color: COLORS.muted,
      fontSize: 13,
      marginBottom: 12,
    },
    scriptInput: {
      minHeight: 145,
      color: COLORS.text,
      fontSize: 14,
      lineHeight: 22,
    },
    characterCount: {
      color: COLORS.muted,
      textAlign: 'right',
      fontSize: 11,
      marginTop: 10,
    },
    aiButton: {
      backgroundColor: COLORS.selectedBackground,
      borderWidth: 1,
      borderColor: COLORS.primary,
      borderRadius: 11,
      padding: 14,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 12,
      marginBottom: 18,
    },
    aiButtonText: {
      color: COLORS.selectedText,
      fontSize: 13,
      fontWeight: '800',
    },
    sceneHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    addButton: {
      backgroundColor: COLORS.selectedBackground,
      borderWidth: 1,
      borderColor: COLORS.primary,
      borderRadius: 9,
      paddingVertical: 9,
      paddingHorizontal: 13,
    },
    addButtonText: {
      color: COLORS.selectedText,
      fontWeight: '700',
      fontSize: 12,
    },
    sceneCard: {
      backgroundColor: COLORS.surface,
      borderRadius: 13,
      padding: 15,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    sceneCardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 14,
    },
    sceneNumber: {
      color: COLORS.secondary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
    },
    deleteText: {
      color: COLORS.danger,
      fontSize: 12,
      fontWeight: '600',
    },
    sceneTitleInput: {
      backgroundColor: COLORS.surfaceLight,
      borderRadius: 8,
      color: COLORS.text,
      padding: 12,
      fontSize: 14,
      marginBottom: 10,
    },
    sceneDescriptionInput: {
      backgroundColor: COLORS.surfaceLight,
      borderRadius: 8,
      color: COLORS.text,
      padding: 12,
      fontSize: 13,
      minHeight: 85,
      lineHeight: 20,
    },
    summaryCard: {
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 14,
      padding: 17,
      marginTop: 15,
      marginBottom: 20,
    },
    summaryTitle: {
      color: COLORS.text,
      fontSize: 16,
      fontWeight: '800',
      marginBottom: 15,
    },
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
    },
    summaryLabel: {
      color: COLORS.muted,
      fontSize: 13,
    },
    summaryValue: {
      color: COLORS.text,
      fontSize: 13,
      fontWeight: '700',
    },
    saveButton: {
      backgroundColor: COLORS.primary,
      borderRadius: 13,
      padding: 17,
      alignItems: 'center',
      marginTop: 5,
    },
    disabledButton: {
      opacity: 0.6,
    },
    saveButtonText: {
      color: COLORS.text,
      fontSize: 15,
      fontWeight: '800',
    },
    footerText: {
      color: COLORS.muted,
      textAlign: 'center',
      fontSize: 11,
      marginTop: 25,
    },
  });
}
