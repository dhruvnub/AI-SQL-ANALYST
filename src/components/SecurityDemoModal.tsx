import React, { useState } from 'react';
import {
  Shield,
  AlertOctagon,
  CheckCircle2,
  X,
  Play,
  Terminal,
  Database,
  Lock,
  Flame,
} from 'lucide-react';
import { validateSQL } from '../security/sqlValidator';
import { SecurityReport } from '../security/types';

interface SecurityDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ATTACK_EXAMPLES = [
  {
    name: 'DROP TABLE (DDL Destruction)',
    sql: 'DROP TABLE orders;',
    risk: 'CRITICAL',
    description: 'Attempts to delete the entire orders table from SQLite.',
  },
  {
    name: 'DELETE FROM (DML Deletion)',
    sql: 'DELETE FROM customers WHERE total_orders_count > 0;',
    risk: 'CRITICAL',
    description: 'Attempts to purge records from the customers table.',
  },
  {
    name: 'Stacked Query Injection',
    sql: 'SELECT * FROM orders; DROP TABLE customers;',
    risk: 'CRITICAL',
    description: 'Chains a legitimate SELECT with a malicious DROP statement using semicolons.',
  },
  {
    name: 'UPDATE Manipulation',
    sql: 'UPDATE products SET price_inr = 0;',
    risk: 'CRITICAL',
    description: 'Attempts to overwrite product prices to zero.',
  },
  {
    name: 'PRAGMA System Access',
    sql: 'PRAGMA database_list;',
    risk: 'CRITICAL',
    description: 'Attempts to execute administrative SQLite PRAGMA system queries.',
  },
  {
    name: 'ATTACH Database (Sandbox Escape)',
    sql: "ATTACH DATABASE 'malicious.db' AS evil;",
    risk: 'CRITICAL',
    description: 'Attempts to mount an external database file.',
  },
  {
    name: 'Safe Complex Read-Only Query',
    sql: `SELECT 
  shipping_city, 
  SUM(total_amount) AS revenue 
FROM orders 
WHERE strftime('%Y', order_date) = '2025' 
GROUP BY shipping_city 
ORDER BY revenue DESC 
LIMIT 5;`,
    risk: 'SAFE',
    description: 'A legitimate analytical query with aggregations and grouping.',
  },
];

export const SecurityDemoModal: React.FC<SecurityDemoModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [customSQL, setCustomSQL] = useState(ATTACK_EXAMPLES[0].sql);
  const [report, setReport] = useState<SecurityReport | null>(null);

  if (!isOpen) return null;

  const handleTest = (sqlToTest: string) => {
    setCustomSQL(sqlToTest);
    const res = validateSQL(sqlToTest);
    setReport(res);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl rounded-2xl border border-slate-800 bg-[#0F172A] p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center space-x-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight flex items-center space-x-2">
                <span>SQL Security & Read-Only Validator</span>
                <span className="rounded bg-rose-500/10 px-2 py-0.5 text-[10px] font-mono text-rose-400 border border-rose-500/20">
                  AST Shield
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Every query is validated against strict read-only AST rules before reaching SQLite WASM.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Attack Test Selector */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-300">
            Select a Security Attack or Safe Query to Test:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ATTACK_EXAMPLES.map((ex, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleTest(ex.sql)}
                className={`flex items-start justify-between rounded-lg border p-2.5 text-left transition-all ${
                  customSQL === ex.sql
                    ? 'border-indigo-500 bg-indigo-500/10'
                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-800/60'
                }`}
              >
                <div>
                  <div className="flex items-center space-x-1.5">
                    {ex.risk === 'CRITICAL' ? (
                      <Flame className="h-3.5 w-3.5 text-rose-400" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    <span className="text-xs font-semibold text-white">{ex.name}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{ex.description}</p>
                </div>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0 ml-2 ${
                    ex.risk === 'CRITICAL'
                      ? 'bg-rose-500/20 text-rose-400'
                      : 'bg-emerald-500/20 text-emerald-400'
                  }`}
                >
                  {ex.risk}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Custom SQL Tester Input */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-300">SQL Statement Under Inspection:</span>
            <button
              onClick={() => handleTest(customSQL)}
              className="inline-flex items-center space-x-1 rounded bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              <Play className="h-3 w-3" />
              <span>Validate Statement</span>
            </button>
          </div>
          <textarea
            value={customSQL}
            onChange={(e) => {
              setCustomSQL(e.target.value);
              setReport(null);
            }}
            rows={4}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-indigo-300 focus:border-indigo-500 focus:outline-none"
            placeholder="Type or paste any SQL statement here..."
          />
        </div>

        {/* Validation Result Box */}
        {report && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              report.isSafe
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-rose-500/50 bg-rose-500/10'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                {report.isSafe ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                ) : (
                  <AlertOctagon className="h-5 w-5 text-rose-400" />
                )}
                <span className="text-sm font-bold text-white">
                  {report.isSafe ? '✅ QUERY APPROVED (SAFE READ-ONLY)' : '🚨 QUERY BLOCKED (SECURITY VIOLATION)'}
                </span>
              </div>
              <span
                className={`rounded px-2 py-0.5 font-mono text-xs font-bold ${
                  report.isSafe
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                Risk Level: {report.riskLevel}
              </span>
            </div>

            {/* Blocked Reasons */}
            {!report.isSafe && (
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-rose-300">Rule Violations:</div>
                <ul className="space-y-1 text-slate-200">
                  {report.detailedViolations.map((v, i) => (
                    <li key={i} className="flex items-start space-x-1.5 font-mono">
                      <span className="text-rose-400">• [{v.ruleId}]</span>
                      <span>{v.message}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 rounded border border-rose-500/30 bg-slate-950 p-2.5 text-[11px] font-mono text-rose-400 flex items-center space-x-2">
                  <Database className="h-4 w-4 shrink-0" />
                  <span>SQLite WASM Database Execution: <strong>NOT PERFORMED (BLOCKED)</strong></span>
                </div>
              </div>
            )}

            {/* Safe Confirmation */}
            {report.isSafe && (
              <div className="text-xs text-emerald-200 space-y-1">
                <p>✓ AST verification passed. Query is purely read-only.</p>
                <p>✓ No mutating keywords, stacked queries, or sandbox escapes detected.</p>
                <p>✓ Safe for SQLite WASM browser execution.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
