import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

import {
  PROVIDERS,
  PROVIDER_INFO,
  getProviderKey,
  type ProviderId,
} from './keyStore';

export type AiKind =
  | 'text'
  | 'script'
  | 'marketing'
  | 'ideas'
  | 'analysis';

export type AiMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type AiRequest = {
  messages: AiMessage[];
  kind?: AiKind;
  temperature?: number;
  maxOutputTokens?: number;
  systemPrompt?: string;
};

export type AiImageAnalysisRequest = {
  imageUris: string[];
  language: string;
  maxOutputTokens?: number;
};

export type AttemptReport = {
  provider: ProviderId;
  model: string;
  status: number;
  message?: string;
};

export type AiResult = {
  text: string;
  provider: ProviderId;
  model: string;
  attempts: AttemptReport[];
};

export type AiErrorKind =
  | 'key'
  | 'limit'
  | 'region'
  | 'network'
  | 'model'
  | 'server'
  | 'unknown';

export class AiError extends Error {
  kind: AiErrorKind;
  provider?: ProviderId;
  attempts: AttemptReport[];

  constructor(
    message: string,
    kind: AiErrorKind = 'unknown',
    provider?: ProviderId,
    attempts: AttemptReport[] = [],
  ) {
    super(message);
    this.name = 'AiError';
    this.kind = kind;
    this.provider = provider;
    this.attempts = attempts;
  }
}

/* =========================================================
   MODEL CONFIGURATION
========================================================= */

const GEMINI_PREFERRED_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

const POLICY_STORAGE_KEY = 'marketingos:ai:model-policy';
const MODEL_OVERRIDE_PREFIX = 'marketingos:ai:model:';
const HEALED_MODEL_PREFIX = 'marketingos:ai:healed:';

const POLICY_URL =
  'https://raw.githubusercontent.com/linguaflowai/MarketingOS-AI-VideoCreator/main/ai-model-policy.json';

const REQUEST_TIMEOUT = 60000;
const POLICY_TIMEOUT = 8000;
const POLICY_CACHE_DURATION = 30 * 60 * 1000;
const REQUEST_GAP = 1200;

const LIMIT_COOLDOWN = 10 * 60 * 1000;
const KEY_COOLDOWN = 24 * 60 * 60 * 1000;
const MODEL_COOLDOWN = 2 * 60 * 1000;

/*
 * Obergrenze für die gesamte Base64-Bildmenge.
 * Damit wird verhindert, dass sehr große Screenshot-
 * Sammlungen unnötig viel Arbeitsspeicher belegen.
 */
const MAX_IMAGE_BASE64_SIZE = 18 * 1024 * 1024;

type ApprovedModel = {
  id: string;
  freeTier: boolean;
  minimumRpm: number;
  textGeneration: boolean;
  imageAnalysis?: boolean;
  enabled: boolean;
};

type ModelPolicy = {
  version: number;
  updatedAt?: string;
  gemini: ApprovedModel[];
  groq?: ApprovedModel[];
};

type GeminiModelInfo = {
  name?: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
};

type GroqModelInfo = {
  id?: string;
};

type GeminiImagePart = {
  inline_data: {
    mime_type: string;
    data: string;
  };
};

let cachedPolicy: ModelPolicy | null = null;
let policyLoadedAt = 0;
let lastRequestAt = 0;

const providerCooldowns = new Map<
  ProviderId,
  number
>();

const modelCooldowns = new Map<
  string,
  number
>();

/*
 * Lokale Sicherheitsliste.
 *
 * imageAnalysis ist eine separate Freigabe:
 * Ein Modell wird nicht allein deshalb für Bilder
 * verwendet, weil es Text generieren kann.
 *
 * Die Freigaben müssen zusätzlich in der Online-
 * Richtlinie ai-model-policy.json enthalten sein.
 *
 * minimumRpm ist ein interner Mindestwert der
 * Richtlinie und keine Garantie für das persönliche
 * API-Kontingent eines Nutzers.
 */

const BUILT_IN_POLICY: ModelPolicy = {
  version: 3,
  updatedAt: '2026-11-30',
  gemini: [
    {
      id: 'gemini-3.5-flash-lite',
      freeTier: true,
      minimumRpm: 10,
      textGeneration: true,
      imageAnalysis: true,
      enabled: true,
    },
    {
      id: 'gemini-3.1-flash-lite',
      freeTier: true,
      minimumRpm: 10,
      textGeneration: true,
      imageAnalysis: true,
      enabled: true,
    },
  ],
  groq: [],
};

/* =========================================================
   POLICY
========================================================= */

function isApprovedModel(
  model: ApprovedModel,
): boolean {
  return (
    typeof model.id === 'string' &&
    model.id.length > 0 &&
    model.freeTier === true &&
    model.enabled === true &&
    model.textGeneration === true &&
    Number.isFinite(model.minimumRpm) &&
    model.minimumRpm >= 10
  );
}

function isApprovedImageModel(
  model: ApprovedModel,
): boolean {
  return (
    isApprovedModel(model) &&
    model.imageAnalysis === true
  );
}

