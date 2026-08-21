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
  Plus,
  Sparkles,
} from 'lucide-react';
import { loadFile } from '../data/dataLoader';
import { analyzeDataset } from '../data/schemaAnalyzer';
import { detectRelationships } from '../data/relationshipDetector';
import { RawParsedTable, RelationshipCandidate, TableSchema } from '../data/dataTypes';
import { get100SalesRecordsData } from '../data/salesDataset';

interface DataUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDatasetReady: (tables: RawParsedTable[], schemas: TableSchema[], relationships: RelationshipCandidate[], datasetName: string) => Promise<void>;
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
  const [datasetName, setDatasetName] = useState('Uploaded Business Dataset');

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setIsParsing(true);
    setErrorMessage(null);

    try {
      const allParsed: RawParsedTable[] = [...parsedTables];
      const seenNames = new Set(allParsed.map((t) => t.name));

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const loadedTables = await loadFile(file);

        for (const tbl of loadedTables) {
          let uniqueName = tbl.name;
          let counter = 1;
          while (seenNames.has(uniqueName)) {
            uniqueName = `${tbl.name}_${counter++}`;
          }
          tbl.name = uniqueName;
          seenNames.add(uniqueName);
          allParsed.push(tbl);
        }
      }

      if (allParsed.length === 0) {
        throw new Error('No valid tabular data found in the uploaded file(s).');
      }

      // Analyze schemas
      const analyzedSchemas = analyzeDataset(allParsed);
      // Detect relationships
      const detectedRels = detectRelationships(analyzedSchemas, allParsed);

      setParsedTables(allParsed);
      setSchemas(analyzedSchemas);
      setRelationships(detectedRels);

      if (allParsed.length === 1) {
        setDatasetName(`${allParsed[0].name.toUpperCase()} Data`);
      } else {
        setDatasetName(`Multi-Table Dataset (${allParsed.length} tables)`);
      }
    } catch (err: any) {
      console.error('File parsing error:', err);
      setErrorMessage(err.message || 'Failed to parse file.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleLoadSampleSales = () => {
    setIsParsing(true);
    setErrorMessage(null);
    try {
      const salesTable = get100SalesRecordsData();
      const allParsed = [salesTable];
      const analyzedSchemas = analyzeDataset(allParsed);
      const detectedRels = detectRelationships(analyzedSchemas, allParsed);

      setParsedTables(allParsed);
      setSchemas(analyzedSchemas);
      setRelationships(detectedRels);
      setDatasetName('100 Sales Records (Global)');
    } catch (err: any) {
      setErrorMessage(`Failed to load sample: ${err.message}`);
    } finally {
      setIsParsing(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveTable = (index: number) => {
    const updated = [...parsedTables];
    updated.splice(index, 1);
    setParsedTables(updated);
    if (updated.length > 0) {
      const newSchemas = analyzeDataset(updated);
      setSchemas(newSchemas);
      setRelationships(detectRelationships(newSchemas, updated));
    } else {
      setSchemas([]);
      setRelationships([]);
    }
  };

  const handleToggleRel = (relId: string) => {
    setRelationships((prev) =>
      prev.map((r) => (r.id === relId ? { ...r, confirmed: !r.confirmed } : r))
    );
  };

  const handleFinalSubmit = async () => {
    if (parsedTables.length === 0 || schemas.length === 0) return;
    setIsParsing(true);
    try {
      await onDatasetReady(parsedTables, schemas, relationships, datasetName);
      onClose();
    } catch (err: any) {
      setErrorMessage(`Failed to build SQLite database: ${err.message}`);
    } finally {
      setIsParsing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--surface-border)] pb-4">
          <div className="flex items-center space-x-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--accent-color)] border border-[var(--surface-border)]">
              <UploadCloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
                Upload Business Data
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Drag and drop CSV, JSON, or Excel files to create an in-browser SQLite database
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Dropzone Area */}
        <div className="space-y-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-all cursor-pointer ${
              isDragging
                ? 'border-[var(--accent-color)] bg-[var(--accent-subtle)]'
                : 'border-[var(--surface-border)] bg-[var(--bg-main)] hover:border-[var(--text-muted)] hover:bg-[var(--surface-card)]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".csv,.json,.xlsx,.xls"
              onChange={(e) => e.target.files && handleFiles(e.target.files)}
              className="hidden"
            />

            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--surface-card)] border border-[var(--surface-border)] text-[var(--accent-color)] mb-3 group-hover:scale-110 transition-transform">
              {isParsing ? (
                <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-color)]" />
              ) : (
                <UploadCloud className="h-7 w-7 text-[var(--accent-color)]" />
              )}
            </div>

            <p className="text-sm font-bold text-[var(--text-primary)] mb-1">
              {isDragging ? 'Drop files here' : 'Drop your data files here, or click to browse'}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mb-3">
              Supports CSV, JSON, and Excel (XLSX/XLS) • Multiple files create separate relational tables
            </p>
            <div className="flex items-center space-x-2">
              <span className="rounded bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-mono text-[var(--text-muted)] border border-[var(--surface-border)]">
                CSV
              </span>
              <span className="rounded bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-mono text-[var(--text-muted)] border border-[var(--surface-border)]">
                JSON
              </span>
              <span className="rounded bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-mono text-[var(--text-muted)] border border-[var(--surface-border)]">
                XLSX
              </span>
            </div>
          </div>

          {/* Quick Sample Dataset Bar */}
          <div className="flex items-center justify-between rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center space-x-2">
              <Sparkles className="h-4 w-4 text-[var(--accent-color)] shrink-0" />
              <span>Want to test immediately? Load our 100 Sales Records benchmark dataset:</span>
            </div>
            <button
              type="button"
              onClick={handleLoadSampleSales}
              disabled={isParsing}
              className="inline-flex items-center space-x-1.5 rounded-lg bg-[var(--accent-subtle)] px-3 py-1.5 font-semibold text-[var(--accent-color)] hover:bg-[var(--accent-color)] hover:text-[var(--text-primary)] transition-colors shadow-sm disabled:opacity-50"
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
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Parsed Tables ({parsedTables.length})
              </h3>
              <input
                type="text"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                placeholder="Dataset Name"
                className="rounded-lg border border-[var(--surface-border)] bg-[var(--bg-main)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--text-muted)] focus:outline-none"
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
                      <span className="font-bold text-sm text-[var(--text-primary)] font-mono">{tbl.name}</span>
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
                          className="rounded bg-[var(--bg-main)] border border-[var(--surface-border)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] font-mono"
                        >
                          {h}
                        </span>
                      ))}
                      {tbl.headers.length > 5 && (
                        <span className="text-[10px] text-[var(--text-muted)] py-0.5">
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
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Detected Cross-Table Relationships ({relationships.length})
              </h3>
            </div>

            <div className="space-y-1.5">
              {relationships.map((rel) => (
                <div
                  key={rel.id}
                  onClick={() => handleToggleRel(rel.id)}
                  className={`flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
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
                  <span className="text-[11px] text-[var(--text-muted)]">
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
            className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-card)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] transition-colors"
          >
            Cancel
          </button>

          <button
            onClick={handleFinalSubmit}
            disabled={parsedTables.length === 0 || isParsing}
            className="inline-flex items-center space-x-2 rounded-xl bg-[var(--accent-color)] px-5 py-2 text-xs font-bold text-[#09090b] hover:opacity-90 transition-all disabled:opacity-50"
          >
            {isParsing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#09090b]" />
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
    </div>
  );
};
