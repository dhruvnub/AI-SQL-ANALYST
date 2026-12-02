import { ModalFrame } from './ModalFrame';
import React, { useState } from 'react';
import { ArrowUpRight, Loader2, Plug, Trash2, X } from 'lucide-react';
import providerManager from '../ai/providers/providerManager';
import { ProviderType } from '../ai/providers/types';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsSaved: () => void;
  onOpenDiagnostics: () => void;
  onOpenSecurityDemo: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onSettingsSaved,
  onOpenDiagnostics,
  onOpenSecurityDemo,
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

  const providerName = isGroq ? 'Groq' : 'OpenRouter';

  return (
    <ModalFrame label="AI engine settings" onClose={onClose} className="dialog-overlay">
      <section className="dialog-sheet settings-sheet">
        <header className="dialog-heading">
          <div><h2>Provider settings</h2><p>Choose how questions are planned</p></div>
          <button type="button" className="icon-button" aria-label="Close settings" onClick={onClose}><X aria-hidden="true" /></button>
        </header>
        <div className="settings-content">
          <div className="settings-note">
            <h3>Cloud planning</h3>
            <p>A personal key enables cloud planning for this tab. Your question and schema go to the provider. Imported cells and query results stay in the browser.</p>
          </div>
          <fieldset className="settings-field">
            <legend>Provider</legend>
            <div className="provider-options">
              <button type="button" className="ui-button ui-button--secondary" aria-pressed={isGroq} onClick={() => handleTabChange('groq')}>Groq</button>
              <button type="button" className="ui-button ui-button--secondary" aria-pressed={!isGroq} onClick={() => handleTabChange('openrouter')}>OpenRouter (Optional)</button>
            </div>
          </fieldset>
          <div className="settings-field">
            <div className="settings-field-label">
              <label htmlFor="provider-key">{providerName} API Key:</label>
              <a className="plain-action" href={isGroq ? 'https://console.groq.com/keys' : 'https://openrouter.ai/keys'}
                target="_blank" rel="noreferrer">Get a key <ArrowUpRight aria-hidden="true" /></a>
            </div>
            <div className="key-entry">
              <input id="provider-key" type="password" autoComplete="off" value={apiKey}
                placeholder="Enter a personal key" onChange={event => { setApiKey(event.target.value); setTestResult(null); }} />
              {apiKey && <button type="button" className="icon-button" title="Remove Key" aria-label="Remove key" onClick={handleRemoveKey}><Trash2 aria-hidden="true" /></button>}
            </div>
            {currentProvider.getMaskedApiKey() && <small>Active key {currentProvider.getMaskedApiKey()}</small>}
          </div>
          <div className="settings-field">
            <label htmlFor="provider-model">Model</label>
            <select id="provider-model" className="ui-select" value={selectedModel}
              onChange={event => { setSelectedModel(event.target.value); setTestResult(null); }}>
              {supportedModels.map(model => <option key={model.id} value={model.id}>{model.name}{model.isFree ? ' · Free' : ''}</option>)}
            </select>
          </div>
          <div>
            <button type="button" className="ui-button ui-button--secondary ui-button--small" onClick={handleTestConnection}
              disabled={isTesting || (!apiKey.trim() && !currentProvider.getApiKey())}>
              {isTesting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plug aria-hidden="true" />}
              {isTesting ? 'Testing connection…' : 'Test connection'}
            </button>
            {testResult && <p role="status" className={testResult.success ? 'settings-success' : 'form-error'}>{testResult.message}{testResult.modelName && ' · ' + testResult.modelName}</p>}
          </div>
          <div className="settings-links">
            <button type="button" className="plain-action" onClick={onOpenDiagnostics}>Developer diagnostics</button>
            <button type="button" className="plain-action" onClick={onOpenSecurityDemo}>SQL validation demo</button>
          </div>
        </div>
        <footer className="dialog-footer">
          <span className="settings-success" role="status">{saveSuccess ? 'Settings saved' : ''}</span>
          <button type="button" className="ui-button ui-button--secondary" onClick={onClose}>Close</button>
          <button type="button" className="ui-button ui-button--primary" onClick={handleSave}>Save Settings</button>
        </footer>
      </section>
    </ModalFrame>
  );
};
