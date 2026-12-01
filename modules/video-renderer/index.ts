import { requireNativeModule } from 'expo-modules-core';

export type VideoFormat =
  | 'portrait'
  | 'landscape'
  | 'feed';

export type VideoSceneText = {
  title: string;
  subtitle: string;
  voiceText?: string;
};

export type VideoRendererModuleType = {
  getStatus(): string;

  createVideoFromImage(
    imageUri: string,
    durationSeconds: number
  ): Promise<string>;

  createVideoFromImages(
    imageUris: string[],
    secondsPerImage: number,
    format: VideoFormat
  ): Promise<string>;

  createVideoFromImagesWithText(
    imageUris: string[],
    secondsPerImage: number,
    format: VideoFormat,
    titles: string[],
    subtitles: string[]
  ): Promise<string>;

  createVideoFromImagesWithTextAndBanner(
    imageUris: string[],
    secondsPerImage: number,
    format: VideoFormat,
    titles: string[],
    subtitles: string[],
    bannerUri: string
  ): Promise<string>;

  createVideoFromImagesWithTextBannerAndVoiceover(
    imageUris: string[],
    secondsPerImage: number,
    format: VideoFormat,
    titles: string[],
    subtitles: string[],
    bannerUri: string,
    voiceTexts: string[],
    languageTag: string
  ): Promise<string>;

  createVideoFromImagesWithTextAndVoiceover(
    imageUris: string[],
    secondsPerImage: number,
    format: VideoFormat,
    titles: string[],
    subtitles: string[],
    voiceTexts: string[],
    languageTag: string
  ): Promise<string>;

  saveVideoToDownloads(
    videoPath: string
  ): Promise<string>;
};

const VideoRenderer =
  requireNativeModule<VideoRendererModuleType>(
    'VideoRenderer'
  );

export default VideoRenderer;
