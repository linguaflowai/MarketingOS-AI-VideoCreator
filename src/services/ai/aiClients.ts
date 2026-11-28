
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
        model &&
        isApprovedModel(model),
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

export async function getModel(
  provider: ProviderId,
): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(
      STORAGE_MODEL_OVERRIDE + provider,
    );
  } catch {
    return null;
  }
}

export async function setModelOverride(
  provider: ProviderId,
  model: string | null,
): Promise<void> {
  const key = STORAGE_MODEL_OVERRIDE + provider;

  if (!model) {
    await AsyncStorage.removeItem(key);
    return;
  }

  await AsyncStorage.setItem(key, model);
}

async function getHealedModel(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(
      STORAGE_HEALED_MODEL + 'gemini',
    );
  } catch {
    return null;
  }
}

async function setHealedModel(
  model: string,
): Promise<void> {
  await AsyncStorage.setItem(
    STORAGE_HEALED_MODEL + 'gemini',
    model,
  );
}

/* =========================================================
   ERROR HANDLING
========================================================= */

function redactError(value: string): string {
  return value
    .replace(
      /AIza[0-9A-Za-z_-]{20,}/g,
      '[API KEY]',
    )
    .replace(
      /Bearer\s+[A-Za-z0-9._-]+/gi,
      'Bearer [REDACTED]',
    )
    .slice(0, 500);
}

function classifyHttpError(
  status: number,
  message: string,
): AiErrorKind {
  const normalized = message.toLowerCase();

  if (status === 401 || status === 403) {
    return 'key';
  }

  if (status === 429 || status === 402) {
    return 'limit';
  }

  if (
    normalized.includes('failed_precondition') ||
    normalized.includes('location')
  ) {
    return 'region';
  }

  if (
    status === 404 ||
    normalized.includes('model not found') ||
    normalized.includes('not found')
  ) {
    return 'model';
  }

  if (status >= 500) {
    return 'server';
  }

  if (status === 0) {
    return 'network';
  }

  return 'unknown';
}

function cooldownProvider(
  provider: ProviderId,
  kind: AiErrorKind,
): void {
  if (kind === 'limit') {
    providerBlockedUntil[provider] =
      Date.now() + LIMIT_COOLDOWN_MS;
  }

  if (kind === 'key' || kind === 'region') {
    providerBlockedUntil[provider] =
      Date.now() + KEY_COOLDOWN_MS;
  }
}

function cooldownModel(
  provider: ProviderId,
  model: string,
): void {
  modelBlockedUntil[`${provider}:${model}`] =
    Date.now() + MODEL_COOLDOWN_MS;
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
    (modelBlockedUntil[`${provider}:${model}`] ?? 0) >
    Date.now()
  );
}

/* =========================================================
   REQUEST HELPERS
========================================================= */

