import { ColumnSchema, InferredDataType, RawParsedTable, SQLiteDataType, TableSchema } from './dataTypes';

import { normalizeSpreadsheetDate, observedDateOrder, type DateOrder } from './spreadsheetDates';

const INTEGER_REGEX = /^-?\d+$/;
const FLOAT_REGEX = /^-?\d+\.\d+$/;
const BOOLEAN_VALUES = new Set(['true', 'false', '1', '0', 'yes', 'no', 't', 'f']);

/**
 * Infers the semantic type of a single value.
 */
function inferValueType(val: unknown, date?: string): InferredDataType | null {
  if (val === null || val === undefined || val === '') return null;

  if (typeof val === 'boolean') return 'BOOLEAN';
  if (typeof val === 'number') {
    return Number.isInteger(val) ? 'INTEGER' : 'REAL';
  }

  const str = String(val).trim();
  if (!str) return null;

  if (BOOLEAN_VALUES.has(str.toLowerCase())) {
    if (['true', 'false', 'yes', 'no'].includes(str.toLowerCase())) {
      return 'BOOLEAN';
    }
  }

  if (/^-?0[0-9]+$/.test(str)) return 'TEXT';

  if (INTEGER_REGEX.test(str)) {
    const num = Number(str);
    if (!isNaN(num) && Number.isSafeInteger(num)) {
      return 'INTEGER';
    }
  }

  if (FLOAT_REGEX.test(str)) {
    const num = Number(str);
    if (!isNaN(num)) {
      return 'REAL';
    }
  }

  if (date) return date.includes('T') ? 'TIMESTAMP' : 'DATE';

  return 'TEXT';
}

/**
 * Maps InferredDataType to SQLiteDataType.
 */
export function mapToSQLiteType(inferred: InferredDataType): SQLiteDataType {
  switch (inferred) {
    case 'INTEGER':
      return 'INTEGER';
    case 'REAL':
      return 'REAL';
    case 'BOOLEAN':
      return 'INTEGER';
    case 'DATE':
    case 'TIMESTAMP':
    case 'TEXT':
    default:
      return 'TEXT';
  }
}

/**
 * Analyzes a single column across all rows.
 */
export function analyzeColumn(columnName: string, rows: Record<string, any>[]): ColumnSchema {
  const totalCount = rows.length;
  let nullCount = 0;
  const typeCounts: Record<InferredDataType, number> = {
    INTEGER: 0,
    REAL: 0,
    BOOLEAN: 0,
    DATE: 0,
    TIMESTAMP: 0,
    TEXT: 0,
  };

  const uniqueSet = new Set<string>();
  const samples: ColumnSchema['sampleValues'] = [];
  const dateOrders = new Set<DateOrder>();
  const normalizedDates = new Set<string>();
  for (const row of rows) {
    const order = observedDateOrder(row[columnName]);
    if (order) dateOrders.add(order);
  }
  const dateOrder = dateOrders.size === 1 ? dateOrders.values().next().value : undefined;

  for (const row of rows) {
    const val = row[columnName];
    if (val === null || val === undefined || (typeof val === 'string' && !val.trim())) {
      nullCount++;
      continue;
    }

    const strVal = String(val);
    uniqueSet.add(strVal);

    if (samples.length < 5 && !samples.includes(val)) {
      samples.push(val);
    }

    const date = normalizeSpreadsheetDate(val, dateOrder);
    if (date) normalizedDates.add(date);
    const valType = inferValueType(val, date);
    if (valType) {
      typeCounts[valType]++;
    }
  }

  const nonNullCount = totalCount - nullCount;
  const nullPercentage = totalCount > 0 ? (nullCount / totalCount) * 100 : 0;
  const uniqueCount = uniqueSet.size;

  let inferredType: InferredDataType = 'TEXT';
  if (nonNullCount === 0) {
    inferredType = 'TEXT';
  } else {
    const numericCount = typeCounts.INTEGER + typeCounts.REAL;
    if (numericCount === nonNullCount) {
      inferredType = typeCounts.REAL > 0 ? 'REAL' : 'INTEGER';
    } else if (typeCounts.BOOLEAN === nonNullCount) {
      inferredType = 'BOOLEAN';
    } else if (typeCounts.DATE + typeCounts.TIMESTAMP === nonNullCount) {
      inferredType = typeCounts.TIMESTAMP > 0 ? 'TIMESTAMP' : 'DATE';
    } else {
      inferredType = 'TEXT';
    }
  }

  const sqliteType = mapToSQLiteType(inferredType);

  const lowerName = columnName.toLowerCase();
  const isIdName = lowerName === 'id' || lowerName.endsWith('_id') || lowerName.endsWith('_key');
  const isUniqueEnough = totalCount > 0 && uniqueCount === nonNullCount && nullCount === 0;
  const isPrimaryKeyCandidate = isUniqueEnough && isIdName;

  const isForeignKeyCandidate = isIdName && !isPrimaryKeyCandidate;

  // Extract date range and available years if column is temporal
  let minDate: string | undefined;
  let maxDate: string | undefined;
  let availableYears: string[] | undefined;

  if (inferredType === 'DATE' || inferredType === 'TIMESTAMP') {
    const dates = [...normalizedDates].sort();
    availableYears = [...new Set(dates.map(date => date.slice(0, 4)))];
    minDate = dates[0];
    maxDate = dates[dates.length - 1];
  }

  return {
    name: columnName,
    originalName: columnName,
    sqliteType,
    inferredType,
    nullable: nullCount > 0,
    nullPercentage: Math.round(nullPercentage * 10) / 10,
    uniqueCount,
    totalCount,
    isPrimaryKeyCandidate,
    isForeignKeyCandidate,
    sampleValues: samples,
    dateOrder,
    minDate,
    maxDate,
    availableYears,
  };
}

