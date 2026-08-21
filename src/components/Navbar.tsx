import React from 'react';
import {
  Database,
  Shield,
  History,
  Settings,
  Sparkles,
  UploadCloud,
  Layers,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { AIEngineMode } from '../ai/providers/types';

interface NavbarProps {
  hasDataset: boolean;
  totalTables: number;
  totalRows: number;
  dbReady: boolean;
  aiMode: AIEngineMode;
  onOpenUpload: () => void;
  onOpenSchema: () => void;
  onOpenSecurityDemo: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onLoadDemo: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  hasDataset,
  totalTables,
  totalRows,
  dbReady,
  aiMode,
  onOpenUpload,
  onOpenSchema,
  onOpenSecurityDemo,
  onOpenHistory,
  onOpenSettings,
  onLoadDemo,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-800/80 bg-[#0B0F19]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Logo & Title */}
        <div className="flex items-center space-x-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 shadow-glow-primary">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-sans text-lg font-bold tracking-tight text-white">
                AI SQL Analyst
              </span>
              <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-400 border border-indigo-500/20">
                BI Platform
              </span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">
              Upload Data • Ask Questions • In-Browser SQLite WASM
            </p>
          </div>
        </div>

        {/* Center / Status Badges */}
        <div className="hidden md:flex items-center space-x-3">
          {/* SQLite Status */}
          <div className="flex items-center space-x-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs text-slate-300">
            <Database className={`h-3.5 w-3.5 ${dbReady ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span>SQLite WASM:</span>
            <span className={`font-semibold ${dbReady ? 'text-emerald-400' : 'text-slate-400'}`}>
              {dbReady ? (hasDataset ? `${totalTables} tables (${totalRows.toLocaleString()} rows)` : 'Ready') : 'Initializing'}
            </span>
          </div>

          {/* AI Engine Status */}
          <div className="flex items-center space-x-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs">
            {aiMode === 'groq' ? (
              <>
                <span className="flex h-2 w-2 rounded-full bg-orange-400 animate-pulse" />
                <span className="text-slate-300">AI Engine:</span>
                <span className="font-semibold text-orange-400">Groq (LPU)</span>
              </>
            ) : aiMode === 'openrouter' ? (
              <>
                <span className="flex h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                <span className="text-slate-300">AI Engine:</span>
                <span className="font-semibold text-cyan-400">OpenRouter</span>
              </>
            ) : (
              <>
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                <span className="text-slate-300">AI Engine:</span>
                <span className="font-semibold text-amber-400">Deterministic AST Engine</span>
              </>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2">
          {!hasDataset && (
            <button
              onClick={onLoadDemo}
              className="hidden sm:inline-flex items-center space-x-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-indigo-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-indigo-400 transition-all active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Try Demo Dataset</span>
            </button>
          )}

          <button
            onClick={onOpenUpload}
            className="inline-flex items-center space-x-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700/80 hover:text-white transition-all active:scale-95"
            title="Upload CSV, JSON, or Excel"
          >
            <UploadCloud className="h-3.5 w-3.5 text-indigo-400" />
            <span className="hidden sm:inline">Upload Data</span>
          </button>

          {hasDataset && (
            <button
              onClick={onOpenSchema}
              className="inline-flex items-center space-x-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700/80 hover:text-white transition-all active:scale-95"
              title="View Schema & ER Diagram"
            >
              <Layers className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Schema</span>
            </button>
          )}

          <button
            onClick={onOpenSecurityDemo}
            className="inline-flex items-center space-x-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 hover:border-rose-500/50 transition-all active:scale-95"
            title="Test SQL Security Layer"
          >
            <Shield className="h-3.5 w-3.5 text-rose-400" />
            <span className="hidden sm:inline">Security Demo</span>
          </button>

          <button
            onClick={onOpenHistory}
            className="p-1.5 rounded-lg border border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-all"
            title="Query History"
          >
            <History className="h-4 w-4" />
          </button>

          <button
            onClick={onOpenSettings}
            className="p-1.5 rounded-lg border border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-all"
            title="Settings & API Key"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
