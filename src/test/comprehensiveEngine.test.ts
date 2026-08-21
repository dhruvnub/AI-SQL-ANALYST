import { describe, it, expect, beforeAll } from 'vitest';
import { sqliteManager } from '../data/sqliteManager';
import { TableSchema, ColumnSchema } from '../data/dataTypes';
import { createFallbackQueryPlan, validateQueryPlan, extractExplicitLimit } from '../ai/queryPlanner';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { validateSQL } from '../security/sqlValidator';
import { resolveMetricColumn, resolveDateColumn } from '../ai/expressions/metricRegistry';

describe('Comprehensive Text-to-SQL Engine Test Suite', () => {
  // Test Table Schema: Multi-dimensional sales records
  const salesSchema: TableSchema = {
    name: 'sales_records',
    originalName: '100_Sales_Records.csv',
    rowCount: 10,
    columnCount: 14,
    primaryKeys: ['order_id'],
    foreignKeys: [],
    columns: [
      { name: 'region', originalName: 'Region', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 7, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Europe', 'Asia'] },
      { name: 'country', originalName: 'Country', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 10, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Russia', 'France'] },
      { name: 'item_type', originalName: 'Item Type', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 6, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Cosmetics', 'Clothes'] },
      { name: 'sales_channel', originalName: 'Sales Channel', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 2, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Online', 'Offline'] },
      { name: 'order_priority', originalName: 'Order Priority', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 4, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['H', 'M', 'L'] },
      { name: 'order_date', originalName: 'Order Date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 10, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2014-05-20'], availableYears: ['2014', '2015', '2016', '2017'] },
      { name: 'order_id', originalName: 'Order ID', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 10, totalCount: 10, isPrimaryKeyCandidate: true, isForeignKeyCandidate: false, sampleValues: [1001] },
      { name: 'units_sold', originalName: 'Units Sold', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 10, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [4000] },
      { name: 'unit_price', originalName: 'Unit Price', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 6, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [437.20] },
      { name: 'unit_cost', originalName: 'Unit Cost', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 6, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [263.33] },
      { name: 'total_revenue', originalName: 'Total Revenue', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 10, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [1748800.0] },
      { name: 'total_cost', originalName: 'Total Cost', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 10, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [1053320.0] },
      { name: 'total_profit', originalName: 'Total Profit', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 10, totalCount: 10, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [695480.0] },
    ],
  };

  const tables = [salesSchema];

  beforeAll(async () => {
    await sqliteManager.initialize();
    sqliteManager.executeQuery('DROP TABLE IF EXISTS "sales_records";');
    sqliteManager.executeQuery(`
      CREATE TABLE "sales_records" (
        "region" TEXT,
        "country" TEXT,
        "item_type" TEXT,
        "sales_channel" TEXT,
        "order_priority" TEXT,
        "order_date" TEXT,
        "order_id" INTEGER PRIMARY KEY,
        "units_sold" INTEGER,
        "unit_price" REAL,
        "unit_cost" REAL,
        "total_revenue" REAL,
        "total_cost" REAL,
        "total_profit" REAL
      );
    `);

    // Insert rich test rows spanning 2014-2015, multiple regions, channels, and item types
    sqliteManager.executeQuery(`
      INSERT INTO "sales_records" VALUES
      ('Europe', 'Russia', 'Cosmetics', 'Offline', 'H', '2014-03-15', 101, 1000, 400.0, 250.0, 400000.0, 250000.0, 150000.0),
      ('Europe', 'France', 'Cosmetics', 'Online', 'M', '2014-06-20', 102, 2000, 400.0, 250.0, 800000.0, 500000.0, 300000.0),
      ('Europe', 'Germany', 'Clothes', 'Online', 'H', '2015-02-10', 103, 1500, 100.0, 40.0, 150000.0, 60000.0, 90000.0),
      ('Europe', 'UK', 'Clothes', 'Online', 'L', '2015-07-25', 104, 2500, 100.0, 40.0, 250000.0, 100000.0, 150000.0),
      ('Asia', 'Japan', 'Baby Food', 'Offline', 'H', '2014-08-12', 105, 3000, 250.0, 150.0, 750000.0, 450000.0, 300000.0),
      ('Asia', 'China', 'Baby Food', 'Online', 'M', '2015-04-18', 106, 4000, 250.0, 150.0, 1000000.0, 600000.0, 400000.0),
      ('Asia', 'India', 'Beverages', 'Offline', 'L', '2015-09-05', 107, 5000, 50.0, 30.0, 250000.0, 150000.0, 100000.0),
      ('Sub-Saharan Africa', 'Kenya', 'Meat', 'Online', 'H', '2014-11-30', 108, 1000, 500.0, 350.0, 500000.0, 350000.0, 150000.0),
      ('Sub-Saharan Africa', 'Nigeria', 'Meat', 'Offline', 'M', '2015-01-14', 109, 1200, 500.0, 350.0, 600000.0, 420000.0, 180000.0),
      ('North America', 'Canada', 'Fruits', 'Online', 'L', '2015-08-22', 110, 2000, 10.0, 5.0, 20000.0, 10000.0, 10000.0);
    `);
  });

  // -------------------------------------------------------------
  // 1. Basic Aggregations
  // -------------------------------------------------------------
  it('1.1 Basic Aggregation: Total Revenue', () => {
    const q = 'What is the total revenue?';
    const plan = createFallbackQueryPlan(q, tables);
    const sql = generateSQLFromPlan(plan);
    const sec = validateSQL(sql);
    expect(sec.isSafe).toBe(true);

    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);
    expect(Number(res.rows[0].total_revenue)).toBe(4720000);
  });

  it('1.2 Basic Aggregation: Total Profit', () => {
    const q = 'What is the total profit?';
    const plan = createFallbackQueryPlan(q, tables);
    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);
    expect(Number(res.rows[0].total_profit)).toBe(1830000);
  });

  it('1.3 Grouped Aggregation: Revenue by Region', () => {
    const q = 'Show total revenue by region';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.groupBy).toContain('region');
    expect(plan.limit).toBeUndefined(); // Crucial: No artificial limit!

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(4);
    const europeRow = res.rows.find((r) => r.region === 'Europe');
    expect(Number(europeRow?.total_revenue)).toBe(1600000);
  });

  // -------------------------------------------------------------
  // 2. Ranking & Superlatives
  // -------------------------------------------------------------
  it('2.1 Ranking: Top 5 countries by profit', () => {
    const q = 'Top 5 countries by profit';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.limit).toBe(5);
    expect(plan.sort[0].direction).toBe('DESC');

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(5);
    expect(res.rows[0].country).toBe('China'); // 400,000 profit
  });

  it('2.2 Singular Superlative: Which item type has the highest revenue?', () => {
    const q = 'Which item type has the highest revenue?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.limit).toBe(1);

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);
    expect(res.rows[0].item_type).toBe('Baby Food'); // 1,750,000 revenue
  });

  // -------------------------------------------------------------
  // 3. Derived Metrics: Profit Margin & Revenue Per Unit
  // -------------------------------------------------------------
  it('3.1 Derived Metric: Profit margin by item type (recursive AST, no alias operand)', () => {
    const q = 'What is the profit margin by item type?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.groupBy).toContain('item_type');
    expect(plan.limit).toBeUndefined();

    const sql = generateSQLFromPlan(plan);
    // Hard invariant: never SUM("total_revenue") alias in SELECT
    expect(sql).not.toContain('SUM("total_revenue")');
    expect(sql).toContain('NULLIF(SUM("sales_records"."total_revenue"), 0)');

    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(6);
    const cosmeticsRow = res.rows.find((r) => r.item_type === 'Cosmetics');
    expect(Number(cosmeticsRow?.profit_margin)).toBe(37.5); // 450,000 / 1,200,000 * 100
  });

  it('3.2 Derived Metric: Revenue per unit by item type', () => {
    const q = 'What is the revenue per unit by item type?';
    const plan = createFallbackQueryPlan(q, tables);
    const sql = generateSQLFromPlan(plan);

    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(6);
    const meatRow = res.rows.find((r) => r.item_type === 'Meat');
    expect(Number(meatRow?.revenue_per_unit)).toBe(500.0); // 1,100,000 / 2,200
  });

  it('3.3 Derived Metric: Percentage of total revenue by item type', () => {
    const q = 'What is the percentage of total revenue by item type?';
    const plan = createFallbackQueryPlan(q, tables);
    const sql = generateSQLFromPlan(plan);

    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(6);
    // Sum of percentages should approximately equal 100%
    const sumPct = res.rows.reduce((sum, r) => sum + Number(r.percentage_of_total), 0);
    expect(Math.round(sumPct)).toBe(100);
  });

  // -------------------------------------------------------------
  // 4. Temporal Comparisons & Growth Calculations
  // -------------------------------------------------------------
  it('4.1 Temporal Comparison: Revenue Growth from 2014 to 2015 uses total_revenue (NEVER units_sold or order_id)', () => {
    const q = 'What was the year-over-year revenue growth from 2014 to 2015?';
    const plan = createFallbackQueryPlan(q, tables);

    // Verify QueryPlan explicit representation
    expect(plan.periodComparison?.periodA).toBe('2014');
    expect(plan.periodComparison?.periodB).toBe('2015');
    expect(plan.periodComparison?.metricField).toBe('total_revenue');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"total_revenue"');
    expect(sql).not.toContain('units_sold');
    expect(sql).not.toContain('order_id');

    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);

    // 2014 Revenue = 400k + 800k + 750k + 500k = 2,450,000
    // 2015 Revenue = 150k + 250k + 1000k + 250k + 600k + 20k = 2,270,000
    // Growth = (2,270,000 - 2,450,000) / 2,450,000 * 100 = -7.35%
    expect(Number(res.rows[0].total_revenue_2014)).toBe(2450000);
    expect(Number(res.rows[0].total_revenue_2015)).toBe(2270000);
    expect(Number(res.rows[0].growth_rate_pct)).toBe(-7.35);
  });

  it('4.2 Temporal Comparison: Profit Growth from 2014 to 2015 uses total_profit', () => {
    const q = 'What was the profit growth from 2014 to 2015?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.periodComparison?.metricField).toBe('total_profit');

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);

    // 2014 Profit = 150k + 300k + 300k + 150k = 900,000
    // 2015 Profit = 90k + 150k + 400k + 100k + 180k + 10k = 930,000
    // Growth = (930,000 - 900,000) / 900,000 * 100 = +3.33%
    expect(Number(res.rows[0].total_profit_2014)).toBe(900000);
    expect(Number(res.rows[0].total_profit_2015)).toBe(930000);
    expect(Number(res.rows[0].growth_rate_pct)).toBe(3.33);
  });

  it('4.3 Temporal Comparison: Units Sold Growth from 2014 to 2015 uses units_sold', () => {
    const q = 'What was the year-over-year units sold growth from 2014 to 2015?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.periodComparison?.metricField).toBe('units_sold');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"units_sold"');
    expect(sql).not.toContain('"total_revenue"');

    const res = sqliteManager.executeQuery(sql);
    // 2014 Units = 1000 + 2000 + 3000 + 1000 = 7,000
    // 2015 Units = 1500 + 2500 + 4000 + 5000 + 1200 + 2000 = 16,200
    // Growth = (16,200 - 7,000) / 7,000 * 100 = +131.43%
    expect(Number(res.rows[0].units_sold_2014)).toBe(7000);
    expect(Number(res.rows[0].units_sold_2015)).toBe(16200);
    expect(Number(res.rows[0].growth_rate_pct)).toBe(131.43);
  });

  // -------------------------------------------------------------
  // 5. "For each" + "Highest" Grouping Preservation Semantics
  // -------------------------------------------------------------
  it('5.1 Grouped Superlative: "For each item type show profit margin and identify highest" preserves all rows', () => {
    const q = 'For each item type, show profit margin and identify which has the highest';
    const limit = extractExplicitLimit(q);
    // CRITICAL: Limit must be undefined so that ALL rows are returned
    expect(limit).toBeUndefined();

    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.limit).toBeUndefined();
    expect(plan.groupBy).toContain('item_type');

    const sql = generateSQLFromPlan(plan);
    expect(sql).not.toContain('LIMIT');

    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(6); // All 6 item types preserved!
    expect(res.rows[0].item_type).toBe('Clothes'); // Highest margin (60.0%)
  });

  // -------------------------------------------------------------
  // 6. Period Bounds Validation (Non-existent Period Feedback)
  // -------------------------------------------------------------
  it('6.1 Period Validation: Requesting 2022-2023 when dataset contains 2014-2017 throws clear message', () => {
    const invalidPlan = {
      intent: 'comparison' as const,
      entity: 'growth',
      tables: ['sales_records'],
      dimensions: [],
      metrics: [{ alias: 'growth_rate_pct', unit: '%' as const }],
      periodComparison: {
        type: 'YoY' as const,
        dateField: 'order_date',
        periodGranularity: 'year' as const,
        periodA: '2022',
        periodB: '2023',
        comparisonFormula: 'growth_rate' as const,
        currentPeriod: '2023',
        previousPeriod: '2022',
        metricField: 'total_revenue',
      },
      filters: [],
      groupBy: [],
      sort: [],
      explanation: 'Invalid period test plan',
      generatedBy: 'fallback' as const,
    };

    const validation = validateQueryPlan(invalidPlan, tables);
    expect(validation.isValid).toBe(false);
    expect(validation.errors[0]).toContain('The dataset contains data from 2014–2017');
    expect(validation.errors[0]).toContain('2023');
  });

  // -------------------------------------------------------------
  // 7. State Isolation: Independent Sequential Queries
  // -------------------------------------------------------------
  it('7.1 State Isolation: Reverse Order Execution Produces Identical AST and SQL', () => {
    const q1 = 'What is the profit margin by item type?';
    const q2 = 'What is the revenue per unit by item type?';
    const q3 = 'What was the year-over-year revenue growth from 2014 to 2015?';

    // Forward execution
    const plan1_a = createFallbackQueryPlan(q1, tables);
    const plan2_a = createFallbackQueryPlan(q2, tables);
    const plan3_a = createFallbackQueryPlan(q3, tables);

    // Reverse execution
    const plan3_b = createFallbackQueryPlan(q3, tables);
    const plan2_b = createFallbackQueryPlan(q2, tables);
    const plan1_b = createFallbackQueryPlan(q1, tables);

    expect(generateSQLFromPlan(plan1_a)).toBe(generateSQLFromPlan(plan1_b));
    expect(generateSQLFromPlan(plan2_a)).toBe(generateSQLFromPlan(plan2_b));
    expect(generateSQLFromPlan(plan3_a)).toBe(generateSQLFromPlan(plan3_b));
  });
});
