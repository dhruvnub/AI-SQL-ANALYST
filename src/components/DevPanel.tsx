import { ModalFrame } from './ModalFrame';
import React from 'react';
import { X, Terminal } from 'lucide-react';
import { PipelineProgress, PipelineStage } from './PipelineProgress';
import { QueryPlanInspector } from './QueryPlanInspector';
import { SecurityReport, RiskLevel } from '../security/types';
import { QueryPlan } from '../ai/queryPlanner';
import { AIEngineMode } from '../ai/providers/types';

interface DevPanelProps {
  isOpen: boolean;
  onClose: () => void;
  pipelineStage: PipelineStage;
  securityRisk?: RiskLevel;
  executionTimeMs?: number;
  aiEngine?: AIEngineMode;
  question: string;
  plan: QueryPlan | null;
  sql: string;
  securityReport: SecurityReport | null;
  queryError: string | null;
}

export const DevPanel: React.FC<DevPanelProps> = ({
  isOpen,
  onClose,
  pipelineStage,
  securityRisk,
  executionTimeMs,
  aiEngine,
  question,
  plan,
  sql,
  securityReport,
  queryError,
}) => {
  // Global keyboard shortcut: Ctrl+Shift+D
  if (!isOpen) return null;

  return (
    <ModalFrame label="Developer diagnostics" onClose={onClose} className="fixed inset-0 flex justify-end bg-[var(--modal-overlay)]">
      <aside className="diagnostics-sheet">
      
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--surface-border)] bg-[var(--surface-elevated)]">
        <div className="flex items-center space-x-2">
          <Terminal className="h-4 w-4 text-[var(--accent-color)]" />
          <span className="font-semibold text-sm text-[var(--text-primary)] ">
            Developer diagnostics
          </span>
        </div>
        <button
          onClick={onClose}
              aria-label="Close developer diagnostics"
          className="p-1.5 rounded hover:bg-[var(--surface-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        
        {/* Error Block */}
        {queryError && (
          <div className="rounded-lg border border-[var(--error-color)]/30 bg-[var(--error-color)]/10 p-3">
            <h3 className="text-xs font-semibold text-[var(--error-color)] mb-1">Query error</h3>
            <p className="text-xs text-[var(--text-secondary)] font-mono">{queryError}</p>
          </div>
        )}

        {/* Execution */}
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-muted)] mb-3">
            Execution
          </h3>
          <PipelineProgress
            currentStage={pipelineStage}
            securityRisk={securityRisk}
            executionTimeMs={executionTimeMs}
            aiEngine={aiEngine}
          />
        </div>

        {/* Query Plan & SQL Inspector */}
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-muted)] mb-3 mt-4">
            Query plan and validation
          </h3>
          {plan ? (
            <QueryPlanInspector
              question={question}
              plan={plan}
              sql={sql}
              securityReport={securityReport}
            />
          ) : (
            <div className="text-xs text-[var(--text-muted)] p-3 border border-[var(--surface-border)] rounded border-dashed text-center">
              No query plan available for this execution yet.
            </div>
          )}
        </div>
        
      </div>
      </aside>
    </ModalFrame>
  );
};