function validatePolicy(
  value: unknown,
): ModelPolicy | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const data = value as Partial<ModelPolicy>;

  if (
    !Array.isArray(data.gemini) ||
    !Number.isFinite(data.version)
  ) {
    return null;
  }

  return {
    version: Number(data.version),
    updatedAt: data.updatedAt,
    gemini: data.gemini.filter(isApprovedModel),
    groq: Array.isArray(data.groq)
      ? data.groq.filter(isApprovedModel)
      : [],
  };
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeout = REQUEST_TIMEOUT,
): Promise<Response> {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeout,
  );

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function loadModelPolicy(
  forceRefresh = false,
): Promise<ModelPolicy> {
  const now = Date.now();

  if (
    !forceRefresh &&
    cachedPolicy &&
    now - policyLoadedAt < POLICY_CACHE_DURATION
  ) {
    return cachedPolicy;
  }

  try {
    const response = await fetchWithTimeout(
      `${POLICY_URL}?v=${now}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
        },
      },
      POLICY_TIMEOUT,
    );

    if (!response.ok) {
      throw new Error(
        `Modellrichtlinie HTTP ${response.status}`,
      );
    }

    const json = await response.json();
    const policy = validatePolicy(json);

    if (!policy) {
      throw new Error(
        'Die Modellrichtlinie hat ein ungültiges Format.',
      );
    }

    cachedPolicy = policy;
    policyLoadedAt = now;

    await AsyncStorage.setItem(
      POLICY_STORAGE_KEY,
      JSON.stringify(policy),
    );

    return policy;
  } catch {
    /*
     * Bei fehlendem Internet wird zuerst der lokale
     * Cache verwendet. Falls keiner existiert, gilt
     * die fest eingebaute lokale Freigabeliste.
     */

    if (cachedPolicy) {
      return cachedPolicy;
    }

    try {
      const stored = await AsyncStorage.getItem(
        POLICY_STORAGE_KEY,
      );

      if (stored) {
        const parsed = validatePolicy(
          JSON.parse(stored),
        );

        if (parsed) {
          cachedPolicy = parsed;
          policyLoadedAt = now;
          return parsed;
        }
      }
    } catch {
      // Lokale Richtlinie nicht lesbar.
    }

    cachedPolicy = BUILT_IN_POLICY;
    policyLoadedAt = now;

    return BUILT_IN_POLICY;
  }
}

/* =========================================================
   MODEL STORAGE
========================================================= */

async function getModelOverride(
  provider: ProviderId,
): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(
      `${MODEL_OVERRIDE_PREFIX}${provider}`,
    );
  } catch {
    return null;
  }
}

async function setModelOverride(
  provider: ProviderId,
  model: string | null,
): Promise<void> {
  const key = `${MODEL_OVERRIDE_PREFIX}${provider}`;

  if (!model) {
    await AsyncStorage.removeItem(key);
    return;
  }

  await AsyncStorage.setItem(key, model);
}

async function getHealedModel(
  provider: ProviderId,
): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(
      `${HEALED_MODEL_PREFIX}${provider}`,
    );
  } catch {
    return null;
  }
}

async function setHealedModel(
  provider: ProviderId,
  model: string,
): Promise<void> {
  await AsyncStorage.setItem(
    `${HEALED_MODEL_PREFIX}${provider}`,
    model,
  );
}

/* =========================================================
   ERROR HANDLING
========================================================= */

function redactMessage(message: string): string {
  return message
    .replace(/AIza[0-9A-Za-z_-]+/g, '[API KEY]')
    .replace(/gsk_[0-9A-Za-z]+/g, '[API KEY]')
    .replace(
      /Bearer\s+[^\s]+/gi,
      'Bearer [TOKEN]',
    );
}

function classifyError(
  status: number,
  message: string,
): AiErrorKind {
  const lower = message.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('invalid api key') ||
    lower.includes('api key not valid') ||
    lower.includes('unauthorized')
  ) {
    return 'key';
  }

  if (
    status === 429 ||
    lower.includes('quota exceeded') ||
    lower.includes('rate limit') ||
    lower.includes('resource exhausted')
  ) {
    return 'limit';
  }

  if (
    lower.includes('location is not supported') ||
    lower.includes('region') ||
    lower.includes('country not supported')
  ) {
    return 'region';
  }

  /*
   * Ausschließlich HTTP 404 gilt als Modellfehler.
   * HTTP 400 kann auch einen ungültigen Request
   * bedeuten und darf keine Selbstheilung starten.
   */

  if (
    status === 404 ||
    lower.includes('model not found') ||
    lower.includes('model does not exist')
  ) {
    return 'model';
  }

  if (status >= 500) {
    return 'server';
  }

  if (
    lower.includes('network request failed') ||
    lower.includes('timeout') ||
    lower.includes('aborted') ||
    lower.includes('failed to fetch')
  ) {
    return 'network';
  }

  return 'unknown';
}

function setProviderCooldown(
  provider: ProviderId,
  kind: AiErrorKind,
): void {
  const duration =
    kind === 'key'
      ? KEY_COOLDOWN
      : LIMIT_COOLDOWN;

  providerCooldowns.set(
    provider,
    Date.now() + duration,
  );
}

function isProviderBlocked(
  provider: ProviderId,
): boolean {
  const until = providerCooldowns.get(provider);

  if (!until) return false;

  if (Date.now() >= until) {
    providerCooldowns.delete(provider);
    return false;
  }

  return true;
}

function setModelCooldown(
  provider: ProviderId,
  model: string,
): void {
  modelCooldowns.set(
    `${provider}:${model}`,
    Date.now() + MODEL_COOLDOWN,
  );
}

function isModelBlocked(
  provider: ProviderId,
  model: string,
): boolean {
  const key = `${provider}:${model}`;
  const until = modelCooldowns.get(key);

  if (!until) return false;

  if (Date.now() >= until) {
    modelCooldowns.delete(key);
    return false;
  }

  return true;
}

async function waitForRequestGap(): Promise<void> {
  const now = Date.now();
  const wait = Math.max(
    0,
    REQUEST_GAP - (now - lastRequestAt),
  );

  if (wait > 0) {
    await new Promise((resolve) =>
      setTimeout(resolve, wait),
    );
  }

  lastRequestAt = Date.now();
}

async function readError(
  response: Response,
): Promise<string> {
  try {
    const data = await response.json();

    const message =
      data?.error?.message ??
      data?.message ??
      data?.error ??
      `HTTP ${response.status}`;

    return redactMessage(String(message));
  } catch {
    return `HTTP ${response.status}`;
  }
}
/* =========================================================
   GEMINI MODEL DISCOVERY
========================================================= */

async function listGeminiModels(
  apiKey: string,
): Promise<GeminiModelInfo[]> {
  const response = await fetchWithTimeout(
    `${PROVIDER_INFO.gemini.base}/models?pageSize=1000&key=${encodeURIComponent(apiKey)}`,
    { method: 'GET' },
  );

  if (!response.ok) {
    const message = await readError(response);

    throw new AiError(
      `Gemini-Modellliste konnte nicht geladen werden: ${message}`,
      classifyError(response.status, message),
      'gemini',
    );
  }

  const data = await response.json();

  return Array.isArray(data?.models)
    ? data.models
    : [];
}

function normalizeGeminiModelName(
  name?: string,
): string {
  return (name ?? '').replace(/^models\//, '');
}

function supportsGeminiText(
  model: GeminiModelInfo,
): boolean {
  return (
    Array.isArray(model.supportedGenerationMethods) &&
    model.supportedGenerationMethods.includes(
      'generateContent',
    )
  );
}

async function getApprovedGeminiModels(
  apiKey: string,
): Promise<string[]> {
  const [available, policy] = await Promise.all([
    listGeminiModels(apiKey),
    loadModelPolicy(),
  ]);

  const availableIds = new Set(
    available
      .filter(supportsGeminiText)
      .map((model) =>
        normalizeGeminiModelName(model.name),
      )
      .filter(Boolean),
  );

  const approved = policy.gemini
    .filter(isApprovedModel)
    .map((model) => model.id)
    .filter((id) => availableIds.has(id));

  return approved.sort((a, b) => {
    const aIndex = GEMINI_PREFERRED_MODELS.indexOf(a);
    const bIndex = GEMINI_PREFERRED_MODELS.indexOf(b);

    if (aIndex === -1 && bIndex === -1) {
      return a.localeCompare(b);
    }

    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;

    return aIndex - bIndex;
  });
}

/*
 * Separate Bildmodell-Freigabe.
 *
 * Die Gemini-Modellliste bestätigt nur, dass
 * generateContent verfügbar ist. Sie beweist nicht
 * die kostenlose Nutzung oder Bildfähigkeit.
 *
 * Deshalb wird zusätzlich imageAnalysis === true
 * in unserer eigenen Modellrichtlinie verlangt.
 */

async function getApprovedGeminiImageModels(
  apiKey: string,
): Promise<string[]> {
  const [available, policy] = await Promise.all([
    listGeminiModels(apiKey),
    loadModelPolicy(),
  ]);

  const availableIds = new Set(
    available
      .filter(supportsGeminiText)
      .map((model) =>
        normalizeGeminiModelName(model.name),
      )
      .filter(Boolean),
  );

  const approved = policy.gemini
    .filter(isApprovedImageModel)
    .map((model) => model.id)
    .filter((id) => availableIds.has(id));

  return approved.sort((a, b) => {
    const aIndex = GEMINI_PREFERRED_MODELS.indexOf(a);
    const bIndex = GEMINI_PREFERRED_MODELS.indexOf(b);

    if (aIndex === -1 && bIndex === -1) {
      return a.localeCompare(b);
    }

    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;

    return aIndex - bIndex;
  });
}

/* =========================================================
   GROQ MODEL DISCOVERY
========================================================= */

async function listGroqModels(
  apiKey: string,
): Promise<GroqModelInfo[]> {
  const response = await fetchWithTimeout(
    `${PROVIDER_INFO.groq.base}/models`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    },
  );

  if (!response.ok) {
    const message = await readError(response);

    throw new AiError(
      `Groq-Modellliste konnte nicht geladen werden: ${message}`,
      classifyError(response.status, message),
      'groq',
    );
  }

  const data = await response.json();

  return Array.isArray(data?.data)
    ? data.data
    : [];
}

async function getApprovedGroqModels(
  apiKey: string,
): Promise<string[]> {
  const [available, policy] = await Promise.all([
    listGroqModels(apiKey),
    loadModelPolicy(),
  ]);

  const availableIds = new Set(
    available
      .map((model) => model.id)
      .filter(
        (id): id is string =>
          typeof id === 'string' && id.length > 0,
      ),
  );

  /*
   * Groq wird nur verwendet, wenn ein Modell explizit
   * in der Richtlinie als kostenlos freigegeben ist.
   * Die bloße Verfügbarkeit in der API-Modellliste
   * beweist keine kostenlose Nutzung.
   */

  return (policy.groq ?? [hi])
    .filter(isApprovedModel)
    .map((model) => model.id)
    .filter((id) => availableIds.has(id));
}

/* =========================================================
   GEMINI SELF-HEALING
========================================================= */

export async function healGemini():
  Promise<string | null> {
  const apiKey = await getProviderKey('gemini');

  if (!apiKey || isProviderBlocked('gemini')) {
    return null;
  }

  try {
    const candidates =
      await getApprovedGeminiModels(apiKey);

    const previous =
      await getHealedModel('gemini');

    const ordered = [
      ...(previous ? [previous] : []),
      ...candidates,
    ].filter(
      (model, index, array) =>
        array.indexOf(model) === index,
    );

    for (const model of ordered) {
      if (isModelBlocked('gemini', model)) {
        continue;
      }

      await waitForRequestGap();

      const response = await fetchWithTimeout(
        `${PROVIDER_INFO.gemini.base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: 'Reply with OK.' }],
              },
            ],
            generationConfig: {
              temperature: 0,
              maxOutputTokens: 16,
            },
          }),
        },
      );

      if (!response.ok) {
        const message = await readError(response);
        const kind = classifyError(
          response.status,
          message,
        );

        if (kind === 'limit' || kind === 'key') {
          setProviderCooldown('gemini', kind);
          return null;
        }

        if (kind === 'model') {
          setModelCooldown('gemini', model);
          continue;
        }

        /*
         * Bei anderen Fehlern wird nicht blind
         * auf weitere Modelle umgeschaltet.
         */

        return null;
      }

      const data = await response.json();

      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map(
            (part: { text?: string }) =>
              part.text ?? '',
          )
          .join('') ?? '';

      if (text.trim()) {
        await setHealedModel('gemini', model);
        return model;
      }
    }
  } catch {
    return null;
  }

  return null;
}

