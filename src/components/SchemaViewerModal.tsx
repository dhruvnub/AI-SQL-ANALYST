import { ModalFrame } from './ModalFrame';
import React, { useState } from 'react';
import {
  X,
  Table as TableIcon,
  Key,
  Link,
  Layers,
  Info,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { RelationshipCandidate, TableSchema } from '../data/dataTypes';

interface SchemaViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tables: TableSchema[];
  relationships: RelationshipCandidate[];
  onToggleRelationship: (relId: string) => void;
  isCurrentSaved: boolean;
  savedName?: string;
  onSave: () => void;
  onForget: () => void;
  isSaving: boolean;
  storageMessage: string;
}

export const SchemaViewerModal: React.FC<SchemaViewerModalProps> = ({
  isOpen,
  onClose,
  tables,
  relationships,
  onToggleRelationship,
  isCurrentSaved,
  savedName,
  onSave,
  onForget,
  isSaving,
  storageMessage,
}) => {
  const [activeTab, setActiveTab] = useState<'tables' | 'er_diagram' | 'relationships'>('er_diagram');
  const [selectedTable, setSelectedTable] = useState<string>(tables[0]?.name || '');

  if (!isOpen) return null;

  const currentTable = tables.find((t) => t.name === selectedTable) || tables[0];

  return (
    <ModalFrame label="Dataset schema" onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--modal-overlay)]">
      <div className="dialog-card relative w-full max-w-5xl rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] p-6 space-y-6 max-h-[90vh] flex flex-col">
        <div className="schema-storage order-last">
          {!isCurrentSaved && (
            <button type="button" onClick={onSave} disabled={isSaving} className="rounded border px-3 py-2 disabled:opacity-50">
              {savedName ? 'Replace saved copy with this dataset' : 'Save dataset on this device'}
            </button>
          )}
          {savedName && (
            <button type="button" onClick={onForget} disabled={isSaving} className="rounded border px-3 py-2 disabled:opacity-50">
              Forget saved dataset
            </button>
          )}
          <span role="status">{storageMessage || (savedName ? 'Saved locally: ' + savedName : '')}</span>
        </div>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--surface-border)] pb-4 shrink-0 gap-4">
          <div className="flex items-center justify-between sm:justify-start w-full sm:w-auto">
            <div className="flex items-center space-x-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--accent-color)] border border-[var(--surface-border)]">
                <Layers className="h-5 w-5" />
              </div>
              <div className="min-w-0 pr-2">
                <h2 className="text-lg font-semibold text-[var(--text-primary)] flex items-center space-x-2">
                  <span className="truncate">Database schema</span>
                  <span className="hidden sm:inline-block rounded bg-[var(--accent-subtle)] px-2 py-0.5 text-xs font-mono text-[var(--accent-color)] border border-[var(--surface-border)] shrink-0">
                    SQLite WASM
                  </span>
                </h2>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  {tables.length} tables • {relationships.length} detected relationships
                </p>
              </div>
            </div>
            {/* Mobile Close Button */}
            <button
              onClick={onClose}
              aria-label="Close dataset schema"
              className="sm:hidden shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center space-x-3 w-full sm:w-auto overflow-x-auto scrollbar-none pb-1 sm:pb-0 sm:overflow-visible">
            {/* Tab Switcher */}
            <div className="flex items-center space-x-1 rounded-lg bg-[var(--bg-main)] p-1 border border-[var(--surface-border)] shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('er_diagram')}
                className={`rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  activeTab === 'er_diagram'
                    ? 'bg-[var(--surface-card)] text-[var(--text-primary)] '
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                ER Diagram
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tables')}
                className={`rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  activeTab === 'tables'
                    ? 'bg-[var(--surface-card)] text-[var(--text-primary)] '
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                Table inspector
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('relationships')}
                className={`rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  activeTab === 'relationships'
                    ? 'bg-[var(--surface-card)] text-[var(--text-primary)] '
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                Relationships ({relationships.length})
              </button>
            </div>

            {/* Desktop Close Button */}
            <button
              onClick={onClose}
              className="hidden sm:block shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto">
          {/* TAB 1: ER DIAGRAM */}
          {activeTab === 'er_diagram' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-[var(--surface-border)] bg-[var(--bg-main)] p-6 min-h-[380px] relative overflow-x-auto">
                <div className="mb-4 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <div className="flex items-center space-x-2">
                    <span>Table relationships</span>
                  </div>
                  <div className="flex items-center space-x-4 text-xs">
                    <span className="flex items-center space-x-1">
                      <span className="h-2 w-2 rounded bg-[var(--warning-color)]" />
                      <span>Primary Key</span>
                    </span>
                    <span className="flex items-center space-x-1">
                      <span className="h-2 w-2 rounded bg-[var(--accent-color)]" />
                      <span>Foreign Key</span>
                    </span>
                  </div>
                </div>

                {/* Visual Table Cards in Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {tables.map((tbl) => (
                    <div
                      key={tbl.name}
                      onClick={() => {
                        setSelectedTable(tbl.name);
                        setActiveTab('tables');
                      }}
                      className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] p-4 hover:border-[var(--text-muted)] transition-colors cursor-pointer group"
                    >
                      {/* Table Header */}
                      <div className="flex items-center justify-between border-b border-[var(--surface-border)] pb-2.5 mb-2.5">
                        <div className="flex items-center space-x-2">
                          <TableIcon className="h-4 w-4 text-[var(--accent-color)] group-hover:opacity-80 transition-colors" />
                          <span className="font-semibold text-sm text-[var(--text-primary)] font-mono">{tbl.name}</span>
                        </div>
                        <span className="rounded bg-[var(--bg-main)] border border-[var(--surface-border)] px-1.5 py-0.5 text-xs text-[var(--text-secondary)] font-mono">
                          {tbl.rowCount} rows
                        </span>
                      </div>

                      {/* Columns preview */}
                      <div className="space-y-1 text-xs font-mono">
                        {tbl.columns.slice(0, 7).map((col) => (
                          <div key={col.name} className="flex items-center justify-between text-[var(--text-primary)] py-0.5">
                            <div className="flex items-center space-x-1.5 truncate">
                              {col.isPrimaryKeyCandidate && (
                                <Key className="h-3 w-3 text-[var(--warning-color)] shrink-0" />
                              )}
                              {col.isForeignKeyCandidate && (
                                <Link className="h-3 w-3 text-[var(--accent-color)] shrink-0" />
                              )}
                              <span className="truncate text-[var(--text-secondary)]">{col.name}</span>
                            </div>
                            <span className="text-xs text-[var(--text-muted)] shrink-0 ml-2">
                              {col.sqliteType}
                            </span>
                          </div>
                        ))}
                        {tbl.columns.length > 7 && (
                          <div className="text-xs text-[var(--text-muted)] pt-1 italic">
                            + {tbl.columns.length - 7} more columns...
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Relationships list beneath */}
                {relationships.length > 0 && (
                  <div className="mt-6 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-card)] p-4">
                    <h4 className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                      Foreign key mappings
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                      {relationships.filter((r) => r.confirmed).map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center space-x-2 rounded bg-[var(--bg-main)] p-2 border border-[var(--surface-border)] text-[var(--text-secondary)]"
                        >
                          <Link className="h-3.5 w-3.5 text-[var(--accent-color)] shrink-0" />
                          <span className="text-[var(--text-primary)]">{r.sourceTable}.{r.sourceColumn}</span>
                          <span className="text-[var(--text-muted)]">➔</span>
                          <span className="text-[var(--success-color)]">{r.targetTable}.{r.targetColumn}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: TABLE INSPECTOR */}
          {activeTab === 'tables' && currentTable && (
            <div className="space-y-4">
              {/* Table Selector Pills */}
              <div className="flex items-center space-x-2 overflow-x-auto pb-2">
                {tables.map((t) => (
                  <button
                    key={t.name}
                    onClick={() => setSelectedTable(t.name)}
                    className={`rounded-lg px-3 py-2 text-xs font-medium font-mono transition-colors shrink-0 border ${
                      selectedTable === t.name
                        ? 'bg-[var(--surface-card)] border-[var(--text-muted)] text-[var(--text-primary)] '
                        : 'bg-[var(--bg-main)] border-[var(--surface-border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.name} ({t.rowCount})
                  </button>
                ))}
              </div>

              {/* Selected Table Columns Details */}
              <div className="rounded-xl border border-[var(--surface-border)] bg-[var(--bg-main)] overflow-x-auto">
                <table className="w-full text-left text-xs text-[var(--text-secondary)]">
                  <thead className="border-b border-[var(--surface-border)] bg-[var(--surface-card)] text-xs text-[var(--text-muted)] font-mono">
                    <tr>
                      <th className="py-3 px-4">Column Name</th>
                      <th className="py-3 px-4">SQLite Type</th>
                      <th className="py-3 px-4">Inferred Type</th>
                      <th className="py-3 px-4">Key Status</th>
                      <th className="py-3 px-4">Nulls %</th>
                      <th className="py-3 px-4">Unique Values</th>
                      <th className="py-3 px-4">Sample Values</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--surface-border)]/60 font-sans">
                    {currentTable.columns.map((col) => (
                      <tr key={col.name} className="hover:bg-[var(--surface-elevated)] transition-colors">
                        <td className="py-2.5 px-4 font-mono font-semibold text-[var(--text-primary)]">
                          {col.name}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[var(--accent-color)]">
                          {col.sqliteType}
                        </td>
                        <td className="py-2.5 px-4 text-[var(--text-secondary)]">
                          {col.inferredType}
                        </td>
                        <td className="py-2.5 px-4">
                          {col.isPrimaryKeyCandidate && (
                            <span className="inline-flex items-center space-x-1 rounded bg-[var(--warning-color)]/10 px-2 py-0.5 text-xs font-semibold text-[var(--warning-color)] border border-[var(--warning-color)]/20">
                              <Key className="h-3 w-3" />
                              <span>Primary key</span>
                            </span>
                          )}
                          {col.isForeignKeyCandidate && (
                            <span className="inline-flex items-center space-x-1 rounded bg-[var(--accent-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-color)] border border-[var(--surface-border)]">
                              <Link className="h-3 w-3" />
                              <span>Foreign key</span>
                            </span>
                          )}
                          {!col.isPrimaryKeyCandidate && !col.isForeignKeyCandidate && (
                            <span className="text-[var(--text-muted)] text-xs">Standard</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[var(--text-secondary)]">
                          {col.nullPercentage}%
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[var(--text-secondary)]">
                          {col.uniqueCount.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-[var(--text-secondary)] font-mono text-xs truncate max-w-xs">
                          {col.sampleValues && col.sampleValues.length > 0
                            ? col.sampleValues.slice(0, 3).map((v) => JSON.stringify(v)).join(', ')
                            : 'N/A'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: RELATIONSHIPS */}
          {activeTab === 'relationships' && (
            <div className="space-y-4">
              <div className="flex items-center space-x-2 text-xs text-[var(--text-secondary)] bg-[var(--surface-card)] p-3 rounded-lg border border-[var(--surface-border)]">
                <Info className="h-4 w-4 text-[var(--accent-color)] shrink-0" />
                <span>
                  The relationship detector automatically identified foreign key candidates by analyzing column names, data types, and value set overlaps. You can toggle confirmation below.
                </span>
              </div>

              <div className="space-y-2">
                {relationships.length === 0 ? (
                  <div className="text-center py-10 text-[var(--text-muted)] text-xs">
                    No multi-table relationships detected.
                  </div>
                ) : (
                  relationships.map((rel) => (
                    <div
                      key={rel.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--surface-border)] bg-[var(--bg-main)] p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2 font-mono text-xs font-semibold text-[var(--text-primary)]">
                          <span className="text-[var(--text-secondary)]">{rel.sourceTable}.{rel.sourceColumn}</span>
                          <span className="text-[var(--text-muted)]">➔</span>
                          <span className="text-[var(--success-color)]">{rel.targetTable}.{rel.targetColumn}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-xs font-sans font-semibold ${
                              rel.confidence === 'High'
                                ? 'bg-[var(--success-color)]/10 text-[var(--success-color)] border border-[var(--success-color)]/20'
                                : rel.confidence === 'Medium'
                                ? 'bg-[var(--warning-color)]/10 text-[var(--warning-color)] border border-[var(--warning-color)]/20'
                                : 'bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--surface-border)]'
                            }`}
                          >
                            {rel.confidence} Confidence
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {rel.reason} • {rel.overlapPercentage}% value overlap
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleRelationship(rel.id)}
                        className={`flex items-center space-x-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors border ${
                          rel.confirmed
                            ? 'bg-[var(--success-color)]/10 text-[var(--success-color)] border-[var(--success-color)]/30 hover:bg-[var(--success-color)]/20'
                            : 'bg-[var(--surface-card)] text-[var(--text-muted)] border-[var(--surface-border)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {rel.confirmed ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success-color)]" />
                            <span>Confirmed</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                            <span>Rejected</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalFrame>
  );
};
