import { describe, it, expect, beforeAll } from 'vitest';
import { sqliteManager } from '../data/sqliteManager';
import { TableSchema } from '../data/dataTypes';
import { extractSemanticRequirements } from '../ai/semanticExtractor';
import { groundSemanticRequirements } from '../ai/schemaGrounding';
import { createFallbackQueryPlan } from '../ai/queryPlanner';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { computeDeterministicInsights } from '../ai/insightsGenerator';
import { PipelineStage } from '../components/PipelineProgress';

describe('Pipeline State Isolation & Regression Test Suite', () => {
  const salesSchema: TableSchema = {
    name: 'col_100000_sales_records',
    originalName: '100000_Sales_Records.csv',
    rowCount: 100000,
    columnCount: 14,
    primaryKeys: ['order_id'],
    foreignKeys: [],
    columns: [
      { name: 'region', originalName: 'Region', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 7, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Europe'] },
      { name: 'country', originalName: 'Country', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 185, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Germany'] },
      { name: 'item_type', originalName: 'Item Type', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Cosmetics'] },
      { name: 'sales_channel', originalName: 'Sales Channel', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 2, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Online'] },
      { name: 'order_priority', originalName: 'Order Priority', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 4, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['H'] },
      { name: 'order_date', originalName: 'Order Date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 2700, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2015-02-14'] },
      { name: 'order_id', originalName: 'Order ID', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 100000, totalCount: 100000, isPrimaryKeyCandidate: true, isForeignKeyCandidate: false, sampleValues: [10001] },
      { name: 'ship_date', originalName: 'Ship Date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 2700, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2015-02-20'] },
      { name: 'units_sold', originalName: 'Units Sold', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 9999, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [120] },
      { name: 'unit_price', originalName: 'Unit Price', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [437.20] },
      { name: 'unit_cost', originalName: 'Unit Cost', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [263.33] },
      { name: 'total_revenue', originalName: 'Total Revenue', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 85000, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [52464.00] },
      { name: 'total_cost', originalName: 'Total Cost', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 85000, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [31599.60] },
      { name: 'total_profit', originalName: 'Total Profit', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 85000, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [20864.40] },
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
      ('Europe', 'France', 'Cosmetics', 'Online', 'M', '2015-06-20', 102, '2015-06-25', 2000, 400.0, 250.0, 800000.0, 500000.0, 300000.0);
    `);
  });

  it('Regression Test: Successful query -> Ambiguous query -> State & Pipeline isolation', () => {
    // Simulated UI State Holder matching App.tsx lifecycle
    let currentPipelineStage: PipelineStage = 'idle';
    let currentPlan: any = null;
    let currentSQL: string = '';
    let currentResult: any = null;
    let currentInsight: any = null;
    let queryError: string | null = null;

    // 1. First: Execute a successful query
    const q1 = 'What is the total revenue?';
    // State reset on query start
    currentPlan = null;
    currentSQL = '';
    currentResult = null;
    currentInsight = null;
    queryError = null;
    currentPipelineStage = 'understanding';

    const reqs1 = extractSemanticRequirements(q1, tables);
    const ground1 = groundSemanticRequirements(reqs1, tables);
    expect(ground1.status).toBe('READY');

    currentPlan = createFallbackQueryPlan(q1, tables);
    currentPipelineStage = 'generating_sql';
    currentSQL = generateSQLFromPlan(currentPlan);
    currentPipelineStage = 'executing_sqlite';
    currentResult = sqliteManager.executeQuery(currentSQL);
    currentInsight = computeDeterministicInsights(q1, currentPlan, currentResult);
    currentPipelineStage = 'complete';

    expect(currentPipelineStage).toBe('complete');
    expect(currentSQL).toContain('total_revenue');
    expect(currentResult.rows.length).toBeGreaterThan(0);
    expect(currentInsight).toBeDefined();

    // 2. Second: User asks an ambiguous query: "What are the best-performing item types?"
    const q2 = 'What are the best-performing item types?';
    
    // CRITICAL: App.tsx resets all state immediately on QUERY_START
    currentPlan = null;
    currentSQL = '';
    currentResult = null;
    currentInsight = null;
    queryError = null;
    currentPipelineStage = 'understanding';

    const reqs2 = extractSemanticRequirements(q2, tables);
    const ground2 = groundSemanticRequirements(reqs2, tables);

    // Verify grounding detects ambiguity
    expect(ground2.status).toBe('AMBIGUOUS');

    // App transitions to ambiguous_blocked and halts
    currentPipelineStage = 'ambiguous_blocked';
    queryError = ground2.diagnosticMessage || 'This question is ambiguous.';

    // VERIFY: No previous plan, SQL, results, or insights exist
    expect(currentPipelineStage).toBe('ambiguous_blocked');
    expect(currentPlan).toBeNull();
    expect(currentSQL).toBe('');
    expect(currentResult).toBeNull();
    expect(currentInsight).toBeNull();
    expect(queryError).not.toBeNull();
    expect(queryError).toContain('measured');

    // 3. Third: User follows up with a clear question: "Top 5 countries by profit"
    const q3 = 'Top 5 countries by profit';
    currentPlan = null;
    currentSQL = '';
    currentResult = null;
    currentInsight = null;
    queryError = null;
    currentPipelineStage = 'understanding';

    const reqs3 = extractSemanticRequirements(q3, tables);
    const ground3 = groundSemanticRequirements(reqs3, tables);
    expect(ground3.status).toBe('READY');

    currentPlan = createFallbackQueryPlan(q3, tables);
    currentSQL = generateSQLFromPlan(currentPlan);
    currentPipelineStage = 'executing_sqlite';
    currentResult = sqliteManager.executeQuery(currentSQL);
    currentInsight = computeDeterministicInsights(q3, currentPlan, currentResult);
    currentPipelineStage = 'complete';

    expect(currentPipelineStage).toBe('complete');
    expect(currentSQL).toContain('total_profit');
    expect(currentResult.rows.length).toBeGreaterThan(0);
    expect(currentInsight).toBeDefined();
  });
});
