import { describe, it, expect, beforeAll } from 'vitest';
import { sqliteManager } from '../data/sqliteManager';
import { TableSchema } from '../data/dataTypes';
import { createFallbackQueryPlan } from '../ai/queryPlanner';
import { extractSemanticRequirements } from '../ai/semanticExtractor';
import { groundSemanticRequirements } from '../ai/schemaGrounding';
import { validateSemanticFidelity } from '../ai/semanticFidelityValidator';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { validateSQLFidelity } from '../security/sqlFidelityValidator';
import { computeDeterministicInsights } from '../ai/insightsGenerator';

describe('50 Sequential Queries Stress & Lifecycle Test Suite', () => {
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

  const twentyDiverseQuestions = [
    'What is the total revenue?',
    'What is the total profit?',
    'Top 5 countries by profit',
    'Which country has the highest revenue?',
    'What is the profit margin by item type?',
    'Which item type has the highest profit margin?',
    'What is the profit margin by item type, and which has the highest?',
    'What is the revenue per unit by item type?',
    'What was the revenue growth from 2014 to 2015?',
    'What was profit growth from 2014 to 2015?',
    'What was revenue growth by region from 2014 to 2015?',
    'Which item type generated the most profit from online sales in Europe during 2015?',
    'Identify the top 5 countries by revenue in 2015, showing total revenue, total profit, profit margin, units sold, and percentage contribution to 2015 revenue.',
    'What percentage of total revenue comes from each item type?',
    'What percentage of total revenue comes from each item type in 2015?',
    'Show monthly revenue trend',
    'What was the difference in revenue between 2014 and 2015?',
    'Show total profit for Online sales in Europe during 2015',
    'Revenue by country',
    'Profit by region',
  ];

  it('1. 20 sequential unique queries execute, calculate insights, and cleanup state without getting stuck', () => {
    let executedCount = 0;

    for (const q of twentyDiverseQuestions) {
      const reqs = extractSemanticRequirements(q, tables);
      const grounding = groundSemanticRequirements(reqs, tables);
      expect(grounding.status).toBe('READY');

      const plan = createFallbackQueryPlan(q, tables);
      expect(plan).toBeDefined();

      const semFidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(semFidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toBeDefined();

      const sqlFidelity = validateSQLFidelity(plan, sql);
      expect(sqlFidelity.isFidelityGuaranteed).toBe(true);

      const result = sqliteManager.executeQuery(sql);
      expect(result).toBeDefined();
      expect(result.rows.length).toBeGreaterThan(0);

      const insight = computeDeterministicInsights(q, plan, result, 'USD', '$');
      expect(insight.headline).toBeDefined();
      expect(insight.factualFinding.length).toBeGreaterThan(0);

      executedCount++;
    }

    expect(executedCount).toBe(20);
  });

  it('2. 50 sequential queries loop without memory leak or state hang', () => {
    let loopCount = 0;

    for (let i = 0; i < 50; i++) {
      const q = twentyDiverseQuestions[i % twentyDiverseQuestions.length];
      const plan = createFallbackQueryPlan(q, tables);
      const sql = generateSQLFromPlan(plan);
      const result = sqliteManager.executeQuery(sql);

      expect(result.rows.length).toBeGreaterThan(0);
      const insight = computeDeterministicInsights(q, plan, result, 'USD', '$');
      expect(insight.factualFinding).toBeDefined();
      loopCount++;
    }

    expect(loopCount).toBe(50);
  });

  it('3. Repeated 20 executions of the same complex query produces identical deterministic results', () => {
    const complexQuery = 'Which item type generated the most profit from online sales in Europe during 2015?';
    let baseSql = '';

    for (let i = 0; i < 20; i++) {
      const plan = createFallbackQueryPlan(complexQuery, tables);
      const sql = generateSQLFromPlan(plan);
      if (i === 0) baseSql = sql;
      else expect(sql).toBe(baseSql);

      const result = sqliteManager.executeQuery(sql);
      expect(result.rows.length).toBe(1);
      expect(result.rows[0].item_type).toBe('Cosmetics');
      expect(Number(result.rows[0].total_profit)).toBe(450000);
    }
  });
});
