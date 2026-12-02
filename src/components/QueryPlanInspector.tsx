import React, { useState } from 'react';
import {
  Cpu,
  Layers,
  Database,
  Calendar,
  Filter,
  ShieldCheck,
  TrendingUp,
  Sliders,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { QueryPlan } from '../ai/queryPlanner';
import { SecurityReport } from '../security/types';

interface QueryPlanInspectorProps {
  question: string;
  plan: QueryPlan | null;
  sql: string;
  securityReport: SecurityReport | null;

}

export const QueryPlanInspector: React.FC<QueryPlanInspectorProps> = ({
  question,
  plan,
  sql,
  securityReport,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  if (!plan) return null;

  return (
    <div className="rounded-xl border border-[var(--surface-border)] bg-[var(--bg-main)] overflow-hidden mb-6 transition-colors duration-300">
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="plan-toggle">
        <Cpu aria-hidden="true" />
        <span><strong>Query plan</strong><small>{plan.generatedBy === 'openrouter' ? 'OpenRouter' : plan.generatedBy === 'groq' ? 'Groq' : 'Local planner'}</small></span>
        {isOpen ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
      </button>

      {/* Expanded Metadata Content */}
      {isOpen && (
        <div className="p-5 space-y-5 text-xs text-[var(--text-primary)] bg-[var(--bg-main)] divide-y divide-[var(--surface-border)]">
          {/* 1. Question & Semantic Intent */}
          <div className="grid grid-cols-1  gap-4 pt-1">
            <div className="space-y-1 ">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                User Question
              </span>
              <p className="font-medium text-[var(--text-primary)] bg-[var(--bg-main)] px-3 py-2 rounded-lg border border-[var(--surface-border)]">
                "{question}"
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--accent-color)]" /> Semantic Intent
              </span>
              <div className="bg-[var(--bg-main)] px-3 py-2 rounded-lg border border-[var(--surface-border)] flex items-center justify-between">
                <span className="font-mono font-semibold text-[var(--accent-color)] ">{plan.intent}</span>
                <span className="text-xs text-[var(--text-secondary)]">Entity: {plan.entity || 'N/A'}</span>
              </div>
            </div>
          </div>

          {/* 2. Target Tables, Dimensions & Group By */}
          <div className="grid grid-cols-1   gap-4 pt-4">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[var(--accent-color)]" /> Target Tables
              </span>
              <div className="bg-[var(--bg-main)] p-3 rounded-lg border border-[var(--surface-border)] space-y-1">
                {plan.tables.map((t) => (
                  <div key={t} className="font-mono text-[var(--accent-color)] font-semibold">
                    • {t}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[var(--accent-color)]" /> Dimensions
              </span>
              <div className="bg-[var(--bg-main)] p-3 rounded-lg border border-[var(--surface-border)] space-y-1">
                {plan.dimensions && plan.dimensions.length > 0 ? (
                  plan.dimensions.map((d, i) => (
                    <div key={i} className="flex items-center justify-between font-mono text-[var(--accent-color)]">
                      <span>• {d.field}</span>
                      {d.alias && d.alias !== d.field && (
                        <span className="text-xs text-[var(--text-secondary)]">AS {d.alias}</span>
                      )}
                    </div>
                  ))
                ) : (
                  <span className="text-[var(--text-secondary)] italic">None (Global Aggregate)</span>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--accent-color)]" /> Group By & Limit
              </span>
              <div className="bg-[var(--bg-main)] p-3 rounded-lg border border-[var(--surface-border)] space-y-1">
                <div className="text-[var(--text-primary)] font-mono">
                  Group By: {plan.groupBy && plan.groupBy.length > 0 ? plan.groupBy.join(', ') : 'None'}
                </div>
                <div className="text-[var(--text-primary)] font-mono">
                  Limit: {plan.limit !== undefined ? (
                    <span className="text-[var(--warning-color)] font-semibold">{plan.limit} (Explicit)</span>
                  ) : (
                    <span className="text-[var(--success-color)]">None (Full Dataset)</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Resolved Metrics & Derived AST Expressions */}
          <div className="pt-4 space-y-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[var(--success-color)]" /> Resolved Metrics & AST Expressions
            </span>
            <div className="bg-[var(--bg-main)] rounded-lg border border-[var(--surface-border)] divide-y divide-[var(--surface-border)] overflow-hidden">
              {plan.metrics && plan.metrics.length > 0 ? (
                plan.metrics.map((m, idx) => (
                  <div key={idx} className="p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[var(--success-color)]">{m.alias || `metric_${idx}`}</span>
                        {m.unit && (
                          <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--surface-border)]">
                            {m.unit}
                          </span>
                        )}
                        {m.derivedType && (
                          <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-[var(--accent-subtle)] text-[var(--accent-color)] border border-[var(--surface-border)]">
                            DERIVED: {m.derivedType}
                          </span>
                        )}
                      </div>
                      <span className="text-[var(--text-secondary)] text-xs font-mono">
                        Aggregation: {m.aggregation || (m.expression ? 'AST' : 'SUM')}
                      </span>
                    </div>

                    {m.field && (
                      <div className="text-xs text-[var(--text-secondary)] font-mono">
                        Source Column: <span className="text-[var(--text-primary)]">{m.table ? `${m.table}.${m.field}` : m.field}</span>
                      </div>
                    )}

                    {m.expression && (
                      <div className="mt-1 p-2 rounded bg-[var(--bg-main)] border border-[var(--surface-border)] font-mono text-xs text-[var(--accent-color)] overflow-x-auto">
                        AST Node: {JSON.stringify(m.expression)}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-3 text-[var(--text-secondary)] italic">No metrics defined</div>
              )}
            </div>
          </div>

          {/* 4. Temporal Model & Period Comparison */}
          {(plan.periodComparison || plan.timeDimension) && (
            <div className="pt-4 space-y-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[var(--warning-color)]" /> Temporal Model & Comparisons
              </span>
              <div className="bg-[var(--bg-main)] p-3 rounded-lg border border-[var(--surface-border)] font-mono text-xs space-y-1">
                {plan.periodComparison && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <span className="text-[var(--text-secondary)] block text-xs">Type:</span>
                      <span className="text-[var(--warning-color)] font-semibold">{plan.periodComparison.type}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)] block text-xs">Date Column:</span>
                      <span className="text-[var(--text-primary)]">{plan.periodComparison.dateField}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)] block text-xs">Period A:</span>
                      <span className="text-[var(--accent-color)] font-semibold">{plan.periodComparison.periodA || plan.periodComparison.previousPeriod}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)] block text-xs">Period B:</span>
                      <span className="text-[var(--accent-color)] font-semibold">{plan.periodComparison.periodB || plan.periodComparison.currentPeriod}</span>
                    </div>
                  </div>
                )}
                {plan.timeDimension && (
                  <div className="text-[var(--text-secondary)]">
                    Granularity: <span className="text-[var(--text-primary)]">{plan.timeDimension.granularity}</span> ({plan.timeDimension.field})
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. Filters */}
          {plan.filters && plan.filters.length > 0 && (
            <div className="pt-4 space-y-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[var(--error-color)]" /> Active Filters
              </span>
              <div className="bg-[var(--bg-main)] p-3 rounded-lg border border-[var(--surface-border)] space-y-1 font-mono text-xs">
                {plan.filters.map((f, i) => (
                  <div key={i} className="text-[var(--error-color)]">
                    • {f.table ? `${f.table}.${f.field}` : f.field} {f.operator} {JSON.stringify(f.value)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. Security Report & Generated SQL */}
          <div className="pt-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--success-color)]" /> Security Verdict & Compiled SQL
              </span>
              {securityReport?.isSafe ? (
                <span className="flex items-center gap-1 text-xs text-[var(--success-color)] font-semibold bg-[var(--accent-subtle)] px-2 py-0.5 rounded border border-[var(--surface-border)]">
                  <CheckCircle2 className="w-3 h-3" /> Read-only ({securityReport.riskLevel})
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-[var(--error-color)] font-semibold bg-[var(--error-soft)] px-2 py-0.5 rounded border border-[var(--error-border)]">
                  <AlertTriangle className="w-3 h-3" /> BLOCKED
                </span>
              )}
            </div>

            <pre className="p-3.5 rounded-lg bg-[var(--bg-main)] font-mono text-xs text-[var(--success-color)] border border-[var(--surface-border)] overflow-x-auto leading-relaxed">
              {sql}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
