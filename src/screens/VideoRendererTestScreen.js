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
  createVideoFromImagesWithTextAndBanner,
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

const BANNER_DURATION_SECONDS = 4;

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

function normalizeFolderName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase()
    .replace(/[\s_-]+/g, '');
}

function createEmptySceneText(index) {
  return {
    title: '',
    subtitle: '',
    label: `Szene ${index + 1}`,
  };
}

function parseGeminiSceneResponse(responseText, expectedCount) {
  if (
    typeof responseText !== 'string' ||
    !responseText.trim()
  ) {
    throw new Error(
      'Gemini hat keine auswertbare Antwort geliefert.'
    );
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

    if (
      firstObject === -1 ||
      lastObject <= firstObject
    ) {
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
        'Die Szenentexte konnten nicht gelesen werden.'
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
      `Gemini hat ${scenes.length} statt ${expectedCount} Szenen geliefert.`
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

  const [bannerRootUri, setBannerRootUri] = useState('');
  const [bannerRootName, setBannerRootName] = useState('');
  const [bannerUri, setBannerUri] = useState('');
  const [bannerName, setBannerName] = useState('');
  const [bannerLoading, setBannerLoading] = useState(false);

  const [duration, setDuration] = useState('4');
  const [format, setFormat] = useState('portrait');

  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzingAI, setAnalyzingAI] = useState(false);

  const [outputPath, setOutputPath] = useState('');
  const [savedPath, setSavedPath] = useState('');

  const currentFolder =
    folderStack[folderStack.length - 1];

  const baseDuration =
    selectedImages.length * (Number(duration) || 0);

  const totalDuration =
    baseDuration +
    (bannerUri ? BANNER_DURATION_SECONDS : 0);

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

    function getScreenshotLanguage() {
    const languageFolder = getScreenshotLanguageFolder();

    return languageFolder ||
      'Sprache der Screenshots automatisch erkennen';
  }

  function getScreenshotLanguageFolder() {
    if (folderStack.length < 2) {
      return '';
    }

    return folderStack[1]?.name || '';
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
    setBannerUri('');
    setBannerName('');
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

      setLoading(true);
      setEntries([]);
      setFolderStack([]);
      setSelectedImages([]);
      setSceneTexts([]);
      setBannerUri('');
      setBannerName('');
      setOutputPath('');
      setSavedPath('');

      const validEntries = await readFolderEntries(
        permission.directoryUri
      );

      setEntries(validEntries);

      setFolderStack([
        {
          uri: permission.directoryUri,
          name: 'Ausgewählter Hauptordner',
        },
      ]);
    } catch (error) {
      Alert.alert(
        'Fehler',
        error?.message || 'Der Ordner konnte nicht ausgewählt werden.'
      );
    } finally {
      setLoading(false);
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
    setBannerUri('');
    setBannerName('');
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
    setBannerUri('');
    setBannerName('');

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
    async function findMatchingBanner() {
    if (!bannerRootUri) {
      return null;
    }

    setBannerLoading(true);

    try {
      const languageName = getScreenshotLanguageFolder();

      if (!languageName) {
        Alert.alert(
          'Sprache nicht erkannt',
          'Bitte öffne zuerst den Sprachordner deiner Screenshots.'
        );
        return null;
      }

      const rootEntries = await readFolderEntries(
        bannerRootUri
      );

      const normalizedLanguage =
        normalizeFolderName(languageName);

      const languageFolder = rootEntries.find(
        entry =>
          entry.isDirectory &&
          normalizeFolderName(entry.name) === normalizedLanguage
      );

      if (!languageFolder) {
        return null;
      }

      const bannerEntries = await readFolderEntries(
        languageFolder.uri
      );

      const images = bannerEntries.filter(
        entry => !entry.isDirectory
      );

      if (images.length === 0) {
        return null;
      }

      const preferredBanner = images.find(entry => {
        const name = normalizeFolderName(entry.name);

        return (
          name.includes('banner') ||
          name.includes('endcard') ||
          name.includes('endkarte')
        );
      });

      return preferredBanner || (
        images.length === 1 ? images[0] : null
      );
    } catch (error) {
      console.error('[Banner-Suche]', error);
      return null;
    } finally {
      setBannerLoading(false);
    }
  }

  async function chooseBannerRootFolder() {
    try {
      const permission =
        await SAF.requestDirectoryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Kein Zugriff',
          'Der Banner-Hauptordner wurde nicht freigegeben.'
        );
        return;
      }

      setBannerRootUri(permission.directoryUri);
      setBannerRootName('Banner-Hauptordner ausgewählt');
      setBannerUri('');
      setBannerName('');

      Alert.alert(
        'Banner-Ordner gespeichert',
        'Der passende Sprachordner wird beim Erstellen des Videos automatisch gesucht.'
      );
    } catch (error) {
      Alert.alert(
        'Fehler',
        error?.message || 'Der Banner-Ordner konnte nicht ausgewählt werden.'
      );
    }
  }

  async function prepareMatchingBanner() {
    const match = await findMatchingBanner();

    if (match) {
      setBannerUri(match.uri);
      setBannerName(match.name);
      return match.uri;
    }

    setBannerUri('');
    setBannerName('');

    return null;
  }
    async function createTextAnimatedVideo() {
    if (!validateVideoSettings()) return;

    if (sceneTexts.length !== selectedImages.length) {
      Alert.alert(
        'Szenentexte fehlen',
        'Für jeden Screenshot muss ein Szenentext vorhanden sein.'
      );
      return;
    }

    setCreating(true);
    setOutputPath('');
    setSavedPath('');

    try {
      const videoPath =
        await createVideoFromImagesWithText(
          selectedImages.map(item => item.uri),
          Number(duration),
          format,
          sceneTexts
        );

      setOutputPath(videoPath);

      Alert.alert(
        'Video erstellt',
        'Dein Video mit animierten Szenentexten wurde erstellt.'
      );
    } catch (error) {
      Alert.alert(
        'Videoerstellung fehlgeschlagen',
        error?.message || 'Das Video konnte nicht erstellt werden.'
      );
    } finally {
      setCreating(false);
    }
  }

  async function createTextAnimatedVideoWithBanner() {
    if (!validateVideoSettings()) return;

    if (sceneTexts.length !== selectedImages.length) {
      Alert.alert(
        'Szenentexte fehlen',
        'Für jeden Screenshot muss ein Szenentext vorhanden sein.'
      );
      return;
    }

    if (!bannerRootUri) {
      Alert.alert(
        'Banner-Hauptordner fehlt',
        'Du kannst jetzt den Banner-Hauptordner auswählen oder das Video ohne Banner erstellen.',
        [
          { text: 'Abbrechen', style: 'cancel' },
          {
            text: 'Ohne Banner erstellen',
            onPress: () => createTextAnimatedVideo(),
          },
          {
            text: 'Ordner auswählen',
            onPress: () => chooseBannerRootFolder(),
          },
        ]
      );
      return;
    }

    const matchingBanner = await prepareMatchingBanner();

    if (!matchingBanner) {
      Alert.alert(
        'Keine passende Endkarte gefunden',
        'Im Banner-Hauptordner wurde kein passender Banner für diese Sprache gefunden. Du kannst das Video ohne Endkarte erstellen.',
        [
          { text: 'Abbrechen', style: 'cancel' },
          {
            text: 'Ohne Banner erstellen',
            onPress: () => createTextAnimatedVideo(),
          },
        ]
      );
      return;
    }

    setCreating(true);
    setOutputPath('');
    setSavedPath('');

    try {
      const videoPath =
        await createVideoFromImagesWithTextAndBanner(
          selectedImages.map(item => item.uri),
          Number(duration),
          format,
          sceneTexts,
          matchingBanner
        );

      setOutputPath(videoPath);

      Alert.alert(
        'Video erstellt',
        'Dein Video wurde mit der passenden Banner-Endkarte erstellt.'
      );
    } catch (error) {
      Alert.alert(
        'Videoerstellung fehlgeschlagen',
        error?.message || 'Das Video konnte nicht erstellt werden.'
      );
    } finally {
      setCreating(false);
    }
  }
    async function analyzeScreenshotsWithAI() {
    if (selectedImages.length === 0) {
      Alert.alert(
        'Keine Screenshots',
        'Bitte wähle zuerst deine Screenshots aus.'
      );
      return;
    }

    setAnalyzingAI(true);

    try {
      const { analyzeScreenshotsWithGemini } =
        await import('../services/ai/aiClients');

      const result = await analyzeScreenshotsWithGemini({
        imageUris: selectedImages.map(item => item.uri),
        language: getScreenshotLanguage(),
        maxOutputTokens: 3000,
      });

      const responseText =
        typeof result === 'string'
          ? result
          : result?.text || '';

      const parsed = parseGeminiSceneResponse(
        responseText,
        selectedImages.length
      );

      if (!parsed || parsed.length === 0) {
        throw new Error(
          'Die KI-Antwort konnte nicht als Szenenplan gelesen werden.'
        );
      }

      setSceneTexts(parsed);
      setOutputPath('');
      setSavedPath('');

      Alert.alert(
        'KI-Analyse abgeschlossen',
        'Die Szenentitel und Untertitel wurden für deine Screenshots erstellt.'
      );
    } catch (error) {
      Alert.alert(
        'KI-Analyse fehlgeschlagen',
        error?.message || 'Die Screenshots konnten nicht analysiert werden.'
      );
    } finally {
      setAnalyzingAI(false);
    }
  }

  async function createVideoWithoutText() {
    if (!validateVideoSettings()) return;

    setCreating(true);
    setOutputPath('');
    setSavedPath('');

    try {
      const videoPath =
        await createVideoFromImages(
          selectedImages.map(item => item.uri),
          Number(duration),
          format
        );

      setOutputPath(videoPath);

      Alert.alert(
        'Video erstellt',
        'Dein Video ohne Szenentexte wurde erstellt.'
      );
    } catch (error) {
      Alert.alert(
        'Videoerstellung fehlgeschlagen',
        error?.message || 'Das Video konnte nicht erstellt werden.'
      );
    } finally {
      setCreating(false);
    }
  }

  async function createSingleImageTest() {
    if (selectedImages.length === 0) {
      Alert.alert(
        'Kein Screenshot',
        'Bitte wähle zuerst einen Screenshot aus.'
      );
      return;
    }

    setCreating(true);
    setOutputPath('');
    setSavedPath('');

    try {
      const videoPath = await createVideoFromImage(
        selectedImages[0].uri,
        5
      );

      setOutputPath(videoPath);

      Alert.alert(
        'Testvideo erstellt',
        'Das Video mit dem ersten ausgewählten Screenshot wurde erstellt.'
      );
    } catch (error) {
      Alert.alert(
        'Fehler',
        error?.message || 'Das Testvideo konnte nicht erstellt werden.'
      );
    } finally {
      setCreating(false);
    }
  }

  async function saveCreatedVideo() {
    if (!outputPath) {
      Alert.alert(
        'Kein Video vorhanden',
        'Erstelle zuerst ein Video.'
      );
      return;
    }

    setSaving(true);

    try {
      const result = await saveVideoToDownloads(outputPath);

      setSavedPath(result);

      Alert.alert(
        'Video gespeichert',
        'Dein Video wurde in den Android-Downloads gespeichert.'
      );
    } catch (error) {
      Alert.alert(
        'Speichern fehlgeschlagen',
        error?.message || 'Das Video konnte nicht gespeichert werden.'
      );
    } finally {
      setSaving(false);
    }
  }
    return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={onBack}
          >
            <Text style={styles.backButtonText}>Zurück</Text>
          </TouchableOpacity>

          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>
              Video-Renderer
            </Text>
            <Text style={styles.headerSubtitle}>
              Aus Screenshots ein Video erstellen
            </Text>
          </View>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              1. Screenshot-Ordner
            </Text>

            <Text style={styles.description}>
              Wähle den Hauptordner mit deinen Sprachordnern aus.
              Öffne anschließend den gewünschten Sprachordner.
            </Text>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={chooseRootFolder}
              disabled={loading}
            >
              <Text style={styles.primaryButtonText}>
                Screenshot-Hauptordner auswählen
              </Text>
            </TouchableOpacity>

            {folderStack.length > 0 && (
              <>
                <Text style={styles.folderPath}>
                  {folderStack.map(item => item.name).join(' / ')}
                </Text>

                {folderStack.length > 1 && (
                  <TouchableOpacity
                    style={styles.secondaryButton}
                    onPress={goBackFolder}
                  >
                    <Text style={styles.secondaryButtonText}>
                      Übergeordneten Ordner öffnen
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            <Text style={styles.infoText}>
              Screenshot-Sprache: {getScreenshotLanguage()}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              2. Screenshots auswählen
            </Text>

            <Text style={styles.description}>
              Tippe die Bilder in der gewünschten Reihenfolge an.
              Diese Reihenfolge wird später im Video verwendet.
            </Text>

            <Text style={styles.counter}>
              {selectedImages.length} von 8 Screenshots ausgewählt
            </Text>

            {loading && (
              <ActivityIndicator
                size="large"
                color="#6C8CFF"
                style={styles.loader}
              />
            )}

            {!loading && folderStack.length === 0 && (
              <Text style={styles.emptyText}>
                Bitte wähle zuerst deinen Screenshot-Hauptordner aus.
              </Text>
            )}

            {!loading && folderStack.length > 0 && entries.length === 0 && (
              <Text style={styles.emptyText}>
                In diesem Ordner wurden keine Unterordner oder unterstützten Bilder gefunden.
              </Text>
            )}

            {entries.map(entry => {
              const selectedIndex = selectedImages.findIndex(
                item => item.uri === entry.uri
              );

              return (
                <TouchableOpacity
                  key={entry.uri}
                  style={[
                    styles.fileRow,
                    selectedIndex !== -1 && styles.fileRowSelected,
                  ]}
                  onPress={() =>
                    entry.isDirectory
                      ? openFolder(entry)
                      : toggleImage(entry)
                  }
                >
                  <Text style={styles.fileIcon}>
                    {entry.isDirectory ? 'Ordner' : 'Bild'}
                  </Text>

                  <Text
                    style={styles.fileName}
                    numberOfLines={2}
                  >
                    {entry.name}
                  </Text>

                  <Text style={styles.fileAction}>
                    {entry.isDirectory
                      ? 'Öffnen'
                      : selectedIndex !== -1
                        ? `Nr. ${selectedIndex + 1}`
                        : 'Auswählen'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              3. Banner-Endkarte
            </Text>

            <Text style={styles.description}>
              Wähle den separaten Banner-Hauptordner aus.
              Die App sucht automatisch nach dem Unterordner,
              der zur Sprache deiner Screenshots passt.
            </Text>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={chooseBannerRootFolder}
            >
              <Text style={styles.secondaryButtonText}>
                Banner-Hauptordner auswählen
              </Text>
            </TouchableOpacity>

            {bannerRootName ? (
              <Text style={styles.infoText}>
                {bannerRootName}
              </Text>
            ) : (
              <Text style={styles.emptyText}>
                Noch kein Banner-Hauptordner ausgewählt.
              </Text>
            )}

            {bannerLoading && (
              <ActivityIndicator
                size="small"
                color="#6C8CFF"
              />
            )}

            {bannerName ? (
              <Text style={styles.successText}>
                Passender Banner gefunden: {bannerName}
              </Text>
            ) : null}

            <Text style={styles.infoText}>
              Die Endkarte wird vier Sekunden lang am Ende des Videos angezeigt.
              Fehlt ein passender Banner, kannst du das Video ohne Endkarte erstellen.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              4. Videoformat und Dauer
            </Text>

            <Text style={styles.description}>
              Wähle das gewünschte Ausgabeformat.
            </Text>

            <View style={styles.formatList}>
              {VIDEO_FORMATS.map(item => (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.formatButton,
                    format === item.id && styles.formatButtonSelected,
                  ]}
                  onPress={() => selectFormat(item.id)}
                >
                  <Text
                    style={[
                      styles.formatButtonText,
                      format === item.id && styles.formatButtonTextSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>
              Sekunden pro Screenshot
            </Text>

            <TextInput
              style={styles.input}
              value={duration}
              onChangeText={setDuration}
              keyboardType="number-pad"
              placeholder="4"
              placeholderTextColor="#8B95A7"
            />

            <Text style={styles.infoText}>
              Geschätzte Videodauer: {baseDuration} Sekunden
              {bannerUri
                ? ` + ${BANNER_DURATION_SECONDS} Sekunden Endkarte`
                : ''}
              {' = '}
              {totalDuration} Sekunden
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              5. KI-Szenenplan
            </Text>

            <Text style={styles.description}>
              Gemini analysiert deine ausgewählten Screenshots und erstellt
              passende Überschriften und Untertitel in der Sprache der Screenshots.
            </Text>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={analyzeScreenshotsWithAI}
              disabled={analyzingAI || selectedImages.length === 0}
            >
              {analyzingAI ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Screenshots mit KI analysieren
                </Text>
              )}
            </TouchableOpacity>

            {sceneTexts.map((scene, index) => (
              <View
                key={`scene-${index}`}
                style={styles.sceneEditor}
              >
                <Text style={styles.sceneTitle}>
                  Szene {index + 1}
                </Text>

                <TextInput
                  style={styles.input}
                  value={scene.title}
                  onChangeText={value =>
                    updateSceneText(index, 'title', value)
                  }
                  placeholder="Überschrift"
                  placeholderTextColor="#8B95A7"
                />

                <TextInput
                  style={[styles.input, styles.subtitleInput]}
                  value={scene.subtitle}
                  onChangeText={value =>
                    updateSceneText(index, 'subtitle', value)
                  }
                  placeholder="Untertitel"
                  placeholderTextColor="#8B95A7"
                  multiline
                />
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              6. Video erstellen
            </Text>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={createTextAnimatedVideoWithBanner}
              disabled={creating || selectedImages.length === 0}
            >
              <Text style={styles.primaryButtonText}>
                Video mit Texten und Banner erstellen
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={createTextAnimatedVideo}
              disabled={creating || selectedImages.length === 0}
            >
              <Text style={styles.secondaryButtonText}>
                Video nur mit animierten Texten erstellen
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={createVideoWithoutText}
              disabled={creating || selectedImages.length === 0}
            >
              <Text style={styles.secondaryButtonText}>
                Video ohne Szenentexte erstellen
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={createSingleImageTest}
              disabled={creating || selectedImages.length === 0}
            >
              <Text style={styles.secondaryButtonText}>
                Einzelbild-Testvideo erstellen
              </Text>
            </TouchableOpacity>

            {creating && (
              <View style={styles.progressContainer}>
                <ActivityIndicator
                  size="large"
                  color="#6C8CFF"
                />
                <Text style={styles.infoText}>
                  Video wird erstellt. Bitte warte, bis der Vorgang abgeschlossen ist.
                </Text>
              </View>
            )}

            {outputPath ? (
              <>
                <Text style={styles.successText}>
                  Video erfolgreich erstellt.
                </Text>

                <Text style={styles.pathText}>
                  {outputPath}
                </Text>

                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={saveCreatedVideo}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      MP4 in Android-Downloads speichern
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            ) : null}

            {savedPath ? (
              <Text style={styles.successText}>
                Gespeichert: {savedPath}
              </Text>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#080D19',
  },
  container: {
    flex: 1,
    backgroundColor: '#080D19',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#202B40',
  },
  backButton: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#1C2940',
    borderRadius: 10,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 14,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: '#9BA9C0',
    fontSize: 12,
    marginTop: 3,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#111B2D',
    borderWidth: 1,
    borderColor: '#263650',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 10,
  },
  description: {
    color: '#AAB6C9',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 14,
  },
  primaryButton: {
    backgroundColor: '#526FE5',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  secondaryButton: {
    backgroundColor: '#1C2A42',
    borderWidth: 1,
    borderColor: '#344967',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 9,
  },
  secondaryButtonText: {
    color: '#DCE6FA',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  folderPath: {
    color: '#D4DDF0',
    fontSize: 12,
    marginTop: 12,
    lineHeight: 18,
  },
  infoText: {
    color: '#AAB6C9',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 12,
  },
  counter: {
    color: '#8EA9FF',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 10,
  },
  loader: {
    marginVertical: 20,
  },
  emptyText: {
    color: '#8795AA',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 10,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#17243A',
    borderWidth: 1,
    borderColor: '#293B58',
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
  },
  fileRowSelected: {
    backgroundColor: '#20365A',
    borderColor: '#7894FF',
  },
  fileIcon: {
    color: '#AFC2F0',
    fontSize: 11,
    fontWeight: '700',
    width: 42,
  },
  fileName: {
    color: '#FFFFFF',
    fontSize: 12,
    flex: 1,
    marginHorizontal: 8,
  },
  fileAction: {
    color: '#91AAFF',
    fontSize: 11,
    fontWeight: '700',
  },
  successText: {
    color: '#72D6A0',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 12,
  },
  formatList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  formatButton: {
    flexGrow: 1,
    backgroundColor: '#1A2940',
    borderWidth: 1,
    borderColor: '#344967',
    borderRadius: 9,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  formatButtonSelected: {
    backgroundColor: '#304A88',
    borderColor: '#829BFF',
  },
  formatButtonText: {
    color: '#AAB6C9',
    fontSize: 12,
    fontWeight: '600',
  },
  formatButtonTextSelected: {
    color: '#FFFFFF',
  },
  inputLabel: {
    color: '#DCE6FA',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#0B1424',
    borderWidth: 1,
    borderColor: '#344967',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 14,
    marginTop: 7,
  },
  subtitleInput: {
    minHeight: 75,
    textAlignVertical: 'top',
  },
  sceneEditor: {
    backgroundColor: '#17243A',
    borderWidth: 1,
    borderColor: '#2D405E',
    borderRadius: 11,
    padding: 12,
    marginTop: 12,
  },
  sceneTitle: {
    color: '#91AAFF',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 5,
  },
  progressContainer: {
    alignItems: 'center',
    marginTop: 18,
    gap: 10,
  },
  pathText: {
    color: '#AAB6C9',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 10,
  },
});
