import React, { useEffect, useState } from 'react';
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
import * as FileSystem from 'expo-file-system/legacy';

import { useColors } from '../theme/ThemeContext';
import { generateText } from '../services/ai/aiClients';

const STORAGE_KEY = '@marketingos_video_drafts';
const EXPORT_FOLDER_KEY = '@marketingos_video_export_folder';

const PLATFORMS = ['TikTok', 'Instagram', 'YouTube'];

const FORMATS = [
  { label: 'Hochformat', value: '9:16' },
  { label: 'Querformat', value: '16:9' },
  { label: 'Quadrat', value: '1:1' },
];

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeFileName(value) {
  return (value || 'Videoentwurf')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 70);
}

function createDraftText(draft) {
  const sceneText = (draft.scenes || [])
    .map((scene, index) =>
      `SZENE ${index + 1}: ${scene.title}\n${scene.description}`
    )
    .join('\n\n');

  return [
    'MARKETINGOS AI – VIDEOENTWURF',
    '================================',
    '',
    `Titel: ${draft.title}`,
    `Plattform: ${draft.platform}`,
    `Videoformat: ${draft.format}`,
    `Gespeichert: ${new Date(draft.updatedAt).toLocaleString('de-DE')}`,
    '',
    'VIDEOSKRIPT',
    '------------',
    draft.script || 'Noch kein Skript vorhanden.',
    '',
    'SZENENPLANUNG',
    '-------------',
    sceneText || 'Noch keine Szenen vorhanden.',
    '',
    'Erstellt mit MarketingOS AI',
  ].join('\n');
}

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

  const [drafts, setDrafts] = useState([]);
  const [activeDraftId, setActiveDraftId] = useState(null);
  const [showDrafts, setShowDrafts] = useState(false);
  const [exportingId, setExportingId] = useState(null);

  useEffect(() => {
    loadDrafts();
  }, []);

  const loadDrafts = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed = stored ? JSON.parse(stored) : [];

      if (Array.isArray(parsed)) {
        setDrafts(
          parsed.sort(
            (a, b) =>
              new Date(b.updatedAt || 0) -
              new Date(a.updatedAt || 0)
          )
        );
      }
    } catch (error) {
      console.error('[VideoStudio] Load drafts error:', error);
      Alert.alert(
        'Ladefehler',
        'Die gespeicherten Entwürfe konnten nicht geladen werden.'
      );
    }
  };

  const persistDrafts = async updatedDrafts => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(updatedDrafts)
    );
    setDrafts(updatedDrafts);
  };

  const openDraft = draft => {
    Alert.alert(
      'Entwurf öffnen',
      `Möchtest du „${draft.title}“ öffnen? Deine aktuellen Eingaben werden dadurch ersetzt.`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Öffnen',
          onPress: () => {
            setTitle(draft.title || '');
            setPlatform(draft.platform || 'TikTok');
            setFormat(draft.format || '9:16');
            setScript(draft.script || '');
            setScenes(
              Array.isArray(draft.scenes) && draft.scenes.length
                ? draft.scenes
                : [{ id: createId(), title: 'Szene 1', description: '' }]
            );
            setActiveDraftId(draft.id);
            setShowDrafts(false);
          },
        },
      ]
    );
  };

  const startNewDraft = () => {
    if (
      title.trim() ||
      script.trim() ||
      scenes.some(scene => scene.description.trim())
    ) {
      Alert.alert(
        'Neues Projekt',
        'Möchtest du ein neues Projekt beginnen? Nicht gespeicherte Änderungen gehen verloren.',
        [
          { text: 'Abbrechen', style: 'cancel' },
          {
            text: 'Neues Projekt',
            onPress: resetEditor,
          },
        ]
      );
    } else {
      resetEditor();
    }
  };

  const resetEditor = () => {
    setTitle('');
    setPlatform('TikTok');
    setFormat('9:16');
    setScript('');
    setScenes([
      { id: createId(), title: 'Szene 1', description: '' },
    ]);
    setActiveDraftId(null);
    setShowDrafts(false);
  };

  const deleteDraft = draft => {
    Alert.alert(
      'Entwurf löschen',
      `Möchtest du „${draft.title}“ endgültig aus der App löschen?`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: async () => {
            try {
              const updated = drafts.filter(
                item => item.id !== draft.id
              );

              await persistDrafts(updated);

              if (activeDraftId === draft.id) {
                resetEditor();
              }

              Alert.alert(
                'Gelöscht',
                'Der Entwurf wurde aus der App entfernt.'
              );
            } catch (error) {
              console.error(
                '[VideoStudio] Delete draft error:',
                error
              );
              Alert.alert(
                'Löschen fehlgeschlagen',
                'Der Entwurf konnte nicht gelöscht werden.'
              );
            }
          },
        },
      ]
    );
  };

  const addScene = () => {
    setScenes(previous => [
      ...previous,
      {
        id: createId(),
        title: `Szene ${previous.length + 1}`,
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

    if (aiAction) return;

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
              `Das Skript soll einen starken Einstieg, einen verständlichen Hauptteil und einen passenden Abschluss mit Handlungsaufforderung enthalten. Passe Länge und Sprache an die Plattform an.`,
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

    if (aiAction) return;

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
        throw new Error('Die KI hat keine Szenen erstellt.');
      }

      const generatedScenes = parsed.scenes
        .filter(
          scene =>
            scene &&
            typeof scene.title === 'string' &&
            typeof scene.description === 'string'
        )
        .map((scene, index) => ({
          id: createId(),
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
        id: activeDraftId || createId(),
        title: title.trim(),
        platform,
        format,
        script,
        scenes,
        updatedAt: new Date().toISOString(),
      };

      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      const existingDrafts = stored
        ? JSON.parse(stored)
        : [];

      const safeDrafts = Array.isArray(existingDrafts)
        ? existingDrafts
        : [];

      const updatedDrafts = [
        draft,
        ...safeDrafts.filter(item => item.id !== draft.id),
      ];

      await persistDrafts(updatedDrafts);
      setActiveDraftId(draft.id);

      if (onSave) {
        onSave(draft);
      }

      Alert.alert(
        'Gespeichert',
        'Dein Entwurf ist jetzt in der Entwurfsliste verfügbar.'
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
     ANDROID-ORDNER FÜR EXPORT AUSWÄHLEN
  ===================================================== */

  const chooseExportFolder = async () => {
    if (Platform.OS !== 'android') {
      throw new Error(
        'Die direkte Ordnerauswahl ist derzeit nur für Android eingerichtet.'
      );
    }

    const SAF = FileSystem.StorageAccessFramework;

    if (!SAF) {
      throw new Error(
        'Die Android-Dateiverwaltung ist nicht verfügbar.'
      );
    }

    const initialFolder =
      SAF.getUriForDirectoryInRoot('Download');

    const permission =
      await SAF.requestDirectoryPermissionsAsync(
        initialFolder
      );

    if (!permission.granted) {
      return null;
    }

    await AsyncStorage.setItem(
      EXPORT_FOLDER_KEY,
      permission.directoryUri
    );

    return permission.directoryUri;
  };

  /* =====================================================
     ENTWURF ALS TXT-DATEI EXPORTIEREN
  ===================================================== */

  const exportDraft = async draft => {
    if (exportingId) return;

    try {
      setExportingId(draft.id);

      let folderUri = await AsyncStorage.getItem(
        EXPORT_FOLDER_KEY
      );

      const SAF = FileSystem.StorageAccessFramework;

      if (!folderUri) {
        folderUri = await chooseExportFolder();
      }

      if (!folderUri) {
        Alert.alert(
          'Export abgebrochen',
          'Es wurde kein Speicherordner ausgewählt.'
        );
        return;
      }

      const datePart = new Date()
        .toISOString()
        .replace(/[:.]/g, '-')
        .slice(0, 19);

      const fileName =
        `${sanitizeFileName(draft.title)}_${datePart}`;

      const fileUri = await SAF.createFileAsync(
        folderUri,
        fileName,
        'text/plain'
      );

      await FileSystem.writeAsStringAsync(
        fileUri,
        createDraftText(draft),
        { encoding: FileSystem.EncodingType.UTF8 }
      );

      Alert.alert(
        'Export erfolgreich',
        `Die Datei wurde im ausgewählten Ordner gespeichert.\n\nDatei: ${fileName}.txt`
      );
    } catch (error) {
      console.error('[VideoStudio] Export error:', error);

      Alert.alert(
        'Export fehlgeschlagen',
        error?.message ||
          'Die Datei konnte nicht gespeichert werden. Bitte wähle den Speicherordner erneut aus.'
      );

      /*
       * Falls Android den gespeicherten Ordnerzugriff
       * nicht mehr erlaubt, wird die Auswahl beim
       * nächsten Export erneut angefordert.
       */
      await AsyncStorage.removeItem(EXPORT_FOLDER_KEY);
    } finally {
      setExportingId(null);
    }
  };

  const exportCurrentDraft = async () => {
    if (!title.trim()) {
      Alert.alert(
        'Titel fehlt',
        'Bitte gib deinem Videoprojekt zuerst einen Titel.'
      );
      return;
    }

    const draft = {
      id: activeDraftId || createId(),
      title: title.trim(),
      platform,
      format,
      script,
      scenes,
      updatedAt: new Date().toISOString(),
    };

    await exportDraft(draft);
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

  const AiButton = ({ label, action, onPress }) => {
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
     ENTWURFSKARTE
  ===================================================== */

  const DraftCard = ({ draft }) => {
    const date = draft.updatedAt
      ? new Date(draft.updatedAt).toLocaleString('de-DE')
      : 'Kein Datum';

    return (
      <View style={styles.draftCard}>
        <View style={styles.draftCardHeader}>
          <View style={styles.draftInfo}>
            <Text style={styles.draftTitle}>
              {draft.title || 'Unbenannter Entwurf'}
            </Text>

            <Text style={styles.draftMeta}>
              {draft.platform || 'Keine Plattform'} · {draft.format || 'Kein Format'}
            </Text>

            <Text style={styles.draftDate}>
              Zuletzt gespeichert: {date}
            </Text>
          </View>

          {activeDraftId === draft.id && (
            <Text style={styles.activeDraftLabel}>
              Geöffnet
            </Text>
          )}
        </View>

        <View style={styles.draftActions}>
          <TouchableOpacity
            style={styles.draftOpenButton}
            onPress={() => openDraft(draft)}
          >
            <Text style={styles.draftOpenText}>
              Öffnen
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.draftExportButton}
            onPress={() => exportDraft(draft)}
            disabled={Boolean(exportingId)}
          >
            <Text style={styles.draftExportText}>
              {exportingId === draft.id
                ? 'Exportiert...'
                : 'Export'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.draftDeleteButton}
            onPress={() => deleteDraft(draft)}
          >
            <Text style={styles.draftDeleteText}>
              Löschen
            </Text>
          </TouchableOpacity>
        </View>
      </View>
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
              Video-Projekte
            </Text>

            <Text style={styles.introDescription}>
              Erstelle Videoskripte, plane Szenen und verwalte deine gespeicherten Projekte.
            </Text>

            <View style={styles.introActions}>
              <TouchableOpacity
                style={styles.introActionButton}
                onPress={() => {
                  loadDrafts();
                  setShowDrafts(previous => !previous);
                }}
              >
                <Text style={styles.introActionText}>
                  {showDrafts
                    ? 'Editor anzeigen'
                    : `Meine Entwürfe (${drafts.length})`}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.newProjectButton}
                onPress={startNewDraft}
              >
                <Text style={styles.newProjectText}>
                  + Neues Projekt
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {showDrafts ? (
            <View>
              <View style={styles.draftListHeader}>
                <Text style={styles.draftListTitle}>
                  Gespeicherte Entwürfe
                </Text>

                <Text style={styles.draftCount}>
                  {drafts.length} Projekte
                </Text>
              </View>

              {drafts.length === 0 ? (
                <View style={styles.emptyDraftCard}>
                  <Text style={styles.emptyDraftTitle}>
                    Noch keine Entwürfe
                  </Text>

                  <Text style={styles.emptyDraftText}>
                    Deine gespeicherten Videoprojekte erscheinen hier. Erstelle zuerst ein Projekt und speichere es.
                  </Text>
                </View>
              ) : (
                drafts.map(draft => (
                  <DraftCard
                    key={draft.id}
                    draft={draft}
                  />
                ))
              )}

              <TouchableOpacity
                style={styles.backToEditorButton}
                onPress={() => setShowDrafts(false)}
              >
                <Text style={styles.backToEditorText}>
                  Zurück zum Editor
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.editorHeading}>
                <Text style={styles.editorHeadingTitle}>
                  {activeDraftId
                    ? 'Entwurf bearbeiten'
                    : 'Neues Videoprojekt'}
                </Text>

                {activeDraftId && (
                  <Text style={styles.editingLabel}>
                    Gespeicherter Entwurf
                  </Text>
                )}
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
                  <Text style={styles.summaryValue}>
                    {platform}
                  </Text>
                </View>

                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Format</Text>
                  <Text style={styles.summaryValue}>
                    {format}
                  </Text>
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
                  {saving
                    ? 'Wird gespeichert...'
                    : activeDraftId
                      ? 'Änderungen speichern'
                      : 'Entwurf speichern'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.exportCurrentButton}
                onPress={exportCurrentDraft}
                disabled={Boolean(exportingId)}
                activeOpacity={0.85}
              >
                <Text style={styles.exportCurrentText}>
                  {exportingId
                    ? 'Export wird vorbereitet...'
                    : 'Als TXT-Datei exportieren'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.showDraftsButton}
                onPress={() => {
                  loadDrafts();
                  setShowDrafts(true);
                }}
              >
                <Text style={styles.showDraftsText}>
                  Meine gespeicherten Entwürfe ({drafts.length})
                </Text>
              </TouchableOpacity>
            </>
          )}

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
    introActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 9,
      marginTop: 17,
    },
    introActionButton: {
      backgroundColor: COLORS.selectedBackground,
      borderWidth: 1,
      borderColor: COLORS.primary,
      borderRadius: 10,
      paddingVertical: 11,
      paddingHorizontal: 13,
    },
    introActionText: {
      color: COLORS.selectedText,
      fontSize: 12,
      fontWeight: '800',
    },
    newProjectButton: {
      backgroundColor: COLORS.primary,
      borderRadius: 10,
      paddingVertical: 11,
      paddingHorizontal: 13,
    },
    newProjectText: {
      color: COLORS.text,
      fontSize: 12,
      fontWeight: '800',
    },
    editorHeading: {
      marginBottom: 15,
    },
    editorHeadingTitle: {
      color: COLORS.text,
      fontSize: 19,
      fontWeight: '800',
    },
    editingLabel: {
      color: COLORS.secondary,
      fontSize: 12,
      marginTop: 5,
      fontWeight: '700',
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
    saveButtonText: {
      color: COLORS.text,
      fontSize: 15,
      fontWeight: '800',
    },
    exportCurrentButton: {
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.primary,
      borderRadius: 13,
      padding: 15,
      alignItems: 'center',
      marginTop: 12,
    },
    exportCurrentText: {
      color: COLORS.selectedText,
      fontSize: 14,
      fontWeight: '800',
    },
    showDraftsButton: {
      padding: 15,
      alignItems: 'center',
      marginTop: 7,
    },
    showDraftsText: {
      color: COLORS.secondary,
      fontSize: 13,
      fontWeight: '700',
    },
    draftListHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },
    draftListTitle: {
      color: COLORS.text,
      fontSize: 18,
      fontWeight: '800',
    },
    draftCount: {
      color: COLORS.muted,
      fontSize: 12,
    },
    draftCard: {
      backgroundColor: COLORS.surface,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: 15,
      marginBottom: 12,
    },
    draftCardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    },
    draftInfo: {
      flex: 1,
    },
    draftTitle: {
      color: COLORS.text,
      fontSize: 15,
      fontWeight: '800',
      marginBottom: 6,
    },
    draftMeta: {
      color: COLORS.secondary,
      fontSize: 12,
      fontWeight: '700',
    },
    draftDate: {
      color: COLORS.muted,
      fontSize: 11,
      marginTop: 7,
    },
    activeDraftLabel: {
      color: COLORS.selectedText,
      fontSize: 10,
      fontWeight: '800',
      marginLeft: 8,
    },
    draftActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 15,
    },
    draftOpenButton: {
      backgroundColor: COLORS.primary,
      borderRadius: 8,
      paddingVertical: 9,
      paddingHorizontal: 13,
    },
    draftOpenText: {
      color: COLORS.text,
      fontSize: 12,
      fontWeight: '800',
    },
    draftExportButton: {
      backgroundColor: COLORS.selectedBackground,
      borderWidth: 1,
      borderColor: COLORS.primary,
      borderRadius: 8,
      paddingVertical: 9,
      paddingHorizontal: 13,
    },
    draftExportText: {
      color: COLORS.selectedText,
      fontSize: 12,
      fontWeight: '800',
    },
    draftDeleteButton: {
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.danger,
      borderRadius: 8,
      paddingVertical: 9,
      paddingHorizontal: 13,
    },
    draftDeleteText: {
      color: COLORS.danger,
      fontSize: 12,
      fontWeight: '800',
    },
    emptyDraftCard: {
      backgroundColor: COLORS.surface,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: 20,
      marginBottom: 15,
    },
    emptyDraftTitle: {
      color: COLORS.text,
      fontSize: 16,
      fontWeight: '800',
      marginBottom: 8,
    },
    emptyDraftText: {
      color: COLORS.muted,
      fontSize: 13,
      lineHeight: 20,
    },
    backToEditorButton: {
      backgroundColor: COLORS.selectedBackground,
      borderWidth: 1,
      borderColor: COLORS.primary,
      borderRadius: 11,
      padding: 14,
      alignItems: 'center',
      marginTop: 8,
    },
    backToEditorText: {
      color: COLORS.selectedText,
      fontSize: 13,
      fontWeight: '800',
    },
    disabledButton: {
      opacity: 0.6,
    },
    footerText: {
      color: COLORS.muted,
      textAlign: 'center',
      fontSize: 11,
      marginTop: 25,
    },
  });
}
