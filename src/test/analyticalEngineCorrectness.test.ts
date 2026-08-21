import { describe, it, expect, beforeAll } from 'vitest';
import { sqliteManager } from '../data/sqliteManager';
import { TableSchema } from '../data/dataTypes';
import { createFallbackQueryPlan } from '../ai/queryPlanner';
import { extractSemanticRequirements } from '../ai/semanticExtractor';
import { groundSemanticRequirements } from '../ai/schemaGrounding';
import { validateSemanticFidelity } from '../ai/semanticFidelityValidator';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { validateSQLFidelity } from '../security/sqlFidelityValidator';
import { generateBusinessInsights } from '../ai/insightsGenerator';

describe('Analytical Engine Correctness Test Suite (All 19 Target Scenarios)', () => {
  const salesSchema: TableSchema = {
    name: 'col_100000_sales_records',
    originalName: '100000_Sales_Records.csv',
    rowCount: 100000,
    columnCount: 14,
    primaryKeys: ['order_id'],
    foreignKeys: [],
    columns: [
      { name: 'region', originalName: 'Region', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 7, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Europe', 'Asia', 'North America', 'Sub-Saharan Africa'] },
      { name: 'country', originalName: 'Country', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 185, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Germany', 'France', 'United Kingdom', 'China', 'Russia'] },
      { name: 'item_type', originalName: 'Item Type', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Cosmetics', 'Clothes', 'Office Supplies', 'Beverages', 'Baby Food'] },
      { name: 'sales_channel', originalName: 'Sales Channel', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 2, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Online', 'Offline'] },
      { name: 'order_priority', originalName: 'Order Priority', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 4, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['H', 'M', 'L', 'C'] },
      { name: 'order_date', originalName: 'Order Date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 2700, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2012-05-18', '2014-06-15', '2015-02-14'], availableYears: ['2010', '2011', '2012', '2013', '2014', '2015', '2016', '2017'] },
      { name: 'order_id', originalName: 'Order ID', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 100000, totalCount: 100000, isPrimaryKeyCandidate: true, isForeignKeyCandidate: false, sampleValues: [10001] },
      { name: 'ship_date', originalName: 'Ship Date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 2700, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2012-05-25', '2014-06-22', '2015-02-20'], availableYears: ['2010', '2011', '2012', '2013', '2014', '2015', '2016', '2017'] },
      { name: 'units_sold', originalName: 'Units Sold', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 9999, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [120, 500, 2400] },
      { name: 'unit_price', originalName: 'Unit Price', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [437.20, 651.21] },
      { name: 'unit_cost', originalName: 'Unit Cost', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [263.33, 524.96] },
      { name: 'total_revenue', originalName: 'Total Revenue', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 85000, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [52464.00, 120500.25] },
      { name: 'total_cost', originalName: 'Total Cost', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 85000, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [31599.60, 85400.10] },
      { name: 'total_profit', originalName: 'Total Profit', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 85000, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [20864.40, 35100.15] },
    ],
  };

  const tables = [salesSchema];

  beforeAll(async () => {
    await sqliteManager.initialize();
    sqliteManager.executeQuery('DROP TABLE IF EXISTS "col_100000_sales_records";');
    sqliteManager.executeQuery(`
      CREATE TABLE "col_100000_sales_records" (
        "region" TEXT,
        "country" TEXT,
        "item_type" TEXT,
        "sales_channel" TEXT,
        "order_priority" TEXT,
        "order_date" TEXT,
        "order_id" INTEGER PRIMARY KEY,
        "ship_date" TEXT,
        "units_sold" INTEGER,
        "unit_price" REAL,
        "unit_cost" REAL,
        "total_revenue" REAL,
        "total_cost" REAL,
        "total_profit" REAL
      );
    `);

    // Insert structured test data for verified calculation testing
    sqliteManager.executeQuery(`
      INSERT INTO "col_100000_sales_records" VALUES
      ('Europe', 'Germany', 'Cosmetics', 'Online', 'H', '2015-03-15', 101, '2015-03-20', 1000, 400.0, 250.0, 400000.0, 250000.0, 150000.0),
      ('Europe', 'France', 'Cosmetics', 'Online', 'M', '2015-06-20', 102, '2015-06-25', 2000, 400.0, 250.0, 800000.0, 500000.0, 300000.0),
      ('Europe', 'UK', 'Clothes', 'Online', 'H', '2015-02-10', 103, '2015-02-15', 1500, 100.0, 40.0, 150000.0, 60000.0, 90000.0),
      ('Europe', 'Germany', 'Clothes', 'Offline', 'L', '2014-07-25', 104, '2014-07-30', 2500, 100.0, 40.0, 250000.0, 100000.0, 150000.0),
      ('Asia', 'Japan', 'Baby Food', 'Offline', 'H', '2014-08-12', 105, '2014-08-18', 3000, 250.0, 150.0, 750000.0, 450000.0, 300000.0),
      ('Asia', 'China', 'Baby Food', 'Online', 'M', '2015-04-18', 106, '2015-04-22', 4000, 250.0, 150.0, 1000000.0, 600000.0, 400000.0);
    `);
  });

  it('1. Top 5 countries by profit -> returns correct ranking and executes in SQLite', () => {
    const q = 'Top 5 countries by profit';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.dimensions[0].field).toBe('country');
    expect(plan.metrics[0].field).toBe('total_profit');
    expect(plan.sort[0].direction).toBe('DESC');
    expect(plan.limit).toBe(5);

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBeGreaterThanOrEqual(4);
    expect(res.rows[0].country).toBe('China'); // 400,000 profit
  });

  it('2. Profit margin by item type -> calculates derived profit margin for all item types', () => {
    const q = 'What is the profit margin by item type?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.dimensions[0].field).toBe('item_type');
    expect(plan.limit).toBeUndefined();

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(3); // Cosmetics, Clothes, Baby Food
    const cosmetics = res.rows.find((r) => r.item_type === 'Cosmetics');
    expect(cosmetics).toBeDefined();
    // Cosmetics: 450,000 profit / 1,200,000 revenue = 37.5%
    expect(Number(cosmetics?.profit_margin)).toBeCloseTo(37.5, 1);
  });

  it('3. Highest profit margin item type -> superlative resolves to limit 1', () => {
    const q = 'Which item type has the highest profit margin?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.dimensions[0].field).toBe('item_type');
    expect(plan.limit).toBe(1);

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);
    // Clothes: 240,000 profit / 400,000 revenue = 60.0%
    expect(res.rows[0].item_type).toBe('Clothes');
    expect(Number(res.rows[0].profit_margin)).toBeCloseTo(60.0, 1);
  });

  it('4. Profit margin by item type + identify highest -> preserves all groups (no LIMIT 1)', () => {
    const q = 'What is the profit margin by item type, and which has the highest?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.dimensions[0].field).toBe('item_type');
    expect(plan.limit).toBeUndefined(); // Crucial: all groups preserved!

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(3);
    expect(res.rows[0].item_type).toBe('Clothes'); // Sorted with highest on top
  });

  it('5. Revenue per unit by item type -> calculates revenue / units across all item types', () => {
    const q = 'What is the revenue per unit by item type?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.dimensions[0].field).toBe('item_type');
    expect(plan.limit).toBeUndefined();

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(3);
    // Cosmetics: 1,200,000 revenue / 3,000 units = 400.0
    const cosmetics = res.rows.find((r) => r.item_type === 'Cosmetics');
    expect(Number(cosmetics?.revenue_per_unit)).toBe(400.0);
  });

  it('6. Revenue growth 2014 -> 2015 -> scalar comparison without artificial LIMIT', () => {
    const q = 'What was the revenue growth from 2014 to 2015?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.periodComparison?.metricField).toBe('total_revenue');
    expect(plan.limit).toBeUndefined();

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);
    // 2014 revenue: 1,000,000 (Germany 250k + Japan 750k). 2015 revenue: 2,350,000.
    // Growth: (2,350,000 - 1,000,000) / 1,000,000 * 100 = 135%
    expect(Number(res.rows[0].growth_rate_pct)).toBe(135.0);
  });

  it('7. Profit growth 2014 -> 2015 -> uses profit, never revenue', () => {
    const q = 'What was profit growth from 2014 to 2015?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.periodComparison?.metricField).toBe('total_profit');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"total_profit"');
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);
    // 2014 profit: 450,000 (Germany 150k + Japan 300k). 2015 profit: 940,000.
    // Growth: (940,000 - 450,000) / 450,000 * 100 = 108.89%
    expect(Number(res.rows[0].growth_rate_pct)).toBeCloseTo(108.89, 1);
  });

  it('8. Revenue growth by region -> grouped YoY per region', () => {
    const q = 'What was revenue growth by region from 2014 to 2015?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.dimensions.some((d) => d.field === 'region')).toBe(true);
    expect(plan.groupBy).toContain('region');
    expect(plan.limit).toBeUndefined();

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(2); // Europe and Asia
    const europe = res.rows.find((r) => r.region === 'Europe');
    expect(europe).toBeDefined();
  });

  it('9. Top item type by profit with Online + Europe + 2015 filters -> all 3 filters applied', () => {
    const q = 'Which item type generated the most profit from online sales in Europe during 2015?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.metrics[0].field).toBe('total_profit');
    expect(plan.limit).toBe(1);

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);
    expect(res.rows[0].item_type).toBe('Cosmetics'); // 450,000 profit online Europe in 2015
    expect(Number(res.rows[0].total_profit)).toBe(450000);
  });

  it('10. Top 5 countries by 2015 revenue with 5 requested metrics -> all 5 metrics calculated in SQLite', () => {
    const q = 'Identify the top 5 countries by revenue in 2015, showing total revenue, total profit, profit margin, units sold, and percentage contribution to 2015 revenue.';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.metrics).toHaveLength(5);
    expect(plan.limit).toBe(5);

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBeGreaterThanOrEqual(4);
    expect(res.rows[0].country).toBe('China'); // 1,000,000 revenue
    expect(res.rows[0]).toHaveProperty('total_revenue');
    expect(res.rows[0]).toHaveProperty('total_profit');
    expect(res.rows[0]).toHaveProperty('profit_margin');
    expect(res.rows[0]).toHaveProperty('units_sold');
    expect(res.rows[0]).toHaveProperty('percentage_of_total');
  });

  it('11. Percentage of total by item type -> calculates share across entire table', () => {
    const q = 'What percentage of total revenue comes from each item type?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.dimensions[0].field).toBe('item_type');

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(3);
    const totalPercentage = res.rows.reduce((sum, r) => sum + Number(r.percentage_of_total), 0);
    expect(totalPercentage).toBeCloseTo(100.0, 1);
  });

  it('12. Percentage of total within a filtered population -> denominator uses filtered population', () => {
    const q = 'What percentage of total revenue comes from each item type in 2015?';
    const plan = createFallbackQueryPlan(q, tables);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain("'2015'");
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(3);
    // 2015 rows only: total sum of percentages = 100%
    const totalPercentage2015 = res.rows.reduce((sum, r) => sum + Number(r.percentage_of_total), 0);
    expect(totalPercentage2015).toBeCloseTo(100.0, 1);
  });

  it('13. Monthly revenue trend -> groups by year-month extraction', () => {
    const q = 'Show monthly revenue trend';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.dimensions[0].dateExtraction).toBeDefined();

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBeGreaterThan(0);
  });

  it('14. Revenue difference between two years -> calculates period difference formula', () => {
    const q = 'What was the difference in revenue between 2014 and 2015?';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.periodComparison?.comparisonFormula).toBe('difference');

    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);
    // 2015 revenue (2,350,000) - 2014 revenue (1,000,000) = 1,350,000
    expect(Number(res.rows[0].total_revenue_diff)).toBe(1350000);
  });

  it('15. Ambiguous question -> requests clarification and executes NO SQL', () => {
    const q = 'What are the best-performing products?';
    const reqs = extractSemanticRequirements(q, tables);
    expect(reqs.ambiguity.isAmbiguous).toBe(true);

    const fidelity = validateSemanticFidelity(reqs, null, tables);
    expect(fidelity.isFidelityGuaranteed).toBe(false);
    expect(fidelity.failureType).toBe('CLARIFICATION_REQUIRED');
  });

  it('16. Missing schema field -> rejects nonexistent field deterministically', () => {
    const q = 'Which salesperson generated the highest revenue?';
    const reqs = extractSemanticRequirements(q, tables);
    expect(reqs.unresolvedEntities).toHaveLength(1);
    expect(reqs.unresolvedEntities[0].unresolvedTerm).toBe('salesperson');

    const fidelity = validateSemanticFidelity(reqs, null, tables);
    expect(fidelity.isFidelityGuaranteed).toBe(false);
    expect(fidelity.failureType).toBe('UNRESOLVED_FIELD');
  });

  it('17. Multiple simultaneous filters -> all filters present in generated SQL', () => {
    const q = 'Show total profit for Online sales in Europe during 2015';
    const plan = createFallbackQueryPlan(q, tables);
    expect(plan.filters).toHaveLength(3);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain("'Online'");
    expect(sql).toContain("'Europe'");
    expect(sql).toContain("'2015'");
  });

  it('18. Query A -> B -> A state isolation -> produces identical plans and SQL across runs', () => {
    const qA = 'Which item type generated the most profit from online sales in Europe during 2015?';
    const qB = 'What was the revenue growth from 2014 to 2015?';

    const planA1 = createFallbackQueryPlan(qA, tables);
    const sqlA1 = generateSQLFromPlan(planA1);

    const planB = createFallbackQueryPlan(qB, tables);
    const sqlB = generateSQLFromPlan(planB);

    const planA2 = createFallbackQueryPlan(qA, tables);
    const sqlA2 = generateSQLFromPlan(planA2);

    expect(sqlA1).toBe(sqlA2);
    expect(sqlA1).not.toBe(sqlB);
  });

  it('19. Factual Business Insights Generator -> separates facts from recommendations', async () => {
    const q = 'Which item type has the highest revenue?';
    const plan = createFallbackQueryPlan(q, tables);
    const sql = generateSQLFromPlan(plan);
    const result = sqliteManager.executeQuery(sql);

    const insight = await generateBusinessInsights(q, plan, result, 'USD', '$');
    expect(insight.headline).toBeDefined();
    expect(insight.factualFinding).toBeDefined();
    expect(insight.factualFinding.length).toBeGreaterThan(0);
    expect(insight.suggestedAnalysis).toBeDefined();
    expect(insight.keyMetrics.length).toBeGreaterThan(0);
  });
});
