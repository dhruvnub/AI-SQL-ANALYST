import { sqliteManager } from '../data/sqliteManager';
import { TableSchema } from '../data/dataTypes';
import { createFallbackQueryPlan, validateQueryPlan, extractExplicitLimit } from '../ai/queryPlanner';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { validateSQL } from '../security/sqlValidator';
import { resolveMetricColumn, resolveDateColumn } from '../ai/expressions/metricRegistry';

async function runTestSuite() {
  console.log('====================================================');
  console.log('🧪 RUNNING COMPREHENSIVE TEXT-TO-SQL ENGINE TESTS');
  console.log('====================================================\n');

  await sqliteManager.init();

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

  let passCount = 0;
  let testCount = 0;

  function assert(condition: boolean, testName: string) {
    testCount++;
    if (!condition) {
      console.error(`❌ FAILED: ${testName}`);
      throw new Error(`Test assertion failed: ${testName}`);
    } else {
      console.log(`✓ Passed: ${testName}`);
      passCount++;
    }
  }

  // 1. Basic Aggregations
  {
    const plan = createFallbackQueryPlan('What is total revenue?', tables);
    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    assert(Number(res.rows[0].total_revenue) === 4720000, '1.1 Total Revenue = 4,720,000');
  }

  {
    const plan = createFallbackQueryPlan('What is total profit?', tables);
    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    assert(Number(res.rows[0].total_profit) === 1830000, '1.2 Total Profit = 1,830,000');
  }

  {
    const plan = createFallbackQueryPlan('Show revenue by region', tables);
    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    assert(res.rows.length === 4, '1.3 Revenue by region returns 4 groups without limit');
    assert(plan.limit === undefined, '1.3 Grouped analytical query has no artificial limit');
  }

  // 2. Ranking & Superlatives
  {
    const plan = createFallbackQueryPlan('Top 5 countries by profit', tables);
    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    assert(res.rows.length === 5, '2.1 Top 5 countries limit = 5');
    assert(res.rows[0].country === 'China', '2.1 Top 1 country = China (400,000 profit)');
  }

  {
    const plan = createFallbackQueryPlan('Which item type has highest revenue?', tables);
    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    assert(res.rows.length === 1, '2.2 Singular superlative limit = 1');
    assert(res.rows[0].item_type === 'Baby Food', '2.2 Item type with highest revenue = Baby Food');
  }

  // 3. Derived Metrics & AST Alias Safety
  {
    const plan = createFallbackQueryPlan('What is the profit margin by item type?', tables);
    const sql = generateSQLFromPlan(plan);
    assert(!sql.includes('SUM("total_revenue")'), '3.1 Invariant: SELECT alias is NEVER operand in SELECT');
    assert(sql.includes('NULLIF(SUM("sales_records"."total_revenue"), 0)'), '3.1 Source column expression compiled with NULLIF');
    const res = sqliteManager.executeQuery(sql);
    const cosmetics = res.rows.find((r) => r.item_type === 'Cosmetics');
    assert(Number(cosmetics?.profit_margin) === 37.5, '3.1 Profit margin for Cosmetics = 37.5%');
  }

  {
    const plan = createFallbackQueryPlan('What is the revenue per unit by item type?', tables);
    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    const meat = res.rows.find((r) => r.item_type === 'Meat');
    assert(Number(meat?.revenue_per_unit) === 500.0, '3.2 Revenue per unit for Meat = 500.00');
  }

  {
    const plan = createFallbackQueryPlan('What is the percentage of total revenue by item type?', tables);
    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    const sumPct = res.rows.reduce((sum, r) => sum + Number(r.percentage_of_total), 0);
    assert(Math.round(sumPct) === 100, '3.3 Percentage of total sums to 100%');
  }

  // 4. Temporal Comparisons (Revenue vs Units Sold vs Profit)
  {
    const plan = createFallbackQueryPlan('What was the year-over-year revenue growth from 2014 to 2015?', tables);
    const sql = generateSQLFromPlan(plan);
    assert(plan.periodComparison?.metricField === 'total_revenue', '4.1 Period comparison metricField = total_revenue');
    assert(sql.includes('"total_revenue"'), '4.1 SQL uses total_revenue for revenue growth');
    assert(!sql.includes('"units_sold"'), '4.1 Revenue growth NEVER selects units_sold');
    assert(!sql.includes('order_id'), '4.1 Revenue growth NEVER aggregates order_id');
    const res = sqliteManager.executeQuery(sql);
    assert(Number(res.rows[0].total_revenue_2014) === 2450000, '4.1 2014 Revenue = 2,450,000');
    assert(Number(res.rows[0].total_revenue_2015) === 2270000, '4.1 2015 Revenue = 2,270,000');
    assert(Number(res.rows[0].growth_rate_pct) === -7.35, '4.1 Revenue Growth Rate = -7.35%');
  }

  {
    const plan = createFallbackQueryPlan('What was the profit growth from 2014 to 2015?', tables);
    const sql = generateSQLFromPlan(plan);
    assert(plan.periodComparison?.metricField === 'total_profit', '4.2 Period comparison metricField = total_profit');
    const res = sqliteManager.executeQuery(sql);
    assert(Number(res.rows[0].total_profit_2014) === 900000, '4.2 2014 Profit = 900,000');
    assert(Number(res.rows[0].total_profit_2015) === 930000, '4.2 2015 Profit = 930,000');
    assert(Number(res.rows[0].growth_rate_pct) === 3.33, '4.2 Profit Growth Rate = +3.33%');
  }

  {
    const plan = createFallbackQueryPlan('What was the year-over-year units sold growth from 2014 to 2015?', tables);
    const sql = generateSQLFromPlan(plan);
    assert(plan.periodComparison?.metricField === 'units_sold', '4.3 Period comparison metricField = units_sold');
    assert(sql.includes('"units_sold"'), '4.3 SQL uses units_sold');
    const res = sqliteManager.executeQuery(sql);
    assert(Number(res.rows[0].units_sold_2014) === 7000, '4.3 2014 Units Sold = 7,000');
    assert(Number(res.rows[0].units_sold_2015) === 16200, '4.3 2015 Units Sold = 16,200');
    assert(Number(res.rows[0].growth_rate_pct) === 131.43, '4.3 Units Sold Growth Rate = +131.43%');
  }

  // 5. Grouped Superlative vs Singular
  {
    const q = 'For each item type, show profit margin and identify which has the highest';
    const limit = extractExplicitLimit(q);
    assert(limit === undefined, '5.1 "for each X + highest" returns undefined limit');
    const plan = createFallbackQueryPlan(q, tables);
    assert(plan.limit === undefined, '5.1 Plan limit is undefined');
    assert(plan.groupBy.includes('item_type'), '5.1 GroupBy includes item_type');
    const sql = generateSQLFromPlan(plan);
    const res = sqliteManager.executeQuery(sql);
    assert(res.rows.length === 6, '5.1 All 6 grouped item types returned (none dropped)');
    assert(res.rows[0].item_type === 'Clothes', '5.1 Winner (Clothes 60.0%) highlighted at row 0');
  }

  // 6. Period Bounds Validation
  {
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
      explanation: 'Invalid period plan',
      generatedBy: 'fallback' as const,
    };

    const val = validateQueryPlan(invalidPlan, tables);
    assert(!val.isValid, '6.1 Validation rejects unavailable period 2022-2023');
    assert(val.errors[0].includes('The dataset contains data from 2014–2017'), '6.1 Informative user message with dataset available range');
  }

  // 7. State Isolation & Query Order Invariance
  {
    const q1 = 'What is the profit margin by item type?';
    const q2 = 'What is the revenue per unit by item type?';
    const q3 = 'What was the year-over-year revenue growth from 2014 to 2015?';

    const p1_fwd = createFallbackQueryPlan(q1, tables);
    const p2_fwd = createFallbackQueryPlan(q2, tables);
    const p3_fwd = createFallbackQueryPlan(q3, tables);

    const p3_rev = createFallbackQueryPlan(q3, tables);
    const p2_rev = createFallbackQueryPlan(q2, tables);
    const p1_rev = createFallbackQueryPlan(q1, tables);

    assert(generateSQLFromPlan(p1_fwd) === generateSQLFromPlan(p1_rev), '7.1 State Isolation: Query 1 order invariant');
    assert(generateSQLFromPlan(p2_fwd) === generateSQLFromPlan(p2_rev), '7.1 State Isolation: Query 2 order invariant');
    assert(generateSQLFromPlan(p3_fwd) === generateSQLFromPlan(p3_rev), '7.1 State Isolation: Query 3 order invariant');
  }

  // 8. Extensible Metric & Date Column Resolution (Arbitrary Schemas)
  {
    const customCols = [
      { name: 'gross_sales_amt', sqliteType: 'REAL', inferredType: 'REAL' },
      { name: 'operating_cost', sqliteType: 'REAL', inferredType: 'REAL' },
      { name: 'discount_amt', sqliteType: 'REAL', inferredType: 'REAL' },
      { name: 'txn_date', sqliteType: 'TEXT', inferredType: 'DATE' },
    ];

    const revCol = resolveMetricColumn('sales', customCols);
    const costCol = resolveMetricColumn('expense', customCols);
    const discCol = resolveMetricColumn('discount', customCols);
    const dateCol = resolveDateColumn(customCols);

    assert(revCol === 'gross_sales_amt', '8.1 Extensible resolver maps "sales" -> "gross_sales_amt"');
    assert(costCol === 'operating_cost', '8.1 Extensible resolver maps "expense" -> "operating_cost"');
    assert(discCol === 'discount_amt', '8.1 Extensible resolver maps "discount" -> "discount_amt"');
    assert(dateCol === 'txn_date', '8.1 Dynamic date resolver discovers "txn_date" (not order_date)');
  }

  console.log(`\n🎉 ALL ${passCount} / ${testCount} TEST SUITE ASSERTIONS PASSED SUCCESSFULLY!`);
}

runTestSuite().catch(console.error);
