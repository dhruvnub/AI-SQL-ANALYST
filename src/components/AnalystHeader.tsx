import React from 'react';
import {
  BarChart2,
  History,
  Settings,
  UploadCloud,
  Database,
  ChevronDown
} from 'lucide-react';
import { DatasetMetadata } from '../data/dataTypes';

interface AnalystHeaderProps {
  dataset: DatasetMetadata | null;
  onOpenUpload: () => void;
  onOpenSchema: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
}

export const AnalystHeader: React.FC<AnalystHeaderProps> = ({
  dataset,
  onOpenUpload,
  onOpenSchema,
  onOpenHistory,
  onOpenSettings,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-[var(--surface-border)] bg-[var(--bg-main)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        
        {/* Left: Brand */}
        <div className="flex items-center space-x-2">
          <div className="flex items-center justify-center p-1.5 rounded bg-[var(--surface-card)] border border-[var(--surface-border)]">
            <BarChart2 className="h-4 w-4 text-[var(--accent-color)]" />
          </div>
          <span className="font-sans text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            Analyst
          </span>
        </div>

        {/* Center: Active Dataset */}
        {dataset && (
          <button
            onClick={onOpenSchema}
            className="flex items-center space-x-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] transition-colors max-w-[130px] sm:max-w-xs md:max-w-md"
          >
            <Database className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">{dataset.name}</span>
            <span className="hidden sm:inline text-[var(--text-muted)] px-1 shrink-0">·</span>
            <span className="hidden sm:inline shrink-0">{dataset.totalRows.toLocaleString()} rows</span>
            <ChevronDown className="h-3 w-3 shrink-0 ml-1 opacity-50" />
          </button>
        )}

        {/* Right: Actions */}
        <div className="flex items-center space-x-1 text-[var(--text-secondary)]">
          <button
            onClick={onOpenHistory}
            className="p-2 rounded-md hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] transition-colors"
            title="Query History"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            onClick={onOpenUpload}
            className="p-2 rounded-md hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] transition-colors"
            title="Upload Dataset"
          >
            <UploadCloud className="h-4 w-4" />
          </button>
          <button
            onClick={onOpenSettings}
            className="p-2 rounded-md hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] transition-colors"
            title="Settings & Dev Panel"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>

      </div>
    </header>
  );
};
