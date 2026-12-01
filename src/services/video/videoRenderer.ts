import { Platform } from 'react-native';

import VideoRenderer, {
  VideoFormat,
  VideoSceneText,
} from '../../../modules/video-renderer';

export async function getVideoRendererStatus(): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error(
      'Der Video-Renderer ist derzeit nur für Android verfügbar.'
    );
  }

  return VideoRenderer.getStatus();
}

export async function createVideoFromImage(
  imageUri: string,
  durationSeconds: number
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error(
      'Die Videoerstellung ist derzeit nur für Android verfügbar.'
    );
  }

  if (!imageUri || !imageUri.trim()) {
    throw new Error('Bitte wähle zuerst ein Bild aus.');
  }

  if (
    !Number.isInteger(durationSeconds) ||
    durationSeconds < 1 ||
    durationSeconds > 60
  ) {
    throw new Error(
      'Die Videodauer muss zwischen 1 und 60 Sekunden liegen.'
    );
  }

  try {
    const outputPath =
      await VideoRenderer.createVideoFromImage(
        imageUri,
        durationSeconds
      );

    if (!outputPath) {
      throw new Error('Es wurde keine Videodatei erzeugt.');
    }

    return outputPath;
  } catch (error) {
    console.error('[VideoRenderer]', error);
    throw error;
  }
}

export async function createVideoFromImages(
  imageUris: string[],
  secondsPerImage: number,
  format: VideoFormat
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error(
      'Die Videoerstellung ist derzeit nur für Android verfügbar.'
    );
  }

  validateImages(imageUris);
  validateDuration(secondsPerImage);
  validateFormat(format);

  try {
    const outputPath =
      await VideoRenderer.createVideoFromImages(
        imageUris,
        secondsPerImage,
        format
      );

    if (!outputPath) {
      throw new Error('Es wurde keine Videodatei erzeugt.');
    }

    return outputPath;
  } catch (error) {
    console.error('[VideoRenderer]', error);
    throw error;
  }
}

/**
 * Erstellt ein Mehrbild-Video mit animierten Textkarten.
 *
 * Jeder Screenshot erhält eine eigene Überschrift
 * und einen eigenen Untertitel.
 *
 * Die Textlisten müssen dieselbe Länge wie die Bildliste haben.
 */
export async function createVideoFromImagesWithText(
  imageUris: string[],
  secondsPerImage: number,
  format: VideoFormat,
  sceneTexts: VideoSceneText[]
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error(
      'Die Videoerstellung ist derzeit nur für Android verfügbar.'
    );
  }

  validateImages(imageUris);
  validateDuration(secondsPerImage);
  validateFormat(format);
  validateSceneTexts(sceneTexts, imageUris.length);

  const titles = sceneTexts.map(scene =>
    typeof scene?.title === 'string'
      ? scene.title.trim()
      : ''
  );

  const subtitles = sceneTexts.map(scene =>
    typeof scene?.subtitle === 'string'
      ? scene.subtitle.trim()
      : ''
  );

  try {
    const outputPath =
      await VideoRenderer.createVideoFromImagesWithText(
        imageUris,
        secondsPerImage,
        format,
        titles,
        subtitles
      );

    if (!outputPath) {
      throw new Error(
        'Es wurde keine Videodatei mit Text erstellt.'
      );
    }

    return outputPath;
  } catch (error) {
    console.error(
      '[VideoRenderer Text]',
      error
    );

    throw error;
  }
}

/**
 * Erstellt ein Mehrbild-Video mit animierten Textkarten
 * und einer vier Sekunden langen Banner-Endkarte.
 */