/* =========================================================
   MODEL CHAINS
========================================================= */

async function geminiModelChain():
  Promise<string[]> {
  const apiKey = await getProviderKey('gemini');

  if (!apiKey) return [];

  const approved =
    await getApprovedGeminiModels(apiKey);

  const override =
    await getModelOverride('gemini');

  const healed =
    await getHealedModel('gemini');

  const candidates = [
    ...(override ? [override] : []),
    ...(healed ? [healed] : []),
    ...GEMINI_PREFERRED_MODELS,
    ...approved,
  ];

  /*
   * Auch manuelle Modellüberschreibungen müssen
   * durch die Free-Tier-Richtlinie freigegeben sein.
   */

  const policy = await loadModelPolicy();

  const allowed = new Set(
    policy.gemini
      .filter(isApprovedModel)
      .map((model) => model.id),
  );

  return candidates
    .filter((model) => allowed.has(model))
    .filter(
      (model, index, array) =>
        array.indexOf(model) === index,
    );
}

async function geminiImageModelChain():
  Promise<string[]> {
  const apiKey = await getProviderKey('gemini');

  if (!apiKey) return [];

  const approved =
    await getApprovedGeminiImageModels(apiKey);

  const healed =
    await getHealedModel('gemini');

  const candidates = [
    ...GEMINI_PREFERRED_MODELS,
    ...(healed ? [healed] : []),
    ...approved,
  ];

  const policy = await loadModelPolicy();

  const allowed = new Set(
    policy.gemini
      .filter(isApprovedImageModel)
      .map((model) => model.id),
  );

  return candidates
    .filter((model) => allowed.has(model))
    .filter(
      (model, index, array) =>
        array.indexOf(model) === index,
    );
}

