import React from 'react';
import {
  Database,
  Table as TableIcon,
  Sparkles,
  UploadCloud,
  CheckCircle2,
  FileSpreadsheet,
  ArrowRight,
  ShieldCheck,
  Cpu,
} from 'lucide-react';
import { DatasetMetadata } from '../data/dataTypes';

interface DatasetBannerProps {
  dataset: DatasetMetadata | null;
  isLoading: boolean;
  onLoadDemo: () => void;
  onOpenUpload: () => void;
  onOpenSchema: () => void;
}

export const DatasetBanner: React.FC<DatasetBannerProps> = ({
  dataset,
  isLoading,
  onLoadDemo,
  onOpenUpload,
  onOpenSchema,
}) => {
  if (!dataset) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-900/90 to-[#0B0F19] p-8 md:p-12 shadow-2xl">
        {/* Background ambient glow */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-indigo-600/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-cyan-500/15 blur-3xl" />

        <div className="relative z-10 mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center space-x-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-300 mb-6">
            <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
            <span>AI-Powered Business Intelligence Platform</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white mb-4">
            Upload Data. Ask Questions. <br />
            <span className="text-gradient-primary">Get Instant Answers.</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-300 mb-8 max-w-2xl mx-auto leading-relaxed">
            Convert natural-language business questions into structured query plans, validate through a strict read-only security layer, and execute in-browser via SQLite WASM.
          </p>

          {/* Two Primary Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl mx-auto">
            {/* Option A: Try Demo Dataset */}
            <button
              onClick={onLoadDemo}
              disabled={isLoading}
              className="group relative flex flex-col items-center justify-center rounded-xl border border-indigo-500/40 bg-gradient-to-b from-indigo-900/40 to-indigo-950/60 p-6 text-center shadow-glow-primary transition-all duration-200 hover:border-indigo-400 hover:from-indigo-900/60 hover:to-indigo-950/80 active:scale-95 disabled:opacity-50"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 mb-3 group-hover:scale-110 transition-transform">
                <Sparkles className="h-6 w-6 text-indigo-400" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300 mb-1">
                Option A
              </span>
              <span className="text-base font-bold text-white mb-1 flex items-center">
                Try Demo Dataset
                <ArrowRight className="h-4 w-4 ml-1.5 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
              </span>
              <span className="text-xs text-slate-400">
                5 relational tables • 680+ orders • Products & Customers
              </span>
            </button>

            {/* Option B: Analyze My Data */}
            <button
              onClick={onOpenUpload}
              disabled={isLoading}
              className="group relative flex flex-col items-center justify-center rounded-xl border border-slate-700 bg-gradient-to-b from-slate-800/60 to-slate-900/80 p-6 text-center transition-all duration-200 hover:border-cyan-500/50 hover:from-slate-800/90 hover:to-slate-900/90 active:scale-95 disabled:opacity-50"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 mb-3 group-hover:scale-110 transition-transform">
                <UploadCloud className="h-6 w-6 text-cyan-400" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 mb-1">
                Option B
              </span>
              <span className="text-base font-bold text-white mb-1 flex items-center">
                Analyze My Data
                <ArrowRight className="h-4 w-4 ml-1.5 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
              </span>
              <span className="text-xs text-slate-400">
                Upload CSV, JSON, or Excel files
              </span>
            </button>
          </div>

          {/* Architecture Badges */}
          <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
            <div className="flex items-center space-x-1.5">
              <Cpu className="h-4 w-4 text-cyan-400" />
              <span>In-Browser SQLite WASM</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Zero Server Database / Read-Only</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              <span>OpenRouter AI Query Plans</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // When dataset IS loaded
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 backdrop-blur-md">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        {/* Left: Dataset Name & Status */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center space-x-1.5 rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 border border-emerald-500/20">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Dataset Active</span>
            </span>
            <h2 className="text-lg font-bold text-white tracking-tight">
              {dataset.name}
            </h2>
            <span className="text-xs text-slate-400">
              ({dataset.totalTables} tables • {dataset.totalRows.toLocaleString()} rows)
            </span>
          </div>

          {/* AI Dataset Understanding */}
          {dataset.aiDescription && (
            <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
              <span className="font-semibold text-indigo-300">AI Understanding: </span>
              {dataset.aiDescription}
            </p>
          )}

          {/* Table Badges */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {dataset.tables.map((tbl) => (
              <span
                key={tbl.name}
                className="inline-flex items-center space-x-1 rounded bg-slate-800/80 px-2 py-0.5 text-[11px] font-mono text-slate-300 border border-slate-700/60"
              >
                <TableIcon className="h-3 w-3 text-indigo-400" />
                <span>{tbl.name}</span>
                <span className="text-slate-500">({tbl.rowCount})</span>
              </span>
            ))}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center space-x-2 shrink-0">
          <button
            onClick={onOpenSchema}
            className="inline-flex items-center space-x-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 hover:text-white transition-all"
          >
            <Database className="h-3.5 w-3.5 text-cyan-400" />
            <span>Schema & ER</span>
          </button>

          <button
            onClick={onOpenUpload}
            className="inline-flex items-center space-x-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 hover:text-white transition-all"
          >
            <UploadCloud className="h-3.5 w-3.5 text-indigo-400" />
            <span>Switch Dataset</span>
          </button>
        </div>
      </div>
    </div>
  );
};
