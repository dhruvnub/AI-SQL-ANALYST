import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { RawParsedTable } from './dataTypes';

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
  if (/^[0-9]/.test(clean)) {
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

  if (parseResult.errors && parseResult.errors.length > 0) {
    console.warn('CSV parse warnings/errors:', parseResult.errors);
  }

  const rawRows = (parseResult.data as Record<string, any>[]).filter(
    (row) => row && Object.keys(row).length > 0
  );

  const rawHeaders = parseResult.meta.fields || (rawRows[0] ? Object.keys(rawRows[0]) : []);
  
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
    const cleanRow: Record<string, any> = {};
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

  // Extract all unique headers across objects
  const headerSet = new Set<string>();
  rawRows.forEach((row) => {
    if (row && typeof row === 'object') {
      Object.keys(row).forEach((k) => headerSet.add(k));
    }
  });

  const rawHeaders = Array.from(headerSet);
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
    const cleanRow: Record<string, any> = {};
    for (const [key, val] of Object.entries(rawRow)) {
      const cleanKey = headerMap.get(key) || sanitizeIdentifier(key);
      cleanRow[cleanKey] = val === undefined ? null : val;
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
  const workbook = XLSX.read(data, { type: 'array' });
  const tables: RawParsedTable[] = [];

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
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
      const cleanRow: Record<string, any> = {};
      for (const [key, val] of Object.entries(rawRow)) {
        const cleanKey = headerMap.get(key) || sanitizeIdentifier(key);
        cleanRow[cleanKey] = val === undefined ? null : val;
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
  const extension = file.name.split('.').pop()?.toLowerCase();

  if (extension === 'csv') {
    const text = await file.text();
    return [parseCSV(text, file.name)];
  } else if (extension === 'json') {
    const text = await file.text();
    return [parseJSON(text, file.name)];
  } else if (extension === 'xlsx' || extension === 'xls') {
    const buffer = await file.arrayBuffer();
    return parseExcel(buffer, file.name);
  } else {
    throw new Error(`Unsupported file type ".${extension}". Supported formats: CSV, JSON, XLSX.`);
  }
}
