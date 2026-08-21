import { describe, it, expect } from 'vitest';
import { createFallbackQueryPlan } from '../ai/queryPlanner';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { TableSchema } from '../data/dataTypes';

describe('Derived Metrics & Profit Margin Query Planner', () => {
  const salesTableSchema: TableSchema = {
    name: 'sales_records',
    originalName: '100_Sales_Records.csv',
    rowCount: 100,
    columnCount: 14,
    primaryKeys: ['Order ID'],
    foreignKeys: [],
    columns: [
      {
        name: 'Region',
        originalName: 'Region',
        sqliteType: 'TEXT',
        inferredType: 'TEXT',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 7,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: ['Sub-Saharan Africa', 'Europe'],
      },
      {
        name: 'Country',
        originalName: 'Country',
        sqliteType: 'TEXT',
        inferredType: 'TEXT',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 76,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: ['South Africa', 'Iceland'],
      },
      {
        name: 'Item Type',
        originalName: 'Item Type',
        sqliteType: 'TEXT',
        inferredType: 'TEXT',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 12,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: ['Cosmetics', 'Clothes', 'Snacks'],
      },
      {
        name: 'Total Revenue',
        originalName: 'Total Revenue',
        sqliteType: 'REAL',
        inferredType: 'REAL',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 100,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: [3705270.0, 142510.12],
      },
      {
        name: 'Total Profit',
        originalName: 'Total Profit',
        sqliteType: 'REAL',
        inferredType: 'REAL',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 100,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: [1473548.25, 51501.16],
      },
    ],
  };

  it('1. What is the profit margin by item type?', () => {
    const plan = createFallbackQueryPlan(
      'What is the profit margin by item type?',
      [salesTableSchema]
    );

    expect(plan.groupBy).toContain('Item Type');
    expect(plan.dimensions[0].field).toBe('Item Type');
    expect(plan.metrics.some((m) => m.alias === 'profit_margin')).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('SELECT');
    expect(sql).toContain('"sales_records"."Item Type"');
    expect(sql).toContain('SUM("sales_records"."Total Profit")');
    expect(sql).toContain('SUM("sales_records"."Total Revenue")');
    expect(sql).toContain('ROUND(SUM("sales_records"."Total Profit") * 100.0 / NULLIF(SUM("sales_records"."Total Revenue"), 0), 2) AS "profit_margin"');
    expect(sql).toContain('GROUP BY "Item Type"');
    expect(sql).toContain('ORDER BY "profit_margin" DESC');
  });

  it('2. Which item type has the highest profit margin?', () => {
    const plan = createFallbackQueryPlan(
      'Which item type has the highest profit margin?',
      [salesTableSchema]
    );

    expect(plan.groupBy).toContain('Item Type');
    expect(plan.sort[0].field).toBe('profit_margin');
    expect(plan.sort[0].direction).toBe('DESC');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('ORDER BY "profit_margin" DESC');
  });

  it('3. Show profit margin by country.', () => {
    const plan = createFallbackQueryPlan(
      'Show profit margin by country.',
      [salesTableSchema]
    );

    expect(plan.groupBy).toContain('Country');
    expect(plan.dimensions[0].field).toBe('Country');
    expect(plan.metrics.some((m) => m.alias === 'profit_margin')).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"Country"');
    expect(sql).toContain('GROUP BY "Country"');
  });

  it('4. Which category has the lowest margin?', () => {
    const plan = createFallbackQueryPlan(
      'Which category has the lowest margin?',
      [salesTableSchema]
    );

    expect(plan.metrics.some((m) => m.alias === 'profit_margin')).toBe(true);
    expect(plan.sort[0].field).toBe('profit_margin');
    expect(plan.sort[0].direction).toBe('ASC');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('ORDER BY "profit_margin" ASC');
  });

  it('5. Compare profit margin across item types.', () => {
    const plan = createFallbackQueryPlan(
      'Compare profit margin across item types.',
      [salesTableSchema]
    );

    expect(plan.groupBy).toContain('Item Type');
    expect(plan.metrics.some((m) => m.alias === 'profit_margin')).toBe(true);
  });

  describe('Regression Tests for Simple Queries', () => {
    it('handles total revenue', () => {
      const plan = createFallbackQueryPlan('What is the total revenue?', [salesTableSchema]);
      expect(plan.metrics.some((m) => m.field === 'Total Revenue')).toBe(true);
    });

    it('handles revenue by item type', () => {
      const plan = createFallbackQueryPlan('revenue by item type', [salesTableSchema]);
      expect(plan.groupBy).toContain('Item Type');
      expect(plan.metrics.some((m) => m.field === 'Total Revenue')).toBe(true);
    });

    it('handles highest revenue item type', () => {
      const plan = createFallbackQueryPlan('Which item type generated the highest revenue?', [salesTableSchema]);
      expect(plan.groupBy).toContain('Item Type');
      expect(plan.sort[0].direction).toBe('DESC');
    });

    it('handles total profit', () => {
      const plan = createFallbackQueryPlan('total profit', [salesTableSchema]);
      expect(plan.metrics.some((m) => m.field === 'Total Profit')).toBe(true);
    });

    it('handles profit by country', () => {
      const plan = createFallbackQueryPlan('profit by country', [salesTableSchema]);
      expect(plan.groupBy).toContain('Country');
      expect(plan.metrics.some((m) => m.field === 'Total Profit')).toBe(true);
    });
  });
});
