import { requireNativeModule } from 'expo-modules-core';

export type VideoFormat =
  | 'portrait'
  | 'landscape'
  | 'feed';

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

  saveVideoToDownloads(
    videoPath: string
  ): Promise<string>;
};

const VideoRenderer =
  requireNativeModule<VideoRendererModuleType>('VideoRenderer');

export default VideoRenderer;
