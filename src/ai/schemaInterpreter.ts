import type { TableSchema } from '../data/dataTypes';

export function describeDataset(tables: TableSchema[]): string {
  const rows = tables.reduce((sum, table) => sum + table.rowCount, 0);
  return `${rows.toLocaleString()} records across ${tables.length} ${tables.length === 1 ? 'table' : 'tables'}.`;
}
