import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  PROVIDERS,
  PROVIDER_INFO,
  getProviderKey,
  type ProviderId,
} from './keyStore';

/* =========================================================
   TYPES
========================================================= */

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
  'gemini-2.5-flash-lite',
];

const GROQ_PREFERRED_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
];

const STORAGE_MODEL_OVERRIDE = 'marketingos:ai:model:';
const STORAGE_HEALED_MODEL = 'marketingos:ai:healed:';

const MODEL_POLICY_URL =
  'https://raw.githubusercontent.com/linguaflowai/MarketingOS-AI-VideoCreator/main/ai-model-policy.json';

const REQUEST_TIMEOUT_MS = 30000;
const POLICY_TIMEOUT_MS = 8000;

const LIMIT_COOLDOWN_MS = 10 * 60 * 1000;
const KEY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const MODEL_COOLDOWN_MS = 2 * 60 * 1000;

const MIN_REQUEST_GAP_MS = 1200;

const providerBlockedUntil: Partial<Record<ProviderId, number>> = {};
const modelBlockedUntil: Record<string, number> = {};

let lastRequestAt = 0;

/* =========================================================
   REMOTE MODEL POLICY
========================================================= */

type ApprovedModel = {
  id: string;
  freeTier: boolean;
  minimumRpm: number;
  textGeneration: boolean;
  enabled: boolean;
};

type ModelPolicy = {
  version: number;
  updatedAt?: string;
  gemini: ApprovedModel[];
};

let cachedPolicy: ModelPolicy | null = null;
let policyLoadedAt = 0;

const POLICY_CACHE_MS = 30 * 60 * 1000;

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

async function loadModelPolicy(
  forceRefresh = false,
): Promise<ModelPolicy | null> {
  if (
    !forceRefresh &&
    cachedPolicy &&
    Date.now() - policyLoadedAt < POLICY_CACHE_MS
  ) {
    return cachedPolicy;
  }

  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    POLICY_TIMEOUT_MS,
  );

  try {
    const response = await fetch(MODEL_POLICY_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return cachedPolicy;
    }

    const data = await response.json();

    if (
      !data ||
      typeof data.version !== 'number' ||
      !Array.isArray(data.gemini)
    ) {
      return cachedPolicy;
    }

    const validModels = data.gemini.filter(
      (model: ApprovedModel) =>
        model && isApprovedModel(model),
    );

    cachedPolicy = {
      version: data.version,
      updatedAt: data.updatedAt,
      gemini: validModels,
    };

    policyLoadedAt = Date.now();

    return cachedPolicy;
  } catch {
    return cachedPolicy;
  } finally {
    clearTimeout(timeout);
  }
}
/* =========================================================
   MODEL STORAGE
========================================================= */

async function getModelOverride(
  provider: ProviderId,
): Promise<string | null> {
  try {
    const value = await AsyncStorage.getItem(
      STORAGE_MODEL_OVERRIDE + provider,
    );

    return value?.trim() || null;
  } catch {
    return null;
  }
}

async function setModelOverride(
  provider: ProviderId,
  model: string | null,
): Promise<void> {
  try {
    const key = STORAGE_MODEL_OVERRIDE + provider;

    if (!model) {
      await AsyncStorage.removeItem(key);
      return;
    }

    await AsyncStorage.setItem(key, model);
  } catch {
    // Lokale Modelleinstellungen sind optional.
  }
}

async function getHealedModel(
  provider: ProviderId,
): Promise<string | null> {
  try {
    const value = await AsyncStorage.getItem(
      STORAGE_HEALED_MODEL + provider,
    );

    return value?.trim() || null;
  } catch {
    return null;
  }
}

async function setHealedModel(
  provider: ProviderId,
  model: string,
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      STORAGE_HEALED_MODEL + provider,
      model,
    );
  } catch {
    // Der erfolgreiche API-Aufruf bleibt davon unberührt.
  }
}

/* =========================================================
   ERROR HANDLING
========================================================= */

