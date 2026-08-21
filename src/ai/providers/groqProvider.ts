import { AIProvider, AIModelOption, GROQ_MODELS, LLMChatOptions, LLMMessage, LLMResponse, ProviderType } from './types';

const STORAGE_KEY_API_KEY = 'aisql_groq_api_key';
const STORAGE_KEY_MODEL = 'aisql_groq_selected_model';
const DEFAULT_MODEL = 'openai/gpt-oss-120b';

export class GroqProvider implements AIProvider {
  readonly providerType: ProviderType = 'groq';
  readonly defaultModel: string = DEFAULT_MODEL;

  private customApiKey: string | null = null;
  private selectedModel: string = DEFAULT_MODEL;

  constructor() {
    if (typeof window !== 'undefined') {
      const storedKey = localStorage.getItem(STORAGE_KEY_API_KEY);
      if (storedKey) {
        this.customApiKey = storedKey;
      }
      const storedModel = localStorage.getItem(STORAGE_KEY_MODEL);
      if (storedModel && GROQ_MODELS.some((m) => m.id === storedModel)) {
        this.selectedModel = storedModel;
      }
    }
  }

  /**
   * Returns current active API key (from localStorage or Vite env).
   * Stored locally in this browser.
   */
  getApiKey(): string | null {
    if (this.customApiKey) return this.customApiKey;
    const envKey = (import.meta as any).env?.VITE_GROQ_API_KEY;
    if (envKey && typeof envKey === 'string' && envKey.trim().length > 0) {
      return envKey.trim();
    }
    return null;
  }

  /**
   * Sets or clears the browser-local API key.
   */
  setApiKey(key: string | null): void {
    this.customApiKey = key ? key.trim() : null;
    if (typeof window !== 'undefined') {
      if (key && key.trim()) {
        localStorage.setItem(STORAGE_KEY_API_KEY, key.trim());
      } else {
        localStorage.removeItem(STORAGE_KEY_API_KEY);
      }
    }
  }

  hasApiKey(): boolean {
    return this.getApiKey() !== null;
  }

  /**
   * Returns masked API key for UI display (e.g. gsk_••••••••1234).
   */
  getMaskedApiKey(): string | null {
    const key = this.getApiKey();
    if (!key) return null;
    if (key.length <= 8) return '••••••••';
    const start = key.slice(0, 4);
    const end = key.slice(-4);
    return `${start}••••••••${end}`;
  }

  getSelectedModel(): string {
    return this.selectedModel;
  }

  setSelectedModel(modelId: string): void {
    if (GROQ_MODELS.some((m) => m.id === modelId)) {
      this.selectedModel = modelId;
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_MODEL, modelId);
      }
    }
  }

  getSupportedModels(): AIModelOption[] {
    return GROQ_MODELS;
  }

  /**
   * Sends chat completion request to Groq's OpenAI-compatible endpoint with bounded retries on transient errors.
   */
  async chatCompletion(
    messages: LLMMessage[],
    options?: LLMChatOptions
  ): Promise<LLMResponse> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error(
        'Groq API key is missing. Please enter your API key in Settings or configure VITE_GROQ_API_KEY.'
      );
    }

    const model = options?.model || this.selectedModel || DEFAULT_MODEL;
    const temperature = options?.temperature ?? 0.1;
    const timeoutMs = options?.timeoutMs ?? 15000;
    const maxRetries = 1;

    let attempt = 0;
    while (attempt <= maxRetries) {
      attempt++;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages,
            temperature,
            ...(options?.responseFormat ? { response_format: options.responseFormat } : {}),
            ...(options?.maxTokens ? { max_tokens: options.maxTokens } : {}),
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          let errorDetails = `HTTP ${response.status} ${response.statusText}`;
          try {
            const errJson = await response.json();
            if (errJson.error?.message) {
              errorDetails = errJson.error.message;
            }
          } catch {
            // ignore JSON parse error
          }

          if (response.status === 401) {
            throw new Error(`Groq Authentication Failed: Invalid API key. (${errorDetails})`);
          }

          if (response.status === 429) {
            const retryAfterHeader = response.headers.get('retry-after');
            const retryAfterSec = retryAfterHeader ? parseInt(retryAfterHeader, 10) : null;

            if (attempt <= maxRetries && retryAfterSec && retryAfterSec <= 3) {
              await new Promise((r) => setTimeout(r, retryAfterSec * 1000));
              continue;
            }

            const retryNote = retryAfterSec ? ` Please retry in ${retryAfterSec}s.` : '';
            throw new Error(`Groq Rate Limit Exceeded: ${errorDetails}.${retryNote}`);
          }

          if (response.status >= 500 && attempt <= maxRetries) {
            // Transient 5xx error backoff
            await new Promise((r) => setTimeout(r, attempt * 600));
            continue;
          }

          if (response.status >= 500) {
            throw new Error(`Groq Provider Unavailable: The service is temporarily down (${response.status}).`);
          }

          throw new Error(`Groq API error (${response.status}): ${errorDetails}`);
        }

        const data = await response.json();
        const content = data.choices?.[0]?.message?.content || '';

        return {
          content,
          model: data.model || model,
          usage: data.usage
            ? {
                promptTokens: data.usage.prompt_tokens,
                completionTokens: data.usage.completion_tokens,
                totalTokens: data.usage.total_tokens,
              }
            : undefined,
        };
      } catch (err: any) {
        clearTimeout(timeoutId);
        if (err.name === 'AbortError') {
          throw new Error(`Groq request timed out after ${timeoutMs / 1000}s.`);
        }
        if (attempt > maxRetries || err.message?.includes('Authentication Failed') || err.message?.includes('Rate Limit')) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, attempt * 500));
      }
    }

    throw new Error('Groq request failed after retries.');
  }

  /**
   * Tests API key and model connectivity.
   */
  async testConnection(testKey?: string, model?: string): Promise<{ success: boolean; message: string; modelName?: string }> {
    const keyToTest = testKey || this.getApiKey();
    if (!keyToTest) {
      return { success: false, message: 'No Groq API key provided.' };
    }

    const testModel = model || this.selectedModel || DEFAULT_MODEL;

    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${keyToTest}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: testModel,
          messages: [{ role: 'user', content: 'Say "OK"' }],
          max_tokens: 5,
        }),
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        const msg = errJson.error?.message || `HTTP ${response.status} ${response.statusText}`;
        if (response.status === 401) {
          return { success: false, message: `Authentication failed: Invalid API key.` };
        }
        if (response.status === 429) {
          return { success: false, message: `Rate limit or quota exceeded: ${msg}` };
        }
        return { success: false, message: `Connection failed: ${msg}` };
      }

      const matched = GROQ_MODELS.find((m) => m.id === testModel);
      return {
        success: true,
        message: 'Successfully connected to Groq API!',
        modelName: matched?.name || testModel,
      };
    } catch (err: any) {
      return { success: false, message: `Network error: ${err.message}` };
    }
  }
}

export const groqProvider = new GroqProvider();
export default groqProvider;
