import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system/legacy';

import {
  analyzeScreenshotsWithGemini,
} from '../services/ai/aiClients';

import {
  createVideoFromImage,
  createVideoFromImages,
  createVideoFromImagesWithText,
  saveVideoToDownloads,
} from '../services/video/videoRenderer';

const SAF = FileSystem.StorageAccessFramework;

const IMAGE_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
];

const VIDEO_FORMATS = [
  {
    id: 'portrait',
    title: '9:16 Hochformat',
    description: 'TikTok, Instagram Reels und YouTube Shorts',
    resolution: '1080 × 1920',
  },
  {
    id: 'landscape',
    title: '16:9 Querformat',
    description: 'YouTube Standardvideos',
    resolution: '1920 × 1080',
  },
  {
    id: 'feed',
    title: '4:5 Feed',
    description: 'Instagram Feed',
    resolution: '1080 × 1350',
  },
];

function getName(uri) {
  try {
    const decoded = decodeURIComponent(uri);
    return decoded.split('/').pop()?.split(':').pop() || 'Datei';
  } catch {
    return 'Datei';
  }
}

function createEmptySceneText(index) {
  return {
    title: '',
    subtitle: '',
    label: `Szene ${index + 1}`,
  };
}

/**
 * Liest die JSON-Antwort der Gemini-Bilderkennung.
 * Erwartetes Format:
 * {
 *   "scenes": [
 *     { "title": "...", "subtitle": "..." }
 *   ]
 * }
 */
function parseGeminiSceneResponse(responseText, expectedCount) {
  if (typeof responseText !== 'string' || !responseText.trim()) {
    throw new Error('Gemini hat keine auswertbare Antwort geliefert.');
  }

  let cleaned = responseText.trim();

  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed;

  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const firstObject = cleaned.indexOf('{');
    const lastObject = cleaned.lastIndexOf('}');

    if (firstObject === -1 || lastObject <= firstObject) {
      throw new Error(
        'Die Gemini-Antwort enthält kein gültiges JSON.'
      );
    }

    try {
      parsed = JSON.parse(
        cleaned.slice(firstObject, lastObject + 1)
      );
    } catch {
      throw new Error(
        'Die Szenentexte konnten nicht aus der Gemini-Antwort gelesen werden.'
      );
    }
  }

  const scenes = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.scenes)
      ? parsed.scenes
      : Array.isArray(parsed?.results)
        ? parsed.results
        : null;

  if (!scenes) {
    throw new Error(
      'Gemini hat keine Szenenliste zurückgegeben.'
    );
  }

  if (scenes.length !== expectedCount) {
    throw new Error(
      `Gemini hat ${scenes.length} statt ${expectedCount} Szenen geliefert. Bitte versuche es erneut.`
    );
  }

  return scenes.map((scene, index) => {
    const title =
      typeof scene?.title === 'string'
        ? scene.title.trim()
        : '';

    const subtitle =
      typeof scene?.subtitle === 'string'
        ? scene.subtitle.trim()
        : '';

    if (!title && !subtitle) {
      throw new Error(
        `Für Szene ${index + 1} wurden keine Texte erstellt.`
      );
    }

    return {
      title: title.slice(0, 100),
      subtitle: subtitle.slice(0, 180),
      label: `Szene ${index + 1}`,
    };
  });
}

