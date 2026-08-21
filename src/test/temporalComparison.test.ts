import { describe, it, expect } from 'vitest';
import { TableSchema } from '../data/dataTypes';
import { createFallbackQueryPlan, validateQueryPlan } from '../ai/queryPlanner';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import {
  caseWhen,
  strftimeExpr,
  createPeriodGrowthExpression,
  createPeriodDifferenceExpression,
  createConditionalSumExpression,
  compileMetricExpression,
} from '../ai/expressions/metricExpression';
import { MetricRegistry, resolveMetricColumn } from '../ai/expressions/metricRegistry';
import { extractSemanticRequirements } from '../ai/semanticExtractor';
import { groundSemanticRequirements } from '../ai/schemaGrounding';
import { validateSemanticFidelity } from '../ai/semanticFidelityValidator';
import { validateSQLFidelity } from '../security/sqlFidelityValidator';
import { validateSQL } from '../security/sqlValidator';

describe('Generic Temporal Comparison & Growth Calculation Test Suite', () => {
  // Test dataset 1: Generic Sales Records with Order Date, Sales Channel, and Total Revenue
  const salesSchema: TableSchema = {
    name: 'col_sales_analytics',
    originalName: 'sales_data.csv',
    rowCount: 500,
    columnCount: 6,
    primaryKeys: ['order_id'],
    foreignKeys: [],
    columns: [
      { name: 'order_id', originalName: 'order_id', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 500, totalCount: 500, isPrimaryKeyCandidate: true, isForeignKeyCandidate: false, sampleValues: [1001] },
      { name: 'order_date', originalName: 'order_date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 300, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2012-05-18'], availableYears: ['2010', '2011', '2012', '2013', '2014', '2015', '2016', '2017'] },
      { name: 'ship_date', originalName: 'ship_date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 300, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2012-05-25'], availableYears: ['2010', '2011', '2012', '2013', '2014', '2015', '2016', '2017'] },
      { name: 'sales_channel', originalName: 'sales_channel', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 2, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Online', 'Offline'] },
      { name: 'item_type', originalName: 'item_type', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Cosmetics', 'Clothes'] },
      { name: 'region', originalName: 'region', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 7, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Europe', 'Asia', 'North America'] },
      { name: 'country', originalName: 'country', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 180, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Germany', 'France'] },
      { name: 'total_revenue', originalName: 'total_revenue', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 500, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [24000.5] },
      { name: 'total_profit', originalName: 'total_profit', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 500, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [8500.0] },
      { name: 'units_sold', originalName: 'units_sold', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 400, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [120] },
      { name: 'total_cost', originalName: 'total_cost', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 500, totalCount: 500, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [15500.5] },
    ],
  };

  const tables = [salesSchema];

  it('Test 1: Generic Two-Period Comparison with Growth Rate % across arbitrary years (e.g. 2012 vs 2013)', () => {
    const question = 'Compare 2012 and 2013 revenue and calculate growth rate';
    const plan = createFallbackQueryPlan(question, tables);

    expect(plan.intent).toBe('comparison');
    expect(plan.metrics.length).toBe(3);

    // Verify Metric 1 is Conditional Sum for 2012
    const m2012 = plan.metrics.find((m) => m.alias?.includes('2012'));
    expect(m2012).toBeDefined();

    // Verify Metric 2 is Conditional Sum for 2013
    const m2013 = plan.metrics.find((m) => m.alias?.includes('2013'));
    expect(m2013).toBeDefined();

    // Verify Metric 3 is Growth Rate %
    const mGrowth = plan.metrics.find((m) => m.alias === 'growth_rate_pct');
    expect(mGrowth).toBeDefined();
    expect(mGrowth?.unit).toBe('%');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain("strftime('%Y'");
    expect(sql).toContain("'2012'");
    expect(sql).toContain("'2013'");
    expect(sql).toContain('NULLIF');
    expect(sql).toContain('"growth_rate_pct"');
  });

  it('Test 2: Generic Cross-Entity Monthly Comparison (e.g. Online vs Offline in 2012)', () => {
    const question = 'Compare monthly revenue between Online and Offline in 2012';
    const plan = createFallbackQueryPlan(question, tables);

    expect(plan.intent).toBe('comparison');
    expect(plan.dimensions.some((d) => d.alias === 'month' && d.dateExtraction === 'YEAR_MONTH')).toBe(true);
    expect(plan.dimensions.some((d) => d.field === 'sales_channel')).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain("strftime('%Y-%m'");
    expect(sql).toContain('"sales_channel"');
    expect(sql).toContain("strftime('%Y'");
    expect(sql).toContain("'2012'");
    expect(sql).toContain("IN ('Online', 'Offline')");
    expect(sql).toContain('GROUP BY');
    expect(sql).toContain('ORDER BY');
  });

  it('Test 3: Generic Monthly Time-Series Trend for arbitrary year', () => {
    const question = 'Show monthly revenue trend in 2012';
    const plan = createFallbackQueryPlan(question, tables);

    expect(plan.intent).toBe('time_series');
    expect(plan.chartTypeSuggestion).toBe('area');
    expect(plan.dimensions[0].dateExtraction).toBe('YEAR_MONTH');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain("strftime('%Y-%m'");
    expect(sql).toContain("strftime('%Y'");
    expect(sql).toContain("'2012'");
    expect(sql).toContain('GROUP BY');
  });

  it('Test 4: Generic Quarterly Aggregation & Trend', () => {
    const question = 'Show quarterly revenue trend in 2012';
    const plan = createFallbackQueryPlan(question, tables);

    expect(plan.intent).toBe('time_series');
    expect(plan.dimensions[0].dateExtraction).toBe('QUARTER');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('-Q');
    expect(sql).toContain('CAST(strftime');
  });

  it('Test 5: AST Period Growth Expression Compilation Accuracy', () => {
    const expr = createPeriodGrowthExpression('total_revenue', 'order_date', '2025', '2024', '%Y', 'orders');
    const compiled = compileMetricExpression(expr);

    expect(compiled).toContain('ROUND(');
    expect(compiled).toContain("strftime('%Y', \"orders\".\"order_date\") = '2025'");
    expect(compiled).toContain("strftime('%Y', \"orders\".\"order_date\") = '2024'");
    expect(compiled).toContain('* 100.0');
    expect(compiled).toContain('NULLIF(');
  });

  it('Test 7: Revenue Growth on orders table NEVER uses order_id and uses total_amount', () => {
    const ordersSchema: TableSchema = {
      name: 'orders',
      originalName: 'orders.csv',
      rowCount: 100,
      columnCount: 6,
      primaryKeys: ['order_id'],
      foreignKeys: [],
      columns: [
        { name: 'order_id', originalName: 'order_id', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: true, isForeignKeyCandidate: false, sampleValues: [1, 2, 3] },
        { name: 'customer_id', originalName: 'customer_id', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 50, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: true, sampleValues: [10, 11] },
        { name: 'order_date', originalName: 'order_date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 80, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2024-01-15'], availableYears: ['2024', '2025'] },
        { name: 'total_amount', originalName: 'total_amount', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [1299.0] },
        { name: 'status', originalName: 'status', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 4, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Delivered'] },
        { name: 'shipping_city', originalName: 'shipping_city', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 5, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Mumbai'] },
      ],
    };

    const question = 'What is the revenue growth between 2024 and 2025?';
    const plan = createFallbackQueryPlan(question, [ordersSchema]);

    expect(plan.intent).toBe('comparison');
    const sql = generateSQLFromPlan(plan);

    // CRITICAL: Must use total_amount, NEVER order_id
    expect(sql).toContain('"total_amount"');
    expect(sql).not.toContain('"order_id"');
    expect(sql).not.toContain('SUM("orders"."order_id")');
    expect(sql).toContain("strftime('%Y', \"orders\".\"order_date\") = '2024'");
    expect(sql).toContain("strftime('%Y', \"orders\".\"order_date\") = '2025'");
  });

  it('Test 8: Validation rejects query plans attempting SUM(order_id)', () => {
    const ordersSchema: TableSchema = {
      name: 'orders',
      originalName: 'orders.csv',
      rowCount: 100,
      columnCount: 3,
      primaryKeys: ['order_id'],
      foreignKeys: [],
      columns: [
        { name: 'order_id', originalName: 'order_id', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: true, isForeignKeyCandidate: false, sampleValues: [1] },
        { name: 'total_amount', originalName: 'total_amount', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [100] },
      ],
    };

    const invalidPlan = {
      intent: 'aggregation' as const,
      entity: 'orders',
      tables: ['orders'],
      dimensions: [],
      metrics: [
        { field: 'order_id', aggregation: 'SUM' as const, alias: 'total_order_id' },
      ],
      filters: [],
      groupBy: [],
      sort: [],
      explanation: 'Invalid test plan',
      generatedBy: 'fallback' as const,
    };

    const validation = validateQueryPlan(invalidPlan, [ordersSchema]);
    expect(validation.isValid).toBe(false);
    expect(validation.errors.some((e) => e.includes('order_id') && e.includes('entity identifier'))).toBe(true);
  });

  it('Test 9: Validation detects non-existent period (e.g. 2099 when dataset only has 2024-2025)', () => {
    const ordersSchema: TableSchema = {
      name: 'orders',
      originalName: 'orders.csv',
      rowCount: 100,
      columnCount: 3,
      primaryKeys: ['order_id'],
      foreignKeys: [],
      columns: [
        { name: 'order_id', originalName: 'order_id', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: true, isForeignKeyCandidate: false, sampleValues: [1] },
        { name: 'order_date', originalName: 'order_date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 80, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2024-01-15'], availableYears: ['2024', '2025'] },
        { name: 'total_amount', originalName: 'total_amount', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [100] },
      ],
    };

    const invalidPeriodPlan = {
      intent: 'comparison' as const,
      entity: 'growth',
      tables: ['orders'],
      dimensions: [],
      metrics: [
        { alias: 'growth_rate_pct', unit: '%' as const },
      ],
      periodComparison: {
        type: 'YoY' as const,
        dateField: 'order_date',
        periodGranularity: 'year' as const,
        periodA: '2024',
        periodB: '2099',
        comparisonFormula: 'growth_rate' as const,
        currentPeriod: '2099',
        previousPeriod: '2024',
        metricField: 'total_amount',
      },
      filters: [],
      groupBy: [],
      sort: [],
      explanation: 'Invalid period plan',
      generatedBy: 'fallback' as const,
    };

    const validation = validateQueryPlan(invalidPeriodPlan, [ordersSchema]);
    expect(validation.isValid).toBe(false);
    expect(validation.errors.some((e) => e.includes('2099') && e.includes('cannot be calculated'))).toBe(true);
  });

  it('Test 10: Regression Test - Revenue Growth 2014 -> 2015 must use total_revenue/total_amount (NEVER units_sold or order_id)', () => {
    const question = 'What was the year-over-year revenue growth from 2014 to 2015?';
    const plan = createFallbackQueryPlan(question, tables);

    // Verify QueryPlan explicitly represents temporal comparison model
    expect(plan.intent).toBe('comparison');
    expect(plan.dimensions.length).toBe(0);
    expect(plan.groupBy.length).toBe(0);
    expect(plan.periodComparison).toBeDefined();
    expect(plan.periodComparison?.periodA).toBe('2014');
    expect(plan.periodComparison?.periodB).toBe('2015');
    expect(plan.periodComparison?.metricField).toBe('total_revenue');
    expect(plan.periodComparison?.dateField).toBe('order_date');
    expect(plan.periodComparison?.comparisonFormula).toBe('growth_rate');

    // Metrics must be 2 separate period expressions + 1 growth rate formula
    expect(plan.metrics.length).toBe(3);
    const m2014 = plan.metrics.find((m) => m.alias === 'total_revenue_2014');
    const m2015 = plan.metrics.find((m) => m.alias === 'total_revenue_2015');
    const mGrowth = plan.metrics.find((m) => m.alias === 'growth_rate_pct');

    expect(m2014).toBeDefined();
    expect(m2015).toBeDefined();
    expect(mGrowth).toBeDefined();
    expect(mGrowth?.unit).toBe('%');

    // Ensure NO units_sold or order_id contamination
    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"total_revenue"');
    expect(sql).not.toContain('units_sold');
    expect(sql).not.toContain('order_id');
    expect(sql).toContain("strftime('%Y', \"col_sales_analytics\".\"order_date\") = '2014'");
    expect(sql).toContain("strftime('%Y', \"col_sales_analytics\".\"order_date\") = '2015'");
    expect(sql).toContain('"growth_rate_pct"');
  });

  it('Test 11: Regression Test - Profit Growth 2014 -> 2015 must use total_profit', () => {
    const question = 'What was the year-over-year profit growth from 2014 to 2015?';
    const plan = createFallbackQueryPlan(question, tables);

    expect(plan.intent).toBe('comparison');
    expect(plan.periodComparison?.periodA).toBe('2014');
    expect(plan.periodComparison?.periodB).toBe('2015');
    expect(plan.periodComparison?.metricField).toBe('total_profit');

    const m2014 = plan.metrics.find((m) => m.alias === 'total_profit_2014');
    const m2015 = plan.metrics.find((m) => m.alias === 'total_profit_2015');
    const mGrowth = plan.metrics.find((m) => m.alias === 'growth_rate_pct');

    expect(m2014).toBeDefined();
    expect(m2015).toBeDefined();
    expect(mGrowth).toBeDefined();

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"total_profit"');
    expect(sql).toContain("strftime('%Y', \"col_sales_analytics\".\"order_date\") = '2014'");
    expect(sql).toContain("strftime('%Y', \"col_sales_analytics\".\"order_date\") = '2015'");
  });

  it('Test 12: Regression Test - Revenue Comparison between arbitrary years (e.g. 2011 and 2016)', () => {
    const question = 'Compare revenue between 2011 and 2016 and calculate growth rate';
    const plan = createFallbackQueryPlan(question, tables);

    expect(plan.intent).toBe('comparison');
    expect(plan.periodComparison?.periodA).toBe('2011');
    expect(plan.periodComparison?.periodB).toBe('2016');
    expect(plan.periodComparison?.metricField).toBe('total_revenue');

    const m2011 = plan.metrics.find((m) => m.alias === 'total_revenue_2011');
    const m2016 = plan.metrics.find((m) => m.alias === 'total_revenue_2016');
    expect(m2011).toBeDefined();
    expect(m2016).toBeDefined();

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain("'2011'");
    expect(sql).toContain("'2016'");
  });

  it('Test 13: Metric Resolution Layer resolves natural language metrics independently', () => {
    const cols = salesSchema.columns;

    // Revenue variants resolve to total_revenue
    expect(resolveMetricColumn('revenue', cols)).toBe('total_revenue');
    expect(resolveMetricColumn('total revenue', cols)).toBe('total_revenue');
    expect(resolveMetricColumn('sales', cols)).toBe('total_revenue');

    // Units variants resolve to units_sold
    expect(resolveMetricColumn('units', cols)).toBe('units_sold');
    expect(resolveMetricColumn('units sold', cols)).toBe('units_sold');
    expect(resolveMetricColumn('quantity', cols)).toBe('units_sold');
    expect(resolveMetricColumn('volume', cols)).toBe('units_sold');

    // Profit variants resolve to total_profit
    expect(resolveMetricColumn('profit', cols)).toBe('total_profit');
    expect(resolveMetricColumn('total profit', cols)).toBe('total_profit');
    expect(resolveMetricColumn('margin', cols)).toBe('total_profit');

    // Cost variants resolve to total_cost
    expect(resolveMetricColumn('cost', cols)).toBe('total_cost');
    expect(resolveMetricColumn('total cost', cols)).toBe('total_cost');
  });

  it('Test 14: Regression Test - Revenue Growth uses total_revenue and Units-Sold Growth uses units_sold in both period expressions', () => {
    // 1. Revenue Growth Question
    const revQuestion = 'What was the year-over-year revenue growth from 2014 to 2015?';
    const revPlan = createFallbackQueryPlan(revQuestion, tables);

    expect(revPlan.periodComparison?.metricField).toBe('total_revenue');
    const revM2014 = revPlan.metrics.find((m) => m.alias === 'total_revenue_2014');
    const revM2015 = revPlan.metrics.find((m) => m.alias === 'total_revenue_2015');
    expect(revM2014?.field || (revM2014?.expression as any)?.argument?.branches?.[0]?.then?.column).toBe('total_revenue');
    expect(revM2015?.field || (revM2015?.expression as any)?.argument?.branches?.[0]?.then?.column).toBe('total_revenue');

    const revSQL = generateSQLFromPlan(revPlan);
    expect(revSQL).toContain('"col_sales_analytics"."total_revenue"');
    expect(revSQL).not.toContain('"col_sales_analytics"."units_sold"');

    // 2. Units Sold Growth Question
    const unitsQuestion = 'What was the year-over-year units sold growth from 2014 to 2015?';
    const unitsPlan = createFallbackQueryPlan(unitsQuestion, tables);

    expect(unitsPlan.periodComparison?.metricField).toBe('units_sold');
    const unitsM2014 = unitsPlan.metrics.find((m) => m.alias === 'units_sold_2014');
    const unitsM2015 = unitsPlan.metrics.find((m) => m.alias === 'units_sold_2015');
    expect(unitsM2014?.field || (unitsM2014?.expression as any)?.argument?.branches?.[0]?.then?.column).toBe('units_sold');
    expect(unitsM2015?.field || (unitsM2015?.expression as any)?.argument?.branches?.[0]?.then?.column).toBe('units_sold');

    const unitsSQL = generateSQLFromPlan(unitsPlan);
    expect(unitsSQL).toContain('"col_sales_analytics"."units_sold"');
    expect(unitsSQL).not.toContain('"col_sales_analytics"."total_revenue"');
    expect(unitsSQL).toContain("strftime('%Y', \"col_sales_analytics\".\"order_date\") = '2014'");
    expect(unitsSQL).toContain("strftime('%Y', \"col_sales_analytics\".\"order_date\") = '2015'");
  });

  describe('10 Required Production Regression Scenarios', () => {
    it('Scenario 1: Revenue growth 2014 -> 2015', () => {
      const question = 'What was the revenue growth from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      // Verify QueryPlan representations
      expect(plan.periodComparison).toBeDefined();
      expect(plan.periodComparison?.periodA).toBe('2014');
      expect(plan.periodComparison?.periodB).toBe('2015');
      expect(plan.periodComparison?.metricField).toBe('total_revenue');
      expect(plan.periodComparison?.comparisonFormula).toBe('growth_rate');

      const growthMetric = plan.metrics.find((m) => m.alias === 'growth_rate_pct' || m.derivedType === 'growth_rate_pct');
      expect(growthMetric).toBeDefined();
      expect(growthMetric?.field).toBe('total_revenue');

      // Verify Semantic Fidelity Gate passes 100%
      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);
      expect(fidelity.violations).toHaveLength(0);

      // Verify SQL
      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"growth_rate_pct"');
      expect(sql).toContain('"total_revenue"');
      expect(sql).toContain("'2014'");
      expect(sql).toContain("'2015'");
    });

    it('Scenario 2: Profit growth 2014 -> 2015', () => {
      const question = 'What was profit growth from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.periodComparison?.metricField).toBe('total_profit');
      expect(plan.periodComparison?.comparisonFormula).toBe('growth_rate');

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"total_profit"');
      expect(sql).not.toContain('"units_sold"');
    });

    it('Scenario 3: Units sold growth 2014 -> 2015', () => {
      const question = 'What was units sold growth from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.periodComparison?.metricField).toBe('units_sold');
      expect(plan.periodComparison?.comparisonFormula).toBe('growth_rate');

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"units_sold"');
    });

    it('Scenario 4: Revenue difference 2014 -> 2015 (Absolute difference, NOT growth rate %)', () => {
      const question = 'What was the difference in revenue between 2014 and 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.periodComparison?.metricField).toBe('total_revenue');
      expect(plan.periodComparison?.comparisonFormula).toBe('difference');

      const diffMetric = plan.metrics.find((m) => m.derivedType === 'difference' || m.alias?.includes('diff'));
      expect(diffMetric).toBeDefined();

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('_diff"');
      expect(sql).not.toContain('* 100.0'); // Difference formula does not multiply by 100%
    });

    it('Scenario 5: Revenue growth by region 2014 -> 2015 (Grouped comparison)', () => {
      const question = 'What was revenue growth by region from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.dimensions.some((d) => d.field === 'region')).toBe(true);
      expect(plan.groupBy).toContain('region');
      expect(plan.periodComparison?.metricField).toBe('total_revenue');

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"region"');
      expect(sql).toContain('GROUP BY "region"');
      expect(sql).toContain('"growth_rate_pct"');
    });

    it('Scenario 6: Profit growth by item type 2014 -> 2015 (Grouped comparison)', () => {
      const question = 'What was profit growth by item type from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.dimensions.some((d) => d.field === 'item_type')).toBe(true);
      expect(plan.groupBy).toContain('item_type');
      expect(plan.periodComparison?.metricField).toBe('total_profit');

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"item_type"');
      expect(sql).toContain('GROUP BY "item_type"');
      expect(sql).toContain('"total_profit"');
    });

    it('Scenario 7: Growth query with additional filters (Online revenue growth from 2014 to 2015)', () => {
      const question = 'What was online revenue growth from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.filters.some((f) => f.value === 'Online')).toBe(true);
      expect(plan.periodComparison?.metricField).toBe('total_revenue');

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain("'Online'");
      expect(sql).toContain('"growth_rate_pct"');
    });

    it('Scenario 8: Growth query where the requested years do not exist (Fails clearly with INVALID_PERIOD)', () => {
      const question = 'What was the revenue growth from 1999 to 2000?';
      const reqs = extractSemanticRequirements(question, tables);
      const grounding = groundSemanticRequirements(reqs, tables);

      expect(grounding.status).toBe('INVALID_PERIOD');
      expect(grounding.diagnosticMessage).toContain('1999');
      expect(grounding.diagnosticMessage).toContain('out of range');

      const fidelity = validateSemanticFidelity(reqs, null, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(false);
      expect(fidelity.failureType).toBe('INVALID_PERIOD');
    });

    it('Scenario 9: Growth query with an ambiguous metric (Asks for clarification rather than hallucinating)', () => {
      const question = 'What grew the most?';
      const reqs = extractSemanticRequirements(question, tables);

      expect(reqs.ambiguity.isAmbiguous).toBe(true);
      expect(reqs.ambiguity.clarificationPrompt).toContain('How should growth be measured');

      const fidelity = validateSemanticFidelity(reqs, null, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(false);
      expect(fidelity.failureType).toBe('CLARIFICATION_REQUIRED');
    });

    it('Scenario 10: Growth query using a different date column (Ship Date revenue growth from 2014 to 2015)', () => {
      const question = 'What was ship date revenue growth from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.periodComparison?.dateField).toBe('ship_date');

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"ship_date"');
      expect(sql).not.toContain('"order_date"');
    });
  });

  describe('Root Contract: Limit vs No-Limit in Temporal Comparisons and Rankings', () => {
    it('1. "What was the revenue growth from 2014 to 2015?" -> plan.limit is undefined, SQL has NO LIMIT, passes all gates', () => {
      const question = 'What was the revenue growth from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.limit).toBeUndefined();

      const semFidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(semFidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).not.toMatch(/\bLIMIT\b/i);

      const sqlFidelity = validateSQLFidelity(plan, sql);
      expect(sqlFidelity.isFidelityGuaranteed).toBe(true);

      const secReport = validateSQL(sql);
      expect(secReport.isSafe).toBe(true);
    });

    it('2. "What was the profit growth from 2014 to 2015?" -> plan.limit is undefined, SQL has NO LIMIT, passes all gates', () => {
      const question = 'What was the profit growth from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.limit).toBeUndefined();

      const semFidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(semFidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).not.toMatch(/\bLIMIT\b/i);

      const sqlFidelity = validateSQLFidelity(plan, sql);
      expect(sqlFidelity.isFidelityGuaranteed).toBe(true);
    });

    it('3. "What are the top 5 countries by revenue?" -> plan.limit is 5, SQL has LIMIT 5, passes all gates', () => {
      const question = 'What are the top 5 countries by revenue?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.limit).toBe(5);

      const semFidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(semFidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toMatch(/\bLIMIT\s+5\b/i);

      const sqlFidelity = validateSQLFidelity(plan, sql);
      expect(sqlFidelity.isFidelityGuaranteed).toBe(true);
    });

    it('4. "Which country had the highest revenue?" -> plan.limit is 1, SQL has LIMIT 1, passes all gates', () => {
      const question = 'Which country had the highest revenue?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.limit).toBe(1);

      const semFidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(semFidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toMatch(/\bLIMIT\s+1\b/i);

      const sqlFidelity = validateSQLFidelity(plan, sql);
      expect(sqlFidelity.isFidelityGuaranteed).toBe(true);
    });

    it('5. "What was revenue growth by region from 2014 to 2015?" -> GROUP BY region, plan.limit is undefined, SQL has NO LIMIT, passes all gates', () => {
      const question = 'What was revenue growth by region from 2014 to 2015?';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.limit).toBeUndefined();
      expect(plan.groupBy).toContain('region');

      const semFidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(semFidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('GROUP BY "region"');
      expect(sql).not.toMatch(/\bLIMIT\b/i);

      const sqlFidelity = validateSQLFidelity(plan, sql);
      expect(sqlFidelity.isFidelityGuaranteed).toBe(true);
    });

    it('6. "Top 5 regions by revenue growth from 2014 to 2015" -> GROUP BY region, ORDER BY growth DESC, LIMIT 5, passes all gates', () => {
      const question = 'Top 5 regions by revenue growth from 2014 to 2015';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.limit).toBe(5);
      expect(plan.groupBy).toContain('region');
      expect(plan.sort.some((s) => s.direction === 'DESC')).toBe(true);

      const semFidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(semFidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('GROUP BY "region"');
      expect(sql).toMatch(/\bLIMIT\s+5\b/i);

      const sqlFidelity = validateSQLFidelity(plan, sql);
      expect(sqlFidelity.isFidelityGuaranteed).toBe(true);
    });
  });
});