async function groqModelChain():
  Promise<string[]> {
  const apiKey = await getProviderKey('groq');

  if (!apiKey) return [];

  const approved =
    await getApprovedGroqModels(apiKey);

  const override =
    await getModelOverride('groq');

  return [
    ...(override ? [override] : []),
    ...approved,
  ].filter(
    (model, index, array) =>
      array.indexOf(model) === index,
  );
}
/* =========================================================
   REQUEST BUILDERS
========================================================= */

function buildGeminiContents(
  messages: AiMessage[],
) {
  return messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role:
        message.role === 'assistant'
          ? 'model'
          : 'user',
      parts: [{ text: message.content }],
    }));
}

function buildGeminiSystemInstruction(
  request: AiRequest,
) {
  const systemMessages = request.messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content);

  if (request.systemPrompt) {
    systemMessages.unshift(request.systemPrompt);
  }

  const text = systemMessages
    .filter(Boolean)
    .join('\n\n')
    .trim();

  return text
    ? { parts: [{ text }] }
    : undefined;
}

function buildGroqMessages(
  request: AiRequest,
) {
  const messages = request.messages.map(
    (message) => ({
      role: message.role,
      content: message.content,
    }),
  );

  if (request.systemPrompt) {
    messages.unshift({
      role: 'system',
      content: request.systemPrompt,
    });
  }

  return messages;
}

/* =========================================================
   PROBE
========================================================= */

