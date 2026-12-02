import React from 'react';
import {
  MessageSquare,
  ListChecks,
  FileCode2,
  Terminal,
  ShieldCheck,
  Database,
  BarChart3,
  CheckCircle2,
  Loader2,
  AlertOctagon,
} from 'lucide-react';
import { RiskLevel } from '../security/types';
import { AIEngineMode } from '../ai/providers/types';

export type PipelineStage =
  | 'idle'
  | 'understanding'
  | 'planning'
  | 'ambiguous_blocked'
  | 'semantic_blocked'
  | 'generating_sql'
  | 'sql_fidelity_blocked'
  | 'validating_security'
  | 'security_blocked'
  | 'executing_sqlite'
  | 'generating_insights'
  | 'complete'
  | 'blocked'
  | 'error';

interface PipelineProgressProps {
  currentStage: PipelineStage;
  securityRisk?: RiskLevel;
  executionTimeMs?: number;
  aiEngine?: AIEngineMode;
  blockedReason?: string;
}

export const PipelineProgress: React.FC<PipelineProgressProps> = ({
  currentStage,
  securityRisk,
  executionTimeMs,
  aiEngine = 'groq',
}) => {
  if (currentStage === 'idle') return null;

  const isBlockedOverall =
    currentStage === 'blocked' ||
    currentStage === 'ambiguous_blocked' ||
    currentStage === 'semantic_blocked' ||
    currentStage === 'sql_fidelity_blocked' ||
    currentStage === 'security_blocked' ||
    currentStage === 'error';

  const steps = [
    {
      id: 'input',
      name: 'Natural Language',
      icon: MessageSquare,
      getStatus: () => ({ status: 'done', label: 'Done' }),
    },
    {
      id: 'ai',
      name: aiEngine === 'groq' ? 'Groq LPU' : aiEngine === 'openrouter' ? 'OpenRouter AI' : 'AST Engine',
      icon: ListChecks,
      getStatus: () => {
        if (currentStage === 'understanding' || currentStage === 'planning') {
          return { status: 'active', label: 'Planning' };
        }
        return { status: 'done', label: 'Processed' };
      },
    },
    {
      id: 'plan',
      name: 'Query Plan & Semantic Gate',
      icon: FileCode2,
      getStatus: () => {
        if (currentStage === 'ambiguous_blocked') {
          return { status: 'blocked', label: 'AMBIGUOUS' };
        }
        if (currentStage === 'semantic_blocked') {
          return { status: 'blocked', label: 'Fidelity Violation' };
        }
        if (currentStage === 'error') {
          return { status: 'blocked', label: 'ERROR' };
        }
        if (currentStage === 'understanding' || currentStage === 'planning') {
          return { status: 'waiting', label: 'Waiting' };
        }
        return { status: 'done', label: 'Validated' };
      },
    },
    {
      id: 'sql',
      name: 'SQL Generator',
      icon: Terminal,
      getStatus: () => {
        if (currentStage === 'sql_fidelity_blocked') {
          return { status: 'blocked', label: 'Fidelity Divergence' };
        }
        if (
          isBlockedOverall &&
          ['ambiguous_blocked', 'semantic_blocked', 'error'].includes(currentStage)
        ) {
          return { status: 'skipped', label: 'NOT RUN' };
        }
        if (['idle', 'understanding', 'planning'].includes(currentStage)) {
          return { status: 'waiting', label: 'Waiting' };
        }
        if (currentStage === 'generating_sql') {
          return { status: 'active', label: 'Compiling' };
        }
        return { status: 'done', label: 'Compiled' };
      },
    },
    {
      id: 'security',
      name: 'Security AST',
      icon: ShieldCheck,
      getStatus: () => {
        if (currentStage === 'security_blocked' || currentStage === 'blocked') {
          return { status: 'blocked', label: 'REJECTED' };
        }
        if (
          isBlockedOverall &&
          ['ambiguous_blocked', 'semantic_blocked', 'sql_fidelity_blocked', 'error'].includes(currentStage)
        ) {
          return { status: 'skipped', label: 'NOT RUN' };
        }
        if (['idle', 'understanding', 'planning', 'generating_sql'].includes(currentStage)) {
          return { status: 'waiting', label: 'Waiting' };
        }
        if (currentStage === 'validating_security') {
          return { status: 'active', label: 'Verifying' };
        }
        return { status: 'done', label: 'Verified SAFE' };
      },
    },
    {
      id: 'sqlite',
      name: 'SQLite WASM',
      icon: Database,
      getStatus: () => {
        if (isBlockedOverall) {
          return { status: 'skipped', label: 'NOT RUN' };
        }
        if (['idle', 'understanding', 'planning', 'generating_sql', 'validating_security'].includes(currentStage)) {
          return { status: 'waiting', label: 'Waiting' };
        }
        if (currentStage === 'executing_sqlite') {
          return { status: 'active', label: 'Executing' };
        }
        return { status: 'done', label: 'Executed' };
      },
    },
    {
      id: 'analytics',
      name: 'Analytics & Insights',
      icon: BarChart3,
      getStatus: () => {
        if (isBlockedOverall) {
          return { status: 'skipped', label: 'NOT RUN' };
        }
        if (currentStage === 'generating_insights') {
          return { status: 'active', label: 'Synthesizing' };
        }
        if (currentStage === 'complete') {
          return { status: 'done', label: 'Complete' };
        }
        return { status: 'waiting', label: 'Waiting' };
      },
    },
  ];

  return (
    <div className="pipeline-panel">
      <div className="pipeline-heading">
        <h4>Execution steps</h4>
        {currentStage === 'complete' && executionTimeMs !== undefined && <span>{executionTimeMs} ms</span>}
        {isBlockedOverall && <span className="form-error">Blocked{securityRisk ? ' · ' + securityRisk.toLowerCase() : ''}</span>}
      </div>
      <ol className="pipeline-steps">
        {steps.map(step => {
          const { status, label } = step.getStatus();
          const Icon = status === 'active' ? Loader2 : status === 'blocked' ? AlertOctagon : status === 'done' ? CheckCircle2 : step.icon;
          const statusLabel = /^[A-Z0-9 ]+$/.test(label) && label !== 'SQLITE' ? label[0] + label.slice(1).toLowerCase() : label;
          return (
            <li key={step.id} data-status={status}>
              <Icon aria-hidden="true" className={status === 'active' ? 'animate-spin' : undefined} />
              <span>{step.name}</span>
              <small>{statusLabel}</small>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
