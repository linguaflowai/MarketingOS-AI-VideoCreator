import { requireNativeModule } from 'expo-modules-core';

type VideoRendererModuleType = {
  getStatus(): string;
};

const VideoRenderer =
  requireNativeModule<VideoRendererModuleType>('VideoRenderer');

export default VideoRenderer;
