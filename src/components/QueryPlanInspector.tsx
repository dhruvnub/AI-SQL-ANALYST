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
  Sparkles,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { QueryPlan } from '../ai/queryPlanner';
import { QueryResult } from '../data/dataTypes';
import { SecurityReport } from '../security/types';

interface QueryPlanInspectorProps {
  question: string;
  plan: QueryPlan | null;
  sql: string;
  securityReport: SecurityReport | null;
  result: QueryResult | null;
}

export const QueryPlanInspector: React.FC<QueryPlanInspectorProps> = ({
  question,
  plan,
  sql,
  securityReport,
  result,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  if (!plan) return null;

  return (
    <div className="rounded-xl border border-indigo-500/30 bg-slate-900/90 shadow-2xl backdrop-blur-xl overflow-hidden mb-6 transition-all duration-300">
      {/* Header / Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-indigo-950/60 via-slate-900 to-indigo-950/40 hover:bg-slate-800/80 transition-colors border-b border-indigo-500/20 text-left"
      >
        <div className="flex items-center gap-3">
          <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Pipeline Inspector & QueryPlan Debugger
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                {plan.generatedBy === 'openrouter' ? 'OpenRouter AI' : 'Deterministic Semantic AST'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 truncate max-w-xl">
              Inspect structured semantic intent, column mappings, AST compilation, and SQL execution.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
            <span className="text-slate-500">Execution:</span>
            <span className="font-mono text-emerald-400">{result?.executionTimeMs ?? 0} ms</span>
          </div>
          <div className="p-1 rounded-md text-slate-400 bg-slate-800/60 border border-slate-700">
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>
      </button>

      {/* Expanded Metadata Content */}
      {isOpen && (
        <div className="p-5 space-y-5 text-xs text-slate-300 bg-slate-950/60 divide-y divide-slate-800/80">
          {/* 1. Question & Semantic Intent */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <div className="space-y-1 md:col-span-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" /> User Question
              </span>
              <p className="font-medium text-slate-100 bg-slate-900/90 px-3 py-2 rounded-lg border border-slate-800">
                "{question}"
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-400" /> Semantic Intent
              </span>
              <div className="bg-slate-900/90 px-3 py-2 rounded-lg border border-slate-800 flex items-center justify-between">
                <span className="font-mono font-bold text-cyan-300 uppercase">{plan.intent}</span>
                <span className="text-[10px] text-slate-400">Entity: {plan.entity || 'N/A'}</span>
              </div>
            </div>
          </div>

          {/* 2. Target Tables, Dimensions & Group By */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pt-4">
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-400" /> Target Tables
              </span>
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/80 space-y-1">
                {plan.tables.map((t) => (
                  <div key={t} className="font-mono text-blue-300 font-semibold">
                    • {t}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-purple-400" /> Dimensions
              </span>
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/80 space-y-1">
                {plan.dimensions && plan.dimensions.length > 0 ? (
                  plan.dimensions.map((d, i) => (
                    <div key={i} className="flex items-center justify-between font-mono text-purple-300">
                      <span>• {d.field}</span>
                      {d.alias && d.alias !== d.field && (
                        <span className="text-[10px] text-slate-400">AS {d.alias}</span>
                      )}
                    </div>
                  ))
                ) : (
                  <span className="text-slate-500 italic">None (Global Aggregate)</span>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-violet-400" /> Group By & Limit
              </span>
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/80 space-y-1">
                <div className="text-slate-300 font-mono">
                  Group By: {plan.groupBy && plan.groupBy.length > 0 ? plan.groupBy.join(', ') : 'None'}
                </div>
                <div className="text-slate-300 font-mono">
                  Limit: {plan.limit !== undefined ? (
                    <span className="text-amber-400 font-bold">{plan.limit} (Explicit)</span>
                  ) : (
                    <span className="text-emerald-400">None (Full Dataset)</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Resolved Metrics & Derived AST Expressions */}
          <div className="pt-4 space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> Resolved Metrics & AST Expressions
            </span>
            <div className="bg-slate-900/90 rounded-lg border border-slate-800 divide-y divide-slate-800/60 overflow-hidden">
              {plan.metrics && plan.metrics.length > 0 ? (
                plan.metrics.map((m, idx) => (
                  <div key={idx} className="p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-emerald-300">{m.alias || `metric_${idx}`}</span>
                        {m.unit && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                            {m.unit}
                          </span>
                        )}
                        {m.derivedType && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            DERIVED: {m.derivedType}
                          </span>
                        )}
                      </div>
                      <span className="text-slate-400 text-[11px] font-mono">
                        Aggregation: {m.aggregation || (m.expression ? 'AST' : 'SUM')}
                      </span>
                    </div>

                    {m.field && (
                      <div className="text-[11px] text-slate-400 font-mono">
                        Source Column: <span className="text-slate-200">{m.table ? `${m.table}.${m.field}` : m.field}</span>
                      </div>
                    )}

                    {m.expression && (
                      <div className="mt-1 p-2 rounded bg-slate-950/80 border border-slate-800/60 font-mono text-[10px] text-indigo-300 overflow-x-auto">
                        AST Node: {JSON.stringify(m.expression)}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-3 text-slate-500 italic">No metrics defined</div>
              )}
            </div>
          </div>

          {/* 4. Temporal Model & Period Comparison */}
          {(plan.periodComparison || plan.timeDimension) && (
            <div className="pt-4 space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-400" /> Temporal Model & Comparisons
              </span>
              <div className="bg-slate-900/90 p-3 rounded-lg border border-slate-800 font-mono text-[11px] space-y-1">
                {plan.periodComparison && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <span className="text-slate-500 block text-[10px]">Type:</span>
                      <span className="text-amber-300 font-bold">{plan.periodComparison.type}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">Date Column:</span>
                      <span className="text-slate-200">{plan.periodComparison.dateField}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">Period A:</span>
                      <span className="text-indigo-300 font-bold">{plan.periodComparison.periodA || plan.periodComparison.previousPeriod}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">Period B:</span>
                      <span className="text-indigo-300 font-bold">{plan.periodComparison.periodB || plan.periodComparison.currentPeriod}</span>
                    </div>
                  </div>
                )}
                {plan.timeDimension && (
                  <div className="text-slate-400">
                    Granularity: <span className="text-slate-200">{plan.timeDimension.granularity}</span> ({plan.timeDimension.field})
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. Filters */}
          {plan.filters && plan.filters.length > 0 && (
            <div className="pt-4 space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-rose-400" /> Active Filters
              </span>
              <div className="bg-slate-900/90 p-3 rounded-lg border border-slate-800 space-y-1 font-mono text-[11px]">
                {plan.filters.map((f, i) => (
                  <div key={i} className="text-rose-300">
                    • {f.table ? `${f.table}.${f.field}` : f.field} {f.operator} {JSON.stringify(f.value)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. Security Report & Generated SQL */}
          <div className="pt-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Security Verdict & Compiled SQL
              </span>
              {securityReport?.isSafe ? (
                <span className="flex items-center gap-1 text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                  <CheckCircle2 className="w-3 h-3" /> READ-ONLY SAFE ({securityReport.riskLevel})
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[10px] text-rose-400 font-bold bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/30">
                  <AlertTriangle className="w-3 h-3" /> BLOCKED
                </span>
              )}
            </div>

            <pre className="p-3.5 rounded-lg bg-slate-950 font-mono text-[11px] text-emerald-300 border border-slate-800 overflow-x-auto leading-relaxed">
              {sql}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