type ProbeResult = {
  success: boolean;
  status: number;
  message?: string;
};

async function probe(
  provider: ProviderId,
  model: string,
  apiKey: string,
): Promise<ProbeResult> {
  try {
    await waitForRequestGap();

    let response: Response;

    if (provider === 'gemini') {
      response = await fetchWithTimeout(
        `${PROVIDER_INFO.gemini.base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: 'Reply with OK.' }],
              },
            ],
            generationConfig: {
              temperature: 0,
              maxOutputTokens: 16,
            },
          }),
        },
      );
    } else {
      response = await fetchWithTimeout(
        `${PROVIDER_INFO.groq.base}/chat/completions`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: 'user',
                content: 'Reply with OK.',
              },
            ],
            temperature: 0,
            max_tokens: 16,
          }),
        },
      );
    }

    if (!response.ok) {
      return {
        success: false,
        status: response.status,
        message: await readError(response),
      };
    }

    const data = await response.json();

    const text =
      provider === 'gemini'
        ? data?.candidates?.[0]?.content?.parts
            ?.map(
              (part: { text?: string }) =>
                part.text ?? '',
            )
            .join('')
        : data?.choices?.[0]?.message?.content;

    return {
      success: Boolean(text && String(text).trim()),
      status: response.status,
      message: text
        ? undefined
        : 'Das Modell hat keinen Text zurückgegeben.',
    };
  } catch (error) {
    return {
      success: false,
      status: 0,
      message: redactMessage(
        error instanceof Error
          ? error.message
          : String(error),
      ),
    };
  }
}

/* =========================================================
   PROVIDER EXECUTION
========================================================= */

type ProviderRunResult = {
  result: AiResult | null;
  errorKind?: AiErrorKind;
  hadModelNotFound: boolean;
};

async function runProvider(
  provider: ProviderId,
  request: AiRequest,
  attempts: AttemptReport[],
): Promise<ProviderRunResult> {
  const apiKey = await getProviderKey(provider);

  if (!apiKey) {
    return {
      result: null,
      errorKind: 'key',
      hadModelNotFound: false,
    };
  }

  if (isProviderBlocked(provider)) {
    attempts.push({
      provider,
      model: '-',
      status: 0,
      message:
        'Dieser Anbieter befindet sich vorübergehend in einer Sperrzeit.',
    });

    return {
      result: null,
      errorKind: 'limit',
      hadModelNotFound: false,
    };
  }

  let models: string[] = [];

  try {
    models =
      provider === 'gemini'
        ? await geminiModelChain()
        : await groqModelChain();
  } catch (error) {
    const message = redactMessage(
      error instanceof Error
        ? error.message
        : String(error),
    );

    attempts.push({
      provider,
      model: '-',
      status: 0,
      message,
    });

    return {
      result: null,
      errorKind:
        error instanceof AiError
          ? error.kind
          : 'network',
      hadModelNotFound: false,
    };
  }

  if (models.length === 0) {
    const message =
      provider === 'gemini'
        ? 'Kein freigegebenes und über die Gemini API verfügbares kostenloses Textmodell gefunden.'
        : 'Kein kostenloses Groq-Textmodell ist derzeit in der Modellrichtlinie freigegeben.';

    attempts.push({
      provider,
      model: '-',
      status: 0,
      message,
    });

    return {
      result: null,
      errorKind: 'model',
      hadModelNotFound: false,
    };
  }

  let lastError: AiErrorKind = 'model';
  let hadModelNotFound = false;

  for (const model of models) {
    if (isModelBlocked(provider, model)) {
      continue;
    }

    await waitForRequestGap();

    try {
      let response: Response;

      if (provider === 'gemini') {
        const body: Record<string, unknown> = {
          contents: buildGeminiContents(
            request.messages,
          ),
          generationConfig: {
            temperature: request.temperature ?? 0.7,
            maxOutputTokens:
              request.maxOutputTokens ?? 2048,
          },
        };

        const systemInstruction =
          buildGeminiSystemInstruction(request);

        if (systemInstruction) {
          body.systemInstruction = systemInstruction;
        }

        response = await fetchWithTimeout(
          `${PROVIDER_INFO.gemini.base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          },
        );
      } else {
        response = await fetchWithTimeout(
          `${PROVIDER_INFO.groq.base}/chat/completions`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model,
              messages: buildGroqMessages(request),
              temperature: request.temperature ?? 0.7,
              max_tokens:
                request.maxOutputTokens ?? 2048,
            }),
          },
        );
      }

      if (!response.ok) {
        const message = await readError(response);
        const kind = classifyError(
          response.status,
          message,
        );

        attempts.push({
          provider,
          model,
          status: response.status,
          message,
        });

        lastError = kind;

        if (kind === 'model') {
          hadModelNotFound = true;
          setModelCooldown(provider, model);
          continue;
        }

        if (kind === 'limit' || kind === 'key') {
          setProviderCooldown(provider, kind);

          return {
            result: null,
            errorKind: kind,
            hadModelNotFound,
          };
        }

        if (kind === 'region') {
          return {
            result: null,
            errorKind: kind,
            hadModelNotFound,
          };
        }

        /*
         * HTTP 400 und andere Fehler lösen keinen
         * Modellwechsel und keine Selbstheilung aus.
         */

        return {
          result: null,
          errorKind: kind,
          hadModelNotFound,
        };
      }

      const data = await response.json();

      const text =
        provider === 'gemini'
          ? data?.candidates?.[0]?.content?.parts
              ?.map(
                (part: { text?: string }) =>
                  part.text ?? '',
              )
              .join('')
          : data?.choices?.[0]?.message?.content;

      if (!text || !String(text).trim()) {
        attempts.push({
          provider,
          model,
          status: response.status,
          message:
            'Die KI hat eine erfolgreiche Antwort ohne Textinhalt zurückgegeben.',
        });

        lastError = 'unknown';
        continue;
      }

      await setHealedModel(provider, model);

      return {
        result: {
          text: String(text).trim(),
          provider,
          model,
          attempts,
        },
        hadModelNotFound,
      };
    } catch (error) {
      const message = redactMessage(
        error instanceof Error
          ? error.message
          : String(error),
      );

      lastError = classifyError(0, message);

      attempts.push({
        provider,
        model,
        status: 0,
        message,
      });

      /*
       * Netzwerkfehler führen nicht zu einem
       * automatischen Wechsel auf ein anderes Modell.
       */

      if (lastError === 'network') {
        return {
          result: null,
          errorKind: lastError,
          hadModelNotFound,
        };
      }
    }
  }

  return {
    result: null,
    errorKind: lastError,
    hadModelNotFound,
  };
}
/* =========================================================
   IMAGE INPUT HELPERS
========================================================= */

