import initSqlJsFn, { Database, SqlJsStatic, SqlValue } from 'sql.js';
import { validateSQL } from '../security/sqlValidator';
import { normalizeSpreadsheetDate } from './spreadsheetDates';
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

class SQLiteManager {
  private SQL: SqlJsStatic | null = null;
  private db: Database | null = null;
  private initialization: Promise<void> | null = null;

  /**
   * Initializes the sql.js WASM engine.
   */
  async init(wasmUrl?: string): Promise<void> {
    if (this.db) return;
    this.initialization ??= this.initializeDatabase(wasmUrl);
    try {
      await this.initialization;
    } finally {
      this.initialization = null;
    }
  }

  private async initializeDatabase(wasmUrl?: string): Promise<void> {
    const initSql = getInitSqlJs();
    this.SQL = await initSql(wasmUrl ? { locateFile: () => wasmUrl } : undefined);
    this.db = this.createDatabase();
  }

  private createDatabase(): Database {
    if (!this.SQL) throw new Error('SQLite is not initialized.');
    const db = new this.SQL.Database();
    db.run('PRAGMA trusted_schema = OFF; PRAGMA query_only = ON;');
    return db;
  }

  async initialize(): Promise<void> {
    return this.init();
  }

  reset(): void {
    if (!this.SQL) return;
    const previous = this.db;
    this.db = this.createDatabase();
    previous?.close();
  }

  /**
   * Loads a set of parsed tables into the SQLite database.
   */
  async loadTables(tables: RawParsedTable[], schemas: TableSchema[]): Promise<void> {
    await this.init();
    const next = this.createDatabase();
    const schemaMap = new Map(schemas.map(schema => [schema.name, schema]));
    const quote = (identifier: string) => '"' + identifier.replaceAll('"', '""') + '"';

    try {
      next.run('PRAGMA query_only = OFF; BEGIN;');
      for (const table of tables) {
        const schema = schemaMap.get(table.name);
        const columnsByName = new Map(schema?.columns.map(column => [column.name, column]));
        const columns = table.headers.map(name => ({ name, schema: columnsByName.get(name) }));
        const definitions = columns.map(column => `${quote(column.name)} ${column.schema?.sqliteType ?? 'TEXT'}`);
        if (schema?.primaryKeys.length) {
          definitions.push(`PRIMARY KEY (${schema.primaryKeys.map(quote).join(', ')})`);
        }
        next.run(`CREATE TABLE ${quote(table.name)} (${definitions.join(', ')});`);

        const placeholders = columns.map(() => '?').join(', ');
        const stmt = next.prepare(`INSERT INTO ${quote(table.name)} VALUES (${placeholders});`);
        try {
          for (const row of table.rows) {
            const values = columns.map(({ name, schema: column }) => {
              const value = row[name];
              if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return null;
              if (column?.inferredType === 'DATE' || column?.inferredType === 'TIMESTAMP') {
                const date = normalizeSpreadsheetDate(value, column.dateOrder);
                if (!date) throw new Error('Column "' + column.name + '" contains an ambiguous or invalid date. Use YYYY-MM-DD.');
                return date;
              }
              if (column?.inferredType === 'BOOLEAN') {
                return ['true', 'yes', '1'].includes(String(value).trim().toLowerCase()) ? 1 : 0;
              }
              return value;
            });
            stmt.run(values);
          }
        } finally {
          stmt.free();
        }
      }
      next.run('COMMIT; PRAGMA query_only = ON;');
    } catch (error) {
      next.close();
      throw error;
    }

    const previous = this.db;
    this.db = next;
    previous?.close();
  }

  /**
   * Executes a read-only SQL query against the SQLite WASM database.
   */
  executeQuery(sql: string): QueryResult {
    if (!this.db) {
      throw new Error('SQLite database is not initialized. Please load a dataset first.');
    }

    const report = validateSQL(sql);
    if (!report.isSafe) throw new Error(report.blockedReason || 'Only read-only analytical SQL is allowed.');

    const startTime = performance.now();
    const statement = this.db.prepare(sql);
    try {
      const columns = statement.getColumnNames();
      const rows: QueryResult['rows'] = [];
      const values: QueryResult['values'] = [];
      let resultBytes = 0;
      const getValues = statement.get as (params: null, config: { useBigInt: true }) => (SqlValue | bigint)[];

      while (statement.step()) {
        if (rows.length >= 10_000) {
          throw new Error('The query returned more than 10,000 rows. Filter, group, or limit the results and try again.');
        }
        const cells = getValues.call(statement, null, { useBigInt: true }).map(value => {
          const cell = typeof value === 'bigint' ? Number(value) : value;
          if ((typeof cell === 'number' && !Number.isFinite(cell)) ||
              (typeof value === 'bigint' && !Number.isSafeInteger(cell))) {
            throw new Error('A result exceeds the numeric precision supported by this app. Use a narrower range or smaller units.');
          }
          return cell;
        });
        for (const cell of cells) {
          resultBytes += typeof cell === 'string' ? cell.length * 2 + 8
            : cell instanceof Uint8Array ? cell.byteLength + 8 : 16;
        }
        if (resultBytes > 8 * 1024 * 1024) {
          throw new Error('The result is too large to display. Return fewer rows or select fewer columns.');
        }
        values.push(cells);
        rows.push(Object.fromEntries(columns.map((column, index) => [column, cells[index]])));
      }

      return {
        columns,
        rows,
        values,
        executionTimeMs: Math.round((performance.now() - startTime) * 100) / 100,
        rowCount: rows.length,
      };
    } finally {
      statement.free();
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
    } catch {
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
    } catch {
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
    } catch {
      return 0;
    }
  }

  isReady(): boolean {
    return this.db !== null;
  }
}

// Export singleton instance
export const sqliteManager = new SQLiteManager();
export default sqliteManager;
