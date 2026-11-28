# MarketingOS AI – Expo / React Native
Native Android-first application. No PWA, HTML or CSS web-app architecture.

## First foundation
- Native dashboard and bottom navigation
- Local project creation and project list
- Brand profiles (Linguaflow AI initially)
- Local persistence via AsyncStorage

## Not implemented yet
AI text/image/video generation, voiceover, timeline editor, video rendering/export, social publishing, cloud sync.

## Start
Node.js 22.13 or newer is required for Expo SDK 58.
```bash
npm install
npx expo start
```
Use a compatible Expo Go version or an Android development build. APK/AAB builds will be configured with EAS later.

Never embed private API keys in the app. AI services should use a protected backend.
