import { readPreference, writePreference } from './preferences';
import { AIProvider, ProviderType } from './types';
import groqProvider from './groqProvider';
import openRouterProvider from './openRouterProvider';

const STORAGE_KEY_ACTIVE_PROVIDER = 'aisql_active_provider';

class ProviderManager {
  private activeProviderType: ProviderType = 'groq';

  constructor() {
    if (typeof window !== 'undefined') {
      const stored = readPreference(STORAGE_KEY_ACTIVE_PROVIDER) as ProviderType;
      if (stored === 'groq' || stored === 'openrouter') {
        this.activeProviderType = stored;
      }
    }
  }

  getActiveProviderType(): ProviderType {
    return this.activeProviderType;
  }

  setActiveProviderType(type: ProviderType): void {
    this.activeProviderType = type;
    if (typeof window !== 'undefined') {
      writePreference(STORAGE_KEY_ACTIVE_PROVIDER, type);
    }
  }

  getProvider(type: ProviderType = this.activeProviderType): AIProvider {
    if (type === 'openrouter') {
      return openRouterProvider;
    }
    return groqProvider;
  }

  getActiveProvider(): AIProvider {
    return this.getProvider(this.activeProviderType);
  }

  hasActiveApiKey(): boolean {
    return this.getActiveProvider().hasApiKey();
  }
}

export const providerManager = new ProviderManager();
export default providerManager;
