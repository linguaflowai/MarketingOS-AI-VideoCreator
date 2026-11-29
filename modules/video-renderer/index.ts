
import { requireNativeModule } from 'expo';

type VideoRendererModuleType = {
  getStatus(): string;
};

const VideoRenderer =
  requireNativeModule<VideoRendererModuleType>('VideoRenderer');

export default VideoRenderer;
