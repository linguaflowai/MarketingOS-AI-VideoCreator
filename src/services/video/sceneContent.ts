export type DetectedVideoLanguage = {
  name: string;
  nativeName: string;
  code: string;
};

export type VideoSceneContent = {
  index: number;
  screenshotUri: string;
  title: string;
  subtitle: string;
  description: string;
  voiceText: string;
  duration: number;
  startTime: number;
  audioAsset: string | null;
};

export type VideoProjectContent = {
  projectTitle: string;
  productName: string;
  targetAudience: string;
  marketingGoal: string;
  visualStyle: string;
  detectedLanguage: DetectedVideoLanguage | null;
  scenes: VideoSceneContent[];
  videoFormat: string;
  durationPerScene: number;
};

export type TikTokPostContent = {
  language: string;
  description: string;
  hashtags: string[];
  completeText: string;
};

const DEFAULT_SCENE_DURATION = 7;
const MAX_TITLE_LENGTH = 100;
const MAX_SUBTITLE_LENGTH = 180;
const MAX_DESCRIPTION_LENGTH = 1200;
const MAX_VOICE_TEXT_LENGTH = 700;

function cleanText(
  value: unknown,
  maximumLength: number,
): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maximumLength);
}

function normalizeLanguage(
  value: unknown,
): DetectedVideoLanguage | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const source = value as Record<string, unknown>;

  const name = cleanText(source.name, 80);
  const nativeName = cleanText(
    source.nativeName,
    80,
  );
  const code = cleanText(
    source.code,
    12,
  ).toLowerCase();

  if (!name && !nativeName && !code) {
    return null;
  }

  return {
    name: name || nativeName || code,
    nativeName: nativeName || name || code,
    code,
  };
}

export function createEmptySceneContent(
  index: number,
  screenshotUri = '',
  duration = DEFAULT_SCENE_DURATION,
): VideoSceneContent {
  const safeIndex = Math.max(
    0,
    Math.floor(Number(index) || 0),
  );

  const safeDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : DEFAULT_SCENE_DURATION;

  return {
    index: safeIndex + 1,
    screenshotUri,
    title: '',
    subtitle: '',
    description: '',
    voiceText: '',
    duration: safeDuration,
    startTime: safeIndex * safeDuration,
    audioAsset: null,
  };
}

export function normalizeSceneContent(
  value: unknown,
  index: number,
  screenshotUri = '',
  defaultDuration = DEFAULT_SCENE_DURATION,
): VideoSceneContent {
  const source =
    value && typeof value === 'object'
      ? value as Record<string, unknown>
      : {};

  const durationValue = Number(source.duration);

  const duration =
    Number.isFinite(durationValue) &&
    durationValue > 0
      ? durationValue
      : defaultDuration;

  const startValue = Number(source.startTime);

  return {
    index: index + 1,
    screenshotUri:
      cleanText(source.screenshotUri, 2048) ||
      screenshotUri,
    title: cleanText(
      source.title,
      MAX_TITLE_LENGTH,
    ),
    subtitle: cleanText(
      source.subtitle,
      MAX_SUBTITLE_LENGTH,
    ),
    description: cleanText(
      source.description,
      MAX_DESCRIPTION_LENGTH,
    ),
    voiceText: cleanText(
      source.voiceText,
      MAX_VOICE_TEXT_LENGTH,
    ),
    duration,
    startTime:
      Number.isFinite(startValue) && startValue >= 0
        ? startValue
        : index * duration,
    audioAsset:
      typeof source.audioAsset === 'string'
        ? source.audioAsset
        : null,
  };
}

export function normalizeSceneList(
  scenes: unknown,
  screenshotUris: string[],
  durationPerScene = DEFAULT_SCENE_DURATION,
): VideoSceneContent[] {
  if (!Array.isArray(scenes)) {
    return screenshotUris.map((uri, index) =>
      createEmptySceneContent(
        index,
        uri,
        durationPerScene,
      ),
    );
  }

  return screenshotUris.map((uri, index) =>
    normalizeSceneContent(
      scenes[index],
      index,
      uri,
      durationPerScene,
    ),
  );
}

export function normalizeVideoProject(
  value: unknown,
): VideoProjectContent {
  const source =
    value && typeof value === 'object'
      ? value as Record<string, unknown>
      : {};

  const screenshotUris = Array.isArray(
    source.screenshotUris,
  )
    ? source.screenshotUris.filter(
        (item): item is string =>
          typeof item === 'string',
      )
    : [];

  const durationValue = Number(
    source.durationPerScene,
  );

  const durationPerScene =
    Number.isFinite(durationValue) &&
    durationValue > 0
      ? durationValue
      : DEFAULT_SCENE_DURATION;

  return {
    projectTitle: cleanText(
      source.projectTitle,
      160,
    ),
    productName: cleanText(
      source.productName,
      160,
    ),
    targetAudience: cleanText(
      source.targetAudience,
      300,
    ),
    marketingGoal: cleanText(
      source.marketingGoal,
      300,
    ),
    visualStyle: cleanText(
      source.visualStyle,
      160,
    ),
    detectedLanguage: normalizeLanguage(
      source.detectedLanguage,
    ),
    scenes: normalizeSceneList(
      source.scenes,
      screenshotUris,
      durationPerScene,
    ),
    videoFormat:
      cleanText(source.videoFormat, 30) ||
      'portrait',
    durationPerScene,
  };
}

