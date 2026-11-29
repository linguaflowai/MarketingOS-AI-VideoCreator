import { Platform } from 'react-native';
import VideoRenderer from '../../../modules/video-renderer';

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
