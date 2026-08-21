import React, { useState } from 'react';
import {
  Settings,
  X,
  Key,
  Cpu,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Trash2,
  ExternalLink,
  ShieldAlert,
  Layers,
} from 'lucide-react';
import providerManager from '../ai/providers/providerManager';
import { ProviderType } from '../ai/providers/types';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsSaved: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onSettingsSaved,
}) => {
  const [activeTab, setActiveTab] = useState<ProviderType>(providerManager.getActiveProviderType());

  const currentProvider = providerManager.getProvider(activeTab);
  const [apiKey, setApiKey] = useState(currentProvider.getApiKey() || '');
  const [selectedModel, setSelectedModel] = useState(currentProvider.getSelectedModel());
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; modelName?: string } | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  if (!isOpen) return null;

  const handleTabChange = (type: ProviderType) => {
    setActiveTab(type);
    const p = providerManager.getProvider(type);
    setApiKey(p.getApiKey() || '');
    setSelectedModel(p.getSelectedModel());
    setTestResult(null);
  };

  const handleSave = () => {
    providerManager.setActiveProviderType(activeTab);
    const p = providerManager.getProvider(activeTab);
    p.setApiKey(apiKey.trim() || null);
    p.setSelectedModel(selectedModel);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
    onSettingsSaved();
  };

  const handleRemoveKey = () => {
    const p = providerManager.getProvider(activeTab);
    p.setApiKey(null);
    setApiKey('');
    setTestResult(null);
    onSettingsSaved();
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const p = providerManager.getProvider(activeTab);
      const res = await p.testConnection(apiKey.trim() || undefined, selectedModel);
      setTestResult(res);
    } catch (err: any) {
      setTestResult({ success: false, message: err.message });
    } finally {
      setIsTesting(false);
    }
  };

  const isGroq = activeTab === 'groq';
  const supportedModels = currentProvider.getSupportedModels();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--surface-border)] pb-4">
          <div className="flex items-center space-x-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--accent-color)] border border-[var(--surface-border)]">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
                AI Engine & Provider Settings
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Configure Groq or OpenRouter for intelligent QueryPlan generation
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Security / Privacy Notice */}
        <div className="flex items-start space-x-2.5 rounded-xl border border-[var(--warning-color)]/30 bg-[var(--warning-color)]/10 p-3.5 text-xs text-[var(--warning-color)]">
          <ShieldAlert className="h-4 w-4 text-[var(--warning-color)] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              Stored locally in this browser.
            </p>
            <p className="opacity-80 leading-relaxed text-[11px]">
              API keys entered here are stored in your browser's local storage for your sessions. Keys are sent directly from your browser to the official provider endpoint ({isGroq ? 'api.groq.com' : 'openrouter.ai'}) and never to third parties.
            </p>
          </div>
        </div>

        {/* Provider Selection Tabs */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[var(--text-primary)] flex items-center space-x-1.5">
            <Layers className="h-3.5 w-3.5 text-[var(--accent-color)]" />
            <span>AI Provider:</span>
          </label>
          <div className="grid grid-cols-2 gap-2 p-1 bg-[var(--bg-main)] rounded-xl border border-[var(--surface-border)]">
            <button
              type="button"
              onClick={() => handleTabChange('groq')}
              className={`flex items-center justify-center space-x-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                isGroq
                  ? 'bg-[var(--surface-elevated)] border border-[var(--surface-border)] text-[var(--text-primary)] shadow-md'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:bg-[var(--surface-card)]'
              }`}
            >
              <span>Groq (Primary)</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-subtle)] text-[var(--accent-color)] border border-[var(--surface-border)]">Fast</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('openrouter')}
              className={`flex items-center justify-center space-x-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                !isGroq
                  ? 'bg-[var(--surface-elevated)] border border-[var(--surface-border)] text-[var(--text-primary)] shadow-md'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:bg-[var(--surface-card)]'
              }`}
            >
              <span>OpenRouter (Optional)</span>
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="space-y-4">
          {/* API Key Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-[var(--text-primary)] flex items-center space-x-1.5">
                <Key className="h-3.5 w-3.5 text-[var(--accent-color)]" />
                <span>{isGroq ? 'Groq' : 'OpenRouter'} API Key:</span>
              </label>
              <a
                href={isGroq ? 'https://console.groq.com/keys' : 'https://openrouter.ai/keys'}
                target="_blank"
                rel="noreferrer"
                className="text-[var(--accent-color)] hover:opacity-80 inline-flex items-center space-x-1"
              >
                <span>Get {isGroq ? 'Groq' : 'OpenRouter'} Key</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="relative">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setTestResult(null);
                }}
                placeholder={isGroq ? 'gsk_...' : 'sk-or-v1-...'}
                className="w-full rounded-xl border border-[var(--surface-border)] bg-[var(--bg-main)] px-3.5 py-2.5 font-mono text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-muted)] focus:outline-none"
              />
              {apiKey && (
                <button
                  type="button"
                  onClick={handleRemoveKey}
                  className="absolute right-2.5 top-2.5 text-[var(--text-muted)] hover:text-[var(--error-color)] p-1"
                  title="Remove Key"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {currentProvider.getMaskedApiKey() && (
              <p className="text-[11px] text-[var(--text-muted)] font-mono">
                Active Key: {currentProvider.getMaskedApiKey()}
              </p>
            )}
          </div>

          {/* Model Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--text-primary)] flex items-center space-x-1.5">
              <Cpu className="h-3.5 w-3.5 text-[var(--accent-color)]" />
              <span>AI Model:</span>
            </label>

            <select
              value={selectedModel}
              onChange={(e) => {
                setSelectedModel(e.target.value);
                setTestResult(null);
              }}
              className="w-full rounded-xl border border-[var(--surface-border)] bg-[var(--bg-main)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--text-muted)] focus:outline-none font-sans"
            >
              {supportedModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.recommended ? '★ (Recommended)' : m.isFree ? '(Free Tier)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Test Connection Button & Result */}
          <div className="pt-1">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={isTesting || (!apiKey.trim() && !currentProvider.getApiKey())}
              className="inline-flex items-center space-x-2 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] disabled:opacity-50 transition-all"
            >
              {isTesting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-color)]" />
                  <span>Testing Connection...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-color)]" />
                  <span>Test Connection</span>
                </>
              )}
            </button>

            {testResult && (
              <div
                className={`mt-2 rounded-lg p-3 text-xs flex items-start space-x-2 ${
                  testResult.success
                    ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border border-rose-500/30 bg-rose-500/10 text-rose-300'
                }`}
              >
                {testResult.success ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-slate-800 pt-4">
          <div className="text-xs text-slate-400">
            {saveSuccess && <span className="text-emerald-400 font-semibold">Settings saved!</span>}
          </div>

          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors"
            >
              Close
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 px-5 py-2 text-xs font-semibold text-white shadow-glow-primary hover:from-orange-500 hover:to-amber-500 transition-all active:scale-95"
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