export function getVideoContentLanguage(
  detectedLanguage: DetectedVideoLanguage | null,
): string {
  if (!detectedLanguage) {
    return '';
  }

  return (
    detectedLanguage.nativeName ||
    detectedLanguage.name ||
    detectedLanguage.code
  ).trim();
}

export function buildTikTokDescriptionPrompt(
  project: VideoProjectContent,
): string {
  const language = getVideoContentLanguage(
    project.detectedLanguage,
  );

  const sceneInformation = project.scenes
    .map((scene, index) => {
      return [
        `Szene ${index + 1}:`,
        `Titel: ${scene.title}`,
        `Untertitel: ${scene.subtitle}`,
        `Inhalt: ${scene.description}`,
        `Sprechtext: ${scene.voiceText}`,
      ].join('\n');
    })
    .join('\n\n');

  return `
Du bist ein professioneller Social-Media-Marketingtexter.

Erstelle einen fertigen TikTok-Beitrag für das folgende Video.

VERBINDLICHE SPRACHREGEL:
Die Sprache des Beitrags muss der erkannten Sprache der
Original-Screenshots entsprechen.

Erkannte Sprache:
${language || 'Aus den Szeneninhalten ermitteln'}

Verwende niemals automatisch die Sprache des Smartphones.
Wenn die erkannte Sprache nicht eindeutig ist, orientiere
dich an der überwiegenden Sprache der Szenentexte.

PROJEKT:
Titel: ${project.projectTitle}
Produkt: ${project.productName}
Zielgruppe: ${project.targetAudience}
Marketingziel: ${project.marketingGoal}
Videostil: ${project.visualStyle}

SZENEN:
${sceneInformation}

AUFGABE:
1. Schreibe eine ansprechende TikTok-Beschreibung.
2. Beschreibe nur Funktionen und Vorteile, die aus den
   Szenen tatsächlich hervorgehen.
3. Verwende einen natürlichen, werblichen Schreibstil.
4. Erstelle passende Hashtags in der erkannten Sprache.
5. Behalte Markennamen und Produktnamen unverändert bei.
6. Etablierte internationale Hashtags dürfen unverändert bleiben.
7. Vermeide doppelte und irrelevante Hashtags.
8. Verwende keine Emojis.
9. Gib keine Erklärungen außerhalb des JSON aus.

ANTWORTFORMAT:
{
  "description": "Vollständige TikTok-Beschreibung",
  "hashtags": [
    "#Beispiel",
    "#BeispielZwei"
  ]
}

Gib ausschließlich gültiges JSON zurück.
`.trim();
}

export function parseTikTokPostContent(
  response: unknown,
  language: string,
): TikTokPostContent {
  const raw =
    typeof response === 'string'
      ? response.trim()
      : '';

  if (!raw) {
    throw new Error(
      'Die KI hat keinen TikTok-Beitrag zurückgegeben.',
    );
  }

  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: Record<string, unknown>;

  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');

    if (first < 0 || last <= first) {
      throw new Error(
        'Die TikTok-Beschreibung enthält kein gültiges JSON.',
      );
    }

    try {
      parsed = JSON.parse(
        cleaned.slice(first, last + 1),
      );
    } catch {
      throw new Error(
        'Die TikTok-Beschreibung konnte nicht gelesen werden.',
      );
    }
  }

  const description = cleanText(
    parsed.description,
    4000,
  );

  if (!description) {
    throw new Error(
      'Die KI hat keine Beschreibung erstellt.',
    );
  }

  const hashtags = Array.isArray(parsed.hashtags)
    ? parsed.hashtags
        .filter(
          (item): item is string =>
            typeof item === 'string',
        )
        .map(item => item.trim())
        .filter(Boolean)
        .map(item =>
          item.startsWith('#')
            ? item
            : `#${item}`,
        )
        .filter(
          (item, index, list) =>
            list.indexOf(item) === index,
        )
        .slice(0, 20)
    : [];

  return {
    language: language.trim(),
    description,
    hashtags,
    completeText: [
      description,
      hashtags.join(' '),
    ]
      .filter(Boolean)
      .join('\n\n'),
  };
}

export function getSceneVoiceTimeline(
  scenes: VideoSceneContent[],
): VideoSceneContent[] {
  let currentTime = 0;

  return scenes.map(scene => {
    const duration =
      Number.isFinite(scene.duration) &&
      scene.duration > 0
        ? scene.duration
        : DEFAULT_SCENE_DURATION;

    const synchronizedScene = {
      ...scene,
      startTime: currentTime,
      duration,
    };

    currentTime += duration;

    return synchronizedScene;
  });
}