export default function VideoRendererTestScreen({ onBack }) {
  const [folderStack, setFolderStack] = useState([]);
  const [entries, setEntries] = useState([]);
  const [selectedImages, setSelectedImages] = useState([]);
  const [sceneTexts, setSceneTexts] = useState([]);

  const [duration, setDuration] = useState('4');
  const [format, setFormat] = useState('portrait');

  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzingAI, setAnalyzingAI] = useState(false);

  const [outputPath, setOutputPath] = useState('');
  const [savedPath, setSavedPath] = useState('');

  const currentFolder = folderStack[folderStack.length - 1];

  const totalDuration =
    selectedImages.length * (Number(duration) || 0);

  function getScreenshotLanguage() {
    const languageFolders = folderStack
      .slice(1)
      .map(folder => folder.name)
      .filter(Boolean);

    if (languageFolders.length > 0) {
      return languageFolders.join(' / ');
    }

    return 'Sprache der Screenshots automatisch erkennen';
  }

  async function readFolderEntries(uri) {
    const fileUris = await SAF.readDirectoryAsync(uri);

    const results = await Promise.all(
      fileUris.map(async fileUri => {
        try {
          const info = await FileSystem.getInfoAsync(fileUri);
          const fileName = getName(fileUri);

          if (info.isDirectory) {
            return {
              uri: fileUri,
              name: fileName,
              isDirectory: true,
            };
          }

          const lowerName = fileName.toLowerCase();

          const isImage = IMAGE_EXTENSIONS.some(
            extension => lowerName.endsWith(extension)
          );

          if (isImage) {
            return {
              uri: fileUri,
              name: fileName,
              isDirectory: false,
            };
          }

          return null;
        } catch {
          return null;
        }
      })
    );

    return results
      .filter(Boolean)
      .sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) {
          return a.isDirectory ? -1 : 1;
        }

        return a.name.localeCompare(b.name);
      });
  }

  async function loadFolder(uri, name) {
    setLoading(true);
    setEntries([]);
    setSelectedImages([]);
    setSceneTexts([]);
    setOutputPath('');
    setSavedPath('');

    try {
      const validEntries = await readFolderEntries(uri);

      setEntries(validEntries);

      setFolderStack(previous => [
        ...previous,
        { uri, name },
      ]);
    } catch (error) {
      Alert.alert(
        'Ordner konnte nicht geöffnet werden',
        error?.message || 'Bitte überprüfe den Ordnerzugriff.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function chooseRootFolder() {
    if (Platform.OS !== 'android') {
      Alert.alert(
        'Nicht verfügbar',
        'Der Ordnerzugriff ist derzeit für Android vorgesehen.'
      );
      return;
    }

    try {
      const permission =
        await SAF.requestDirectoryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Kein Zugriff',
          'Du hast keinen Ordner freigegeben.'
        );
        return;
      }

      setFolderStack([]);

      await loadFolder(
        permission.directoryUri,
        'Ausgewählter Hauptordner'
      );
    } catch (error) {
      Alert.alert(
        'Fehler',
        error?.message || 'Der Ordner konnte nicht ausgewählt werden.'
      );
    }
  }

  async function openFolder(entry) {
    if (!entry.isDirectory) return;

    await loadFolder(entry.uri, entry.name);
  }

  async function goBackFolder() {
    if (folderStack.length <= 1) return;

    const newStack = folderStack.slice(0, -1);
    const previousFolder = newStack[newStack.length - 1];

    setFolderStack(newStack);
    setSelectedImages([]);
    setSceneTexts([]);
    setOutputPath('');
    setSavedPath('');

    setLoading(true);
    setEntries([]);

    try {
      const validEntries = await readFolderEntries(
        previousFolder.uri
      );

      setEntries(validEntries);
    } catch (error) {
      Alert.alert(
        'Fehler',
        error?.message || 'Ordner nicht lesbar.'
      );
    } finally {
      setLoading(false);
    }
  }

  function toggleImage(entry) {
    setOutputPath('');
    setSavedPath('');

    const existingIndex = selectedImages.findIndex(
      item => item.uri === entry.uri
    );

    if (existingIndex !== -1) {
      setSelectedImages(previous =>
        previous.filter(item => item.uri !== entry.uri)
      );

      setSceneTexts(previous =>
        previous.filter((_, index) => index !== existingIndex)
      );

      return;
    }

    if (selectedImages.length >= 8) {
      Alert.alert(
        'Maximal 8 Bilder',
        'Für ein Video kannst du bis zu acht Screenshots auswählen.'
      );

      return;
    }

    setSelectedImages(previous => [
      ...previous,
      entry,
    ]);

    setSceneTexts(previous => [
      ...previous,
      createEmptySceneText(previous.length),
    ]);
  }

  function updateSceneText(index, field, value) {
    setSceneTexts(previous =>
      previous.map((scene, sceneIndex) =>
        sceneIndex === index
          ? { ...scene, [field]: value }
          : scene
      )
    );

    setOutputPath('');
    setSavedPath('');
  }

  function selectFormat(formatId) {
    setFormat(formatId);
    setOutputPath('');
    setSavedPath('');
  }

  function validateVideoSettings() {
    if (selectedImages.length === 0) {
      Alert.alert(
        'Keine Screenshots',
        'Bitte wähle zuerst deine Screenshots aus.'
      );
      return false;
    }

    const seconds = Number(duration);

    if (
      !Number.isInteger(seconds) ||
      seconds < 2 ||
      seconds > 15
    ) {
      Alert.alert(
        'Ungültige Dauer',
        'Bitte gib eine Dauer zwischen 2 und 15 Sekunden pro Screenshot ein.'
      );
      return false;
    }

    const selectedFormat = VIDEO_FORMATS.find(
      item => item.id === format
    );

    if (!selectedFormat) {
      Alert.alert(
        'Ungültiges Format',
        'Bitte wähle ein gültiges Videoformat.'
      );
      return false;
    }

    return true;
  }

  async function analyzeScreenshotsWithAI() {
    if (selectedImages.length === 0) {
      Alert.alert(
        'Keine Screenshots',
        'Bitte wähle zuerst deine Screenshots aus.'
      );
      return;
    }

    if (analyzingAI || creating || saving) return;

    setAnalyzingAI(true);
    setOutputPath('');
    setSavedPath('');

    try {
      const imageUris = selectedImages.map(
        item => item.uri
      );

      const language = getScreenshotLanguage();

      const result = await analyzeScreenshotsWithGemini({
        imageUris,
        language,
        maxOutputTokens: 2500,
      });

      const generatedScenes = parseGeminiSceneResponse(
        result?.text,
        selectedImages.length
      );

      setSceneTexts(generatedScenes);

      Alert.alert(
        'Screenshot-Analyse abgeschlossen',
        `Gemini hat ${generatedScenes.length} Szenen analysiert und Überschriften sowie Untertitel erstellt.\n\nSprachvorgabe: ${language}`
      );
    } catch (error) {
      Alert.alert(
        'KI-Analyse fehlgeschlagen',
        error?.message ||
          'Die Screenshots konnten nicht analysiert werden.'
      );
    } finally {
      setAnalyzingAI(false);
    }
  }

  async function createMultiImageVideo() {
    if (!validateVideoSettings()) return;

    setCreating(true);
    setOutputPath('');
    setSavedPath('');

    try {
      const imageUris = selectedImages.map(
        item => item.uri
      );

      const result = await createVideoFromImages(
        imageUris,
        Number(duration),
        format
      );

      setOutputPath(result);

      Alert.alert(
        'Mehrbild-Video erstellt',
        `Dein Video mit ${selectedImages.length} Screenshots wurde erstellt.\n\nDauer: ${totalDuration} Sekunden`
      );
    } catch (error) {
      Alert.alert(
        'Videoerstellung fehlgeschlagen',
        error?.message || 'Unbekannter Fehler'
      );
    } finally {
      setCreating(false);
    }
  }

  async function createTextAnimatedVideo() {
    if (!validateVideoSettings()) return;

    const hasAnyText = sceneTexts.some(
      scene =>
        scene.title.trim() !== '' ||
        scene.subtitle.trim() !== ''
    );

    if (!hasAnyText) {
      Alert.alert(
        'Keine Szenentexte',
        'Gib mindestens für eine Szene eine Überschrift oder einen Untertitel ein.'
      );
      return;
    }

    setCreating(true);
    setOutputPath('');
    setSavedPath('');

    try {
      const imageUris = selectedImages.map(
        item => item.uri
      );

      const texts = selectedImages.map((_, index) => ({
        title: sceneTexts[index]?.title || '',
        subtitle: sceneTexts[index]?.subtitle || '',
      }));

      const result = await createVideoFromImagesWithText(
        imageUris,
        Number(duration),
        format,
        texts
      );

      setOutputPath(result);

      Alert.alert(
        'Animiertes Textvideo erstellt',
        `Dein Video mit ${selectedImages.length} Szenen wurde erstellt.\n\nDie Texte wurden als animierte Ebenen eingefügt.\nDauer: ${totalDuration} Sekunden`
      );
    } catch (error) {
      Alert.alert(
        'Videoerstellung fehlgeschlagen',
        error?.message || 'Unbekannter Fehler'
      );
    } finally {
      setCreating(false);
    }
  }

  async function createSingleImageTest() {
    if (selectedImages.length === 0) {
      Alert.alert(
        'Hinweis',
        'Bitte wähle zuerst ein Bild aus.'
      );
      return;
    }

    const seconds = Number(duration);

    if (
      !Number.isInteger(seconds) ||
      seconds < 1 ||
      seconds > 60
    ) {
      Alert.alert(
        'Ungültige Dauer',
        'Bitte gib eine Dauer zwischen 1 und 60 Sekunden ein.'
      );
      return;
    }

    setCreating(true);
    setOutputPath('');
    setSavedPath('');

    try {
      const result = await createVideoFromImage(
        selectedImages[0].uri,
        seconds
      );

      setOutputPath(result);

      Alert.alert(
        'MP4 erstellt',
        'Der Einzelbild-Test wurde erfolgreich abgeschlossen.'
      );
    } catch (error) {
      Alert.alert(
        'Videoerstellung fehlgeschlagen',
        error?.message || 'Unbekannter Fehler'
      );
    } finally {
      setCreating(false);
    }
  }
    async function exportVideoToDownloads() {
    if (!outputPath) {
      Alert.alert(
        'Keine Videodatei',
        'Bitte erstelle zuerst ein Video.'
      );
      return;
    }

    setSaving(true);

    try {
      const result = await saveVideoToDownloads(outputPath);

      setSavedPath(result);

      Alert.alert(
        'Video gespeichert',
        'Dein MP4 wurde dauerhaft im Ordner Downloads/MarketingOS AI gespeichert.'
      );
    } catch (error) {
      Alert.alert(
        'Export fehlgeschlagen',
        error?.message ||
          'Die MP4-Datei konnte nicht gespeichert werden.'
      );
    } finally {
      setSaving(false);
    }
  }

  function renderEntry(entry) {
    const selected = selectedImages.some(
      item => item.uri === entry.uri
    );

    return (
      <Pressable
        key={entry.uri}
        style={[
          styles.entry,
          selected && styles.selectedEntry,
        ]}
        onPress={() =>
          entry.isDirectory
            ? openFolder(entry)
            : toggleImage(entry)
        }
        disabled={
          loading ||
          creating ||
          saving ||
          analyzingAI
        }
      >
        {entry.isDirectory ? (
          <View style={styles.folderIcon}>
            <Text style={styles.folderEmoji}>Ordner</Text>
          </View>
        ) : (
          <Image
            source={{ uri: entry.uri }}
            style={styles.thumbnail}
            resizeMode="cover"
          />
        )}

        <View style={styles.entryText}>
          <Text style={styles.entryName} numberOfLines={2}>
            {entry.name}
          </Text>

          <Text style={styles.entryType}>
            {entry.isDirectory
              ? 'Ordner öffnen'
              : selected
                ? 'Ausgewählt'
                : 'Bild auswählen'}
          </Text>
        </View>

        <Text style={styles.entryAction}>
          {entry.isDirectory ? '›' : selected ? '✓' : '+'}
        </Text>
      </Pressable>
    );
  }

  function renderSceneTextEditor(scene, index) {
    const image = selectedImages[index];

    return (
      <View
        key={image?.uri || `scene-${index}`}
        style={styles.sceneEditor}
      >
        <View style={styles.sceneHeader}>
          <Text style={styles.sceneNumber}>
            SZENE {index + 1}
          </Text>

          <Text style={styles.sceneImageName} numberOfLines={1}>
            {image?.name || 'Screenshot'}
          </Text>
        </View>

        {image && (
          <Image
            source={{ uri: image.uri }}
            style={styles.scenePreview}
            resizeMode="contain"
          />
        )}

        <Text style={styles.sceneFieldLabel}>
          Überschrift
        </Text>

        <TextInput
          style={styles.sceneInput}
          value={scene.title}
          onChangeText={value =>
            updateSceneText(index, 'title', value)
          }
          placeholder="Kurze aufmerksamkeitsstarke Überschrift"
          placeholderTextColor="#8291A8"
          maxLength={100}
          editable={
            !creating &&
            !saving &&
            !analyzingAI
          }
        />

        <Text style={styles.sceneFieldLabel}>
          Untertitel
        </Text>

        <TextInput
          style={[
            styles.sceneInput,
            styles.sceneSubtitleInput,
          ]}
          value={scene.subtitle}
          onChangeText={value =>
            updateSceneText(index, 'subtitle', value)
          }
          placeholder="Ergänzender Text für diese Szene"
          placeholderTextColor="#8291A8"
          maxLength={180}
          multiline
          numberOfLines={2}
          textAlignVertical="top"
          editable={
            !creating &&
            !saving &&
            !analyzingAI
          }
        />

        <Text style={styles.sceneHint}>
          Der Text erscheint als animierte Einblendung über dem Screenshot.
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaView
      style={styles.container}
      edges={['top', 'bottom']}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Pressable
            style={styles.backButton}
            onPress={onBack}
          >
            <Text style={styles.backText}>‹ Zurück</Text>
          </Pressable>

          <Text style={styles.title}>
            Video-Renderer Test
          </Text>

          <Text style={styles.subtitle}>
            Erstelle dynamische Videos aus deinen App-Screenshots
            mit Kamerabewegungen und animierten Textebenen.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            1. Screenshot-Ordner öffnen
          </Text>

          <Text style={styles.description}>
            Wähle deinen Hauptordner im internen Speicher aus.
            Danach kannst du darin zu den einzelnen Sprachordnern
            navigieren.
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={chooseRootFolder}
            disabled={
              loading ||
              creating ||
              saving ||
              analyzingAI
            }
          >
            <Text style={styles.primaryButtonText}>
              Android-Dateimanager öffnen
            </Text>
          </Pressable>

          {currentFolder && (
            <View style={styles.folderInfo}>
              <Text style={styles.folderLabel}>
                Aktueller Ordner
              </Text>

              <Text style={styles.folderName}>
                {currentFolder.name}
              </Text>
            </View>
          )}
        </View>

        {folderStack.length > 0 && (
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                2. Ordner und Bilder
              </Text>

              {folderStack.length > 1 && (
                <Pressable onPress={goBackFolder}>
                  <Text style={styles.linkText}>
                    Zurück zum Ordner
                  </Text>
                </Pressable>
              )}
            </View>

            <Text style={styles.description}>
              Öffne deinen Sprachordner und markiere bis zu
              acht Screenshots. Die Reihenfolge deiner Auswahl
              bestimmt die Reihenfolge im Video.
            </Text>

            {loading ? (
              <ActivityIndicator
                size="large"
                color="#58A6FF"
                style={styles.loader}
              />
            ) : entries.length === 0 ? (
              <Text style={styles.emptyText}>
                Keine Unterordner oder unterstützten Bilder
                in diesem Ordner gefunden.
              </Text>
            ) : (
              entries.map(renderEntry)
            )}

            <Text style={styles.selectionCount}>
              {selectedImages.length} von 8 Bildern ausgewählt
            </Text>

            {selectedImages.length > 0 && (
              <View style={styles.orderBox}>
                <Text style={styles.orderTitle}>
                  Deine ausgewählte Reihenfolge
                </Text>

                {selectedImages.map((image, index) => (
                  <Text
                    key={image.uri}
                    style={styles.orderItem}
                    numberOfLines={1}
                  >
                    {index + 1}. {image.name}
                  </Text>
                ))}
              </View>
            )}
          </View>
        )}

        {selectedImages.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              3. Videoformat auswählen
            </Text>

            <Text style={styles.description}>
              Wähle das Zielformat. Die Screenshots werden passend
              skaliert, ohne Inhalte abzuschneiden.
            </Text>

            {VIDEO_FORMATS.map(item => {
              const selected = format === item.id;

              return (
                <Pressable
                  key={item.id}
                  style={[
                    styles.formatOption,
                    selected && styles.selectedFormat,
                  ]}
                  onPress={() => selectFormat(item.id)}
                  disabled={
                    creating ||
                    saving ||
                    analyzingAI
                  }
                >
                  <View style={styles.formatRadio}>
                    {selected && (
                      <View style={styles.formatRadioInner} />
                    )}
                  </View>

                  <View style={styles.formatText}>
                    <Text style={styles.formatTitle}>
                      {item.title}
                    </Text>

                    <Text style={styles.formatDescription}>
                      {item.description}
                    </Text>

                    <Text style={styles.formatResolution}>
                      {item.resolution}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {selectedImages.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              4. KI-Screenshot-Analyse
            </Text>

            <Text style={styles.description}>
              Gemini analysiert deine ausgewählten Screenshots
              und erstellt für jede Szene eine passende Überschrift
              und einen Untertitel. Die Auswahlreihenfolge bleibt erhalten.
            </Text>

            <View style={styles.languageInfo}>
              <Text style={styles.languageInfoLabel}>
                Sprache für die KI-Texte
              </Text>

              <Text style={styles.languageInfoValue}>
                {getScreenshotLanguage()}
              </Text>
            </View>

            <Pressable
              style={[
                styles.primaryButton,
                styles.aiButton,
                (analyzingAI || creating || saving) &&
                  styles.disabledButton,
              ]}
              onPress={analyzeScreenshotsWithAI}
              disabled={
                analyzingAI ||
                creating ||
                saving
              }
            >
              {analyzingAI ? (
                <View style={styles.loadingButtonContent}>
                  <ActivityIndicator color="#FFFFFF" />

                  <Text style={styles.primaryButtonText}>
                    Gemini analysiert Screenshots …
                  </Text>
                </View>
              ) : (
                <Text style={styles.primaryButtonText}>
                  Screenshots mit Gemini analysieren
                </Text>
              )}
            </Pressable>

            <Text style={styles.aiHint}>
              Die Analyse verwendet die freigegebenen Gemini-Modelle.
              Die erzeugten Texte kannst du anschließend bearbeiten.
            </Text>
          </View>
        )}

        {selectedImages.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              5. Animierte Texte pro Szene
            </Text>

            <Text style={styles.description}>
              Gib für jeden Screenshot eine eigene Überschrift
              und einen Untertitel ein. Die Texte werden passend
              zur Reihenfolge deiner Bilder eingeblendet.
              Du kannst einzelne Felder leer lassen.
            </Text>

            {sceneTexts.map(renderSceneTextEditor)}
          </View>
        )}

        {selectedImages.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              6. Video erstellen
            </Text>

            <Text style={styles.description}>
              Jeder Screenshot erhält eine eigene Kamerabewegung.
              Beim Textvideo kommen animierte Texteinblendungen hinzu.
            </Text>

            <Text style={styles.inputLabel}>
              Sekunden pro Screenshot
            </Text>

            <TextInput
              style={styles.input}
              value={duration}
              onChangeText={value => {
                setDuration(value);
                setOutputPath('');
                setSavedPath('');
              }}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="4"
              placeholderTextColor="#8B95A7"
              editable={
                !creating &&
                !saving &&
                !analyzingAI
              }
            />

            <View style={styles.durationBox}>
              <Text style={styles.durationLabel}>
                Voraussichtliche Videodauer
              </Text>

              <Text style={styles.durationValue}>
                {totalDuration} Sekunden
              </Text>

              <Text style={styles.durationNote}>
                {selectedImages.length} Screenshots ×{' '}
                {Number(duration) || 0} Sekunden
              </Text>
            </View>

            <Pressable
              style={[
                styles.primaryButton,
                styles.textVideoButton,
                (creating || saving || analyzingAI) &&
                  styles.disabledButton,
              ]}
              onPress={createTextAnimatedVideo}
              disabled={
                creating ||
                saving ||
                analyzingAI
              }
            >
              {creating ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Video mit animierten Texten erstellen
                </Text>
              )}
            </Pressable>

            <Pressable
              style={[
                styles.secondaryButton,
                (creating || saving || analyzingAI) &&
                  styles.disabledButton,
              ]}
              onPress={createMultiImageVideo}
              disabled={
                creating ||
                saving ||
                analyzingAI
              }
            >
              <Text style={styles.secondaryButtonText}>
                Video ohne Texte erstellen
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.secondaryButton,
                (creating || saving || analyzingAI) &&
                  styles.disabledButton,
              ]}
              onPress={createSingleImageTest}
              disabled={
                creating ||
                saving ||
                analyzingAI
              }
            >
              <Text style={styles.secondaryButtonText}>
                Nur erstes Bild als Testvideo
              </Text>
            </Pressable>
            {outputPath !== '' && (
              <View style={styles.resultBox}>
                <Text style={styles.resultTitle}>
                  MP4 erfolgreich erstellt
                </Text>

                <Text style={styles.resultPath}>
                  {outputPath}
                </Text>

                <Pressable
                  style={[
                    styles.exportButton,
                    saving && styles.disabledButton,
                  ]}
                  onPress={exportVideoToDownloads}
                  disabled={
                    saving ||
                    creating ||
                    analyzingAI ||
                    savedPath !== ''
                  }
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.exportButtonText}>
                      {savedPath !== ''
                        ? 'In Downloads gespeichert'
                        : 'MP4 in Downloads speichern'}
                    </Text>
                  )}
                </Pressable>

                {savedPath !== '' && (
                  <View style={styles.savedBox}>
                    <Text style={styles.savedTitle}>
                      Dauerhaft gespeichert
                    </Text>

                    <Text style={styles.savedPath}>
                      Downloads/MarketingOS AI
                    </Text>

                    <Text style={styles.savedUri}>
                      {savedPath}
                    </Text>
                  </View>
                )}

                {savedPath === '' && (
                  <Text style={styles.resultNote}>
                    Speichere das fertige Video jetzt dauerhaft
                    in deinen Android-Downloads-Ordner.
                  </Text>
                )}
              </View>
            )}
          </View>
        )}

        <Text style={styles.footer}>
          Der Zugriff gilt nur für den Ordner, den du Android
          ausdrücklich freigegeben hast.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050914',
  },
  content: {
    padding: 18,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 22,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#17243A',
    borderRadius: 10,
    marginBottom: 18,
  },
  backText: {
    color: '#A9CFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
  },
  subtitle: {
    color: '#A3AEC1',
    fontSize: 14,
    marginTop: 7,
    lineHeight: 21,
  },
  card: {
    backgroundColor: '#101B2D',
    borderColor: '#253650',
    borderWidth: 1,
    borderRadius: 17,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  description: {
    color: '#A3AEC1',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 15,
  },
  primaryButton: {
    minHeight: 49,
    backgroundColor: '#2878E5',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
    paddingVertical: 12,
    marginTop: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  aiButton: {
    backgroundColor: '#2878A8',
  },
  loadingButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  aiHint: {
    color: '#8298B5',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 10,
  },
  languageInfo: {
    backgroundColor: '#17243A',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#304562',
    padding: 12,
    marginBottom: 8,
  },
  languageInfoLabel: {
    color: '#8FA4C1',
    fontSize: 11,
  },
  languageInfoValue: {
    color: '#D9E7F8',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  textVideoButton: {
    backgroundColor: '#7651C9',
  },
  secondaryButton: {
    minHeight: 45,
    backgroundColor: '#17243A',
    borderColor: '#344967',
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
    paddingVertical: 10,
    marginTop: 10,
  },
  secondaryButtonText: {
    color: '#A9CFFF',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  disabledButton: {
    opacity: 0.6,
  },
  folderInfo: {
    marginTop: 15,
    padding: 12,
    backgroundColor: '#17243A',
    borderRadius: 10,
  },
  folderLabel: {
    color: '#8FA4C1',
    fontSize: 12,
  },
  folderName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
  },
  linkText: {
    color: '#65A8FF',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  loader: {
    marginVertical: 25,
  },
  emptyText: {
    color: '#A3AEC1',
    paddingVertical: 20,
    lineHeight: 21,
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#17243A',
    borderRadius: 11,
    padding: 9,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#263750',
  },
  selectedEntry: {
    borderColor: '#3995FF',
    backgroundColor: '#193456',
  },
  folderIcon: {
    width: 58,
    height: 58,
    borderRadius: 9,
    backgroundColor: '#263B5B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderEmoji: {
    color: '#D5E5FF',
    fontSize: 11,
    fontWeight: '700',
  },
  thumbnail: {
    width: 58,
    height: 58,
    borderRadius: 9,
    backgroundColor: '#263750',
  },
  entryText: {
    flex: 1,
    marginLeft: 12,
  },
  entryName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  entryType: {
    color: '#8FA4C1',
    fontSize: 11,
    marginTop: 5,
  },
  entryAction: {
    color: '#65A8FF',
    fontSize: 24,
    fontWeight: '700',
    paddingHorizontal: 8,
  },
  selectionCount: {
    color: '#65A8FF',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
  },
  orderBox: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#12243B',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2A4567',
  },
  orderTitle: {
    color: '#B9D7FF',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  orderItem: {
    color: '#D9E7F8',
    fontSize: 12,
    lineHeight: 19,
  },
  formatOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#17243A',
    borderColor: '#263750',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 9,
  },
  selectedFormat: {
    borderColor: '#3995FF',
    backgroundColor: '#193456',
  },
  formatRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#8FA4C1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  formatRadioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#65A8FF',
  },
  formatText: {
    flex: 1,
  },
  formatTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  formatDescription: {
    color: '#A3AEC1',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  formatResolution: {
    color: '#65A8FF',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  sceneEditor: {
    backgroundColor: '#17243A',
    borderWidth: 1,
    borderColor: '#304562',
    borderRadius: 13,
    padding: 12,
    marginBottom: 13,
  },
  sceneHeader: {
    marginBottom: 10,
  },
  sceneNumber: {
    color: '#85B9FF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  sceneImageName: {
    color: '#B8C7DB',
    fontSize: 11,
    marginTop: 4,
  },
  scenePreview: {
    width: '100%',
    height: 150,
    backgroundColor: '#0A1322',
    borderRadius: 9,
    marginBottom: 12,
  },
  sceneFieldLabel: {
    color: '#D6E0EF',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 5,
  },
  sceneInput: {
    color: '#FFFFFF',
    backgroundColor: '#0D192A',
    borderColor: '#344967',
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 44,
  },
  sceneSubtitleInput: {
    minHeight: 68,
  },
  sceneHint: {
    color: '#8298B5',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 7,
  },
  inputLabel: {
    color: '#D6E0EF',
    fontSize: 13,
    marginBottom: 7,
  },
  input: {
    color: '#FFFFFF',
    backgroundColor: '#17243A',
    borderColor: '#344967',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 16,
    marginBottom: 8,
  },
  durationBox: {
    backgroundColor: '#17243A',
    borderRadius: 11,
    padding: 13,
    marginTop: 7,
    marginBottom: 8,
  },
  durationLabel: {
    color: '#A3AEC1',
    fontSize: 12,
  },
  durationValue: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 4,
  },
  durationNote: {
    color: '#8FA4C1',
    fontSize: 11,
    marginTop: 3,
  },
  resultBox: {
    backgroundColor: '#153629',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#286348',
    padding: 13,
    marginTop: 15,
  },
  resultTitle: {
    color: '#9CE7BD',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 7,
  },
  resultPath: {
    color: '#FFFFFF',
    fontSize: 11,
    lineHeight: 17,
  },
  exportButton: {
    minHeight: 48,
    backgroundColor: '#238653',
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginTop: 14,
  },
  exportButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  savedBox: {
    backgroundColor: '#173B2D',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  savedTitle: {
    color: '#9CE7BD',
    fontSize: 13,
    fontWeight: '700',
  },
  savedPath: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 5,
  },
  savedUri: {
    color: '#B8D7C6',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },
  resultNote: {
    color: '#B8D7C6',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  footer: {
    color: '#7889A3',
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 5,
  },
});
