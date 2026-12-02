import { ModalFrame } from './ModalFrame';
import React from 'react';
import {
  History,
  X,
  Play,
  Trash2,
  CheckCircle2,
  AlertOctagon,
  XCircle,
} from 'lucide-react';

export interface HistoryItem {
  id: string;
  question: string;
  sql: string;
  timestamp: Date;
  executionTimeMs?: number;
  status: 'SUCCESS' | 'BLOCKED' | 'ERROR';
  rowCount?: number;
}

interface QueryHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  history: HistoryItem[];
  onReplay: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}

export const QueryHistoryDrawer: React.FC<QueryHistoryDrawerProps> = ({
  isOpen,
  onClose,
  history,
  onReplay,
  onDelete,
  onClear,
}) => {
  if (!isOpen) return null;

  return (
    <ModalFrame label="Query history" onClose={onClose} className="fixed inset-0 z-50 flex justify-end bg-[var(--modal-overlay)]">
      <div className="relative w-full max-w-md bg-[var(--surface-elevated)] border-l border-[var(--surface-border)] p-6 flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--surface-border)] pb-4 shrink-0">
          <div className="flex items-center space-x-2.5">
            <History className="h-5 w-5 text-[var(--accent-color)]" />
            <h2 className="text-base font-semibold text-[var(--text-primary)] ">
              Query history
            </h2>
            <span className="rounded bg-[var(--surface-card)] px-2 py-0.5 text-xs text-[var(--text-muted)] font-mono">
              {history.length}
            </span>
          </div>

          <div className="flex items-center space-x-2">
            {history.length > 0 && (
              <button
                onClick={onClear}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--error-color)] transition-colors p-1"
                title="Clear all history"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close query history"
              className="p-1 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* History List */}
        <div className="flex-1 overflow-y-auto py-4 space-y-3">
          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center text-[var(--text-muted)]">
              <History className="h-10 w-10 mb-2 opacity-30" />
              <p className="text-xs">No queries executed yet.</p>
              <p className="text-xs text-[var(--text-muted)] opacity-70 mt-1">
                Your natural-language and SQL queries will appear here.
              </p>
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] p-3.5 space-y-2 hover:border-[var(--text-muted)] transition-colors group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center space-x-1.5">
                    {item.status === 'SUCCESS' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success-color)] shrink-0" />
                    ) : item.status === 'BLOCKED' ? (
                      <AlertOctagon className="h-3.5 w-3.5 text-[var(--error-color)] shrink-0" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-[var(--warning-color)] shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-[var(--text-primary)] line-clamp-1">
                      {item.question}
                    </span>
                  </div>

                  <button
                    onClick={() => onDelete(item.id)}
                    className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--error-color)] transition-opacity p-0.5"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                {/* SQL snippet */}
                <div className="rounded bg-[var(--bg-main)] p-2 font-mono text-xs text-[var(--text-secondary)] overflow-x-auto truncate border border-[var(--surface-border)]/50">
                  {item.sql}
                </div>

                {/* Meta details & Replay */}
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pt-1">
                  <div className="flex items-center space-x-2">
                    <span>{new Date(item.timestamp).toLocaleTimeString()}</span>
                    {item.executionTimeMs !== undefined && (
                      <span className="font-mono text-[var(--success-color)]">
                        {item.executionTimeMs}ms
                      </span>
                    )}
                    {item.rowCount !== undefined && (
                      <span>{item.rowCount} rows</span>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      onReplay(item);
                      onClose();
                    }}
                    className="inline-flex items-center space-x-1 rounded bg-[var(--accent-subtle)] px-2 py-0.5 font-semibold text-[var(--accent-color)] hover:bg-[var(--accent-color)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <Play className="h-2.5 w-2.5" />
                    <span>Replay</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ModalFrame>
  );
};
