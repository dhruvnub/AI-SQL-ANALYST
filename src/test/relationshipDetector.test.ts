import { describe, it, expect } from 'vitest';
import { detectRelationships } from '../data/relationshipDetector';
import { RawParsedTable, TableSchema } from '../data/dataTypes';
import { analyzeTableSchema } from '../data/schemaAnalyzer';

describe('RelationshipDetector', () => {
  it('detects foreign key relationships between orders and customers', () => {
    const rawCustomers: RawParsedTable = {
      name: 'customers',
      fileName: 'customers.csv',
      headers: ['customer_id', 'name', 'city'],
      rows: [
        { customer_id: 1, name: 'Alice', city: 'Mumbai' },
        { customer_id: 2, name: 'Bob', city: 'Delhi' },
      ],
    };

    const rawOrders: RawParsedTable = {
      name: 'orders',
      fileName: 'orders.csv',
      headers: ['order_id', 'customer_id', 'total_amount'],
      rows: [
        { order_id: 101, customer_id: 1, total_amount: 500 },
        { order_id: 102, customer_id: 2, total_amount: 1200 },
      ],
    };

    const tables: TableSchema[] = [
      analyzeTableSchema(rawCustomers),
      analyzeTableSchema(rawOrders),
    ];

    const rels = detectRelationships(tables, [rawCustomers, rawOrders]);
    expect(rels.length).toBeGreaterThanOrEqual(1);

    const rel = rels.find(
      (r) =>
        r.sourceTable === 'orders' &&
        r.sourceColumn === 'customer_id' &&
        r.targetTable === 'customers' &&
        r.targetColumn === 'customer_id'
    );

    expect(rel).toBeDefined();
    expect(rel?.confidence).toBe('High');
    expect(rel?.overlapPercentage).toBe(100);
  });
});
