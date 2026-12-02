import type { DatabaseRequest } from './analysis.worker';
import type { QueryResult, RawParsedTable, RelationshipCandidate, TableSchema } from './dataTypes';

interface Inspection {
  schemas: TableSchema[];
  relationships: RelationshipCandidate[];
  currency?: string;
  currencySymbol?: string;
  currencyCodes?: string[];
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let worker: Worker | undefined;
let sequence = 0;
const pending = new Map<number, PendingRequest>();
let activeDataset: { tables: RawParsedTable[]; schemas: TableSchema[] } | undefined;
let recovery: Promise<void> | undefined;
let needsRecovery = false;

function stopWorker(error: Error) {
  worker?.terminate();
  worker = undefined;
  needsRecovery = Boolean(activeDataset);
  for (const request of pending.values()) {
    clearTimeout(request.timer);
    request.reject(error);
  }
  pending.clear();
}

function send<T>(request: DatabaseRequest, timeout: number): Promise<T> {
  if (!worker) {
    const current = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
    worker = current;
    current.onmessage = ({ data }) => {
      const waiting = pending.get(data.id);
      if (!waiting) return;
      clearTimeout(waiting.timer);
      pending.delete(data.id);
      if (data.error) waiting.reject(new Error(data.error));
      else waiting.resolve(data.result);
    };
    current.onerror = () => {
      if (worker === current) stopWorker(new Error('The local data engine stopped. Please try again.'));
    };
  }

  const current = worker;
  const id = ++sequence;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      stopWorker(new Error(request.kind === 'query'
        ? 'The query timed out. Add filters or simplify the query and try again.'
        : 'Processing timed out. Try a smaller dataset.'));
    }, timeout);
    pending.set(id, { resolve: value => resolve(value as T), reject, timer });
    try {
      current.postMessage({ id, request });
    } catch (error) {
      pending.delete(id);
      clearTimeout(timer);
      reject(error);
    }
  });
}

export const parseFileInWorker = (file: File) => send<RawParsedTable[]>({ kind: 'parse', file }, 60_000);

export const inspectInWorker = (tables: RawParsedTable[]) => send<Inspection>({ kind: 'inspect', tables }, 60_000);

export async function replaceDataset(tables: RawParsedTable[], schemas: TableSchema[]) {
  await send<void>({ kind: 'replace', tables, schemas }, 60_000);
  activeDataset = { tables, schemas };
  needsRecovery = false;
}

export const getActiveTables = () => activeDataset?.tables;

export async function queryDataset(sql: string): Promise<QueryResult> {
  if (needsRecovery && activeDataset) {
    const snapshot = activeDataset;
    recovery ??= replaceDataset(snapshot.tables, snapshot.schemas).finally(() => { recovery = undefined; });
    await recovery;
  }
  return send<QueryResult>({ kind: 'query', sql }, 15_000);
}
