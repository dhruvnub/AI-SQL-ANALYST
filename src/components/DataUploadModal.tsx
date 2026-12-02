import { ModalFrame } from './ModalFrame';
import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  Table as TableIcon,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ArrowRight,
  Database,
  Link,
} from 'lucide-react';
import { inspectInWorker, parseFileInWorker } from '../data/browserDatabase';
import { RawParsedTable, RelationshipCandidate, TableSchema } from '../data/dataTypes';
import { get100SalesRecordsData } from '../data/salesDataset';

interface DataUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDatasetReady: (tables: RawParsedTable[], schemas: TableSchema[], relationships: RelationshipCandidate[], datasetName: string, currency?: string, currencySymbol?: string, currencyCodes?: string[]) => Promise<void>;
}

export const DataUploadModal: React.FC<DataUploadModalProps> = ({
  isOpen,
  onClose,
  onDatasetReady,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [parsedTables, setParsedTables] = useState<RawParsedTable[]>([]);
  const [schemas, setSchemas] = useState<TableSchema[]>([]);
  const [relationships, setRelationships] = useState<RelationshipCandidate[]>([]);
  const [currency, setCurrency] = useState<{ currency?: string; currencySymbol?: string; currencyCodes?: string[] }>({});
  const [datasetName, setDatasetName] = useState('Uploaded Business Dataset');

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const updateTables = async (tables: RawParsedTable[]) => {
    const inspected = await inspectInWorker(tables);
    setParsedTables(tables);
    setSchemas(inspected.schemas);
    setRelationships(inspected.relationships);
    setCurrency({ currency: inspected.currency, currencySymbol: inspected.currencySymbol, currencyCodes: inspected.currencyCodes });
  };

  const processTables = async (operation: () => Promise<void>) => {
    if (isParsing) return;
    setIsParsing(true);
    setErrorMessage(null);
    try {
      await operation();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not process the dataset.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleFiles = (files: FileList | File[]) => processTables(async () => {
    if (!files.length) return;
    const allParsed = [...parsedTables];
    const names = new Set(allParsed.map(table => table.name));
    for (const file of Array.from(files)) {
      const loaded = await parseFileInWorker(file);
      for (const table of loaded) {
        let name = table.name;
        let suffix = 1;
        while (names.has(name)) name = table.name + '_' + suffix++;
        names.add(name);
        allParsed.push({ ...table, name });
      }
    }
    if (!allParsed.length) throw new Error('No valid tabular data was found.');
    await updateTables(allParsed);
    setDatasetName(allParsed.length === 1
      ? allParsed[0].name.toUpperCase() + ' Data'
      : 'Multi-Table Dataset (' + allParsed.length + ' tables)');
  });

  const handleLoadSampleSales = () => processTables(async () => {
    await updateTables([get100SalesRecordsData()]);
    setDatasetName('100 Sales Records (Global)');
  });

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    void handleFiles(event.dataTransfer.files);
  };

  const handleRemoveTable = (index: number) =>
    processTables(() => updateTables(parsedTables.filter((_, tableIndex) => tableIndex !== index)));

  const handleToggleRel = (relId: string) => {
    setRelationships((prev) =>
      prev.map((r) => (r.id === relId ? { ...r, confirmed: !r.confirmed } : r))
    );
  };

  const handleFinalSubmit = async () => {
    if (parsedTables.length === 0 || schemas.length === 0) return;
    setIsParsing(true);
    try {
      await onDatasetReady(parsedTables, schemas, relationships, datasetName, currency.currency, currency.currencySymbol, currency.currencyCodes);
      setParsedTables([]);
      setSchemas([]);
      setRelationships([]);
      setCurrency({});
      onClose();
    } catch (err: any) {
      setErrorMessage(`Failed to build SQLite database: ${err.message}`);
    } finally {
      setIsParsing(false);
    }
  };

  return (
    <ModalFrame label="Upload business data" onClose={onClose} canClose={!isParsing} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--modal-overlay)]">
      <div className="dialog-card relative w-full max-w-3xl rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] p-6 space-y-6 max-h-[90vh] overflow-y-auto">
        <header className="upload-heading">
          <div>
            <h2>Upload business data</h2>
            <p>Choose files to build a local SQLite database</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close upload business data" disabled={isParsing} onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".csv,.json,.xlsx,.xls"
            onChange={event => {
              if (event.target.files) handleFiles(event.target.files);
              event.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            className={'file-drop' + (isDragging ? ' is-dragging' : '')}
            disabled={isParsing}
            onDragOver={event => { event.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            {isParsing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <UploadCloud aria-hidden="true" />}
            <strong>{isParsing ? 'Reading files…' : isDragging ? 'Drop files here' : 'Choose files or drop them here'}</strong>
            <span>CSV, JSON, XLSX, or XLS</span>
          </button>

          {/* Quick Sample Dataset Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--surface-border)] px-4 py-2 text-sm text-[var(--text-secondary)]">
            <div className="flex items-center space-x-2">
              <span>Start with the 100-row sales sample</span>
            </div>
            <button
              type="button"
              onClick={handleLoadSampleSales}
              disabled={isParsing}
              className="ui-button ui-button--secondary ui-button--small"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Load 100 Sales Records</span>
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="flex items-center space-x-2 rounded-xl border border-[var(--error-color)]/30 bg-[var(--error-color)]/10 p-3.5 text-xs text-[var(--error-color)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Parsed Tables Preview */}
        {parsedTables.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
                Tables to import ({parsedTables.length})
              </h3>
              <input
                type="text"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                placeholder="Dataset name" aria-label="Dataset name"
                className="rounded-lg border border-[var(--surface-border)] bg-[var(--bg-main)] px-3 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--text-muted)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {parsedTables.map((tbl, idx) => {
                const schema = schemas.find((s) => s.name === tbl.name);
                return (
                  <div
                    key={idx}
                    className="relative rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] p-4 space-y-2"
                  >
                    <button
                      onClick={() => handleRemoveTable(idx)}
                      className="absolute top-3 right-3 text-[var(--text-muted)] hover:text-[var(--error-color)] p-1 rounded"
                      title="Remove table"
                    >
                      <X className="h-4 w-4" />
                    </button>

                    <div className="flex items-center space-x-2">
                      <TableIcon className="h-4 w-4 text-[var(--accent-color)]" />
                      <span className="font-semibold text-sm text-[var(--text-primary)] font-mono">{tbl.name}</span>
                    </div>

                    <div className="text-xs text-[var(--text-muted)] space-y-0.5">
                      <div>Rows: <span className="text-[var(--text-secondary)] font-mono">{tbl.rows.length.toLocaleString()}</span></div>
                      <div>Columns: <span className="text-[var(--text-secondary)] font-mono">{tbl.headers.length}</span></div>
                      {schema?.primaryKeys.length ? (
                        <div>PK: <span className="text-[var(--warning-color)] font-mono">{schema.primaryKeys.join(', ')}</span></div>
                      ) : null}
                    </div>

                    {/* Column chips */}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {tbl.headers.slice(0, 5).map((h) => (
                        <span
                          key={h}
                          className="rounded bg-[var(--bg-main)] border border-[var(--surface-border)] px-1.5 py-0.5 text-xs text-[var(--text-secondary)] font-mono"
                        >
                          {h}
                        </span>
                      ))}
                      {tbl.headers.length > 5 && (
                        <span className="text-xs text-[var(--text-muted)] py-0.5">
                          +{tbl.headers.length - 5} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Relationship Candidates */}
        {relationships.length > 0 && (
          <div className="space-y-2 border-t border-[var(--surface-border)] pt-4">
            <div className="flex items-center space-x-2">
              <Link className="h-4 w-4 text-[var(--accent-color)]" />
              <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
                Detected Cross-Table Relationships ({relationships.length})
              </h3>
            </div>

            <div className="space-y-1.5">
              {relationships.map((rel) => (
                <div
                  key={rel.id}
                  onClick={() => handleToggleRel(rel.id)}
                  className={`flex items-center justify-between p-3 rounded-lg border text-xs cursor-pointer transition-colors ${
                    rel.confirmed
                      ? 'border-[var(--success-color)]/30 bg-[var(--success-color)]/5 text-[var(--success-color)]'
                      : 'border-[var(--surface-border)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:border-[var(--text-secondary)]'
                  }`}
                >
                  <div className="flex items-center space-x-2">
                    <CheckCircle2
                      className={`h-4 w-4 ${rel.confirmed ? 'text-[var(--success-color)]' : 'text-[var(--text-muted)]'}`}
                    />
                    <span className="font-mono">
                      {rel.sourceTable}.{rel.sourceColumn} ➔ {rel.targetTable}.{rel.targetColumn}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--text-muted)]">
                    {rel.confidence} Confidence ({rel.overlapPercentage}% match)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions Footer */}
        <div className="flex items-center justify-between border-t border-[var(--surface-border)] pt-4">
          <button
            onClick={onClose}
            disabled={isParsing}
            className="ui-button ui-button--secondary"
          >
            Cancel
          </button>

          <button
            onClick={handleFinalSubmit}
            disabled={parsedTables.length === 0 || isParsing}
            className="ui-button ui-button--primary"
          >
            {isParsing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Building SQLite Database...</span>
              </>
            ) : (
              <>
                <Database className="h-4 w-4" />
                <span>Create SQLite Database</span>
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </>
            )}
          </button>
        </div>
      </div>
    </ModalFrame>
  );
};
