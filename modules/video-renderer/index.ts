import { requireNativeModule } from 'expo-modules-core';

export type VideoRendererModuleType = {
  getStatus(): string;

  createVideoFromImage(
    imageUri: string,
    durationSeconds: number
  ): Promise<string>;
};

const VideoRenderer =
  requireNativeModule<VideoRendererModuleType>('VideoRenderer');

export default VideoRenderer;
