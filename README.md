# MarketingOS AI – Native Android Video & Content Studio

Native Android-first application built with **Expo / React Native** and a custom native **Android Media3** rendering module (`modules/video-renderer`). Designed to turn app screenshots into localized social media marketing videos with AI-generated scene scripts, synchronized voiceovers, adaptive text overlays, and language-matched end cards.

---

## Core Features

### Workspace & Project Management
- **Brand Profiles:** Create and manage brand profiles (preconfigured with *Linguaflow AI*) and link them to marketing projects.
- **Project Overview & Persistence:** Create, edit, and organize projects with local persistence via `AsyncStorage`.
- **Dark, Light & System Theme:** Adaptive UI across all screens.

### AI Analysis & Copywriting (`src/services/ai`)
- **Screenshot Language Detection & Scene Scripting:** Uses Google Gemini to analyze up to 8 original app screenshots in user-defined order, detect the UI language directly from the images, and generate localized titles, subtitles, scene descriptions, and voiceover scripts.
- **TikTok Post & Hashtag Generator:** Generates ready-to-publish descriptions and hashtags in the detected video language, with native Android share/copy support.
- **Secure Local Key Management:** Users connect their own Google Gemini (primary) or Groq (fallback) API keys stored encrypted on-device via `Expo SecureStore`—no private API keys are embedded in the codebase.

### Native Android Video Engine (`modules/video-renderer`)
- **Media3 Transformer Composition:** Renders multi-scene MP4 videos on-device without altering original screenshots.
- **Multiple Aspect Ratios:** Supports `9:16` Portrait (`1080 × 1920`), `16:9` Landscape (`1920 × 1080`), and `4:5` Feed (`1080 × 1350`).
- **Cinematic Motion & Adaptive Overlays:** Applies 8 smooth Ken Burns camera movements and contrast-adaptive `CanvasOverlay` text cards based on each screenshot's brightness.
- **Synchronized Android TTS Voiceover:** Synthesizes per-scene voiceovers via Android `TextToSpeech`, aligns audio to scene durations with RIFF/WAVE timing and PCM silence padding, and muxes audio and video natively.
- **Language-Matched End Cards & Export:** Automatically matches a 4-second end-card banner (`.jpg`, `.jpeg`, `.png`, `.webp`) to the detected screenshot language and exports the final MP4 directly to `Downloads/MarketingOS AI`.

---

## Project Structure

```text
├── App.js                        # Main navigation, dashboard, brands & projects
├── ai-model-policy.json          # Approved free-tier AI model policy
├── modules/
│   └── video-renderer/           # Custom Expo native Android module (Kotlin + Media3)
│       └── android/src/main/java/com/linguaflowai/marketingosai/videorenderer/
│           ├── VideoRendererModule.kt
│           ├── AnimatedSceneTextOverlay.kt
│           ├── SceneVoiceover.kt
│           └── VoiceoverTimeline.kt
└── src/
    ├── screens/                  # VideoStudio, VideoRendererTest, Overview & AISettings
    ├── services/
    │   ├── ai/                   # Gemini/Groq clients, scene enrichment & SecureStore
    │   └── video/                # TypeScript bridge & scene content normalization
    └── theme/                    # Dark/Light/System theme provider
```

---

## Getting Started

Node.js **22.13** or newer is required for Expo SDK 58.

```bash
npm install
npx expo run:android
```

> **Note:** Because this app includes a custom native Android Media3 module (`modules/video-renderer`), use an **Android Development Build** (`npx expo run:android` or an EAS build) rather than Expo Go.

---

## Security & Privacy
- Never embed private API keys in the repository.
- Personal API keys are stored exclusively on the user's device using `Expo SecureStore` and sent directly to the configured AI provider.
- 