function redactMessage(value: string): string {
  return value
    .replace(
      /AIza[0-9A-Za-z_-]{20,}/g,
      '[API-KEY]',
    )
    .replace(
      /gsk_[0-9A-Za-z]{20,}/g,
      '[API-KEY]',
    )
    .replace(
      /Bearer\s+[^\s]+/gi,
      'Bearer [TOKEN]',
    )
    .slice(0, 1000);
}

function classifyError(
  status: number,
  message: string,
): AiErrorKind {
  const lower = message.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key') ||
    lower.includes('invalid key') ||
    lower.includes('unauthorized')
  ) {
    return 'key';
  }

  if (
    status === 429 ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource exhausted')
  ) {
    return 'limit';
  }

  if (
    lower.includes('region') ||
    lower.includes('location') ||
    lower.includes('not available in your country')
  ) {
    return 'region';
  }

  if (
    status === 404 ||
    status === 400 ||
    lower.includes('model not found') ||
    lower.includes('unsupported model')
  ) {
    return 'model';
  }

  if (status >= 500) {
    return 'server';
  }

  if (
    lower.includes('network') ||
    lower.includes('fetch') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  ) {
    return 'network';
  }

  return 'unknown';
}

function setProviderCooldown(
  provider: ProviderId,
  kind: AiErrorKind,
): void {
  if (kind === 'limit') {
    providerBlockedUntil[provider] =
      Date.now() + LIMIT_COOLDOWN_MS;
  }

  if (kind === 'key') {
    providerBlockedUntil[provider] =
      Date.now() + KEY_COOLDOWN_MS;
  }
}

function setModelCooldown(
  provider: ProviderId,
  model: string,
): void {
  modelBlockedUntil[
    `${provider}:${model}`
  ] = Date.now() + MODEL_COOLDOWN_MS;
}

function isProviderBlocked(
  provider: ProviderId,
): boolean {
  return (
    (providerBlockedUntil[provider] ?? 0) >
    Date.now()
  );
}

function isModelBlocked(
  provider: ProviderId,
  model: string,
): boolean {
  return (
    (modelBlockedUntil[
      `${provider}:${model}`
    ] ?? 0) > Date.now()
  );
}

/* =========================================================
   REQUEST HELPERS
========================================================= */

async function waitForRequestGap(): Promise<void> {
  const now = Date.now();
  const elapsed = now - lastRequestAt;

  if (elapsed < MIN_REQUEST_GAP_MS) {
    await new Promise<void>((resolve) => {
      setTimeout(
        resolve,
        MIN_REQUEST_GAP_MS - elapsed,
      );
    });
  }

  lastRequestAt = Date.now();
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    timeoutMs,
  );

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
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

type GeminiModelInfo = {
  name: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
};

