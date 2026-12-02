import { describe, it, expect } from 'vitest';
import { analyzeColumn, analyzeTableSchema } from '../data/schemaAnalyzer';
import { RawParsedTable } from '../data/dataTypes';

describe('SchemaAnalyzer', () => {
  it('infers INTEGER data types and primary keys', () => {
    const rows = [
      { id: 1, val: '10' },
      { id: 2, val: '20' },
      { id: 3, val: '30' },
    ];
    const colId = analyzeColumn('id', rows);
    expect(colId.sqliteType).toBe('INTEGER');
    expect(colId.isPrimaryKeyCandidate).toBe(true);
    expect(colId.nullPercentage).toBe(0);
    expect(colId.uniqueCount).toBe(3);
  });

  it('infers REAL data types for floating point numbers', () => {
    const rows = [
      { price: '19.99' },
      { price: '45.50' },
      { price: '100.00' },
    ];
    const colPrice = analyzeColumn('price', rows);
    expect(colPrice.sqliteType).toBe('REAL');
    expect(colPrice.inferredType).toBe('REAL');
  });

  it('infers DATE and TIMESTAMP types', () => {
    const rows = [
      { order_date: '2025-01-15' },
      { order_date: '2025-02-20' },
    ];
    const colDate = analyzeColumn('order_date', rows);
    expect(colDate.inferredType).toBe('DATE');
    expect(colDate.sqliteType).toBe('TEXT'); // SQLite stores dates as TEXT
  });

  it('computes null percentage correctly', () => {
    const rows = [
      { notes: 'Important' },
      { notes: null },
      { notes: '' },
      { notes: 'Follow up' },
    ];
    const colNotes = analyzeColumn('notes', rows);
    expect(colNotes.nullPercentage).toBe(50);
  });

  it('analyzes entire table schema', () => {
    const rawTable: RawParsedTable = {
      name: 'customers',
      fileName: 'customers.csv',
      headers: ['customer_id', 'name', 'city'],
      rows: [
        { customer_id: 1, name: 'Alice', city: 'Mumbai' },
        { customer_id: 2, name: 'Bob', city: 'Bangalore' },
      ],
    };
    const schema = analyzeTableSchema(rawTable);
    expect(schema.name).toBe('customers');
    expect(schema.rowCount).toBe(2);
    expect(schema.columnCount).toBe(3);
    expect(schema.primaryKeys).toContain('customer_id');
  });
});

it('infers date order only when the column has unambiguous evidence', () => {
  const dates = analyzeColumn('date', [{ date: '31/01/2025' }, { date: '03/02/2025' }]);
  expect(dates).toMatchObject({ inferredType: 'DATE', dateOrder: 'DMY', minDate: '2025-01-31', maxDate: '2025-02-03' });
  expect(analyzeColumn('date', [{ date: '03/02/2025' }]).inferredType).toBe('TEXT');
  expect(analyzeColumn('date', [{ date: '2025-02-30' }]).inferredType).toBe('TEXT');
});
