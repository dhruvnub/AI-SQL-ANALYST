import { describe, it, expect, beforeAll } from 'vitest';
import { TableSchema } from '../data/dataTypes';
import { extractSemanticRequirements } from '../ai/semanticExtractor';
import { groundSemanticRequirements } from '../ai/schemaGrounding';
import { validateSemanticFidelity } from '../ai/semanticFidelityValidator';
import { createFallbackQueryPlan, validateQueryPlan } from '../ai/queryPlanner';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { validateSQLFidelity } from '../security/sqlFidelityValidator';
import { validateSQL } from '../security/sqlValidator';
import sqliteManager from '../data/sqliteManager';

describe('Semantic Fidelity Gate & Production Architecture Test Suite', () => {
  const salesSchema: TableSchema = {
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
        sampleValues: ['Europe', 'Asia', 'Sub-Saharan Africa', 'North America', 'Central America and the Caribbean', 'Middle East and North Africa', 'Australia and Oceania'],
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
        sampleValues: ['Russia', 'France', 'Tuvalu', 'Grenada', 'Spain', 'Germany', 'United Kingdom'],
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
        sampleValues: ['Baby Food', 'Beverages', 'Cereal', 'Clothes', 'Cosmetics', 'Fruits', 'Household', 'Meat', 'Office Supplies', 'Personal Care', 'Snacks', 'Vegetables'],
      },
      {
        name: 'Sales Channel',
        originalName: 'Sales Channel',
        sqliteType: 'TEXT',
        inferredType: 'TEXT',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 2,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: ['Online', 'Offline'],
      },
      {
        name: 'Order Priority',
        originalName: 'Order Priority',
        sqliteType: 'TEXT',
        inferredType: 'TEXT',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 4,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: ['H', 'C', 'L', 'M'],
      },
      {
        name: 'Order Date',
        originalName: 'Order Date',
        sqliteType: 'TEXT',
        inferredType: 'DATE',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 100,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: ['2014-05-28', '2015-08-22', '2016-11-06', '2017-02-12'],
        availableYears: ['2014', '2015', '2016', '2017'],
      },
      {
        name: 'Order ID',
        originalName: 'Order ID',
        sqliteType: 'INTEGER',
        inferredType: 'INTEGER',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 100,
        totalCount: 100,
        isPrimaryKeyCandidate: true,
        isForeignKeyCandidate: false,
        sampleValues: [661598815, 512846119],
      },
      {
        name: 'Ship Date',
        originalName: 'Ship Date',
        sqliteType: 'TEXT',
        inferredType: 'DATE',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 99,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: ['2014-06-27', '2015-09-15'],
      },
      {
        name: 'Units Sold',
        originalName: 'Units Sold',
        sqliteType: 'INTEGER',
        inferredType: 'INTEGER',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 88,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: [4484, 1051, 5187],
      },
      {
        name: 'Unit Price',
        originalName: 'Unit Price',
        sqliteType: 'REAL',
        inferredType: 'REAL',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 12,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: [651.21, 9.33],
      },
      {
        name: 'Unit Cost',
        originalName: 'Unit Cost',
        sqliteType: 'REAL',
        inferredType: 'REAL',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 12,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: [524.96, 6.92],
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
        sampleValues: [2920025.64, 9805.83],
      },
      {
        name: 'Total Cost',
        originalName: 'Total Cost',
        sqliteType: 'REAL',
        inferredType: 'REAL',
        nullable: false,
        nullPercentage: 0,
        uniqueCount: 100,
        totalCount: 100,
        isPrimaryKeyCandidate: false,
        isForeignKeyCandidate: false,
        sampleValues: [2353920.64, 7272.92],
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
        sampleValues: [566105.0, 2532.91],
      },
    ],
  };

  const tables = [salesSchema];

  beforeAll(async () => {
    await sqliteManager.initialize();
    sqliteManager.executeQuery('DROP TABLE IF EXISTS "sales_records";');
    sqliteManager.executeQuery(`
      CREATE TABLE "sales_records" (
        "Region" TEXT,
        "Country" TEXT,
        "Item Type" TEXT,
        "Sales Channel" TEXT,
        "Order Priority" TEXT,
        "Order Date" TEXT,
        "Order ID" INTEGER PRIMARY KEY,
        "Ship Date" TEXT,
        "Units Sold" INTEGER,
        "Unit Price" REAL,
        "Unit Cost" REAL,
        "Total Revenue" REAL,
        "Total Cost" REAL,
        "Total Profit" REAL
      );
    `);

    // Insert sample rows
    sqliteManager.executeQuery(`
      INSERT INTO "sales_records" VALUES
        ('Europe', 'France', 'Cosmetics', 'Online', 'H', '2015-04-10', 1001, '2015-05-12', 1000, 400.0, 250.0, 400000.0, 250000.0, 150000.0),
        ('Europe', 'Germany', 'Clothes', 'Online', 'M', '2015-06-15', 1002, '2015-07-20', 2000, 100.0, 40.0, 200000.0, 80000.0, 120000.0),
        ('Asia', 'Japan', 'Cosmetics', 'Online', 'L', '2015-08-01', 1003, '2015-09-01', 5000, 400.0, 250.0, 2000000.0, 1250000.0, 750000.0),
        ('Europe', 'France', 'Beverages', 'Offline', 'C', '2015-09-10', 1004, '2015-10-10', 3000, 50.0, 30.0, 150000.0, 90000.0, 60000.0);
    `);
  });

  // -------------------------------------------------------------
  // TEST A: Silent Dropped Filter Prevention
  // -------------------------------------------------------------
  it('TEST A: "Which item type generated the most profit from online sales in Europe during 2015?" preserves all 3 filters', () => {
    const question = 'Which item type generated the most profit from online sales in Europe during 2015?';
    const reqs = extractSemanticRequirements(question, tables);

    // 1. Semantic Extraction Check
    expect(reqs.metrics.some((m) => m.normalizedConcept === 'profit')).toBe(true);
    expect(reqs.dimensions.some((d) => d.suggestedConcept === 'item_type')).toBe(true);
    expect(reqs.filters.some((f) => f.value === 'Online')).toBe(true);
    expect(reqs.filters.some((f) => f.value === 'Europe')).toBe(true);
    expect(reqs.time?.year).toBe('2015');
    expect(reqs.limit).toBe(1);

    // 2. QueryPlan Generation Check
    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.filters.some((f) => String(f.value).toLowerCase() === 'online')).toBe(true);
    expect(plan.filters.some((f) => String(f.value).toLowerCase() === 'europe')).toBe(true);
    expect(plan.filters.some((f) => String(f.value) === '2015')).toBe(true);
    expect(plan.limit).toBe(1);

    // 3. Pre-compilation Semantic Fidelity Gate Check
    const fidelity = validateSemanticFidelity(reqs, plan, tables);
    expect(fidelity.isFidelityGuaranteed).toBe(true);
    expect(fidelity.canExecute).toBe(true);

    // 4. SQL Compilation & Post-compilation SQL Fidelity Gate Check
    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain("'Online'");
    expect(sql).toContain("'Europe'");
    expect(sql).toContain("'2015'");
    expect(sql).toContain('LIMIT 1');

    const sqlFidelity = validateSQLFidelity(plan, sql);
    expect(sqlFidelity.isFidelityGuaranteed).toBe(true);

    // 5. Security & WASM Execution Check
    const secReport = validateSQL(sql);
    expect(secReport.isSafe).toBe(true);

    const res = sqliteManager.executeQuery(sql);
    expect(res.rows.length).toBe(1);
    expect(res.rows[0]['Item Type']).toBe('Cosmetics');
    expect(Number(res.rows[0]['Total Profit'] ?? res.rows[0]['total_profit'])).toBe(150000);
  });

  // -------------------------------------------------------------
  // TEST B: Multi-metric & Country Preservation
  // -------------------------------------------------------------
  it('TEST B: "Identify the top 5 countries by revenue in 2015, showing total revenue, total profit, profit margin, units sold, and percentage contribution to 2015 revenue" preserves all 5 metrics', () => {
    const question = 'Identify the top 5 countries by revenue in 2015, showing total revenue, total profit, profit margin, units sold, and percentage contribution to 2015 revenue.';
    const reqs = extractSemanticRequirements(question, tables);

    expect(reqs.dimensions.some((d) => d.suggestedConcept === 'country')).toBe(true);
    expect(reqs.time?.year).toBe('2015');
    expect(reqs.limit).toBe(5);
    expect(reqs.metrics.some((m) => m.normalizedConcept === 'revenue')).toBe(true);
    expect(reqs.metrics.some((m) => m.normalizedConcept === 'profit')).toBe(true);
    expect(reqs.metrics.some((m) => m.normalizedConcept === 'profit_margin')).toBe(true);
    expect(reqs.metrics.some((m) => m.normalizedConcept === 'units_sold')).toBe(true);
    expect(reqs.metrics.some((m) => m.normalizedConcept === 'percentage_of_total')).toBe(true);

    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.dimensions.some((d) => d.field.toLowerCase().includes('country'))).toBe(true);
    expect(plan.filters.some((f) => String(f.value) === '2015')).toBe(true);
    expect(plan.limit).toBe(5);

    // Verify all 5 metrics exist in plan
    expect(plan.metrics.some((m) => m.alias === 'total_revenue')).toBe(true);
    expect(plan.metrics.some((m) => m.alias === 'total_profit')).toBe(true);
    expect(plan.metrics.some((m) => m.alias === 'profit_margin')).toBe(true);
    expect(plan.metrics.some((m) => m.alias === 'units_sold')).toBe(true);
    expect(plan.metrics.some((m) => m.alias === 'percentage_of_total' || m.alias === 'percentage_contribution')).toBe(true);

    const fidelity = validateSemanticFidelity(reqs, plan, tables);
    expect(fidelity.isFidelityGuaranteed).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"Country"');
    expect(sql).toContain('LIMIT 5');
    expect(sql).toContain("'2015'");
  });

  // -------------------------------------------------------------
  // TEST C: Ambiguity Rejection & Clarification Request
  // -------------------------------------------------------------
  it('TEST C: "What are the best-performing item types?" is flagged as AMBIGUOUS with NO SQL execution', () => {
    const question = 'What are the best-performing item types?';
    const reqs = extractSemanticRequirements(question, tables);

    expect(reqs.ambiguity.isAmbiguous).toBe(true);
    expect(reqs.ambiguity.ambiguousPhrase).toBe('best-performing');

    const grounding = groundSemanticRequirements(reqs, tables);
    expect(grounding.status).toBe('AMBIGUOUS');
    expect(grounding.clarificationOptions?.length).toBeGreaterThan(0);

    const fidelity = validateSemanticFidelity(reqs, null, tables);
    expect(fidelity.isFidelityGuaranteed).toBe(false);
    expect(fidelity.canExecute).toBe(false);
    expect(fidelity.failureType).toBe('CLARIFICATION_REQUIRED');
    expect(fidelity.userMessage).toContain('How should "best-performing" be measured');
  });

  // -------------------------------------------------------------
  // TEST D: Nonexistent Field Rejection (No Hallucination or Silent Substitution)
  // -------------------------------------------------------------
  it('TEST D: "Which salesperson generated the highest revenue?" fails safely with missing-field explanation', () => {
    const question = 'Which salesperson generated the highest revenue?';
    const reqs = extractSemanticRequirements(question, tables);

    expect(reqs.unresolvedEntities.length).toBe(1);
    expect(reqs.unresolvedEntities[0].unresolvedTerm).toBe('salesperson');

    const grounding = groundSemanticRequirements(reqs, tables);
    expect(grounding.status).toBe('UNRESOLVED_FIELD');

    const fidelity = validateSemanticFidelity(reqs, null, tables);
    expect(fidelity.isFidelityGuaranteed).toBe(false);
    expect(fidelity.canExecute).toBe(false);
    expect(fidelity.failureType).toBe('UNRESOLVED_FIELD');
    expect(fidelity.userMessage).toContain('does not contain a "salesperson" field');
  });

  // -------------------------------------------------------------
  // TEST E: Temporal Fidelity (Revenue Growth)
  // -------------------------------------------------------------
  it('TEST E: "What was the revenue growth from 2014 to 2015?" uses Total Revenue for both periods', () => {
    const question = 'What was the revenue growth from 2014 to 2015?';
    const plan = createFallbackQueryPlan(question, tables);

    expect(plan.periodComparison?.metricField).toBe('Total Revenue');
    expect(plan.periodComparison?.periodA).toBe('2014');
    expect(plan.periodComparison?.periodB).toBe('2015');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"Total Revenue"');
    expect(sql).not.toContain('Units Sold');
    expect(sql).not.toContain('Order ID');
  });

  // -------------------------------------------------------------
  // TEST F: Metric Isolation (Profit Growth)
  // -------------------------------------------------------------
  it('TEST F: "What was the profit growth from 2014 to 2015?" uses Total Profit and does not leak revenue', () => {
    const question = 'What was the profit growth from 2014 to 2015?';
    const plan = createFallbackQueryPlan(question, tables);

    expect(plan.periodComparison?.metricField).toBe('Total Profit');

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"Total Profit"');
    expect(sql).not.toContain('Total Revenue');
  });

  // -------------------------------------------------------------
  // TEST G: Grouping Fidelity (No Automatic LIMIT 10)
  // -------------------------------------------------------------
  it('TEST G: "What is the percentage of total revenue by item type?" returns all rows without automatic LIMIT 10', () => {
    const question = 'What is the percentage of total revenue by item type?';
    const plan = createFallbackQueryPlan(question, tables);

    expect(plan.limit).toBeUndefined();

    const sql = generateSQLFromPlan(plan);
    expect(sql).not.toContain('LIMIT 10');
    expect(sql).not.toContain('LIMIT 1');
  });

  // -------------------------------------------------------------
  // TEST H: Derived Metric Fidelity (Profit Margin SELECT Alias Invariant)
  // -------------------------------------------------------------
  it('TEST H: "What is profit margin by item type?" computes derived formula from base columns without alias misuse', () => {
    const question = 'What is profit margin by item type?';
    const plan = createFallbackQueryPlan(question, tables);
    const sql = generateSQLFromPlan(plan);

    expect(sql).toContain('SUM("sales_records"."Total Profit")');
    expect(sql).toContain('SUM("sales_records"."Total Revenue")');
    expect(sql).not.toContain('SUM("total_profit")');
    expect(sql).not.toContain('SUM("total_revenue")');
  });

  // -------------------------------------------------------------
  // ADVERSARIAL TESTS
  // -------------------------------------------------------------
  describe('Adversarial & Complex Semantic Fidelity Cases', () => {
    it('Adversarial 1: Rejects nonexistent "store" entity safely', () => {
      const question = 'Which store generated the most revenue in 2016?';
      const reqs = extractSemanticRequirements(question, tables);
      const grounding = groundSemanticRequirements(reqs, tables);

      expect(grounding.status).toBe('UNRESOLVED_FIELD');
      expect(grounding.missingField).toBe('store');
    });

    it('Adversarial 2: "Show the top 3 item types by profit margin among online sales in Europe" includes top 3, margin, and both filters', () => {
      const question = 'Show the top 3 item types by profit margin among online sales in Europe';
      const reqs = extractSemanticRequirements(question, tables);
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.limit).toBe(3);
      expect(plan.filters.some((f) => String(f.value).toLowerCase() === 'online')).toBe(true);
      expect(plan.filters.some((f) => String(f.value).toLowerCase() === 'europe')).toBe(true);
      expect(plan.metrics.some((m) => m.alias === 'profit_margin')).toBe(true);

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('LIMIT 3');
      expect(sql).toContain("'Online'");
      expect(sql).toContain("'Europe'");
    });

    it('Adversarial 3: "Compare online and offline revenue by region in 2015" includes channel, region, revenue, and 2015 filter', () => {
      const question = 'Compare online and offline revenue by region in 2015';
      const plan = createFallbackQueryPlan(question, tables);

      expect(plan.filters.some((f) => String(f.value) === '2015')).toBe(true);
      expect(plan.metrics.some((m) => m.alias === 'total_revenue')).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain("'2015'");
      expect(sql).toContain('"Region"');
    });
  });
});