function getImageMimeType(uri: string): string {
  let cleanUri = uri;

  try {
    cleanUri = decodeURIComponent(uri);
  } catch {
    // Originaladresse verwenden.
  }

  cleanUri = cleanUri
    .split('?')[0]
    .split('#')[0]
    .toLowerCase();

  if (cleanUri.endsWith('.jpg') ||
      cleanUri.endsWith('.jpeg')) {
    return 'image/jpeg';
  }

  if (cleanUri.endsWith('.png')) {
    return 'image/png';
  }

  if (cleanUri.endsWith('.webp')) {
    return 'image/webp';
  }

  throw new AiError(
    'Ein Screenshot besitzt ein nicht unterstütztes Bildformat. Bitte verwende JPG, JPEG, PNG oder WEBP.',
    'unknown',
    'gemini',
  );
}

async function readImageAsBase64(
  uri: string,
): Promise<{
  mimeType: string;
  data: string;
}> {
  if (!uri || typeof uri !== 'string') {
    throw new AiError(
      'Eine Bildadresse ist ungültig.',
      'unknown',
      'gemini',
    );
  }

  const mimeType = getImageMimeType(uri);

  try {
    /*
     * Expo FileSystem unterstützt auf Android auch
     * SAF-Adressen aus dem Android-Dateiauswahlsystem.
     */
    const data = await FileSystem.readAsStringAsync(
      uri,
      {
        encoding: FileSystem.EncodingType.Base64,
      },
    );

    if (!data || !data.trim()) {
      throw new Error(
        'Die Bilddatei enthält keine lesbaren Daten.',
      );
    }

    return {
      mimeType,
      data,
    };
  } catch (error) {
    throw new AiError(
      `Ein Screenshot konnte nicht gelesen werden: ${
        redactMessage(
          error instanceof Error
            ? error.message
            : String(error),
        )
      }`,
      'unknown',
      'gemini',
    );
  }
}

/* =========================================================
   SCREENSHOT IMAGE ANALYSIS
========================================================= */

function buildScreenshotAnalysisPrompt(
  language: string,
  imageCount: number,
): string {
  // Der Ordnername und die Gerätesprache dürfen
  // die Erkennung der Screenshot-Sprache nicht beeinflussen.
  void language;

  return `
Du bist ein professioneller Marketing- und Video-Creator.

Analysiere alle ${imageCount} angehängten Original-Screenshots
einer mobilen App.

SEHR WICHTIG – SPRACHERKENNUNG:

1. Untersuche zuerst ausschließlich die tatsächlich sichtbaren
   Texte innerhalb der angehängten Bilder.
2. Erkenne daraus selbstständig die vorherrschende Sprache
   der App-Oberfläche.
3. Verwende genau diese erkannte Sprache für ALLE Titel
   und Untertitel des Videos.
4. Wenn die sichtbare App-Oberfläche Englisch ist,
   müssen sämtliche Videotexte auf Englisch sein.
5. Übersetze englische App-Inhalte NICHT ins Deutsche.
6. Ignoriere vollständig:
   - die Sprache des Smartphones
   - die Sprache dieser Anweisung
   - den Namen des Screenshot-Ordners
   - den Namen der App
   - externe OCR- oder Übersetzungstexte
7. Entscheidend sind ausschließlich die Originalbilder.
8. Bei mehreren Sprachen verwende die Sprache,
   die auf der App-Oberfläche überwiegt.

INHALT:

- Die Reihenfolge der Bilder ist verbindlich.
- Bild 1 entspricht Szene 1, Bild 2 Szene 2 usw.
- Analysiere den tatsächlichen sichtbaren Bildinhalt.
- Erfinde keine Funktionen.
- Erhalte Produkt- und Funktionsnamen.
- Beschreibe die App professionell und werbewirksam.
- Erzeuge für jedes Bild einen eigenen Titel und Untertitel.
- Titel kurz und aufmerksamkeitsstark.
- Untertitel erklären den sichtbaren Nutzen.
- Keine Emojis.
- Keine zusätzlichen Erklärungen außerhalb des JSON.

Antworte ausschließlich mit gültigem JSON:

{
  "scenes": [
    {
      "index": 1,
      "title": "Title in detected screenshot language",
      "subtitle": "Subtitle in detected screenshot language"
    }
  ]
}

Erzeuge genau ${imageCount} Szenen.
Die Indizes beginnen bei 1 und laufen fortlaufend.
Gib keine Markdown-Codeblöcke aus.
`.trim();
}

