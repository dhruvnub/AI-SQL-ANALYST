import type { DatasetMetadata, RawParsedTable } from './dataTypes';

interface SavedDataset {
  metadata: DatasetMetadata;
  tables: RawParsedTable[];
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ai-sql-analyst', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function accessWorkspace<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction('workspace', mode);
      const request = operation(transaction.objectStore('workspace'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error('Local storage was interrupted.'));
    });
  } finally {
    database.close();
  }
}

export const readSavedDataset = () =>
  accessWorkspace<SavedDataset | undefined>('readonly', store => store.get('dataset'));

export const saveDatasetLocally = (dataset: SavedDataset) =>
  accessWorkspace('readwrite', store => store.put(dataset, 'dataset'));

export const forgetSavedDataset = () =>
  accessWorkspace('readwrite', store => store.delete('dataset'));