/**
 * Analyzes a raw parsed table into a structured TableSchema.
 */
export function analyzeTableSchema(rawTable: RawParsedTable): TableSchema {
  const columns: ColumnSchema[] = rawTable.headers.map((colName) =>
    analyzeColumn(colName, rawTable.rows)
  );

  const keyCandidates = columns.filter(column => column.isPrimaryKeyCandidate);
  const primaryKey = keyCandidates.find(column => column.name.toLowerCase() === 'id')
    ?? (keyCandidates.length === 1 ? keyCandidates[0] : undefined);
  const primaryKeys = primaryKey ? [primaryKey.name] : [];

  return {
    name: rawTable.name,
    originalName: rawTable.name,
    rowCount: rawTable.rows.length,
    columnCount: columns.length,
    columns,
    primaryKeys,
    foreignKeys: [],
  };
}

/**
 * Analyzes all tables in a dataset.
 */
export function analyzeDataset(rawTables: RawParsedTable[]): TableSchema[] {
  return rawTables.map(analyzeTableSchema);
}

const currencyAliases: Record<string, string> = {
  inr: 'INR', rupees: 'INR', usd: 'USD', dollars: 'USD',
  eur: 'EUR', euros: 'EUR', gbp: 'GBP', pounds: 'GBP',
};
const currencySymbols: Record<string, string> = {
  INR: '\u20b9', USD: '$', EUR: '\u20ac', GBP: '\u00a3',
};

export function currencyFromColumnName(name: string): string | undefined {
  return currencyAliases[name.toLowerCase().split(/[^a-z]+/).at(-1) ?? ''];
}

export function detectDatasetCurrency(rawTables: RawParsedTable[]): {
  currency?: string;
  currencySymbol?: string;
  currencyCodes?: string[];
} {
  const codes = new Set<string>();
  for (const table of rawTables) {
    for (const header of table.headers) {
      const explicit = currencyFromColumnName(header);
      if (explicit) codes.add(explicit);
      if (!/^currency(?:[ _]code)?$/i.test(header)) continue;
      for (const row of table.rows) {
        const value = typeof row[header] === 'string' ? row[header].trim().toUpperCase() : '';
        if (/^[A-Z]{3}$/.test(value)) codes.add(value);
        else codes.add('unknown');
      }
    }
  }
  const currencyCodes = [...codes].sort();
  if (currencyCodes.length !== 1 || currencyCodes[0] === 'unknown') return { currencyCodes };
  const [currency] = currencyCodes;
  return { currency, currencySymbol: currencySymbols[currency], currencyCodes };
}
