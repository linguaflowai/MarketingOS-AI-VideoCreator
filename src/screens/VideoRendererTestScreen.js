import React, { useState, useEffect } from 'react';

import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { useColors } from '../theme/ThemeContext';
import * as FileSystem from 'expo-file-system/legacy';

import {
  analyzeScreenshotsWithGemini,
} from '../services/ai/aiClients';

import {
  enrichVideoScenes,
} from '../services/ai/videoSceneEnrichment';

import {
  createVideoFromImage,
  createVideoFromImages,
  createVideoFromImagesWithTextAndVoiceover,
  createVideoFromImagesWithTextBannerAndVoiceover,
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

const BANNER_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
];

const BANNER_DURATION_SECONDS = 4;
const DEFAULT_SCENE_DURATION = 7;

const VIDEO_FORMATS = [
  {
    id: 'portrait',
    label: '9:16 Hochformat',
    description: 'TikTok, Instagram Reels und YouTube Shorts',
    resolution: '1080 × 1920',
  },
  {
    id: 'landscape',
    label: '16:9 Querformat',
    description: 'YouTube Standardvideos',
    resolution: '1920 × 1080',
  },
  {
    id: 'feed',
    label: '4:5 Feed',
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

function stripImageExtension(fileName) {
  return String(fileName || '').replace(
    /\.(jpg|jpeg|png|webp)$/i,
    ''
  );
}

function createEmptySceneText(index, sceneDuration = DEFAULT_SCENE_DURATION) {
  return {
    title: '',
    subtitle: '',
    description: '',
    voiceText: '',
    duration: sceneDuration,
    startTime: index * sceneDuration,
    audioAsset: null,
    label: `Szene ${index + 1}`,
  };
}

function parseGeminiSceneResponse(
  responseText,
  expectedCount,
  sceneDuration = DEFAULT_SCENE_DURATION
) {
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

  const parsedScenes = scenes.map((scene, index) => {
    const title =
      typeof scene?.title === 'string'
        ? scene.title.trim()
        : '';

    const subtitle =
      typeof scene?.subtitle === 'string'
        ? scene.subtitle.trim()
        : '';

    const description =
      typeof scene?.description === 'string'
        ? scene.description.trim()
        : '';

    const voiceText =
      typeof scene?.voiceText === 'string'
        ? scene.voiceText.trim()
        : '';

    if (!title && !subtitle && !description && !voiceText) {
      throw new Error(
        `Für Szene ${index + 1} wurden keine Texte erstellt.`
      );
    }

    return {
      title: title.slice(0, 100),
      subtitle: subtitle.slice(0, 180),
      description: description.slice(0, 1200),
      voiceText: voiceText.slice(0, 700),
      duration: sceneDuration,
      startTime: index * sceneDuration,
      audioAsset: null,
      label: `Szene ${index + 1}`,
    };
  });

  return {
    detectedLanguage: String(parsed?.detectedLanguage || '').trim(),
    detectedLanguageNative: String(parsed?.detectedLanguageNative || '').trim(),
    detectedLanguageCode: String(parsed?.detectedLanguageCode || '').trim(),
    scenes: parsedScenes,
  };
}
export default function VideoRendererTestScreen({
  onBack,
  onProjectDataChange,
  projectBrief = null,
  initialProject = null,
  embedded = false,
}) {
  const C = useColors();
  const styles = createStyles(C);

  const initialDuration = Number(
    initialProject?.durationPerScene || DEFAULT_SCENE_DURATION
  );

  const initialScreenshots = Array.isArray(initialProject?.screenshotUris)
    ? initialProject.screenshotUris.map((uri, index) => ({
        uri,
        name: initialProject?.screenshotNames?.[index] || getName(uri),
        isDirectory: false,
      }))
    : [];

  const [folderStack, setFolderStack] = useState([]);
  const [entries, setEntries] = useState([]);
  const [selectedImages, setSelectedImages] = useState(initialScreenshots);
  const [sceneTexts, setSceneTexts] = useState(
    Array.isArray(initialProject?.scenes)
      ? initialProject.scenes
      : initialScreenshots.map((_, index) =>
          createEmptySceneText(index, initialDuration)
        )
  );
  const [detectedScreenshotLanguage, setDetectedScreenshotLanguage] =
    useState(initialProject?.detectedLanguage || null);

  const [bannerRootUri, setBannerRootUri] = useState(
    initialProject?.bannerRootUri || ''
  );
  const [bannerRootName, setBannerRootName] = useState(
    initialProject?.bannerRootUri ? 'Banner-Hauptordner ausgewählt' : ''
  );
  const [bannerUri, setBannerUri] = useState(
    initialProject?.bannerUri || ''
  );
  const [bannerName, setBannerName] = useState(
    initialProject?.bannerName || ''
  );
  const [bannerLoading, setBannerLoading] = useState(false);

  const [duration, setDuration] = useState(String(initialDuration));
  const [format, setFormat] = useState(
    initialProject?.videoFormat || 'portrait'
  );

  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzingAI, setAnalyzingAI] = useState(false);

  const [outputPath, setOutputPath] = useState('');
  const [savedPath, setSavedPath] = useState('');

  const numericDuration = Number(duration) || 0;
  const baseDuration = selectedImages.length * numericDuration;
  const hasBannerConfigured = Boolean(bannerUri || bannerRootUri);
  const totalDuration =
    baseDuration + (hasBannerConfigured ? BANNER_DURATION_SECONDS : 0);

  useEffect(() => {
    if (!initialProject) return;

    const projDuration = Number(
      initialProject.durationPerScene || DEFAULT_SCENE_DURATION
    );

    const screenshots = Array.isArray(initialProject.screenshotUris)
      ? initialProject.screenshotUris.map((uri, index) => ({
          uri,
          name: initialProject?.screenshotNames?.[index] || getName(uri),
          isDirectory: false,
        }))
      : [];

    setSelectedImages(screenshots);
    setSceneTexts(
      Array.isArray(initialProject.scenes)
        ? initialProject.scenes
        : screenshots.map((_, index) =>
            createEmptySceneText(index, projDuration)
          )
    );

    setDetectedScreenshotLanguage(
      initialProject.detectedLanguage || null
    );

    setBannerRootUri(initialProject.bannerRootUri || '');
    setBannerRootName(
      initialProject.bannerRootUri ? 'Banner-Hauptordner ausgewählt' : ''
    );
    setBannerUri(initialProject.bannerUri || '');
    setBannerName(initialProject.bannerName || '');

    setDuration(String(projDuration));
    setFormat(initialProject.videoFormat || 'portrait');
  }, [initialProject?.id]);

  function getCurrentSceneDuration() {
    const parsed = Number(duration);
    return Number.isInteger(parsed) && parsed >= 2 && parsed <= 15
      ? parsed
      : DEFAULT_SCENE_DURATION;
  }

  function getScreenshotLanguage() {
    const languageFolder = getScreenshotLanguageFolder();

    return (
      languageFolder ||
      'Sprache der Screenshots automatisch erkennen'
    );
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

          const isImage = IMAGE_EXTENSIONS.some(extension =>
            lowerName.endsWith(extension)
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
    setDetectedScreenshotLanguage(null);
    setBannerUri('');
    setBannerName('');
    setOutputPath('');
    setSavedPath('');

    try {
      const validEntries = await readFolderEntries(uri);

      setEntries(validEntries);

      setFolderStack(previous => [...previous, { uri, name }]);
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
      setDetectedScreenshotLanguage(null);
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
    setDetectedScreenshotLanguage(null);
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

    const sceneDuration = getCurrentSceneDuration();
    const existingIndex = selectedImages.findIndex(
      item => item.uri === entry.uri
    );

    if (existingIndex !== -1) {
      const nextImages = selectedImages.filter(
        item => item.uri !== entry.uri
      );

      const nextScenes = sceneTexts
        .filter((_, index) => index !== existingIndex)
        .map((scene, index) => ({
          ...scene,
          duration: sceneDuration,
          startTime: index * sceneDuration,
        }));

      setSelectedImages(nextImages);
      setSceneTexts(nextScenes);
      setDetectedScreenshotLanguage(null);
      setBannerUri('');
      setBannerName('');
      notifyProjectDataChange({
        nextScenes,
        nextLanguage: null,
        nextImages,
        nextBannerUri: '',
        nextBannerName: '',
      });
      return;
    }

    if (selectedImages.length >= 8) {
      Alert.alert(
        'Maximal 8 Bilder',
        'Für ein Video kannst du bis zu acht Screenshots auswählen.'
      );
      return;
    }

    const nextImages = [...selectedImages, entry];
    const nextScenes = [
      ...sceneTexts,
      createEmptySceneText(sceneTexts.length, sceneDuration),
    ];

    setSelectedImages(nextImages);
    setSceneTexts(nextScenes);
    setDetectedScreenshotLanguage(null);
    setBannerUri('');
    setBannerName('');

    notifyProjectDataChange({
      nextScenes,
      nextLanguage: null,
      nextImages,
      nextBannerUri: '',
      nextBannerName: '',
    });
  }

  function notifyProjectDataChange({
    nextScenes = sceneTexts,
    nextLanguage = detectedScreenshotLanguage,
    nextImages = selectedImages,
    nextDuration = getCurrentSceneDuration(),
    nextFormat = format,
    nextBannerRootUri = bannerRootUri,
    nextBannerUri = bannerUri,
    nextBannerName = bannerName,
  } = {}) {
    if (typeof onProjectDataChange !== 'function') {
      return;
    }

    const hasBanner = Boolean(nextBannerUri || nextBannerRootUri);

    onProjectDataChange({
      projectBrief,
      detectedLanguage: nextLanguage,
      scenes: nextScenes,
      screenshotUris: nextImages.map(item => item.uri),
      screenshotNames: nextImages.map(item => item.name),
      durationPerScene: nextDuration,
      videoFormat: nextFormat,
      bannerRootUri: nextBannerRootUri,
      bannerUri: nextBannerUri,
      bannerName: nextBannerName,
      totalDuration:
        nextImages.length * nextDuration +
        (hasBanner ? BANNER_DURATION_SECONDS : 0),
    });
  }

  function updateSceneText(index, field, value) {
    const nextScenes = sceneTexts.map((scene, sceneIndex) =>
      sceneIndex === index
        ? { ...scene, [field]: value }
        : scene
    );

    setSceneTexts(nextScenes);
    notifyProjectDataChange({ nextScenes });

    setOutputPath('');
    setSavedPath('');
  }

  function selectFormat(formatId) {
    setFormat(formatId);
    setOutputPath('');
    setSavedPath('');

    notifyProjectDataChange({ nextFormat: formatId });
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
    async function findMatchingBanner(
    targetRootUri = bannerRootUri,
    languageOverride = detectedScreenshotLanguage
  ) {
    if (!targetRootUri) {
      return null;
    }

    setBannerLoading(true);

    try {
      const folderLanguage = getScreenshotLanguageFolder();

      const languageCandidates = [
        languageOverride?.name,
        languageOverride?.nativeName,
        languageOverride?.code,
        folderLanguage,
      ].filter(Boolean);

      if (languageCandidates.length === 0) {
        return null;
      }

      // Ausschließlich Dateien direkt im Banner-Hauptordner lesen.
      const bannerEntries = await readFolderEntries(targetRootUri);

      const normalizedLanguages = new Set(
        languageCandidates.map(normalizeFolderName)
      );

      // Gängige Bilddateien (.jpg, .jpeg, .png, .webp) mit passendem Sprachnamen zulassen.
      const matchingBanner = bannerEntries.find(entry => {
        if (entry.isDirectory) {
          return false;
        }

        const lowerName = entry.name.toLowerCase();
        const isSupportedBanner = BANNER_EXTENSIONS.some(ext =>
          lowerName.endsWith(ext)
        );

        if (!isSupportedBanner) {
          return false;
        }

        const languageName = stripImageExtension(entry.name);

        return normalizedLanguages.has(
          normalizeFolderName(languageName)
        );
      });

      return matchingBanner || null;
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

      const rootUri = permission.directoryUri;
      setBannerRootUri(rootUri);
      setBannerRootName('Banner-Hauptordner ausgewählt');

      const immediateMatch = await findMatchingBanner(rootUri);

      if (immediateMatch) {
        setBannerUri(immediateMatch.uri);
        setBannerName(immediateMatch.name);
        notifyProjectDataChange({
          nextBannerRootUri: rootUri,
          nextBannerUri: immediateMatch.uri,
          nextBannerName: immediateMatch.name,
        });

        Alert.alert(
          'Banner gefunden',
          `Passende Endkarte direkt erkannt: ${immediateMatch.name}`
        );
      } else {
        setBannerUri('');
        setBannerName('');
        notifyProjectDataChange({
          nextBannerRootUri: rootUri,
          nextBannerUri: '',
          nextBannerName: '',
        });

        Alert.alert(
          'Banner-Ordner gespeichert',
          'Der Ordner ist gespeichert. Sobald eine Sprache erkannt oder ein Sprachordner geöffnet ist, wird automatisch nach der passenden Bilddatei (z. B. Deutsch.jpg oder English.png) gesucht.'
        );
      }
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
      const sceneDuration = getCurrentSceneDuration();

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
        selectedImages.length,
        sceneDuration
      );

      const detectedLanguage = {
        name: parsed.detectedLanguage,
        nativeName: parsed.detectedLanguageNative,
        code: parsed.detectedLanguageCode,
      };

      let finalScenes = parsed.scenes;
      let enrichmentWarning = '';

      const enrichmentLanguage =
        parsed.detectedLanguageNative ||
        parsed.detectedLanguage ||
        parsed.detectedLanguageCode ||
        getScreenshotLanguage();

      try {
        const enrichedScenes = await enrichVideoScenes({
          scenes: parsed.scenes.map(scene => ({
            title: scene.title,
            subtitle: scene.subtitle,
            description: scene.description,
            voiceText: scene.voiceText,
          })),
          language: enrichmentLanguage,
        });

        if (
          !Array.isArray(enrichedScenes) ||
          enrichedScenes.length !== parsed.scenes.length
        ) {
          throw new Error(
            'Die KI-Erweiterung hat nicht für jede Szene einen Text geliefert.'
          );
        }

        finalScenes = parsed.scenes.map((scene, index) => {
          const enrichedScene = enrichedScenes[index] || {};

          return {
            ...scene,
            duration: sceneDuration,
            startTime: index * sceneDuration,
            description:
              String(enrichedScene.description || scene.description || '')
                .trim()
                .slice(0, 1200),
            voiceText:
              String(enrichedScene.voiceText || scene.voiceText || '')
                .trim()
                .slice(0, 700),
          };
        });
      } catch (enrichmentError) {
        console.error(
          '[Szenen-Erweiterung]',
          enrichmentError
        );

        enrichmentWarning =
          'Die zusätzlichen Szenenbeschreibungen und Sprechtexte konnten nicht vollständig ergänzt werden. Die ursprünglichen KI-Texte bleiben erhalten.';
      }

      setSceneTexts(finalScenes);
      setDetectedScreenshotLanguage(detectedLanguage);

      let matchedBannerUri = '';
      let matchedBannerName = '';

      if (bannerRootUri) {
        const match = await findMatchingBanner(
          bannerRootUri,
          detectedLanguage
        );
        if (match) {
          matchedBannerUri = match.uri;
          matchedBannerName = match.name;
        }
      }

      setBannerUri(matchedBannerUri);
      setBannerName(matchedBannerName);

      notifyProjectDataChange({
        nextScenes: finalScenes,
        nextLanguage: detectedLanguage,
        nextBannerUri: matchedBannerUri,
        nextBannerName: matchedBannerName,
      });

      setOutputPath('');
      setSavedPath('');

      Alert.alert(
        enrichmentWarning
          ? 'KI-Analyse teilweise abgeschlossen'
          : 'KI-Analyse abgeschlossen',
        `Erkannte Screenshot-Sprache: ${parsed.detectedLanguage || 'Nicht angegeben'}. ${enrichmentWarning || 'Überschriften, Untertitel, Szenenbeschreibungen und Sprechtexte wurden erstellt.'}`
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
    function getVoiceoverLanguageTag() {
    const languageTag = String(
      detectedScreenshotLanguage?.code || ''
    ).trim();

    // Nur einen von Gemini erkannten BCP-47-Sprachcode verwenden.
    // Keine Rückschlüsse aus der Gerätesprache oder dem Ordnernamen ziehen.
    if (!/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(languageTag)) {
      return '';
    }

    return languageTag;
  }

  function validateVoiceoverSettings() {
    if (!detectedScreenshotLanguage?.code) {
      Alert.alert(
        'Sprachcode fehlt',
        'Bitte analysiere die Screenshots zuerst erneut mit Gemini. Für die Sprachausgabe wird der erkannte Sprachcode benötigt.'
      );
      return false;
    }

    const languageTag = getVoiceoverLanguageTag();

    if (!languageTag) {
      Alert.alert(
        'Ungültiger Sprachcode',
        'Gemini hat keinen gültigen Sprachcode geliefert. Bitte starte die Screenshot-Analyse erneut.'
      );
      return false;
    }

    const missingVoiceText = sceneTexts.findIndex(
      scene => !String(scene?.voiceText || '').trim()
    );

    if (missingVoiceText !== -1) {
      Alert.alert(
        'Sprechtext fehlt',
        `Für Szene ${missingVoiceText + 1} ist kein Sprechtext vorhanden. Bitte ergänze den Text oder führe die KI-Analyse erneut aus.`
      );
      return false;
    }

    return true;
  }

  async function createTextAnimatedVideo() {
    if (!validateVideoSettings()) return;
    if (!validateVoiceoverSettings()) return;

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
        await createVideoFromImagesWithTextAndVoiceover(
          selectedImages.map(item => item.uri),
          Number(duration),
          format,
          sceneTexts,
          getVoiceoverLanguageTag()
        );

      setOutputPath(videoPath);

      Alert.alert(
        'Video erstellt',
        'Dein Video mit animierten Szenentexten und synchronisierter Sprachaufnahme wurde erstellt.'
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
    if (!validateVoiceoverSettings()) return;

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
      const languageLabel =
        detectedScreenshotLanguage?.name ||
        detectedScreenshotLanguage?.nativeName ||
        detectedScreenshotLanguage?.code ||
        getScreenshotLanguageFolder() ||
        'erkannte Sprache';

      Alert.alert(
        'Keine passende Endkarte gefunden',
        `Im Banner-Hauptordner wurde keine Bilddatei mit dem Namen "${languageLabel}" (.jpg, .jpeg, .png, .webp) gefunden. Du kannst das Video ohne Endkarte erstellen.`,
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
        await createVideoFromImagesWithTextBannerAndVoiceover(
          selectedImages.map(item => item.uri),
          Number(duration),
          format,
          sceneTexts,
          matchingBanner,
          getVoiceoverLanguageTag()
        );

      setOutputPath(videoPath);

      Alert.alert(
        'Video erstellt',
        'Dein Video mit synchronisierter Sprachaufnahme und passender Banner-Endkarte wurde erstellt.'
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
    <SafeAreaView
      style={styles.safeArea}
      edges={embedded ? ['top'] : ['top', 'bottom']}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={onBack}
          >
            <Text style={styles.backButtonText}>Zurück</Text>
          </TouchableOpacity>

          <Text style={styles.heading}>
            Video-Renderer testen
          </Text>
          <Text style={styles.description}>
            Erstelle dynamische Marketingvideos aus deinen App-Screenshots.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            1. Screenshot-Sprache auswählen
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={chooseRootFolder}
            disabled={loading || creating}
          >
            <Text style={styles.primaryButtonText}>
              Screenshot-Hauptordner auswählen
            </Text>
          </TouchableOpacity>

          {folderStack.length > 0 && (
            <>
              <Text style={styles.folderInfo}>
                Ordner: {folderStack.map(item => item.name).join(' / ')}
              </Text>

              {folderStack.length > 1 && (
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={goBackFolder}
                >
                  <Text style={styles.secondaryButtonText}>
                    Eine Ordnerebene zurück
                  </Text>
                </TouchableOpacity>
              )}

              <Text style={styles.helperText}>
                Öffne den Sprachordner und wähle deine Screenshots durch Antippen
                in der gewünschten Reihenfolge aus.
              </Text>
            </>
          )}

          {entries.map((entry, index) => {
            const isSelected = selectedImages.some(
              image => image.uri === entry.uri
            );

            const selectedIndex = selectedImages.findIndex(
              image => image.uri === entry.uri
            );

            return (
              <TouchableOpacity
                key={`${entry.uri}-${index}`}
                style={[
                  styles.fileRow,
                  isSelected && styles.fileRowSelected,
                ]}
                onPress={() => {
                  if (entry.isDirectory) {
                    openFolder(entry);
                  } else {
                    toggleImage(entry);
                  }
                }}
              >
                <View style={styles.fileRowContent}>
                  <Text style={styles.fileIcon}>
                    {entry.isDirectory ? 'Ordner' : 'Bild'}
                  </Text>
                  <Text style={styles.fileName} numberOfLines={2}>
                    {entry.name}
                  </Text>
                </View>

                {isSelected && (
                  <Text style={styles.selectionNumber}>
                    {selectedIndex + 1}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}

          <Text style={styles.selectionInfo}>
            Ausgewählt: {selectedImages.length} / 8 Screenshots
          </Text>

          {selectedImages.length > 0 && (
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => {
                setSelectedImages([]);
                setSceneTexts([]);
                setDetectedScreenshotLanguage(null);
                setBannerUri('');
                setBannerName('');
                setOutputPath('');
                setSavedPath('');
                notifyProjectDataChange({
                  nextScenes: [],
                  nextLanguage: null,
                  nextImages: [],
                  nextBannerUri: '',
                  nextBannerName: '',
                });
              }}
            >
              <Text style={styles.secondaryButtonText}>
                Auswahl zurücksetzen
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            2. Passendes Sprachbanner
          </Text>

          <Text style={styles.helperText}>
            Der Renderer sucht direkt im ausgewählten Banner-Hauptordner
            nach einer Bilddatei (.jpg, .jpeg, .png, .webp), deren Dateiname
            der von Gemini erkannten Screenshot-Sprache entspricht. Beispiel:
            English.jpg. Falls keine Sprache erkannt wurde, wird der
            Screenshot-Ordnername als Rückfalloption verwendet. Das Banner
            wird als vier Sekunden lange Endkarte angehängt.
          </Text>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={chooseBannerRootFolder}
            disabled={bannerLoading || creating}
          >
            <Text style={styles.secondaryButtonText}>
              Banner-Hauptordner auswählen
            </Text>
          </TouchableOpacity>

          {bannerRootName ? (
            <Text style={styles.folderInfo}>
              Banner-Ordner: {bannerRootName}
            </Text>
          ) : null}

          {bannerLoading && (
            <ActivityIndicator
              style={styles.loader}
              color={C.accent}
            />
          )}

          {bannerName ? (
            <Text style={styles.successText}>
              Passendes Banner gefunden: {bannerName}
            </Text>
          ) : (
            <Text style={styles.helperText}>
              {bannerRootUri
                ? 'Banner-Ordner bereit. Die passende Sprachdatei wird nach der KI-Analyse oder beim Erstellen zugeordnet.'
                : 'Noch kein Banner-Ordner ausgewählt.'}
            </Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            3. Videoformat
          </Text>

          {VIDEO_FORMATS.map(item => (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.optionRow,
                format === item.id && styles.optionSelected,
              ]}
              onPress={() => selectFormat(item.id)}
            >
              <View style={styles.optionTextContainer}>
                <Text style={styles.optionTitle}>
                  {item.label}
                </Text>
                <Text style={styles.optionDescription}>
                  {item.description} · {item.resolution}
                </Text>
              </View>

              {format === item.id && (
                <Text style={styles.checkmark}>Ausgewählt</Text>
              )}
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            4. Szenendauer
          </Text>

          <Text style={styles.helperText}>
            Jede Screenshot-Szene dauert standardmäßig sieben Sekunden.
            Acht Screenshots ergeben 56 Sekunden. Mit der vier Sekunden
            langen Banner-Endkarte beträgt die Gesamtlänge genau 60 Sekunden.
          </Text>

          <TextInput
            style={styles.input}
            value={String(duration)}
            onChangeText={value => {
              const parsed = Number.parseInt(value, 10);
              if (Number.isFinite(parsed)) {
                setDuration(String(parsed));
                const updatedScenes = sceneTexts.map((scene, idx) => ({
                  ...scene,
                  duration: parsed,
                  startTime: idx * parsed,
                }));
                setSceneTexts(updatedScenes);
                notifyProjectDataChange({
                  nextScenes: updatedScenes,
                  nextDuration: parsed,
                });
              } else if (value === '') {
                setDuration('');
              }
            }}
            keyboardType="number-pad"
            placeholder="7"
            placeholderTextColor={C.textMuted}
          />

          <Text style={styles.durationInfo}>
            Hauptvideo: {baseDuration} Sekunden
          </Text>
          <Text style={styles.durationInfo}>
            Mit Banner-Endkarte: {totalDuration} Sekunden
          </Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            5. KI-Szenentexte erstellen
          </Text>

          <Text style={styles.helperText}>
            Gemini analysiert die ausgewählten Original-Screenshots,
            erkennt deren tatsächliche Oberflächensprache und erstellt
            passende Überschriften, Untertitel, Szenenbeschreibungen
            und Sprechtexte in dieser Sprache. Beim Rendern wird jeder
            Sprechtext passend zur jeweiligen Szene per Android-TTS vertont.
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={analyzeScreenshotsWithAI}
            disabled={
              analyzingAI ||
              creating ||
              selectedImages.length === 0
            }
          >
            {analyzingAI ? (
              <ActivityIndicator color={C.isDark ? C.background : C.text} />
            ) : (
              <Text style={styles.primaryButtonText}>
                Screenshots mit Gemini analysieren
              </Text>
            )}
          </TouchableOpacity>

          {detectedScreenshotLanguage?.name ? (
            <Text style={styles.successText}>
              Erkannte Sprache: {detectedScreenshotLanguage.name}
              {detectedScreenshotLanguage.code
                ? ` (${detectedScreenshotLanguage.code})`
                : ''}
            </Text>
          ) : null}

          {sceneTexts.map((scene, index) => (
            <View key={`scene-${index}`} style={styles.sceneCard}>
              <Text style={styles.sceneHeading}>
                Szene {index + 1}
              </Text>

              <Text style={styles.fieldLabel}>
                Überschrift
              </Text>
              <TextInput
                style={styles.input}
                value={scene.title}
                onChangeText={value =>
                  updateSceneText(index, 'title', value)
                }
                placeholder="Überschrift"
                placeholderTextColor={C.textMuted}
              />

              <Text style={styles.fieldLabel}>
                Untertitel
              </Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={scene.subtitle}
                onChangeText={value =>
                  updateSceneText(index, 'subtitle', value)
                }
                placeholder="Untertitel"
                placeholderTextColor={C.textMuted}
                multiline
              />

              <Text style={styles.fieldLabel}>
                Szenenbeschreibung
              </Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={scene.description || ''}
                onChangeText={value =>
                  updateSceneText(index, 'description', value)
                }
                placeholder="Was zeigt diese Szene? Welche Funktion oder welcher Vorteil wird vorgestellt?"
                placeholderTextColor={C.textMuted}
                multiline
              />

              <Text style={styles.fieldLabel}>
                Sprechtext für diese Szene
              </Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={scene.voiceText || ''}
                onChangeText={value =>
                  updateSceneText(index, 'voiceText', value)
                }
                placeholder="Gesprochener Text für diese Szene"
                placeholderTextColor={C.textMuted}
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
            {creating ? (
              <ActivityIndicator color={C.isDark ? C.background : C.text} />
            ) : (
              <Text style={styles.primaryButtonText}>
                Video mit KI-Text, Sprachaufnahme und Banner erstellen
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={createTextAnimatedVideo}
            disabled={creating || selectedImages.length === 0}
          >
            <Text style={styles.secondaryButtonText}>
              Video mit KI-Text und Sprachaufnahme ohne Banner erstellen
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
                color={C.accent}
              />
              <Text style={styles.helperText}>
                Das Video wird auf deinem Android-Gerät gerendert.
                Bitte warte, bis der Vorgang abgeschlossen ist.
              </Text>
            </View>
          )}

          {outputPath ? (
            <View style={styles.resultBox}>
              <Text style={styles.successText}>
                Video wurde erstellt.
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
                  <ActivityIndicator color={C.isDark ? C.background : C.text} />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Video in Android-Downloads speichern
                  </Text>
                )}
              </TouchableOpacity>

              {savedPath ? (
                <Text style={styles.successText}>
                  Gespeichert: {savedPath}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Die Screenshots werden in ihrer ausgewählten Reihenfolge verarbeitet.
            Die Originalbilder werden nicht verändert.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const createStyles = C => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: C.background,
  },
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 18,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: C.card,
    marginBottom: 14,
  },
  backButtonText: {
    color: C.accentText,
    fontSize: 14,
    fontWeight: '600',
  },
  heading: {
    color: C.text,
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 7,
  },
  description: {
    color: C.textMuted,
    fontSize: 14,
    lineHeight: 21,
  },
  card: {
    backgroundColor: C.card,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    marginBottom: 14,
  },
  sectionTitle: {
    color: C.text,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 12,
  },
  helperText: {
    color: C.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  folderInfo: {
    color: C.accentText,
    fontSize: 13,
    marginTop: 10,
    marginBottom: 6,
  },
  primaryButton: {
    minHeight: 48,
    backgroundColor: C.accent,
    borderRadius: 11,
    paddingVertical: 13,
    paddingHorizontal: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryButtonText: {
    color: C.isDark ? C.background : C.text,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  secondaryButton: {
    minHeight: 44,
    backgroundColor: C.accentSoft,
    borderColor: C.accent,
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 9,
  },
  secondaryButtonText: {
    color: C.accentText,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  fileRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    marginTop: 7,
  },
  fileRowSelected: {
    borderColor: C.accent,
    backgroundColor: C.accentSoft,
  },
  fileRowContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fileIcon: {
    color: C.accentText,
    fontSize: 11,
    fontWeight: '700',
    width: 38,
  },
  fileName: {
    flex: 1,
    color: C.text,
    fontSize: 13,
  },
  selectionNumber: {
    color: C.text,
    fontSize: 14,
    fontWeight: '800',
    marginLeft: 10,
  },
  selectionInfo: {
    color: C.accentText,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 12,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 11,
    padding: 12,
    marginTop: 8,
    backgroundColor: C.card,
  },
  optionSelected: {
    borderColor: C.accent,
    backgroundColor: C.accentSoft,
  },
  optionTextContainer: {
    flex: 1,
  },
  optionTitle: {
    color: C.text,
    fontSize: 14,
    fontWeight: '700',
  },
  optionDescription: {
    color: C.textMuted,
    fontSize: 12,
    marginTop: 4,
  },
  checkmark: {
    color: C.accentText,
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 8,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 10,
    backgroundColor: C.card,
    color: C.text,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 7,
  },
  multilineInput: {
    minHeight: 75,
    textAlignVertical: 'top',
  },
  durationInfo: {
    color: C.textMuted,
    fontSize: 13,
    marginTop: 8,
  },
  sceneCard: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  sceneHeading: {
    color: C.accentText,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  fieldLabel: {
    color: C.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
  },
  progressContainer: {
    alignItems: 'center',
    paddingVertical: 18,
  },
  loader: {
    marginVertical: 12,
  },
  resultBox: {
    borderTopWidth: 1,
    borderTopColor: C.cardBorder,
    marginTop: 16,
    paddingTop: 14,
  },
  successText: {
    color: C.accent,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
  },
  pathText: {
    color: C.textMuted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 7,
  },
  footer: {
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 20,
  },
  footerText: {
    color: C.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
});
