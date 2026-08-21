import React, { useEffect } from 'react';
import { X, Terminal, Cpu, Database, ShieldCheck } from 'lucide-react';
import { PipelineProgress, PipelineStage } from './PipelineProgress';
import { QueryPlanInspector } from './QueryPlanInspector';
import { SecurityReport, RiskLevel } from '../security/types';
import { QueryPlan } from '../ai/queryPlanner';
import { QueryResult } from '../data/dataTypes';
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
  result: QueryResult | null;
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
  result,
  queryError,
}) => {
  // Global keyboard shortcut: Ctrl+Shift+D
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (isOpen) onClose();
        // Since we need a way to open it via hotkey from outside this component, 
        // the actual toggle logic for Ctrl+Shift+D should live in App.tsx. 
        // This effect here is just a safeguard to close it.
      }
      
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[450px] bg-[#0a0a0f] border-l border-[var(--surface-border)] shadow-2xl flex flex-col transform transition-transform duration-300">
      
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--surface-border)] bg-[var(--surface-elevated)]">
        <div className="flex items-center space-x-2">
          <Terminal className="h-4 w-4 text-[var(--accent-color)]" />
          <span className="font-semibold text-[13px] text-[var(--text-primary)] tracking-wide uppercase">
            Developer Diagnostics
          </span>
        </div>
        <button
          onClick={onClose}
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
            <h3 className="text-xs font-bold text-[var(--error-color)] mb-1 uppercase tracking-wider">Internal Error</h3>
            <p className="text-xs text-[var(--text-secondary)] font-mono">{queryError}</p>
          </div>
        )}

        {/* Pipeline Execution */}
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-3">
            Pipeline Execution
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
          <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-3 mt-4">
            AST & Query Plan
          </h3>
          {plan ? (
            <QueryPlanInspector
              question={question}
              plan={plan}
              sql={sql}
              securityReport={securityReport}
              result={result}
            />
          ) : (
            <div className="text-xs text-[var(--text-muted)] p-3 border border-[var(--surface-border)] rounded border-dashed text-center">
              No query plan available for this execution yet.
            </div>
          )}
        </div>
        
      </div>
    </div>
  );
};