export async function createVideoFromImagesWithTextAndBanner(
  imageUris: string[],
  secondsPerImage: number,
  format: VideoFormat,
  sceneTexts: VideoSceneText[],
  bannerUri: string
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error(
      'Die Videoerstellung ist derzeit nur für Android verfügbar.'
    );
  }

  validateImages(imageUris);
  validateDuration(secondsPerImage);
  validateFormat(format);
  validateSceneTexts(sceneTexts, imageUris.length);

  if (
    typeof bannerUri !== 'string' ||
    !bannerUri.trim()
  ) {
    throw new Error(
      'Es wurde kein gültiges Banner ausgewählt.'
    );
  }

  const titles = sceneTexts.map(scene =>
    typeof scene?.title === 'string'
      ? scene.title.trim()
      : ''
  );

  const subtitles = sceneTexts.map(scene =>
    typeof scene?.subtitle === 'string'
      ? scene.subtitle.trim()
      : ''
  );

  try {
    const outputPath =
      await VideoRenderer.createVideoFromImagesWithTextAndBanner(
        imageUris,
        secondsPerImage,
        format,
        titles,
        subtitles,
        bannerUri
      );

    if (!outputPath) {
      throw new Error(
        'Es wurde keine Videodatei mit Banner erstellt.'
      );
    }

    return outputPath;
  } catch (error) {
    console.error(
      '[VideoRenderer Banner]',
      error
    );

    throw error;
  }
}

/**
 * Erstellt ein Mehrbild-Video mit animierten Szenentexten
 * und einer synchronisierten Android-TTS-Sprachaufnahme.
 *
 * Für jede Szene wird der zugehörige voiceText verwendet.
 * Die Reihenfolge der Sprechtexte entspricht der Bildreihenfolge.
 */
export async function createVideoFromImagesWithTextAndVoiceover(
  imageUris: string[],
  secondsPerImage: number,
  format: VideoFormat,
  sceneTexts: VideoSceneText[],
  languageTag: string
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error(
      'Die Sprachaufnahme beim Rendern ist derzeit nur für Android verfügbar.'
    );
  }

  validateImages(imageUris);
  validateDuration(secondsPerImage);
  validateFormat(format);
  validateSceneTexts(sceneTexts, imageUris.length);

  validateLanguageTag(languageTag);
  validateVoiceTexts(sceneTexts);

  const titles = sceneTexts.map(scene =>
    typeof scene?.title === 'string'
      ? scene.title.trim()
      : ''
  );

  const subtitles = sceneTexts.map(scene =>
    typeof scene?.subtitle === 'string'
      ? scene.subtitle.trim()
      : ''
  );

  const voiceTexts = sceneTexts.map(scene =>
    String(scene?.voiceText || '').trim()
  );

  try {
    const outputPath =
      await VideoRenderer.createVideoFromImagesWithTextAndVoiceover(
        imageUris,
        secondsPerImage,
        format,
        titles,
        subtitles,
        voiceTexts,
        languageTag.trim()
      );

    if (!outputPath) {
      throw new Error(
        'Es wurde keine Videodatei mit Sprachaufnahme erstellt.'
      );
    }

    return outputPath;
  } catch (error) {
    console.error(
      '[VideoRenderer Voiceover]',
      error
    );

    throw error;
  }
}

/**
 * Erstellt ein Mehrbild-Video mit animierten Szenentexten,
 * synchronisierter Android-TTS-Sprachaufnahme und Banner-Endkarte.
 *
 * Das Banner wird als Endkarte angehängt.
 * Die Sprachaufnahme wird den Screenshot-Szenen zugeordnet.
 */
