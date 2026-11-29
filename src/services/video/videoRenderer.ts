import { Platform } from 'react-native';
import VideoRenderer, {
  VideoFormat,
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
    const outputPath = await VideoRenderer.createVideoFromImage(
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

  if (!Array.isArray(imageUris) || imageUris.length === 0) {
    throw new Error('Bitte wähle mindestens einen Screenshot aus.');
  }

  if (imageUris.length > 8) {
    throw new Error(
      'Es können maximal acht Screenshots verarbeitet werden.'
    );
  }

  if (imageUris.some(uri => !uri || !uri.trim())) {
    throw new Error('Mindestens eine Bildadresse ist ungültig.');
  }

  if (
    !Number.isInteger(secondsPerImage) ||
    secondsPerImage < 2 ||
    secondsPerImage > 15
  ) {
    throw new Error(
      'Die Dauer pro Screenshot muss zwischen 2 und 15 Sekunden liegen.'
    );
  }

  const allowedFormats: VideoFormat[] = [
    'portrait',
    'landscape',
    'feed',
  ];

  if (!allowedFormats.includes(format)) {
    throw new Error('Das ausgewählte Videoformat ist ungültig.');
  }

  try {
    const outputPath = await VideoRenderer.createVideoFromImages(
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

export async function saveVideoToDownloads(
  videoPath: string
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error(
      'Der Downloads-Export ist derzeit nur für Android verfügbar.'
    );
  }

  if (!videoPath || !videoPath.trim()) {
    throw new Error('Es wurde keine Videodatei zum Speichern angegeben.');
  }

  try {
    const savedUri = await VideoRenderer.saveVideoToDownloads(
      videoPath
    );

    if (!savedUri) {
      throw new Error('Android hat keinen Speicherort zurückgegeben.');
    }

    return savedUri;
  } catch (error) {
    console.error('[VideoRenderer Downloads]', error);
    throw error;
  }
}
