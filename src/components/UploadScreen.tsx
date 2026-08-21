import React from 'react';
import { Database, UploadCloud, BarChart2 } from 'lucide-react';

interface UploadScreenProps {
  onLoadDemo: () => void;
  onOpenUpload: () => void;
  isLoadingDataset: boolean;
}

export const UploadScreen: React.FC<UploadScreenProps> = ({
  onLoadDemo,
  onOpenUpload,
  isLoadingDataset,
}) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] max-w-2xl mx-auto text-center px-4">
      <div className="flex items-center justify-center p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--surface-border)] mb-6 shadow-sm">
        <BarChart2 className="h-8 w-8 text-[var(--accent-color)]" />
      </div>

      <h1 className="text-3xl font-semibold text-[var(--text-primary)] tracking-tight mb-3">
        Analyst
      </h1>
      <p className="text-base text-[var(--text-secondary)] mb-10 max-w-md mx-auto">
        Upload your data. Ask questions. Get answers.
      </p>

      <div className="w-full space-y-4">
        <button
          onClick={onOpenUpload}
          className="w-full sm:w-[320px] mx-auto flex flex-col items-center justify-center p-8 rounded-xl border border-dashed border-[var(--surface-border)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] hover:border-[var(--text-muted)] transition-all group cursor-pointer"
        >
          <div className="p-3 rounded-full bg-[var(--bg-main)] border border-[var(--surface-border)] mb-4 group-hover:scale-105 transition-transform">
            <UploadCloud className="h-6 w-6 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors" />
          </div>
          <span className="text-sm font-medium text-[var(--text-primary)] mb-1">
            Upload Dataset
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            Supported formats: CSV
          </span>
        </button>

        <div className="flex items-center justify-center space-x-2 text-xs text-[var(--text-muted)]">
          <span className="h-px w-12 bg-[var(--surface-border)]"></span>
          <span>or</span>
          <span className="h-px w-12 bg-[var(--surface-border)]"></span>
        </div>

        <button
          onClick={onLoadDemo}
          disabled={isLoadingDataset}
          className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-50 inline-flex items-center space-x-1.5"
        >
          <Database className="h-4 w-4" />
          <span>{isLoadingDataset ? 'Loading demo...' : 'Try demo dataset'}</span>
        </button>
      </div>
    </div>
  );
};