function extractGeminiText(data: any): string {
  const parts =
    data?.candidates?.[0]?.content?.parts;

  if (!Array.isArray(parts)) {
    return '';
  }

  return parts
    .map((part: { text?: string }) =>
      typeof part.text === 'string'
        ? part.text
        : '',
    )
    .join('')
    .trim();
}

export async function analyzeScreenshotsWithGemini(
  request: AiImageAnalysisRequest,
): Promise<AiResult> {
  const attempts: AttemptReport[] = [];

  if (
    !request ||
    !Array.isArray(request.imageUris) ||
    request.imageUris.length === 0
  ) {
    throw new AiError(
      'Bitte wähle zuerst mindestens einen Screenshot aus.',
      'unknown',
      'gemini',
    );
  }

  if (request.imageUris.length > 8) {
    throw new AiError(
      'Es können maximal acht Screenshots gleichzeitig analysiert werden.',
      'unknown',
      'gemini',
    );
  }

  if (isProviderBlocked('gemini')) {
    throw new AiError(
      'Gemini befindet sich momentan in einer Sperrzeit. Bitte warte, bevor du es erneut versuchst.',
      'limit',
      'gemini',
      attempts,
    );
  }

  const apiKey = await getProviderKey('gemini');

  if (!apiKey) {
    throw new AiError(
      'Für die Screenshot-Analyse fehlt dein Gemini-API-Schlüssel. Bitte trage ihn in den KI-Einstellungen ein.',
      'key',
      'gemini',
      attempts,
    );
  }

  /*
   * Bilder werden in der ausgewählten Reihenfolge
   * eingelesen. Es findet keine automatische Sortierung
   * nach Dateiname oder Änderungsdatum statt.
   */

  const imageParts: GeminiImagePart[] = [];
  let totalBase64Size = 0;

  for (let index = 0;
       index < request.imageUris.length;
       index += 1) {
    const image = await readImageAsBase64(
      request.imageUris[index],
    );

    totalBase64Size += image.data.length;

    if (totalBase64Size > MAX_IMAGE_BASE64_SIZE) {
      throw new AiError(
        'Die ausgewählten Screenshots sind zusammen zu groß für eine einzelne Analyse. Bitte verwende kleinere Bilddateien.',
        'unknown',
        'gemini',
        attempts,
      );
    }

    imageParts.push({
      inline_data: {
        mime_type: image.mimeType,
        data: image.data,
      },
    });
  }

  const models = await geminiImageModelChain();

  if (models.length === 0) {
    throw new AiError(
      'Kein Gemini-Modell ist aktuell gleichzeitig für die kostenlose Nutzung und die Bildanalyse freigegeben. Bitte prüfe die Datei ai-model-policy.json.',
      'model',
      'gemini',
      attempts,
    );
  }

  const prompt = buildScreenshotAnalysisPrompt(
    request.language,
    request.imageUris.length,
  );

  const parts = [
    {
      text: prompt,
    },
    ...imageParts,
  ];

  let lastError: AiErrorKind = 'model';

  for (const model of models) {
    if (isModelBlocked('gemini', model)) {
      continue;
    }

    await waitForRequestGap();

    try {
      const response = await fetchWithTimeout(
        `${PROVIDER_INFO.gemini.base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts,
              },
            ],
            generationConfig: {
              temperature: 0.35,
              maxOutputTokens:
                request.maxOutputTokens ?? 2048,
              responseMimeType: 'application/json',
            },
          }),
        },
      );

      if (!response.ok) {
        const message = await readError(response);

        const kind = classifyError(
          response.status,
          message,
        );

        attempts.push({
          provider: 'gemini',
          model,
          status: response.status,
          message,
        });

        lastError = kind;

        /*
         * Nur ein echter Modellfehler (404) erlaubt
         * den Wechsel zum nächsten freigegebenen
         * Bildmodell.
         */

        if (kind === 'model') {
          setModelCooldown('gemini', model);
          continue;
        }

        /*
         * Bei HTTP 429 wird sofort abgebrochen.
         * Es gibt keinen Wechsel auf ein anderes
         * Modell und keinen Groq-Fallback.
         */

        if (kind === 'limit' || kind === 'key') {
          setProviderCooldown('gemini', kind);

          throw new AiError(
            `Die Gemini-Bildanalyse wurde abgebrochen: ${message}`,
            kind,
            'gemini',
            attempts,
          );
        }

        throw new AiError(
          `Die Gemini-Bildanalyse ist fehlgeschlagen: ${message}`,
          kind,
          'gemini',
          attempts,
        );
      }

      const data = await response.json();
      const text = extractGeminiText(data);

      if (!text) {
        attempts.push({
          provider: 'gemini',
          model,
          status: response.status,
          message:
            'Gemini hat keine auswertbare Textantwort zurückgegeben.',
        });

        throw new AiError(
          'Gemini hat keine auswertbaren Szenentexte zurückgegeben.',
          'unknown',
          'gemini',
          attempts,
        );
      }

      await setHealedModel('gemini', model);

      return {
        text,
        provider: 'gemini',
        model,
        attempts,
      };
    } catch (error) {
      if (error instanceof AiError) {
        throw error;
      }

      const message = redactMessage(
        error instanceof Error
          ? error.message
          : String(error),
      );

      lastError = classifyError(0, message);

      attempts.push({
        provider: 'gemini',
        model,
        status: 0,
        message,
      });

      /*
       * Netzwerkfehler führen nicht zu einem
       * automatischen Wechsel auf ein anderes Modell.
       */

      throw new AiError(
        `Die Verbindung zur Gemini-Bildanalyse ist fehlgeschlagen: ${message}`,
        lastError,
        'gemini',
        attempts,
      );
    }
  }

  throw new AiError(
    'Keines der freigegebenen Gemini-Bildmodelle konnte verwendet werden.',
    lastError,
    'gemini',
    attempts,
  );
}

/* =========================================================
   ERROR SUMMARY
========================================================= */

function buildFailureMessage(
  attempts: AttemptReport[],
): string {
  if (attempts.length === 0) {
    return 'Es wurde kein KI-Modell ausgeführt. Bitte überprüfe deine API-Schlüssel und die Modellfreigabe.';
  }

  const details = attempts
    .map((attempt) => {
      const model =
        attempt.model !== '-'
          ? attempt.model
          : attempt.provider.toUpperCase();

      const status =
        attempt.status > 0
          ? `HTTP ${attempt.status}`
          : 'Verbindungsprüfung';

      return `${model} (${status}): ${
        attempt.message ?? 'Unbekannter Fehler'
      }`;
    })
    .join('\n');

  return `Die KI-Erstellung ist fehlgeschlagen.\n\n${details}`;
}

/* =========================================================
   MAIN GENERATION FUNCTION
========================================================= */

export async function generateText(
  request: AiRequest,
): Promise<AiResult> {
  const attempts: AttemptReport[] = [];

  const configuredProviders = [...PROVIDERS];

  let lastError: AiErrorKind = 'key';

  for (const provider of configuredProviders) {
    if (provider === 'gemini') {
      let run = await runProvider(
        provider,
        request,
        attempts,
      );

      /*
       * SELF-HEALING:
       * Nur wenn ein Modell tatsächlich HTTP 404
       * zurückgegeben hat, wird die aktuelle Google-
       * Modellliste erneut abgefragt.
       *
       * HTTP 429, 400, Netzwerkfehler und ungültige
       * API-Schlüssel lösen keine Selbstheilung aus.
       */

      if (
        !run.result &&
        run.hadModelNotFound &&
        !isProviderBlocked('gemini')
      ) {
        const healedModel = await healGemini();

        if (healedModel) {
          run = await runProvider(
            'gemini',
            request,
            attempts,
          );
        }
      }

      if (run.result) {
        return run.result;
      }

      lastError = run.errorKind ?? lastError;
    } else {
      const run = await runProvider(
        provider,
        request,
        attempts,
      );

      if (run.result) {
        return run.result;
      }

      lastError = run.errorKind ?? lastError;
    }
  }

  throw new AiError(
    buildFailureMessage(attempts),
    lastError,
    undefined,
    attempts,
  );
}

/* =========================================================
   STATUS AND MODEL MANAGEMENT
========================================================= */

export async function getAiStatus() {
  const configuredProviders: ProviderId[] = [];

  for (const provider of PROVIDERS) {
    const key = await getProviderKey(provider);

    if (key) {
      configuredProviders.push(provider);
    }
  }

  const geminiModel =
    await getHealedModel('gemini');

  const groqModel =
    await getHealedModel('groq');

  return {
    configuredProviders,
    geminiModel,
    groqModel,
    geminiBlocked: isProviderBlocked('gemini'),
    groqBlocked: isProviderBlocked('groq'),
  };
}

export async function refreshGeminiModelPolicy():
  Promise<string | null> {
  cachedPolicy = null;
  policyLoadedAt = 0;

  const policy = await loadModelPolicy(true);

  if (!policy) {
    return null;
  }

  return healGemini();
}

export async function setAiModel(
  provider: ProviderId,
  model: string | null,
): Promise<void> {
  if (model) {
    const policy = await loadModelPolicy();

    const approvedModels =
      provider === 'gemini'
        ? policy.gemini
        : policy.groq ?? [];

    const approved = approvedModels.some(
      (entry) =>
        entry.id === model &&
        isApprovedModel(entry),
    );

    if (!approved) {
      throw new AiError(
        'Dieses Modell ist nicht in der kostenlosen Modellfreigabe enthalten.',
        'model',
        provider,
      );
    }
  }

  await setModelOverride(provider, model);
}

export async function getAiModel(
  provider: ProviderId,
): Promise<string | null> {
  const override =
    await getModelOverride(provider);

  if (override) {
    return override;
  }

  return getHealedModel(provider);
}
