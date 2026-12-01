import {
  generateText,
  type AiMessage,
} from './aiClients';

export type VideoSceneInput = {
  title: string;
  subtitle: string;
  description?: string;
  voiceText?: string;
};

export type VideoSceneEnrichmentRequest = {
  scenes: VideoSceneInput[];
  language: string;
  projectTitle?: string;
  productName?: string;
  targetAudience?: string;
  marketingGoal?: string;
  visualStyle?: string;
};

export type EnrichedVideoScene = VideoSceneInput & {
  description: string;
  voiceText: string;
};

function cleanString(
  value: unknown,
  maximumLength: number,
): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().slice(0, maximumLength);
}

function extractJson(
  response: string,
): Record<string, unknown> {
  const cleaned = response
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');

    if (first < 0 || last <= first) {
      throw new Error(
        'Die KI-Antwort enthält kein gültiges JSON.',
      );
    }

    try {
      return JSON.parse(
        cleaned.slice(first, last + 1),
      );
    } catch {
      throw new Error(
        'Die Szenenbeschreibungen konnten nicht gelesen werden.',
      );
    }
  }
}

function buildEnrichmentPrompt(
  request: VideoSceneEnrichmentRequest,
): string {
  const sceneList = request.scenes
    .map((scene, index) => {
      return [
        `Szene ${index + 1}`,
        `Titel: ${scene.title}`,
        `Untertitel: ${scene.subtitle}`,
      ].join('\n');
    })
    .join('\n\n');

  return `
Du bist ein professioneller Drehbuchautor für
hochwertige Social-Media-Marketingvideos.

Erstelle für jede vorhandene Szene eine ausführliche
Szenenbeschreibung und einen dazu synchron passenden
Voiceover-Sprechtext.

VERBINDLICHE SPRACHE:
${request.language}

Alle Beschreibungen und Sprechtexte müssen vollständig
in dieser Sprache verfasst sein.
Verwende nicht automatisch Deutsch oder Englisch.
Übersetze keine Markennamen und Produktnamen.

PROJEKTINFORMATIONEN:
Projekttitel: ${request.projectTitle || 'Nicht angegeben'}
Produkt: ${request.productName || 'Nicht angegeben'}
Zielgruppe: ${request.targetAudience || 'Nicht angegeben'}
Marketingziel: ${request.marketingGoal || 'Nicht angegeben'}
Visueller Stil: ${request.visualStyle || 'Cinematic Social Media 3D Product Advertising'}

VORHANDENE SZENEN:
${sceneList}

ANFORDERUNGEN AN DIE SZENENBESCHREIBUNG:
- Erkläre konkret, was auf dem Screenshot zu sehen ist.
- Beschreibe den Nutzen der dargestellten Funktion.
- Nutze ausschließlich Informationen, die aus den Szenentexten
  und dem Projektbrief hervorgehen.
- Erfinde keine Funktionen oder Produkteigenschaften.
- Die Beschreibung dient als Grundlage für die visuelle Regie.

ANFORDERUNGEN AN DEN SPRECHTEXT:
- Schreibe einen natürlich klingenden Werbe-Voiceover-Text.
- Der Text muss genau zur jeweiligen Szene passen.
- Jede Szene erhält einen eigenen Sprechtext.
- Keine allgemeinen Aussagen ohne Bezug zum Szeneninhalt.
- Der Text soll bei ungefähr vier Sekunden Szenendauer
  gut verständlich gesprochen werden können.
- Keine Emojis und keine Regieanweisungen im Sprechtext.

ANTWORT:
Gib ausschließlich gültiges JSON zurück.

{
  "scenes": [
    {
      "index": 1,
      "description": "Ausführliche Szenenbeschreibung",
      "voiceText": "Synchroner Voiceover-Sprechtext"
    }
  ]
}

Die Anzahl und Reihenfolge der Szenen müssen exakt
mit der Eingabe übereinstimmen.
`.trim();
}

export async function enrichVideoScenes(
  request: VideoSceneEnrichmentRequest,
): Promise<EnrichedVideoScene[]> {
  if (!request || !Array.isArray(request.scenes)) {
    throw new Error(
      'Es wurden keine gültigen Videoszenen übergeben.',
    );
  }

  if (request.scenes.length === 0) {
    throw new Error(
      'Es sind keine Szenen zur Ergänzung vorhanden.',
    );
  }

  if (request.scenes.length > 8) {
    throw new Error(
      'Es können maximal acht Szenen ergänzt werden.',
    );
  }

  const language = cleanString(
    request.language,
    100,
  );

  if (!language) {
    throw new Error(
      'Die erkannte Sprache der Screenshots fehlt.',
    );
  }

  const messages: AiMessage[] = [
    {
      role: 'user',
      content: buildEnrichmentPrompt({
        ...request,
        language,
      }),
    },
  ];

  const result = await generateText({
    messages,
    kind: 'script',
    temperature: 0.45,
    maxOutputTokens: 3000,
    systemPrompt:
      'Du erstellst professionelle, sprachlich korrekte und szenensynchrone Marketingtexte. Antworte ausschließlich mit gültigem JSON.',
  });

  if (!result?.text) {
    throw new Error(
      'Die KI hat keine Szenenergänzungen zurückgegeben.',
    );
  }

  const parsed = extractJson(result.text);

  if (!Array.isArray(parsed.scenes)) {
    throw new Error(
      'Die KI-Antwort enthält keine Szenenliste.',
    );
  }

  if (parsed.scenes.length !== request.scenes.length) {
    throw new Error(
      `Die KI hat ${parsed.scenes.length} statt ${request.scenes.length} Szenen ergänzt.`,
    );
  }

  return request.scenes.map((original, index) => {
    const generated = parsed.scenes[index] as
      Record<string, unknown>;

    return {
      ...original,
      description: cleanString(
        generated.description,
        1200,
      ),
      voiceText: cleanString(
        generated.voiceText,
        700,
      ),
    };
  });
}
