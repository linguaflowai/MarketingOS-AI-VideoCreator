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

  const addScene = () => {
    const nextNumber = scenes.length + 1;

    setScenes(previous => [
      ...previous,
      {
        id: Date.now().toString(),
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
