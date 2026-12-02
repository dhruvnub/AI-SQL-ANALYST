import { ModalFrame } from './ModalFrame';
import React, { useState } from 'react';
import {
  Shield,
  AlertOctagon,
  CheckCircle2,
  X,
  Play,
  Database,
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
    <ModalFrame label="SQL validation demo" onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--modal-overlay)]">
      <div className="dialog-card relative w-full max-w-3xl rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] p-6 space-y-6 max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[var(--surface-border)] pb-4">
          <div className="flex items-center space-x-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--error-soft)] text-[var(--error-color)] border border-[var(--error-border)]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)] flex items-center space-x-2">
                <span>SQL validation</span>
                <span className="rounded bg-[var(--error-soft)] px-2 py-0.5 text-xs font-mono text-[var(--error-color)] border border-[var(--error-border)]">
                  Read-only
                </span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                See how read-only validation handles different SQL statements
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
              aria-label="Close sql validation demo"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Attack Test Selector */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-[var(--text-primary)]">
            Choose a statement to validate
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ATTACK_EXAMPLES.map((ex, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleTest(ex.sql)}
                className={`flex items-start justify-between rounded-lg border p-3 text-left transition-colors ${
                  customSQL === ex.sql
                    ? 'border-[var(--surface-border)] bg-[var(--accent-subtle)]'
                    : 'border-[var(--surface-border)] bg-[var(--bg-main)] hover:border-[var(--surface-border)] hover:bg-[var(--surface-elevated)]'
                }`}
              >
                <div>
                  <div className="flex items-center space-x-1.5">
                    {ex.risk === 'CRITICAL' ? (
                      <Flame className="h-3.5 w-3.5 text-[var(--error-color)]" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success-color)]" />
                    )}
                    <span className="text-xs font-semibold text-[var(--text-primary)]">{ex.name}</span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">{ex.description}</p>
                </div>
                <span
                  className={`rounded px-1.5 py-0.5 text-xs font-mono font-semibold shrink-0 ml-2 ${
                    ex.risk === 'CRITICAL'
                      ? 'bg-[var(--error-soft)] text-[var(--error-color)]'
                      : 'bg-[var(--accent-subtle)] text-[var(--success-color)]'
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
            <span className="font-semibold text-[var(--text-primary)]">Statement</span>
            <button
              onClick={() => handleTest(customSQL)}
              className="ui-button ui-button--primary ui-button--small"
            >
              <Play className="h-3 w-3" />
              <span>Validate statement</span>
            </button>
          </div>
          <textarea
            value={customSQL}
            onChange={(e) => {
              setCustomSQL(e.target.value);
              setReport(null);
            }}
            rows={4}
            className="w-full rounded-lg border border-[var(--surface-border)] bg-[var(--bg-main)] p-3 font-mono text-xs text-[var(--accent-color)] focus:border-[var(--surface-border)] focus:outline-none"
            placeholder="Type or paste any SQL statement here..."
          />
        </div>

        {/* Validation Result Box */}
        {report && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              report.isSafe
                ? 'border-[var(--surface-border)] bg-[var(--accent-subtle)]'
                : 'border-[var(--error-border)] bg-[var(--error-soft)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                {report.isSafe ? (
                  <CheckCircle2 className="h-5 w-5 text-[var(--success-color)]" />
                ) : (
                  <AlertOctagon className="h-5 w-5 text-[var(--error-color)]" />
                )}
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {report.isSafe ? 'Read-only statement' : 'Statement blocked'}
                </span>
              </div>
              <span
                className={`rounded px-2 py-0.5 font-mono text-xs font-semibold ${
                  report.isSafe
                    ? 'bg-[var(--accent-subtle)] text-[var(--success-color)]'
                    : 'bg-[var(--error-soft)] text-[var(--error-color)]'
                }`}
              >
                Risk Level: {report.riskLevel}
              </span>
            </div>

            {/* Blocked Reasons */}
            {!report.isSafe && (
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-[var(--error-color)]">Rules triggered</div>
                <ul className="space-y-1 text-[var(--text-primary)]">
                  {report.detailedViolations.map((v, i) => (
                    <li key={i} className="flex items-start space-x-1.5 font-mono">
                      <span className="text-[var(--error-color)]">• [{v.ruleId}]</span>
                      <span>{v.message}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 rounded border border-[var(--error-border)] bg-[var(--bg-main)] p-3 text-xs font-mono text-[var(--error-color)] flex items-center space-x-2">
                  <Database className="h-4 w-4 shrink-0" />
                  <span>SQLite WASM Database Execution: <strong>Blocked</strong></span>
                </div>
              </div>
            )}

            {/* Safe Confirmation */}
            {report.isSafe && (
              <div className="text-xs text-[var(--success-color)] space-y-1">
                <p>✓ AST verification passed. Query is purely read-only.</p>
                <p>✓ No mutating keywords, stacked queries, or sandbox escapes detected.</p>
                <p>✓ Safe for SQLite WASM browser execution.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalFrame>
  );
};
