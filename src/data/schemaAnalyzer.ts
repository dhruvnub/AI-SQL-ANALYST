import { ColumnSchema, InferredDataType, RawParsedTable, SQLiteDataType, TableSchema } from './dataTypes';

const DATE_REGEX = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$|^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/;
const TIMESTAMP_REGEX = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}[ T]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/;
const INTEGER_REGEX = /^-?\d+$/;
const FLOAT_REGEX = /^-?\d+\.\d+$/;
const BOOLEAN_VALUES = new Set(['true', 'false', '1', '0', 'yes', 'no', 't', 'f']);

/**
 * Infers the semantic type of a single value.
 */
function inferValueType(val: any): InferredDataType | null {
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

  if (TIMESTAMP_REGEX.test(str)) {
    return 'TIMESTAMP';
  }

  if (DATE_REGEX.test(str)) {
    return 'DATE';
  }

  if (str.length > 8 && !isNaN(Date.parse(str)) && /[a-zA-Z0-9]/.test(str)) {
    if (str.includes(':')) return 'TIMESTAMP';
    if (str.includes('-') || str.includes('/')) return 'DATE';
  }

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
  const samples: any[] = [];

  for (const row of rows) {
    const val = row[columnName];
    if (val === null || val === undefined || val === '') {
      nullCount++;
      continue;
    }

    const strVal = String(val);
    uniqueSet.add(strVal);

    if (samples.length < 5 && !samples.includes(val)) {
      samples.push(val);
    }

    const valType = inferValueType(val);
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
    if (numericCount / nonNullCount >= 0.9) {
      inferredType = typeCounts.REAL > 0 ? 'REAL' : 'INTEGER';
    } else if (typeCounts.BOOLEAN / nonNullCount >= 0.9) {
      inferredType = 'BOOLEAN';
    } else if ((typeCounts.DATE + typeCounts.TIMESTAMP) / nonNullCount >= 0.9) {
      inferredType = typeCounts.TIMESTAMP > 0 ? 'TIMESTAMP' : 'DATE';
    } else {
      inferredType = 'TEXT';
    }
  }

  const sqliteType = mapToSQLiteType(inferredType);

  const lowerName = columnName.toLowerCase();
  const isIdName = lowerName === 'id' || lowerName.endsWith('_id') || lowerName.endsWith('id') || lowerName.endsWith('_key');
  const isUniqueEnough = totalCount > 0 && uniqueCount === nonNullCount && nullCount === 0;
  const isPrimaryKeyCandidate = isUniqueEnough && (isIdName || totalCount === uniqueCount);

  const isForeignKeyCandidate = isIdName && !isPrimaryKeyCandidate;

  // Extract date range and available years if column is temporal
  let minDate: string | undefined;
  let maxDate: string | undefined;
  let availableYears: string[] | undefined;

  if (inferredType === 'DATE' || inferredType === 'TIMESTAMP') {
    const yearsSet = new Set<string>();
    const validDates: string[] = [];

    for (const val of samples.concat(Array.from(uniqueSet))) {
      const str = String(val).trim();
      const yearMatch = str.match(/\b(19\d\d|20\d\d)\b/);
      if (yearMatch) {
        yearsSet.add(yearMatch[1]);
        validDates.push(str);
      }
    }

    if (yearsSet.size > 0) {
      availableYears = Array.from(yearsSet).sort();
    }
    if (validDates.length > 0) {
      validDates.sort();
      minDate = validDates[0];
      maxDate = validDates[validDates.length - 1];
    }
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

  const primaryKeys = columns
    .filter((col) => col.isPrimaryKeyCandidate)
    .map((col) => col.name);

  if (primaryKeys.length === 0) {
    const idCol = columns.find((c) => c.name.toLowerCase() === 'id');
    if (idCol) {
      idCol.isPrimaryKeyCandidate = true;
      primaryKeys.push(idCol.name);
    }
  }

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

/**
 * Detects if the dataset explicitly specifies a currency (e.g. price_inr, price_usd, currency column).
 * If no explicit currency indicators are found, returns undefined (neutral numeric formatting).
 */
export function detectDatasetCurrency(
  rawTables: RawParsedTable[]
): { currency?: string; currencySymbol?: string } {
  for (const table of rawTables) {
    for (const header of table.headers) {
      const lower = header.toLowerCase();
      if (lower.endsWith('_inr') || lower.endsWith('_rupees') || lower === 'inr') {
        return { currency: 'INR', currencySymbol: '₹' };
      }
      if (lower.endsWith('_usd') || lower.endsWith('_dollars') || lower === 'usd') {
        return { currency: 'USD', currencySymbol: '$' };
      }
      if (lower.endsWith('_eur') || lower.endsWith('_euros') || lower === 'eur') {
        return { currency: 'EUR', currencySymbol: '€' };
      }
      if (lower.endsWith('_gbp') || lower.endsWith('_pounds') || lower === 'gbp') {
        return { currency: 'GBP', currencySymbol: '£' };
      }

      // Check if there is a 'currency' column with sample values
      if (lower === 'currency') {
        const sample = table.rows.find((r) => r[header])?.[header];
        if (sample && typeof sample === 'string') {
          const sUpper = sample.trim().toUpperCase();
          if (sUpper === 'INR') return { currency: 'INR', currencySymbol: '₹' };
          if (sUpper === 'USD') return { currency: 'USD', currencySymbol: '$' };
          if (sUpper === 'EUR') return { currency: 'EUR', currencySymbol: '€' };
          if (sUpper === 'GBP') return { currency: 'GBP', currencySymbol: '£' };
        }
      }
    }
  }

  // Do NOT assume currency; return neutral formatting
  return { currency: undefined, currencySymbol: undefined };
}