export async function createVideoFromImagesWithTextBannerAndVoiceover(
  imageUris: string[],
  secondsPerImage: number,
  format: VideoFormat,
  sceneTexts: VideoSceneText[],
  bannerUri: string,
  languageTag: string
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error(
      'Die Sprachaufnahme beim Rendern ist derzeit nur für Android verfügbar.'
    );
  }

  validateImages(imageUris);
  validateDuration(secondsPerImage);
  validateFormat(format);
  validateSceneTexts(sceneTexts, imageUris.length);

  if (
    typeof bannerUri !== 'string' ||
    !bannerUri.trim()
  ) {
    throw new Error(
      'Es wurde kein gültiges Banner für die Endkarte ausgewählt.'
    );
  }

  validateLanguageTag(languageTag);
  validateVoiceTexts(sceneTexts);

  const titles = sceneTexts.map(scene =>
    typeof scene?.title === 'string'
      ? scene.title.trim()
      : ''
  );

  const subtitles = sceneTexts.map(scene =>
    typeof scene?.subtitle === 'string'
      ? scene.subtitle.trim()
      : ''
  );

  const voiceTexts = sceneTexts.map(scene =>
    String(scene?.voiceText || '').trim()
  );

  try {
    const outputPath =
      await VideoRenderer.createVideoFromImagesWithTextBannerAndVoiceover(
        imageUris,
        secondsPerImage,
        format,
        titles,
        subtitles,
        bannerUri,
        voiceTexts,
        languageTag.trim()
      );

    if (!outputPath) {
      throw new Error(
        'Es wurde keine Videodatei mit Sprachaufnahme und Banner erstellt.'
      );
    }

    return outputPath;
  } catch (error) {
    console.error(
      '[VideoRenderer Banner Voiceover]',
      error
    );

    throw error;
  }
}

export async function saveVideoToDownloads(
  videoPath: string
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error(
      'Der Downloads-Export ist derzeit nur für Android verfügbar.'
    );
  }

  if (!videoPath || !videoPath.trim()) {
    throw new Error(
      'Es wurde keine Videodatei zum Speichern angegeben.'
    );
  }

  try {
    const savedUri =
      await VideoRenderer.saveVideoToDownloads(
        videoPath
      );

    if (!savedUri) {
      throw new Error(
        'Android hat keinen Speicherort zurückgegeben.'
      );
    }

    return savedUri;
  } catch (error) {
    console.error(
      '[VideoRenderer Downloads]',
      error
    );

    throw error;
  }
}

function validateImages(imageUris: string[]): void {
  if (!Array.isArray(imageUris) || imageUris.length === 0) {
    throw new Error(
      'Bitte wähle mindestens einen Screenshot aus.'
    );
  }

  if (imageUris.length > 8) {
    throw new Error(
      'Es können maximal acht Screenshots verarbeitet werden.'
    );
  }

  if (
    imageUris.some(
      uri => typeof uri !== 'string' || !uri.trim()
    )
  ) {
    throw new Error(
      'Mindestens eine Bildadresse ist ungültig.'
    );
  }
}

function validateDuration(secondsPerImage: number): void {
  if (
    !Number.isInteger(secondsPerImage) ||
    secondsPerImage < 2 ||
    secondsPerImage > 15
  ) {
    throw new Error(
      'Die Dauer pro Screenshot muss zwischen 2 und 15 Sekunden liegen.'
    );
  }
}

function validateFormat(format: VideoFormat): void {
  const allowedFormats: VideoFormat[] = [
    'portrait',
    'landscape',
    'feed',
  ];

  if (!allowedFormats.includes(format)) {
    throw new Error(
      'Das ausgewählte Videoformat ist ungültig.'
    );
  }
}

function validateSceneTexts(
  sceneTexts: VideoSceneText[],
  expectedCount: number
): void {
  if (!Array.isArray(sceneTexts)) {
    throw new Error(
      'Die Szenentexte sind ungültig.'
    );
  }

  if (sceneTexts.length !== expectedCount) {
    throw new Error(
      'Für jeden Screenshot muss genau ein Szenentext vorhanden sein.'
    );
  }
}

function validateVoiceTexts(
  sceneTexts: VideoSceneText[]
): void {
  const missingIndex = sceneTexts.findIndex(
    scene =>
      typeof scene?.voiceText !== 'string' ||
      !scene.voiceText.trim()
  );

  if (missingIndex !== -1) {
    throw new Error(
      `Für Szene ${missingIndex + 1} fehlt der Sprechtext.`
    );
  }
}

function validateLanguageTag(languageTag: string): void {
  if (
    typeof languageTag !== 'string' ||
    !/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(
      languageTag.trim()
    )
  ) {
    throw new Error(
      'Der erkannte Sprachcode ist ungültig. Bitte analysiere die Screenshots erneut mit Gemini.'
    );
  }
}
