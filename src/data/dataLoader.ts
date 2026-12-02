import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { RawParsedTable } from './dataTypes';

const maxFileBytes = 25 * 1024 * 1024;
const maxRows = 250_000;
const maxColumns = 100;
const maxCells = 2_000_000;
const maxTables = 20;

export function validateDatasetSize(tables: RawParsedTable[]) {
  if (tables.length > maxTables) throw new Error('A dataset can contain up to 20 tables.');
  let cells = 0;
  for (const table of tables) {
    if (table.rows.length > maxRows) throw new Error('A table can contain up to 250,000 rows.');
    if (table.headers.length > maxColumns) throw new Error('A table can contain up to 100 columns.');
    cells += table.rows.length * table.headers.length;
  }
  if (cells > maxCells) throw new Error('A dataset can contain up to 2 million cells.');
}

/**
 * Sanitizes table or column name into a valid SQLite identifier.
 */
export function sanitizeIdentifier(name: string): string {
  if (!name || typeof name !== 'string') return 'unnamed_field';
  
  let clean = name
    .trim()
    .toLowerCase()
    .replace(/[^\w\s]/g, '') // remove special symbols
    .replace(/\s+/g, '_'); // replace spaces with underscores

  // If starts with number or keyword conflict, prefix with underscore or 'tbl_'
  if (/^[0-9]|^sqlite_/.test(clean) || clean === '__proto__') {
    clean = `col_${clean}`;
  }
  
  if (!clean) {
    clean = 'unnamed_field';
  }

  return clean;
}

/**
 * Parses a CSV string or File into a RawParsedTable.
 */
export function parseCSV(content: string, fileName: string): RawParsedTable {
  const parseResult = Papa.parse(content, {
    header: true,
    dynamicTyping: false, // We do our own rigorous type inference
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  });

  const parseError = parseResult.errors.find(error => error.code !== 'UndetectableDelimiter');
  if (parseError) throw new Error('CSV structure error: ' + parseError.message);

  const rawRows = (parseResult.data as Record<string, any>[]).filter(
    (row) => row && Object.keys(row).length > 0
  );

  const rawHeaders = parseResult.meta.fields || (rawRows[0] ? Object.keys(rawRows[0]) : []);
  
  if (!rawHeaders.length) throw new Error('The CSV has no column headers.');

  // Map headers to sanitized unique names
  const headerMap = new Map<string, string>();
  const usedNames = new Set<string>();

  const sanitizedHeaders = rawHeaders.map((raw) => {
    let sanitized = sanitizeIdentifier(raw);
    let counter = 1;
    while (usedNames.has(sanitized)) {
      sanitized = `${sanitizeIdentifier(raw)}_${counter++}`;
    }
    usedNames.add(sanitized);
    headerMap.set(raw, sanitized);
    return sanitized;
  });

  // Transform rows to sanitized keys
  const rows = rawRows.map((rawRow) => {
    const cleanRow: Record<string, any> = Object.create(null);
    for (const [key, val] of Object.entries(rawRow)) {
      const cleanKey = headerMap.get(key) || sanitizeIdentifier(key);
      cleanRow[cleanKey] = val === '' || val === undefined ? null : val;
    }
    return cleanRow;
  });

  const baseName = fileName.replace(/\.[^/.]+$/, '');
  const sanitizedTableName = sanitizeIdentifier(baseName);

  return {
    name: sanitizedTableName,
    fileName,
    headers: sanitizedHeaders,
    rows,
  };
}

/**
 * Parses JSON content into RawParsedTable.
 */
