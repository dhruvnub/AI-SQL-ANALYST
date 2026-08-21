import initSqlJsFn, { Database, SqlJsStatic } from 'sql.js';
import { QueryResult, RawParsedTable, TableSchema } from './dataTypes';

function getInitSqlJs(): (config?: any) => Promise<SqlJsStatic> {
  if (typeof initSqlJsFn === 'function') return initSqlJsFn;
  if ((initSqlJsFn as any)?.default && typeof (initSqlJsFn as any).default === 'function') {
    return (initSqlJsFn as any).default;
  }
  if (typeof window !== 'undefined' && (window as any).initSqlJs) {
    return (window as any).initSqlJs;
  }
  return initSqlJsFn;
}

/**
 * Normalizes common date string formats (MM/DD/YYYY, DD-MM-YYYY, etc.) to standard ISO YYYY-MM-DD for SQLite WASM.
 */
function normalizeDateToISO(val: any): string {
  if (val === null || val === undefined || val === '') return val;
  const str = String(val).trim();

  // Already standard ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str;
  }

  // Format MM/DD/YYYY or M/D/YYYY
  const mdyMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)$/);
  if (mdyMatch) {
    const month = mdyMatch[1].padStart(2, '0');
    const day = mdyMatch[2].padStart(2, '0');
    const year = mdyMatch[3];
    const timePart = mdyMatch[4]?.trim();
    return timePart ? `${year}-${month}-${day} ${timePart}` : `${year}-${month}-${day}`;
  }

  // Format DD-MM-YYYY or D-M-YYYY
  const dmyMatch = str.match(/^(\d{1,2})-(\d{1,2})-(\d{4})(.*)$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    const timePart = dmyMatch[4]?.trim();
    return timePart ? `${year}-${month}-${day} ${timePart}` : `${year}-${month}-${day}`;
  }

  // General Date parse fallback
  const parsed = Date.parse(str);
  if (!isNaN(parsed) && str.length > 5 && /[a-zA-Z0-9]/.test(str)) {
    const d = new Date(parsed);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  return str;
}

class SQLiteManager {
  private SQL: SqlJsStatic | null = null;
  private db: Database | null = null;
  private isInitialized = false;

  /**
   * Initializes the sql.js WASM engine.
   */
  async init(): Promise<void> {
    if (this.isInitialized && this.db) return;

    try {
      const initSql = getInitSqlJs();
      // Check if running in Node.js / Vitest test environment
      const isNode = typeof process !== 'undefined' && Boolean(process.versions?.node);

      if (isNode) {
        // In Node / Vitest, read wasm file directly into buffer
        try {
          const fs = await import('fs');
          const path = await import('path');
          const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
          if (fs.existsSync(wasmPath)) {
            const buffer = fs.readFileSync(wasmPath);
            const wasmBinary = new Uint8Array(buffer).buffer;
            this.SQL = await initSql({ wasmBinary });
          } else {
            this.SQL = await initSql();
          }
        } catch (nodeErr) {
          this.SQL = await initSql();
        }
      } else {
        // In Browser environment, fetch from public root
        this.SQL = await initSql({
          locateFile: (file: string) => `/${file}`,
        });
      }

      if (!this.SQL) {
        throw new Error('Failed to initialize sql.js binary.');
      }

      this.db = new this.SQL.Database();
      this.isInitialized = true;
      console.log('SQLite WASM database initialized successfully.');
    } catch (err: any) {
      console.error('Failed to initialize SQLite WASM:', err);
    }
  }

  async initialize(): Promise<void> {
    return this.init();
  }

  /**
   * Resets and clears the current database instance.
   */
  reset(): void {
    if (this.db) {
      try {
        this.db.close();
      } catch (e) {
        // ignore close errors
      }
      this.db = null;
    }
    if (this.SQL) {
      this.db = new this.SQL.Database();
    }
  }