async function waitForRequestGap(): Promise<void> {
  const elapsed = Date.now() - lastRequestAt;
  const wait = MIN_REQUEST_GAP_MS - elapsed;

  if (wait > 0) {
    await new Promise(resolve =>
      setTimeout(resolve, wait),
    );
  }

  lastRequestAt = Date.now();
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    timeoutMs,
  );

  try {
    return await fetch(url, {
      ...init,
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

    return redactError(
      data?.error?.message ??
      data?.error?.code ??
      data?.message ??
      `HTTP ${response.status}`,
    );
  } catch {
    return `HTTP ${response.status}`;
  }
}
/* =========================================================
   GEMINI MODEL DISCOVERY
========================================================= */

type GeminiModelInfo = {
  name?: string;
  displayName?: string;
  description?: string;
  supportedGenerationMethods?: string[];
};

async function listGeminiModels(
  apiKey: string,
): Promise<GeminiModelInfo[]> {
  const base = PROVIDER_INFO.gemini.base;

  const response = await fetchWithTimeout(
    `${base}/models?pageSize=1000`,
    {
      method: 'GET',
      headers: {
        'x-goog-api-key': apiKey,
      },
    },
  );

  if (!response.ok) {
    throw new AiError(
      await readError(response),
      classifyHttpError(response.status, ''),
      'gemini',
    );
  }

  const data = await response.json();

  return Array.isArray(data.models)
    ? data.models
    : [];
}

/**
 * Finds a replacement model after a model 404.
 *
 * Model names do not prove that a model is free.
 * Automatic selection requires explicit approval
 * in the remote model policy.
 */
export async function healGemini(): Promise<string | null> {
  const apiKey = await getProviderKey('gemini');

  if (!apiKey) {
    return null;
  }

  try {
    const [models, policy] = await Promise.all([
      listGeminiModels(apiKey),
      loadModelPolicy(true),
    ]);

    if (!policy || policy.gemini.length === 0) {
      return null;
    }

    const availableIds = new Set(
      models
        .filter(model =>
          model.supportedGenerationMethods?.includes(
            'generateContent',
          ),
        )
        .map(model =>
          (model.name ?? '').replace(/^models\//, ''),
        ),
    );

    const approved = policy.gemini
      .filter(isApprovedModel)
      .filter(model => availableIds.has(model.id));

    if (approved.length === 0) {
      return null;
    }

    const preferredOrder = [
      ...GEMINI_PREFERRED_MODELS,
    ];

    approved.sort((a, b) => {
      const aIndex = preferredOrder.indexOf(a.id);
      const bIndex = preferredOrder.indexOf(b.id);

      if (aIndex !== -1 && bIndex !== -1) {
        return aIndex - bIndex;
      }

      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;

      return b.minimumRpm - a.minimumRpm;
    });

    for (const candidate of approved) {
      if (isModelBlocked('gemini', candidate.id)) {
        continue;
      }

      const test = await probe(
        'gemini',
        candidate.id,
        [
          {
            role: 'user',
            content: 'Antworte nur mit OK.',
          },
        ],
        {
          maxOutputTokens: 10,
          temperature: 0,
        },
      );

      if (test.ok) {
        await setHealedModel(candidate.id);
        return candidate.id;
      }

      if (test.kind === 'limit') {
        cooldownProvider('gemini', 'limit');
        return null;
      }

      if (test.kind === 'key') {
        cooldownProvider('gemini', 'key');
        return null;
      }

      cooldownModel('gemini', candidate.id);
    }

    return null;
  } catch {
    return null;
  }
}

/* =========================================================
   MODEL CHAINS
========================================================= */

async function geminiModelChain(): Promise<string[]> {
  const policy = await loadModelPolicy();

  const approvedIds = new Set(
    (policy?.gemini ?? [])
      .filter(isApprovedModel)
      .map(model => model.id),
  );

  const healed = await getHealedModel();
  const override = await getModel('gemini');

  const candidates = [
    healed,
    override,
    ...GEMINI_PREFERRED_MODELS,
    ...(policy?.gemini ?? [])
      .filter(isApprovedModel)
      .sort((a, b) => b.minimumRpm - a.minimumRpm)
      .map(model => model.id),
  ].filter(
    (model): model is string =>
      typeof model === 'string' &&
      model.length > 0 &&
      approvedIds.has(model),
  );

  return [...new Set(candidates)].filter(
    model => !isModelBlocked('gemini', model),
  );
}

async function groqModelChain(): Promise<string[]> {
  const override = await getModel('groq');

  return [
    override,
    ...GROQ_PREFERRED_MODELS,
  ].filter(
    (model): model is string =>
      typeof model === 'string' &&
      model.length > 0 &&
      !isModelBlocked('groq', model),
  );
}

/* =========================================================
   REQUEST FORMATTING
========================================================= */

function buildGeminiContents(
  messages: AiMessage[],
) {
  return messages
    .filter(message => message.role !== 'system')
    .map(message => ({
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
  messages: AiMessage[],
  systemPrompt?: string,
) {
  const systemMessages = messages
    .filter(message => message.role === 'system')
    .map(message => message.content);

  if (systemPrompt) {
    systemMessages.unshift(systemPrompt);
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

function buildGeminiBody(
  messages: AiMessage[],
  options: {
    temperature?: number;
    maxOutputTokens?: number;
    systemPrompt?: string;
  },
) {
  return {
    contents: buildGeminiContents(messages),
    systemInstruction: buildGeminiSystemInstruction(
      messages,
      options.systemPrompt,
    ),
    generationConfig: {
      temperature: options.temperature ?? 0.7,
      maxOutputTokens:
        options.maxOutputTokens ?? 2048,
    },
  };
}

function buildGroqMessages(
  messages: AiMessage[],
  systemPrompt?: string,
) {
  const result = [...messages];

  if (systemPrompt) {
    result.unshift({
      role: 'system',
      content: systemPrompt,
    });
  }

  return result.map(message => ({
    role: message.role,
    content: message.content,
  }));
}
/* =========================================================
   PROVIDER PROBE
========================================================= */

type ProbeOptions = {
  temperature?: number;
  maxOutputTokens?: number;
  systemPrompt?: string;
};

type ProbeResult = {
  ok: boolean;
  text?: string;
  status: number;
  kind?: AiErrorKind;
  message?: string;
};

async function probe(
  provider: ProviderId,
  model: string,
  messages: AiMessage[],
  options: ProbeOptions = {},
): Promise<ProbeResult> {
  const apiKey = await getProviderKey(provider);

  if (!apiKey) {
    return {
      ok: false,
      status: 0,
      kind: 'key',
      message: 'API-Schlüssel fehlt.',
    };
  }

  try {
    await waitForRequestGap();

    let response: Response;

    if (provider === 'gemini') {
      const body = buildGeminiBody(
        messages,
        options,
      );

      response = await fetchWithTimeout(
        `${PROVIDER_INFO.gemini.base}/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(body),
        },
      );
    } else if (provider === 'groq') {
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
            messages: buildGroqMessages(
              messages,
              options.systemPrompt,
            ),
            temperature: options.temperature ?? 0.7,
            max_tokens:
              options.maxOutputTokens ?? 2048,
          }),
        },
      );
    } else {
      return {
        ok: false,
        status: 0,
        kind: 'unknown',
        message: 'Dieser Anbieter ist nicht aktiviert.',
      };
    }

    if (!response.ok) {
      const message = await readError(response);

      return {
        ok: false,
        status: response.status,
        kind: classifyHttpError(
          response.status,
          message,
        ),
        message,
      };
    }

    const data = await response.json();

    let text = '';

    if (provider === 'gemini') {
      text =
        data?.candidates?.[0]?.content?.parts
          ?.map((part: { text?: string }) => part.text ?? '')
          .join('') ?? '';
    } else {
      text =
        data?.choices?.[0]?.message?.content ?? '';
    }

    if (!text.trim()) {
      return {
        ok: false,
        status: response.status,
        kind: 'server',
        message: 'Das Modell hat keinen Text zurückgegeben.',
      };
    }

    return {
      ok: true,
      text: text.trim(),
      status: response.status,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? redactError(error.message)
        : 'Unbekannter Netzwerkfehler.';

    return {
      ok: false,
      status: 0,
      kind: 'network',
      message,
    };
  }
}

/* =========================================================
   PROVIDER EXECUTION
========================================================= */

async function runProvider(
  provider: ProviderId,
  messages: AiMessage[],
  options: ProbeOptions,
  attempts: AttemptReport[],
): Promise<AiResult | null> {
  if (isProviderBlocked(provider)) {
    return null;
  }

  const models =
    provider === 'gemini'
      ? await geminiModelChain()
      : await groqModelChain();

  for (const model of models) {
    const result = await probe(
      provider,
      model,
      messages,
      options,
    );

    attempts.push({
      provider,
      model,
      status: result.status,
      message: result.message,
    });

    if (result.ok && result.text) {
      if (provider === 'gemini') {
        await setHealedModel(model);
      }

      return {
        text: result.text,
        provider,
        model,
        attempts: [...attempts],
      };
    }

    const kind = result.kind ?? 'unknown';

    if (
      kind === 'limit' ||
      kind === 'key' ||
      kind === 'region'
    ) {
      cooldownProvider(provider, kind);
      break;
    }

    if (kind === 'model') {
      cooldownModel(provider, model);
    }
  }

  return null;
}

/* =========================================================
   MAIN GENERATION FUNCTION
========================================================= */

export async function generateText(
  request: AiRequest,
): Promise<AiResult> {
  const configured: ProviderId[] = [];

  for (const provider of PROVIDERS) {
    const key = await getProviderKey(provider);

    if (key) {
      configured.push(provider);
    }
  }

  if (configured.length === 0) {
    throw new AiError(
      'Bitte hinterlege zuerst einen API-Schlüssel.',
      'key',
    );
  }

  const messages = request.messages ?? [];

  if (messages.length === 0) {
    throw new AiError(
      'Die Anfrage enthält keine Nachrichten.',
      'unknown',
    );
  }

  const options: ProbeOptions = {
    temperature: request.temperature,
    maxOutputTokens: request.maxOutputTokens,
    systemPrompt: request.systemPrompt,
  };

  const attempts: AttemptReport[] = [];

  for (const provider of configured) {
    if (
      provider !== 'gemini' &&
      provider !== 'groq'
    ) {
      continue;
    }

    if (
      provider === 'gemini' &&
      (await geminiModelChain()).length === 0
    ) {
      const healed = await healGemini();

      if (!healed) {
        continue;
      }
    }

    const result = await runProvider(
      provider,
      messages,
      options,
      attempts,
    );

    if (result) {
      return result;
    }
  }

  const lastAttempt = attempts[attempts.length - 1];

  const kind = lastAttempt
    ? classifyHttpError(
        lastAttempt.status,
        lastAttempt.message ?? '',
      )
    : 'unknown';

  throw new AiError(
    lastAttempt?.message ??
      'Kein verfügbares KI-Modell konnte die Anfrage bearbeiten.',
    kind,
    lastAttempt?.provider,
    attempts,
  );
}

/* =========================================================
   STATUS / DIAGNOSTICS
========================================================= */

export async function getAiStatus() {
  const configured: ProviderId[] = [];

  for (const provider of PROVIDERS) {
    if (await getProviderKey(provider)) {
      configured.push(provider);
    }
  }

  const policy = await loadModelPolicy();

  return {
    configuredProviders: configured,
    geminiPolicyAvailable:
      (policy?.gemini.length ?? 0) > 0,
    geminiApprovedModels:
      (policy?.gemini ?? []).map(model => model.id),
    geminiHealedModel:
      await getHealedModel(),
    providerCooldowns: {
      gemini: Math.max(
        0,
        (providerBlockedUntil.gemini ?? 0) - Date.now(),
      ),
      groq: Math.max(
        0,
        (providerBlockedUntil.groq ?? 0) - Date.now(),
      ),
    },
  };
}

export async function refreshGeminiModelPolicy(): Promise<boolean> {
  const policy = await loadModelPolicy(true);

  return (policy?.gemini.length ?? 0) > 0;
}
