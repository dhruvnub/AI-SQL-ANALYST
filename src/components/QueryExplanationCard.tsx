import React, { useState } from 'react';
import {
  HelpCircle,
  Table as TableIcon,
  Calculator,
  Filter,
  Layers,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react';
import { QueryExplanation } from '../ai/sqlExplainer';

interface QueryExplanationCardProps {
  explanation: QueryExplanation;
}

export const QueryExplanationCard: React.FC<QueryExplanationCardProps> = ({
  explanation,
}) => {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 backdrop-blur-md overflow-hidden transition-all">
      {/* Header Bar */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-5 py-3.5 bg-slate-900/90 hover:bg-slate-800/80 transition-colors text-left"
      >
        <div className="flex items-center space-x-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
            <HelpCircle className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Why this query?
            </h3>
            <p className="text-xs text-slate-400">
              Query logic breakdown for non-technical business stakeholders
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-slate-400">
          <span className="text-xs hidden sm:inline">
            {isOpen ? 'Collapse' : 'Expand'}
          </span>
          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>

      {/* Expanded Content */}
      {isOpen && (
        <div className="p-5 border-t border-slate-800/80 space-y-4 text-xs">
          {/* Summary Box */}
          <div className="flex items-start space-x-2.5 rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3 text-indigo-200">
            <Info className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{explanation.summary}</p>
          </div>

          {/* Breakdown Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Tables Used */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-1.5">
              <div className="flex items-center space-x-1.5 text-slate-400 font-semibold">
                <TableIcon className="h-3.5 w-3.5 text-cyan-400" />
                <span>Tables Used</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {explanation.tablesUsed.map((tbl) => (
                  <span
                    key={tbl}
                    className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300 border border-slate-700"
                  >
                    {tbl}
                  </span>
                ))}
              </div>
            </div>

            {/* Calculations */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-1.5">
              <div className="flex items-center space-x-1.5 text-slate-400 font-semibold">
                <Calculator className="h-3.5 w-3.5 text-emerald-400" />
                <span>Calculations</span>
              </div>
              <ul className="space-y-1 text-slate-300">
                {explanation.calculations.map((c, i) => (
                  <li key={i} className="truncate">• {c}</li>
                ))}
              </ul>
            </div>

            {/* Filters */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-1.5">
              <div className="flex items-center space-x-1.5 text-slate-400 font-semibold">
                <Filter className="h-3.5 w-3.5 text-amber-400" />
                <span>Filters & Conditions</span>
              </div>
              <ul className="space-y-1 text-slate-300">
                {explanation.filtersApplied.map((f, i) => (
                  <li key={i} className="truncate">• {f}</li>
                ))}
              </ul>
            </div>

            {/* Grouping & Sorting */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-1.5">
              <div className="flex items-center space-x-1.5 text-slate-400 font-semibold">
                <ArrowUpDown className="h-3.5 w-3.5 text-indigo-400" />
                <span>Grouping & Limit</span>
              </div>
              <div className="space-y-1 text-slate-300">
                <p className="truncate">• {explanation.grouping.join(', ')}</p>
                <p className="truncate">• {explanation.sorting.join(', ')}</p>
                {explanation.limitDescription && (
                  <span className="inline-block rounded bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 text-[10px] font-semibold">
                    {explanation.limitDescription}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
