
import * as SecureStore from 'expo-secure-store';

const TOUR_NAME = 'tour_done';

export type ProviderId = 'gemini' | 'groq' | 'mistral' | 'openrouter';

// Gemini bleibt Nummer eins, Groq ist die einzige Reserve.
export const PROVIDERS: ProviderId[] = ['gemini', 'groq'];

export const PROVIDER_INFO: Record<
  ProviderId,
  { name: string; keyUrl: string; storeKey: string; base: string }
> = {
  gemini: {
    name: 'Google Gemini',
    keyUrl: 'https://aistudio.google.com/apikey',
    storeKey: 'gemini_api_key',
    base: 'https://generativelanguage.googleapis.com/v1beta',
  },
  groq: {
    name: 'Groq',
    keyUrl: 'https://console.groq.com/keys',
    storeKey: 'groq_api_key',
    base: 'https://api.groq.com/openai/v1',
  },
  mistral: {
    name: 'Mistral',
    keyUrl: 'https://console.mistral.ai/api-keys',
    storeKey: 'mistral_api_key',
    base: 'https://api.mistral.ai/v1',
  },
  openrouter: {
    name: 'OpenRouter',
    keyUrl: 'https://openrouter.ai/keys',
    storeKey: 'openrouter_api_key',
    base: 'https://openrouter.ai/api/v1',
  },
};

export async function getProviderKey(
  provider: ProviderId
): Promise<string | null> {
  return SecureStore.getItemAsync(PROVIDER_INFO[provider].storeKey);
}

export async function saveProviderKey(
  provider: ProviderId,
  value: string
): Promise<void> {
  await SecureStore.setItemAsync(
    PROVIDER_INFO[provider].storeKey,
    value.trim()
  );
}

export async function deleteProviderKey(
  provider: ProviderId
): Promise<void> {
  await SecureStore.deleteItemAsync(PROVIDER_INFO[provider].storeKey);
}

export async function getConfiguredProviders(): Promise<ProviderId[]> {
  const out: ProviderId[] = [];

  for (const id of PROVIDERS) {
    if (await getProviderKey(id)) {
      out.push(id);
    }
  }

  return out;
}

export async function hasAnyKey(): Promise<boolean> {
  return (await getConfiguredProviders()).length > 0;
}

// Kompatibilität mit bisherigen Gemini-Aufrufen.
export async function getApiKey(): Promise<string | null> {
  return getProviderKey('gemini');
}

export async function saveApiKey(value: string): Promise<void> {
  await saveProviderKey('gemini', value);
}

export async function deleteApiKey(): Promise<void> {
  await deleteProviderKey('gemini');
}

export async function isTourDone(): Promise<boolean> {
  return (await SecureStore.getItemAsync(TOUR_NAME)) === '1';
}

export async function setTourDone(): Promise<void> {
  await SecureStore.setItemAsync(TOUR_NAME, '1');
}

export type KeyCheck =
  | 'ok'
  | 'invalid'
  | 'limit'
  | 'region'
  | 'network'
  | 'unknown';

async function callGemini(
  path: string,
  key: string,
  body?: unknown
) {
  const res = await fetch(`${PROVIDER_INFO.gemini.base}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'x-goog-api-key': key,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  let status = '';

  if (!res.ok) {
    try {
      const data = await res.json();
      status = data?.error?.status ?? '';
    } catch {
      status = '';
    }
  }

  return { code: res.status, status };
}

function classifyGemini(
  code: number,
  status: string
): KeyCheck {
  if (code >= 200 && code < 300) return 'ok';
  if (code === 429) return 'limit';
  if (status === 'FAILED_PRECONDITION') return 'region';
  if (code === 400 || code === 401 || code === 403) {
    return 'invalid';
  }

  return 'unknown';
}

function classifyOther(code: number): KeyCheck {
  if (code >= 200 && code < 300) return 'ok';
  if (code === 429 || code === 402) return 'limit';
  if (code === 401 || code === 403) return 'invalid';

  return 'unknown';
}

export async function checkApiKey(
  raw: string,
  provider: ProviderId = 'gemini'
): Promise<KeyCheck> {
  const key = raw.trim();

  try {
    if (provider === 'gemini') {
      const first = await callGemini('/models?pageSize=1', key);
      const result = classifyGemini(first.code, first.status);

      if (result !== 'invalid') return result;

      // Zweiter Versuch mit einer kurzen Zählanfrage.
      const second = await callGemini(
        '/models/gemini-3.5-flash-lite:countTokens',
        key,
        {
          contents: [{ parts: [{ text: 'Hallo' }] }],
        }
      );

      return classifyGemini(second.code, second.status);
    }

    // Groq: Modellliste. Die übrigen Anbieter bleiben vorbereitet.
    const path = provider === 'openrouter' ? '/key' : '/models';

    const res = await fetch(
      `${PROVIDER_INFO[provider].base}${path}`,
      {
        headers: {
          Authorization: `Bearer ${key}`,
        },
      }
    );

    return classifyOther(res.status);
  } catch {
    return 'network';
  }
}
