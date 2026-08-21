import { AIProvider, AIModelOption, OPENROUTER_MODELS, LLMChatOptions, LLMMessage, LLMResponse, ProviderType } from './types';

const STORAGE_KEY_API_KEY = 'aisql_openrouter_api_key';
const STORAGE_KEY_MODEL = 'aisql_openrouter_selected_model';
const DEFAULT_MODEL = 'openrouter/free';

export class OpenRouterProvider implements AIProvider {
  readonly providerType: ProviderType = 'openrouter';
  readonly defaultModel: string = DEFAULT_MODEL;

  private customApiKey: string | null = null;
  private selectedModel: string = DEFAULT_MODEL;

  constructor() {
    // Load from browser-local storage if present
    if (typeof window !== 'undefined') {
      const storedKey = localStorage.getItem(STORAGE_KEY_API_KEY);
      if (storedKey) {
        this.customApiKey = storedKey;
      }
      const storedModel = localStorage.getItem(STORAGE_KEY_MODEL);
      if (storedModel && OPENROUTER_MODELS.some((m) => m.id === storedModel)) {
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
    const envKey = (import.meta as any).env?.VITE_OPENROUTER_API_KEY;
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

  /**
   * Returns masked API key for UI display (e.g. sk-or-v1-••••••••1234).
   */
  getMaskedApiKey(): string | null {
    const key = this.getApiKey();
    if (!key) return null;
    if (key.length <= 8) return '••••••••';
    const start = key.slice(0, 7);
    const end = key.slice(-4);
    return `${start}••••••••${end}`;
  }

  hasApiKey(): boolean {
    return this.getApiKey() !== null;
  }

  getSelectedModel(): string {
    return this.selectedModel;
  }

  setSelectedModel(modelId: string): void {
    if (OPENROUTER_MODELS.some((m) => m.id === modelId)) {
      this.selectedModel = modelId;
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_MODEL, modelId);
      }
    }
  }

  getSupportedModels(): AIModelOption[] {
    return OPENROUTER_MODELS;
  }

  /**
   * Sends chat completion request to OpenRouter API.
   */
  async chatCompletion(
    messages: LLMMessage[],
    options?: LLMChatOptions
  ): Promise<LLMResponse> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error(
        'OpenRouter API key is missing. Please enter your API key in Settings or configure VITE_OPENROUTER_API_KEY.'
      );
    }

    const model = options?.model || this.selectedModel || 'openrouter/free';
    const temperature = options?.temperature ?? 0.1;
    const timeoutMs = options?.timeoutMs ?? 15000;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';

    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': origin,
          'X-Title': 'AI SQL Analyst',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          ...(options?.responseFormat ? { response_format: options.responseFormat } : {}),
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
        } catch (e) {
          // ignore parse error
        }

        if (response.status === 401) {
          throw new Error(`OpenRouter Authentication Failed: Invalid API key. (${errorDetails})`);
        }
        if (response.status === 429) {
          throw new Error(`OpenRouter Rate Limit Exceeded or Quota Exhausted: ${errorDetails}`);
        }
        throw new Error(`OpenRouter API error (${response.status}): ${errorDetails}`);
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
        throw new Error(`OpenRouter request timed out after ${timeoutMs / 1000}s.`);
      }
      throw err;
    }
  }

  /**
   * Tests API key and model connectivity.
   */
  async testConnection(testKey?: string, model?: string): Promise<{ success: boolean; message: string; modelName?: string }> {
    const keyToTest = testKey || this.getApiKey();
    if (!keyToTest) {
      return { success: false, message: 'No API key provided.' };
    }

    const testModel = model || this.selectedModel || 'openrouter/free';

    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${keyToTest}`,
          'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173',
          'X-Title': 'AI SQL Analyst',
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
        return { success: false, message: `Connection failed: ${msg}` };
      }

      const data = await response.json();
      const matched = OPENROUTER_MODELS.find((m) => m.id === testModel);
      return {
        success: true,
        message: 'Successfully connected to OpenRouter API!',
        modelName: matched?.name || testModel,
      };
    } catch (err: any) {
      return { success: false, message: `Network error: ${err.message}` };
    }
  }
}

export const openRouterProvider = new OpenRouterProvider();
export default openRouterProvider;