async function listGeminiModels(
  apiKey: string,
): Promise<GeminiModelInfo[]> {
  const response = await fetchWithTimeout(
    `${PROVIDER_INFO.gemini.apiBase}/models?pageSize=1000&key=${encodeURIComponent(apiKey)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
  );

  if (!response.ok) {
    const message = await readError(response);

    throw new AiError(
      message,
      classifyError(response.status, message),
      'gemini',
    );
  }

  const data = await response.json();

  return Array.isArray(data.models)
    ? data.models
    : [];
}

/* =========================================================
   GEMINI MODEL VALIDATION
========================================================= */

function normalizeGeminiModelName(
  name: string,
): string {
  return name.replace(/^models\//, '').trim();
}

function supportsGeminiTextGeneration(
  model: GeminiModelInfo,
): boolean {
  return (
    Array.isArray(model.supportedGenerationMethods) &&
    model.supportedGenerationMethods.includes(
      'generateContent',
    )
  );
}

function getApprovedGeminiModels(
  availableModels: GeminiModelInfo[],
  policy: ModelPolicy,
): ApprovedModel[] {
  const availableIds = new Set(
    availableModels
      .filter(supportsGeminiTextGeneration)
      .map((model) =>
        normalizeGeminiModelName(model.name),
      ),
  );

  return policy.gemini.filter(
    (model) =>
      isApprovedModel(model) &&
      availableIds.has(model.id),
  );
}

/* =========================================================
   GEMINI SELF-HEALING
========================================================= */

type ProbeOptions = {
  provider: ProviderId;
  model: string;
  apiKey: string;
};

type ProbeResult = {
  success: boolean;
  status: number;
  message?: string;
  text?: string;
};

async function healGemini(): Promise<string | null> {
  const apiKey = await getProviderKey('gemini');

  if (!apiKey) {
    return null;
  }

  let availableModels: GeminiModelInfo[];

  try {
    availableModels = await listGeminiModels(apiKey);
  } catch {
    return null;
  }

  const policy = await loadModelPolicy(true);

  if (!policy) {
    return null;
  }

  const candidates = getApprovedGeminiModels(
    availableModels,
    policy,
  );

  if (candidates.length === 0) {
    return null;
  }

  const preferredOrder = new Map(
    GEMINI_PREFERRED_MODELS.map(
      (id, index) => [id, index],
    ),
  );

  candidates.sort((a, b) => {
    const aOrder =
      preferredOrder.get(a.id) ?? 999;

    const bOrder =
      preferredOrder.get(b.id) ?? 999;

    if (aOrder !== bOrder) {
      return aOrder - bOrder;
    }

    return b.minimumRpm - a.minimumRpm;
  });

  for (const candidate of candidates) {
    if (
      isModelBlocked('gemini', candidate.id)
    ) {
      continue;
    }

    const result = await probe({
      provider: 'gemini',
      model: candidate.id,
      apiKey,
    });

    if (result.success) {
      await setHealedModel(
        'gemini',
        candidate.id,
      );

      return candidate.id;
    }

    if (result.status === 429) {
      setProviderCooldown('gemini', 'limit');
      return null;
    }

    if (
      result.status === 401 ||
      result.status === 403
    ) {
      setProviderCooldown('gemini', 'key');
      return null;
    }

    if (result.status === 404) {
      setModelCooldown('gemini', candidate.id);
    }
  }

  return null;
}

/* =========================================================
   GEMINI MODEL CHAIN
========================================================= */

async function geminiModelChain(): Promise<string[]> {
  const policy = await loadModelPolicy();

  if (!policy) {
    return [];
  }

  const approvedIds = new Set(
    policy.gemini
      .filter(isApprovedModel)
      .map((model) => model.id),
  );

  const models: string[] = [];

  const healed = await getHealedModel('gemini');

  if (healed && approvedIds.has(healed)) {
    models.push(healed);
  }

  const override = await getModelOverride('gemini');

  if (
    override &&
    approvedIds.has(override) &&
    !models.includes(override)
  ) {
    models.push(override);
  }

  for (const model of GEMINI_PREFERRED_MODELS) {
    if (
      approvedIds.has(model) &&
      !models.includes(model)
    ) {
      models.push(model);
    }
  }

  for (const model of policy.gemini) {
    if (
      isApprovedModel(model) &&
      !models.includes(model.id)
    ) {
      models.push(model.id);
    }
  }

  return models;
}

/* =========================================================
   GROQ MODEL CHAIN
========================================================= */

async function groqModelChain(): Promise<string[]> {
  const models: string[] = [];

  const override = await getModelOverride('groq');

  if (override) {
    models.push(override);
  }

  for (const model of GROQ_PREFERRED_MODELS) {
    if (!models.includes(model)) {
      models.push(model);
    }
  }

  return models;
}

/* =========================================================
   GEMINI REQUEST BODY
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
      parts: [
        {
          text: message.content,
        },
      ],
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

  if (systemMessages.length === 0) {
    return undefined;
  }

  return {
    parts: [
      {
        text: systemMessages.join('\n\n'),
      },
    ],
  };
}

/* =========================================================
   GROQ REQUEST BODY
========================================================= */

function buildGroqMessages(
  request: AiRequest,
): AiMessage[] {
  const messages = [...request.messages];

  if (request.systemPrompt) {
    messages.unshift({
      role: 'system',
      content: request.systemPrompt,
    });
  }

  return messages;
}
/* =========================================================
   MODEL PROBE
========================================================= */

async function probe(
  options: ProbeOptions,
): Promise<ProbeResult> {
  const { provider, model, apiKey } = options;

  try {
    await waitForRequestGap();

    if (provider === 'gemini') {
      const response = await fetchWithTimeout(
        `${PROVIDER_INFO.gemini.apiBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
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
              maxOutputTokens: 8,
              temperature: 0,
            },
          }),
        },
      );

      if (!response.ok) {
        return {
          success: false,
          status: response.status,
          message: await readError(response),
        };
      }

      const data = await response.json();

      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((part: { text?: string }) => part.text ?? '')
          .join('') ?? '';

      return {
        success: Boolean(text.trim()),
        status: response.status,
        text,
      };
    }

    if (provider === 'groq') {
      const response = await fetchWithTimeout(
        `${PROVIDER_INFO.groq.apiBase}/chat/completions`,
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
            max_tokens: 8,
            temperature: 0,
          }),
        },
      );

      if (!response.ok) {
        return {
          success: false,
          status: response.status,
          message: await readError(response),
        };
      }

      const data = await response.json();
      const text =
        data?.choices?.[0]?.message?.content ?? '';

      return {
        success: Boolean(text.trim()),
        status: response.status,
        text,
      };
    }

    return {
      success: false,
      status: 0,
      message: 'Nicht unterstützter Anbieter.',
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
    return {
      result: null,
      errorKind: 'limit',
      hadModelNotFound: false,
    };
  }

  const models =
    provider === 'gemini'
      ? await geminiModelChain()
      : await groqModelChain();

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
          contents: buildGeminiContents(request.messages),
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
          `${PROVIDER_INFO.gemini.apiBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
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
          `${PROVIDER_INFO.groq.apiBase}/chat/completions`,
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

        continue;
      }

      const data = await response.json();

      const text =
        provider === 'gemini'
          ? data?.candidates?.[0]?.content?.parts
              ?.map((part: { text?: string }) => part.text ?? '')
              .join('')
          : data?.choices?.[0]?.message?.content;

      if (!text || !String(text).trim()) {
        attempts.push({
          provider,
          model,
          status: response.status,
          message: 'Die KI hat keinen Text zurückgegeben.',
        });

        lastError = 'unknown';
        continue;
      }

      if (provider === 'gemini') {
        await setHealedModel(provider, model);
      }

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
    }
  }

  return {
    result: null,
    errorKind: lastError,
    hadModelNotFound,
  };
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
       * Wenn alle freigegebenen Modelle mit 404
       * antworten, wird die aktuelle Google-Modellliste
       * erneut abgefragt. Danach wird die ursprüngliche
       * Anfrage mit dem gefundenen Ersatzmodell
       * wiederholt.
       *
       * Pro Anfrage wird höchstens ein Heilungsversuch
       * durchgeführt.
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

      if (
        lastError === 'limit' ||
        lastError === 'key' ||
        lastError === 'region'
      ) {
        continue;
      }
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
    'Keine KI-Verbindung war erfolgreich. Bitte überprüfe deine API-Schlüssel, Modellfreigaben und Kontingente.',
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

  const geminiModel = await getHealedModel('gemini');
  const groqModel = await getHealedModel('groq');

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
  if (provider === 'gemini' && model) {
    const policy = await loadModelPolicy();

    const approved = policy?.gemini.some(
      (entry) =>
        entry.id === model &&
        isApprovedModel(entry),
    );

    if (!approved) {
      throw new AiError(
        'Dieses Gemini-Modell ist nicht in der freigegebenen Modellliste enthalten.',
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
  const override = await getModelOverride(provider);

  if (override) {
    return override;
  }

  return getHealedModel(provider);
}
