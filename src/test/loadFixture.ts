import { sqliteManager } from '../data/sqliteManager';
import type { TableSchema } from '../data/dataTypes';

export async function loadFixture(schema: TableSchema, headers: string[], values: (string | number | null)[][]) {
  await sqliteManager.loadTables([{
    name: schema.name,
    fileName: schema.originalName,
    headers,
    rows: values.map(row => Object.fromEntries(headers.map((header, index) => [header, row[index]]))),
  }], [schema]);
}
