import { describe, it, expect } from 'vitest';
import {
  col,
  sum,
  avg,
  count,
  mul,
  div,
  constant,
  round,
  nullIf,
  createProfitMarginExpression,
  createRatioExpression,
  createPercentageOfTotalExpression,
  compileMetricExpression,
  validateMetricExpression,
} from '../ai/expressions/metricExpression';
import { TableSchema } from '../data/dataTypes';
import { createFallbackQueryPlan, validateQueryPlan, QueryPlan } from '../ai/queryPlanner';
import { generateSQLFromPlan } from '../ai/sqlGenerator';

describe('Generic AST Expression Engine & Compiler', () => {
  const salesSchema: TableSchema = {
    name: 'col_100_sales_records',
    originalName: '100_Sales_Records.csv',
    rowCount: 100,
    columnCount: 14,
    primaryKeys: ['Order ID'],
    foreignKeys: [],
    columns: [
      { name: 'Region', originalName: 'Region', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 7, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Sub-Saharan Africa'] },
      { name: 'Country', originalName: 'Country', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 76, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['South Africa'] },
      { name: 'Item Type', originalName: 'Item Type', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Cosmetics'] },
      { name: 'Sales Channel', originalName: 'Sales Channel', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 2, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Online'] },
      { name: 'Units Sold', originalName: 'Units Sold', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 95, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [8475] },
      { name: 'Unit Price', originalName: 'Unit Price', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [437.2] },
      { name: 'Total Revenue', originalName: 'Total Revenue', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [3705270.0] },
      { name: 'Total Profit', originalName: 'Total Profit', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [1473548.25] },
    ],
  };

  const tables = [salesSchema];

  it('compiles basic column and aggregate AST nodes', () => {
    const colExpr = col('Total Profit', 'col_100_sales_records');
    expect(compileMetricExpression(colExpr)).toBe('"col_100_sales_records"."Total Profit"');

    const sumExpr = sum('Total Profit', 'col_100_sales_records');
    expect(compileMetricExpression(sumExpr)).toBe('SUM("col_100_sales_records"."Total Profit")');
  });

  it('compiles arithmetic expressions with proper operator precedence and parentheses', () => {
    const expr = div(
      mul(sum('Total Profit', 'col_100_sales_records'), constant(100)),
      nullIf(sum('Total Revenue', 'col_100_sales_records'), 0)
    );
    const compiled = compileMetricExpression(expr);
    expect(compiled).toBe('SUM("col_100_sales_records"."Total Profit") * 100.0 / NULLIF(SUM("col_100_sales_records"."Total Revenue"), 0)');
  });

  it('compiles round expressions', () => {
    const marginExpr = createProfitMarginExpression('Total Profit', 'Total Revenue', 'col_100_sales_records', 2);
    const compiled = compileMetricExpression(marginExpr);
    expect(compiled).toBe('ROUND(SUM("col_100_sales_records"."Total Profit") * 100.0 / NULLIF(SUM("col_100_sales_records"."Total Revenue"), 0), 2)');
  });

  // -------------------------------------------------------------
  // Test A: What is the profit margin by item type?
  // -------------------------------------------------------------
  it('Test A: What is the profit margin by item type?', () => {
    const plan = createFallbackQueryPlan('What is the profit margin by item type?', tables);
    expect(plan.groupBy).toContain('Item Type');
    expect(plan.dimensions[0].field).toBe('Item Type');
    expect(plan.metrics.some((m) => m.alias === 'profit_margin')).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('SELECT');
    expect(sql).toContain('"col_100_sales_records"."Item Type"');
    expect(sql).toContain('SUM("col_100_sales_records"."Total Profit") AS "total_profit"');
    expect(sql).toContain('SUM("col_100_sales_records"."Total Revenue") AS "total_revenue"');
    expect(sql).toContain('ROUND(SUM("col_100_sales_records"."Total Profit") * 100.0 / NULLIF(SUM("col_100_sales_records"."Total Revenue"), 0), 2) AS "profit_margin"');
    expect(sql).toContain('FROM "col_100_sales_records"');
    expect(sql).toContain('GROUP BY "Item Type"');
  });

  // -------------------------------------------------------------
  // Test B: Which item type has the highest profit margin?
  // -------------------------------------------------------------
  it('Test B: Which item type has the highest profit margin?', () => {
    const plan = createFallbackQueryPlan('Which item type has the highest profit margin?', tables);
    expect(plan.groupBy).toContain('Item Type');
    expect(plan.sort[0].field).toBe('profit_margin');
    expect(plan.sort[0].direction).toBe('DESC');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('ROUND(SUM("col_100_sales_records"."Total Profit") * 100.0 / NULLIF(SUM("col_100_sales_records"."Total Revenue"), 0), 2) AS "profit_margin"');
    expect(sql).toContain('ORDER BY "profit_margin" DESC');
  });

  // -------------------------------------------------------------
  // Test C: What is the profit margin by country?
  // -------------------------------------------------------------
  it('Test C: What is the profit margin by country?', () => {
    const plan = createFallbackQueryPlan('What is the profit margin by country?', tables);
    expect(plan.groupBy).toContain('Country');
    expect(plan.dimensions[0].field).toBe('Country');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"col_100_sales_records"."Country"');
    expect(sql).toContain('ROUND(SUM("col_100_sales_records"."Total Profit") * 100.0 / NULLIF(SUM("col_100_sales_records"."Total Revenue"), 0), 2) AS "profit_margin"');
    expect(sql).toContain('GROUP BY "Country"');
  });

  // -------------------------------------------------------------
  // Test D: What percentage of total revenue comes from each item type?
  // -------------------------------------------------------------
  it('Test D: What percentage of total revenue comes from each item type?', () => {
    const plan = createFallbackQueryPlan('What percentage of total revenue comes from each item type?', tables);
    expect(plan.groupBy).toContain('Item Type');
    expect(plan.metrics.some((m) => m.alias === 'percentage_of_total')).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('percentage_of_total');
    expect(sql).toContain('(SELECT NULLIF(SUM("Total Revenue"), 0) FROM "col_100_sales_records")');
    expect(sql).toContain('GROUP BY "Item Type"');
  });

  // -------------------------------------------------------------
  // Test E: What is revenue per unit by item type?
  // -------------------------------------------------------------
  it('Test E: What is revenue per unit by item type?', () => {
    const plan = createFallbackQueryPlan('What is revenue per unit by item type?', tables);
    expect(plan.groupBy).toContain('Item Type');
    expect(plan.metrics.some((m) => m.alias === 'revenue_per_unit')).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('ROUND(SUM("col_100_sales_records"."Total Revenue") / NULLIF(SUM("col_100_sales_records"."Units Sold"), 0), 2) AS "revenue_per_unit"');
    expect(sql).toContain('GROUP BY "Item Type"');
    expect(sql).toContain('ORDER BY "revenue_per_unit" DESC');
  });

  // -------------------------------------------------------------
  // Test F: What is the average selling price by product?
  // -------------------------------------------------------------
  it('Test F: What is the average selling price by product?', () => {
    const plan = createFallbackQueryPlan('What is the average selling price by product?', tables);
    expect(plan.metrics.some((m) => m.alias === 'revenue_per_unit')).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('ROUND(SUM("col_100_sales_records"."Total Revenue") / NULLIF(SUM("col_100_sales_records"."Units Sold"), 0), 2) AS "revenue_per_unit"');
  });

  // -------------------------------------------------------------
  // Test G: Compare revenue and profit by region
  // -------------------------------------------------------------
  it('Test G: Compare revenue and profit by region', () => {
    const plan = createFallbackQueryPlan('Compare revenue and profit by region', tables);
    expect(plan.groupBy).toContain('Region');
    expect(plan.metrics.some((m) => m.field === 'Total Revenue' || m.alias === 'total_revenue')).toBe(true);
    expect(plan.metrics.some((m) => m.field === 'Total Profit' || m.alias === 'total_profit')).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('SUM("col_100_sales_records"."Total Profit")');
    expect(sql).toContain('SUM("col_100_sales_records"."Total Revenue")');
    expect(sql).toContain('GROUP BY "Region"');
  });

  // -------------------------------------------------------------
  // Test H: Which country has the highest profit margin?
  // -------------------------------------------------------------
  it('Test H: Which country has the highest profit margin?', () => {
    const plan = createFallbackQueryPlan('Which country has the highest profit margin?', tables);
    expect(plan.groupBy).toContain('Country');
    expect(plan.sort[0].field).toBe('profit_margin');
    expect(plan.sort[0].direction).toBe('DESC');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('ROUND(SUM("col_100_sales_records"."Total Profit") * 100.0 / NULLIF(SUM("col_100_sales_records"."Total Revenue"), 0), 2) AS "profit_margin"');
    expect(sql).toContain('ORDER BY "profit_margin" DESC');
  });

  // -------------------------------------------------------------
  // Test I: Strict SQL-Level Assertion - No Aggregate on SELECT Alias
  // -------------------------------------------------------------
  it('Test I: Rejects any SQL where an aggregate operates on a SELECT alias', () => {
    const questions = [
      'What is the profit margin by item type?',
      'Which item type has the highest profit margin?',
      'What is the profit margin by country?',
      'What is revenue per unit by item type?',
      'What percentage of total revenue comes from each item type?',
      'Which country has the highest profit margin?',
    ];

    for (const q of questions) {
      const plan = createFallbackQueryPlan(q, tables);
      const sql = generateSQLFromPlan(plan);

      // Check: SQL must NEVER have SUM("total_profit") or SUM("total_revenue")
      // because total_profit and total_revenue are SELECT output aliases!
      const hasAliasAsAggregateOperand =
        /SUM\(\s*"(total_profit|total_revenue|revenue_per_unit|profit_margin)"\s*\)/i.test(sql) ||
        /AVG\(\s*"(total_profit|total_revenue|revenue_per_unit|profit_margin)"\s*\)/i.test(sql);

      expect(hasAliasAsAggregateOperand).toBe(false);

      // Verify that all aggregates reference the real table and column
      expect(sql).toMatch(/SUM\("col_100_sales_records"\."(Total Profit|Total Revenue|Units Sold)"\)/);
    }
  });

  // -------------------------------------------------------------
  // Test J: Strict LIMIT Rule: Only add LIMIT when explicitly requested
  // -------------------------------------------------------------
  it('Test J: Strict LIMIT Rule - Only add LIMIT when explicitly requested', () => {
    // Non-ranking / general grouped analytical queries -> NO LIMIT
    const noLimitQueries = [
      'What is the revenue per unit by item type?',
      'What is the profit margin by country?',
      'What percentage of total revenue comes from each item type?',
      'What is the profit margin by item type?',
      'Compare revenue and profit by region',
    ];

    for (const q of noLimitQueries) {
      const plan = createFallbackQueryPlan(q, tables);
      const sql = generateSQLFromPlan(plan);
      expect(sql).not.toContain('LIMIT');
      expect(plan.limit).toBeUndefined();
    }

    // Superlative single item queries -> LIMIT 1
    const limit1Queries = [
      'Which item type has the highest profit margin?',
      'Which country has the highest profit margin?',
    ];

    for (const q of limit1Queries) {
      const plan = createFallbackQueryPlan(q, tables);
      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('LIMIT 1');
      expect(plan.limit).toBe(1);
    }
  });
});

