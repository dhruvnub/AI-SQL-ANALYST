import { describe, it, expect } from 'vitest';
import { validateQueryPlan, createFallbackQueryPlan, QueryPlan } from '../ai/queryPlanner';
import { TableSchema } from '../data/dataTypes';

describe('QueryPlanner & Validator', () => {
  const sampleSchemas: TableSchema[] = [
    {
      name: 'orders',
      originalName: 'orders',
      rowCount: 500,
      columnCount: 4,
      columns: [
        { name: 'order_id', originalName: 'order_id', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 500, totalCount: 500, isPrimaryKeyCandidate: true, isForeignKeyCandidate: false, sampleValues: [1, 2] },
        { name: 'shipping_city', originalName: 'shipping_city', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 7, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Mumbai', 'Delhi'] },
        { name: 'total_amount', originalName: 'total_amount', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 450, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [1500, 2400] },
        { name: 'order_date', originalName: 'order_date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 300, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2025-01-10'] },
      ],
      primaryKeys: ['order_id'],
      foreignKeys: [],
    },
  ];

  it('validates a correct QueryPlan referencing valid tables and columns', () => {
    const validPlan: QueryPlan = {
      intent: 'ranking',
      entity: 'city',
      tables: ['orders'],
      dimensions: [{ field: 'shipping_city', table: 'orders' }],
      metrics: [{ field: 'total_amount', table: 'orders', aggregation: 'SUM', alias: 'revenue' }],
      filters: [{ table: 'orders', field: 'order_date', operator: 'YEAR', value: '2025' }],
      groupBy: ['shipping_city'],
      sort: [{ field: 'revenue', direction: 'DESC' }],
      limit: 5,
      explanation: 'Top 5 cities by revenue',
      generatedBy: 'openrouter',
    };

    const res = validateQueryPlan(validPlan, sampleSchemas);
    expect(res.isValid).toBe(true);
    expect(res.errors).toHaveLength(0);
  });

  it('rejects QueryPlan referencing nonexistent tables', () => {
    const invalidPlan: QueryPlan = {
      intent: 'ranking',
      entity: 'secret',
      tables: ['nonexistent_table'],
      dimensions: [{ field: 'some_col' }],
      metrics: [],
      filters: [],
      groupBy: [],
      sort: [],
      explanation: 'Invalid table',
      generatedBy: 'openrouter',
    };

    const res = validateQueryPlan(invalidPlan, sampleSchemas);
    expect(res.isValid).toBe(false);
    expect(res.errors[0]).toContain('does not exist');
  });

  it('rejects QueryPlan referencing nonexistent columns', () => {
    const invalidPlan: QueryPlan = {
      intent: 'ranking',
      entity: 'city',
      tables: ['orders'],
      dimensions: [{ field: 'fake_column' }],
      metrics: [{ field: 'imaginary_metric', aggregation: 'SUM' }],
      filters: [],
      groupBy: [],
      sort: [],
      explanation: 'Invalid columns',
      generatedBy: 'openrouter',
    };

    const res = validateQueryPlan(invalidPlan, sampleSchemas);
    expect(res.isValid).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('generates a valid fallback QueryPlan for "Which city generated the highest revenue in 2025?"', () => {
    const plan = createFallbackQueryPlan(
      'Which city generated the highest revenue in 2025?',
      sampleSchemas
    );

    expect(plan.tables).toContain('orders');
    expect(plan.dimensions[0].field).toBe('shipping_city');
    expect(plan.metrics[0].aggregation).toBe('SUM');
    expect(plan.filters[0].value).toBe('2025');
  });
});