  /**
   * Loads a set of parsed tables into the SQLite database.
   */
  async loadTables(tables: RawParsedTable[], schemas: TableSchema[]): Promise<void> {
    if (!this.db) {
      await this.init();
    }
    if (!this.db) throw new Error('Database is not initialized.');

    // Build a map of schema by table name
    const schemaMap = new Map<string, TableSchema>();
    schemas.forEach((s) => schemaMap.set(s.name, s));

    for (const table of tables) {
      const schema = schemaMap.get(table.name);
      const columns = table.headers;

      // 1. Build CREATE TABLE statement
      const colDefs: string[] = columns.map((col) => {
        const colSchema = schema?.columns.find((c) => c.name === col);
        const sqliteType = colSchema?.sqliteType || 'TEXT';
        return `"${col}" ${sqliteType}`;
      });

      // Add Primary Key if defined
      if (schema && schema.primaryKeys.length > 0) {
        const pkCols = schema.primaryKeys.map((k) => `"${k}"`).join(', ');
        colDefs.push(`PRIMARY KEY (${pkCols})`);
      }

      const createSql = `CREATE TABLE IF NOT EXISTS "${table.name}" (\n  ${colDefs.join(',\n  ')}\n);`;
      this.db.run(createSql);

      // 2. Batch insert rows inside a transaction
      if (table.rows.length > 0) {
        this.db.run('BEGIN TRANSACTION;');
        const placeholders = columns.map(() => '?').join(', ');
        const insertSql = `INSERT INTO "${table.name}" ("${columns.join('", "')}") VALUES (${placeholders});`;
        const stmt = this.db.prepare(insertSql);

        try {
          for (const row of table.rows) {
            const values = columns.map((col) => {
              const val = row[col];
              if (val === undefined || val === null || val === '') return null;
              const colSchema = schema?.columns.find((c) => c.name === col);
              if (colSchema && (colSchema.inferredType === 'DATE' || colSchema.inferredType === 'TIMESTAMP')) {
                return normalizeDateToISO(val);
              }
              return val;
            });
            stmt.run(values);
          }
        } finally {
          stmt.free();
        }

        this.db.run('COMMIT;');
      }
    }
  }

  /**
   * Executes a read-only SQL query against the SQLite WASM database.
   */
  executeQuery(sql: string): QueryResult {
    if (!this.db) {
      throw new Error('SQLite database is not initialized. Please load a dataset first.');
    }

    const startTime = performance.now();
    try {
      const results = this.db.exec(sql);
      const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

      if (!results || results.length === 0) {
        return {
          columns: [],
          rows: [],
          values: [],
          executionTimeMs,
          rowCount: 0,
        };
      }

      // First result set
      const firstResult = results[0];
      const columns = firstResult.columns;
      const values = firstResult.values;

      const rows: Record<string, any>[] = values.map((rowVals) => {
        const rowObj: Record<string, any> = {};
        columns.forEach((col, idx) => {
          rowObj[col] = rowVals[idx];
        });
        return rowObj;
      });

      return {
        columns,
        rows,
        values,
        executionTimeMs,
        rowCount: rows.length,
      };
    } catch (err: any) {
      const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
      throw new Error(`SQLite execution error (${executionTimeMs}ms): ${err.message}`);
    }
  }

  /**
   * Gets list of all user tables in the database.
   */
  getTables(): string[] {
    if (!this.db) return [];
    try {
      const res = this.db.exec(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
      );
      if (res.length > 0 && res[0].values) {
        return res[0].values.map((v) => String(v[0]));
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  /**
   * Fetches sample rows for a table for preview.
   */
  getTablePreview(tableName: string, limit = 10): Record<string, any>[] {
    if (!this.db) return [];
    try {
      const safeName = tableName.replace(/"/g, '""');
      const res = this.executeQuery(`SELECT * FROM "${safeName}" LIMIT ${limit};`);
      return res.rows;
    } catch (e) {
      return [];
    }
  }

  /**
   * Gets total row count for a table.
   */
  getTableRowCount(tableName: string): number {
    if (!this.db) return 0;
    try {
      const safeName = tableName.replace(/"/g, '""');
      const res = this.executeQuery(`SELECT COUNT(*) as count FROM "${safeName}";`);
      if (res.rows.length > 0) {
        return Number(res.rows[0].count || 0);
      }
      return 0;
    } catch (e) {
      return 0;
    }
  }

  isReady(): boolean {
    return this.isInitialized && this.db !== null;
  }
}

// Export singleton instance
export const sqliteManager = new SQLiteManager();
export default sqliteManager;
