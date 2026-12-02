import { ChartNoAxesColumn, ChevronDown, Database, FileUp, History, Settings2 } from 'lucide-react';
import type { DatasetMetadata } from '../data/dataTypes';

interface AnalystHeaderProps {
  dataset: DatasetMetadata | null;
  onOpenUpload: () => void;
  onOpenSchema: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
}

export function AnalystHeader({ dataset, onOpenUpload, onOpenSchema, onOpenHistory, onOpenSettings }: AnalystHeaderProps) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <div className="app-wordmark"><ChartNoAxesColumn aria-hidden="true" /> AI SQL Analyst</div>
        {dataset && (
          <button className="dataset-control" type="button" onClick={event => { event.currentTarget.focus(); onOpenSchema(); }}>
            <Database aria-hidden="true" /><span>{dataset.name}</span>
            <small>{dataset.totalRows.toLocaleString()} rows</small><ChevronDown aria-hidden="true" />
          </button>
        )}
        <nav className="header-actions" aria-label="Workspace tools">
          <button className="header-action" type="button" title="Query History" aria-label="Query History" onClick={event => { event.currentTarget.focus(); onOpenHistory(); }}>
            <History aria-hidden="true" /><span>History</span>
          </button>
          <button className="header-action" type="button" title="Upload Dataset" aria-label="Upload Dataset" onClick={event => { event.currentTarget.focus(); onOpenUpload(); }}>
            <FileUp aria-hidden="true" /><span>Upload</span>
          </button>
          <button className="header-action" type="button" title="Settings & Dev Panel" aria-label="Settings" onClick={event => { event.currentTarget.focus(); onOpenSettings(); }}>
            <Settings2 aria-hidden="true" /><span>Settings</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