export function parseJSON(content: string, fileName: string): RawParsedTable {
  let parsed: any;
  try {
    parsed = JSON.parse(content);
  } catch (err: any) {
    throw new Error(`Failed to parse JSON file "${fileName}": ${err.message}`);
  }

  let rawRows: Record<string, any>[] = [];
  if (Array.isArray(parsed)) {
    rawRows = parsed;
  } else if (parsed && typeof parsed === 'object') {
    // If it's an object containing an array (e.g. { "data": [...] } or { "orders": [...] })
    const arrayKey = Object.keys(parsed).find((k) => Array.isArray(parsed[k]));
    if (arrayKey) {
      rawRows = parsed[arrayKey];
    } else {
      rawRows = [parsed];
    }
  }

  if (rawRows.length === 0) {
    throw new Error(`JSON file "${fileName}" contains no records.`);
  }

  if (rawRows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw new Error('JSON records must be objects with named fields.');
  }

  // Extract all unique headers across objects
  const headerSet = new Set<string>();
  rawRows.forEach((row) => {
    if (row && typeof row === 'object') {
      Object.keys(row).forEach((k) => headerSet.add(k));
    }
  });

  for (const row of rawRows) {
    if (Object.values(row).some(value => typeof value === 'number' &&
      (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))))) {
      throw new Error('JSON contains a number outside the safe range. Quote large numeric identifiers to import them as text.');
    }
  }

  const rawHeaders = Array.from(headerSet);
  if (!rawHeaders.length) throw new Error('The JSON has no named fields.');
  const headerMap = new Map<string, string>();
  const usedNames = new Set<string>();

  const sanitizedHeaders = rawHeaders.map((raw) => {
    let sanitized = sanitizeIdentifier(raw);
    let counter = 1;
    while (usedNames.has(sanitized)) {
      sanitized = `${sanitizeIdentifier(raw)}_${counter++}`;
    }
    usedNames.add(sanitized);
    headerMap.set(raw, sanitized);
    return sanitized;
  });

  const rows = rawRows.map((rawRow) => {
    const cleanRow: Record<string, any> = Object.create(null);
    for (const [key, val] of Object.entries(rawRow)) {
      const cleanKey = headerMap.get(key) || sanitizeIdentifier(key);
      cleanRow[cleanKey] = val != null && typeof val === 'object' ? JSON.stringify(val) : val ?? null;
    }
    return cleanRow;
  });

  const baseName = fileName.replace(/\.[^/.]+$/, '');
  return {
    name: sanitizeIdentifier(baseName),
    fileName,
    headers: sanitizedHeaders,
    rows,
  };
}

/**
 * Parses an Excel Workbook into multiple RawParsedTable (one per sheet or active sheet).
 */
export function parseExcel(data: ArrayBuffer, fileName: string): RawParsedTable[] {
  const workbook = XLSX.read(data, { type: 'array', cellDates: true, sheetRows: maxRows + 2 });
  if (workbook.SheetNames.length > maxTables) throw new Error('A workbook can contain up to 20 worksheets.');
  const tables: RawParsedTable[] = [];

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    const rangeRef = worksheet['!fullref'] ?? worksheet['!ref'];
    if (!rangeRef) continue;
    const range = XLSX.utils.decode_range(rangeRef);
    const columns = range.e.c - range.s.c + 1;
    const rowCount = range.e.r - range.s.r;
    if (columns > maxColumns || rowCount > maxRows || rowCount * columns > maxCells) {
      throw new Error('Worksheet "' + sheetName + '" exceeds the supported size. Remove unused rows or columns.');
    }
    const rawRows: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, {
      defval: null,
      raw: true,
    });

    if (rawRows.length === 0) continue;

    const rawHeaders = Object.keys(rawRows[0] || {});
    const headerMap = new Map<string, string>();
    const usedNames = new Set<string>();

    const sanitizedHeaders = rawHeaders.map((raw) => {
      let sanitized = sanitizeIdentifier(raw);
      let counter = 1;
      while (usedNames.has(sanitized)) {
        sanitized = `${sanitizeIdentifier(raw)}_${counter++}`;
      }
      usedNames.add(sanitized);
      headerMap.set(raw, sanitized);
      return sanitized;
    });

    const rows = rawRows.map((rawRow) => {
      const cleanRow: Record<string, any> = Object.create(null);
      for (const [key, val] of Object.entries(rawRow)) {
        const cleanKey = headerMap.get(key) || sanitizeIdentifier(key);
        cleanRow[cleanKey] = val instanceof Date ? val.toISOString() : val ?? null;
      }
      return cleanRow;
    });

    const tableName = workbook.SheetNames.length === 1
      ? sanitizeIdentifier(fileName.replace(/\.[^/.]+$/, ''))
      : sanitizeIdentifier(sheetName);

    tables.push({
      name: tableName,
      fileName: `${fileName}#${sheetName}`,
      headers: sanitizedHeaders,
      rows,
    });
  }

  if (tables.length === 0) {
    throw new Error(`Excel file "${fileName}" contains no data.`);
  }

  return tables;
}

/**
 * Reads a File object from browser input.
 */
export async function loadFile(file: File): Promise<RawParsedTable[]> {
  if (file.size > maxFileBytes) throw new Error('A file can be up to 25 MiB. Split or filter the data before importing.');
  const extension = file.name.split('.').pop()?.toLowerCase();
  let tables: RawParsedTable[];
  if (extension === 'csv') {
    tables = [parseCSV(await file.text(), file.name)];
  } else if (extension === 'json') {
    tables = [parseJSON(await file.text(), file.name)];
  } else if (extension === 'xlsx' || extension === 'xls') {
    tables = parseExcel(await file.arrayBuffer(), file.name);
  } else {
    throw new Error('Supported formats are CSV, JSON, XLSX, and XLS.');
  }
  validateDatasetSize(tables);
  return tables;
}
