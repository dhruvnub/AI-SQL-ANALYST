import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { loadFile, validateDatasetSize } from './dataLoader';
import { detectRelationships } from './relationshipDetector';
import { analyzeDataset, detectDatasetCurrency } from './schemaAnalyzer';
import { sqliteManager } from './sqliteManager';
import type { RawParsedTable, TableSchema } from './dataTypes';

export type DatabaseRequest =
  | { kind: 'parse'; file: File }
  | { kind: 'inspect'; tables: RawParsedTable[] }
  | { kind: 'replace'; tables: RawParsedTable[]; schemas: TableSchema[] }
  | { kind: 'query'; sql: string };

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<{ id: number; request: DatabaseRequest }>) => void) | null;
  postMessage: (response: unknown) => void;
};

scope.onmessage = async ({ data: { id, request } }) => {
  try {
    let result: unknown;
    switch (request.kind) {
      case 'parse':
        result = await loadFile(request.file);
        break;
      case 'inspect': {
        validateDatasetSize(request.tables);
        const schemas = analyzeDataset(request.tables);
        result = {
          schemas,
          relationships: detectRelationships(schemas, request.tables),
          ...detectDatasetCurrency(request.tables),
        };
        break;
      }
      case 'replace':
        validateDatasetSize(request.tables);
        await sqliteManager.init(wasmUrl);
        await sqliteManager.loadTables(request.tables, request.schemas);
        break;
      case 'query':
        result = sqliteManager.executeQuery(request.sql);
        break;
    }
    scope.postMessage({ id, result });
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
