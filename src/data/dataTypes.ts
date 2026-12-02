import type { DateOrder } from './spreadsheetDates';

export type SQLiteDataType = 'INTEGER' | 'REAL' | 'TEXT' | 'BLOB' | 'NULL';

export type InferredDataType = 'INTEGER' | 'REAL' | 'TEXT' | 'DATE' | 'TIMESTAMP' | 'BOOLEAN';

export interface ColumnSchema {
  name: string;
  originalName: string;
  sqliteType: SQLiteDataType;
  inferredType: InferredDataType;
  nullable: boolean;
  nullPercentage: number;
  uniqueCount: number;
  totalCount: number;
  isPrimaryKeyCandidate: boolean;
  isForeignKeyCandidate: boolean;
  sampleValues: (string | number | boolean | null)[];
  dateOrder?: DateOrder;
  minDate?: string;
  maxDate?: string;
  availableYears?: string[];
  description?: string;
}

export interface TableSchema {
  name: string;
  originalName: string;
  rowCount: number;
  columnCount: number;
  columns: ColumnSchema[];
  primaryKeys: string[];
  foreignKeys: ForeignKeyDefinition[];
  description?: string;
}

export interface ForeignKeyDefinition {
  column: string;
  targetTable: string;
  targetColumn: string;
  confidence: 'High' | 'Medium' | 'Low';
  confirmedByUser?: boolean;
}

export interface RelationshipCandidate {
  id: string;
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
  confidence: 'High' | 'Medium' | 'Low';
  overlapPercentage: number;
  reason: string;
  confirmed: boolean;
}

export interface RawParsedTable {
  name: string;
  fileName: string;
  headers: string[];
  rows: Record<string, any>[];
  fileSize?: number;
}

export interface DatasetMetadata {
  id: string;
  name: string;
  source: 'demo' | 'upload';
  createdAt: Date;
  tables: TableSchema[];
  relationships: RelationshipCandidate[];
  totalRows: number;
  totalTables: number;
  aiDescription?: string;
  currency?: string; // e.g. 'INR', 'USD', 'EUR', or undefined for neutral
  currencySymbol?: string;
  currencyCodes?: string[]; // e.g. '₹', '$', '€', or undefined
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, any>[];
  values: any[][];
  executionTimeMs: number;
  rowCount: number;
}
