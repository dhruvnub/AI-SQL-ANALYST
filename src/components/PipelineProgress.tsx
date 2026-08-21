import React from 'react';
import {
  MessageSquare,
  Sparkles,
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
      icon: Sparkles,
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
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between mb-3 border-b border-slate-800/80 pb-2">
        <div className="flex items-center space-x-2">
          <div className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Execution Pipeline
          </span>
        </div>

        <div className="flex items-center space-x-2 text-xs">
          {currentStage === 'complete' && executionTimeMs !== undefined && (
            <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-400 border border-emerald-500/20">
              SQLite: {executionTimeMs}ms
            </span>
          )}
          {isBlockedOverall && (
            <span className="inline-flex items-center space-x-1 rounded bg-rose-500/10 px-2 py-0.5 text-[11px] font-bold text-rose-400 border border-rose-500/30">
              <AlertOctagon className="h-3 w-3" />
              <span>BLOCKED: {securityRisk || 'REJECTED'}</span>
            </span>
          )}
        </div>
      </div>

      {/* Progress Steps Horizon */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {steps.map((step) => {
          const Icon = step.icon;
          const { status, label } = step.getStatus();

          let statusClass = 'border-slate-800 bg-slate-950/40 text-slate-500';
          let iconColor = 'text-slate-500';

          if (status === 'blocked') {
            statusClass = 'border-rose-500/50 bg-rose-500/10 text-rose-300 shadow-glow-danger';
            iconColor = 'text-rose-400';
          } else if (status === 'skipped') {
            statusClass = 'border-slate-800/40 bg-slate-950/20 text-slate-600 line-through';
            iconColor = 'text-slate-600';
          } else if (status === 'done') {
            statusClass = 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300';
            iconColor = 'text-emerald-400';
          } else if (status === 'active') {
            statusClass = 'border-indigo-500 bg-indigo-500/15 text-white shadow-glow-primary animate-pulse-subtle';
            iconColor = 'text-indigo-400';
          }

          return (
            <div
              key={step.id}
              className={`flex items-center space-x-2 rounded-lg border p-2 text-xs transition-all ${statusClass}`}
            >
              <div className="shrink-0">
                {status === 'active' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                ) : status === 'blocked' ? (
                  <AlertOctagon className="h-4 w-4 text-rose-400" />
                ) : status === 'done' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Icon className={`h-4 w-4 ${iconColor}`} />
                )}
              </div>
              <div className="min-w-0 flex-1 truncate">
                <span className="block font-medium truncate">{step.name}</span>
                <span className="text-[10px] opacity-75 font-mono">
                  {label}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
