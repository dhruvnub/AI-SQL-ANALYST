export type ProviderType = 'groq' | 'openrouter';

export interface AIModelOption {
  id: string;
  name: string;
  provider: string;
  contextLength?: number;
  isFree?: boolean;
  recommended?: boolean;
}

export const GROQ_MODELS: AIModelOption[] = [
  { id: 'openai/gpt-oss-120b', name: 'OpenAI GPT-OSS 120B (Groq)', provider: 'Groq', recommended: true },
  { id: 'llama-3.3-70b-versatile', name: 'Meta Llama 3.3 70B Versatile', provider: 'Groq' },
  { id: 'llama-3.1-8b-instant', name: 'Meta Llama 3.1 8B Instant', provider: 'Groq' },
  { id: 'mixtral-8x7b-32768', name: 'Mistral Mixtral 8x7B (32k ctx)', provider: 'Groq' },
  { id: 'gemma2-9b-it', name: 'Google Gemma 2 9B IT', provider: 'Groq' },
  { id: 'deepseek-r1-distill-llama-70b', name: 'DeepSeek R1 Distill Llama 70B', provider: 'Groq' },
  { id: 'qwen-2.5-32b', name: 'Qwen 2.5 32B', provider: 'Groq' },
];

export const OPENROUTER_MODELS: AIModelOption[] = [
  { id: 'openrouter/free', name: 'OpenRouter Free Tier (Auto Router)', provider: 'OpenRouter', isFree: true },
  { id: 'google/gemini-2.0-flash-001', name: 'Google Gemini 2.0 Flash', provider: 'Google', isFree: false },
  { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Meta Llama 3.3 70B Instruct', provider: 'Meta', isFree: false },
  { id: 'anthropic/claude-3.5-haiku', name: 'Anthropic Claude 3.5 Haiku', provider: 'Anthropic', isFree: false },
  { id: 'openai/gpt-4o-mini', name: 'OpenAI GPT-4o Mini', provider: 'OpenAI', isFree: false },
  { id: 'deepseek/deepseek-chat', name: 'DeepSeek V3', provider: 'DeepSeek', isFree: false },
];

export type AIEngineMode = 'groq' | 'openrouter' | 'fallback';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMChatOptions {
  model?: string;
  temperature?: number;
  responseFormat?: { type: 'json_object' };
  timeoutMs?: number;
  maxTokens?: number;
}

export interface LLMResponse {
  content: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface AIProvider {
  readonly providerType: ProviderType;
  readonly defaultModel: string;
  getApiKey(): string | null;
  setApiKey(key: string | null): void;
  hasApiKey(): boolean;
  getMaskedApiKey(): string | null;
  getSelectedModel(): string;
  setSelectedModel(modelId: string): void;
  getSupportedModels(): AIModelOption[];
  chatCompletion(messages: LLMMessage[], options?: LLMChatOptions): Promise<LLMResponse>;
  testConnection(testKey?: string, model?: string): Promise<{ success: boolean; message: string; modelName?: string }>;
}

