import { describe, it, expect, beforeAll } from 'vitest';
import { sqliteManager } from '../data/sqliteManager';
import { TableSchema } from '../data/dataTypes';
import { createFallbackQueryPlan } from '../ai/queryPlanner';
import { extractSemanticRequirements } from '../ai/semanticExtractor';
import { groundSemanticRequirements } from '../ai/schemaGrounding';
import { validateSemanticFidelity } from '../ai/semanticFidelityValidator';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { validateSQLFidelity } from '../security/sqlFidelityValidator';
import { validateSQL } from '../security/sqlValidator';

describe('Production Master Architectural Test Matrix (Categories A-L & Golden Tests 1-8)', () => {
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

  // -------------------------------------------------------------
  // SECTION A: BASIC ANALYTICAL AGGREGATIONS
  // -------------------------------------------------------------
  describe('A. Basic Aggregations', () => {
    it('A1: Total Revenue', () => {
      const q = 'What is the total revenue?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.metrics[0].field).toBe('total_revenue');
      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"total_revenue"');
      expect(sql).not.toMatch(/\bLIMIT\b/i);
    });

    it('A2: Total Profit', () => {
      const q = 'What is the total profit?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.metrics[0].field).toBe('total_profit');
      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"total_profit"');
    });

    it('A3: Total Units', () => {
      const q = 'What are total units sold?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.metrics[0].field).toBe('units_sold');
    });

    it('A4: Revenue by Country', () => {
      const q = 'Revenue by country';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.dimensions[0].field).toBe('country');
      expect(plan.groupBy).toContain('country');
      expect(plan.limit).toBeUndefined();
    });

    it('A5: Profit by Region', () => {
      const q = 'Profit by region';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.dimensions[0].field).toBe('region');
      expect(plan.metrics[0].field).toBe('total_profit');
    });
  });

  // -------------------------------------------------------------
  // SECTION B: RANKING & SUPERLATIVES
  // -------------------------------------------------------------
  describe('B. Ranking & Superlatives', () => {
    it('B1: Highest Revenue (LIMIT 1)', () => {
      const q = 'Which country has the highest revenue?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.limit).toBe(1);
      expect(plan.sort[0].field).toBe('total_revenue');
      expect(plan.sort[0].direction).toBe('DESC');
    });

    it('B2: Highest Profit (LIMIT 1)', () => {
      const q = 'Which country has the highest profit?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.limit).toBe(1);
      expect(plan.sort[0].field).toBe('total_profit');
    });

    it('B3: Top 5 Countries by Revenue (LIMIT 5)', () => {
      const q = 'Top 5 countries by revenue';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.limit).toBe(5);
      expect(plan.sort[0].field).toBe('total_revenue');
    });

    it('B4: Bottom 5 Countries by Profit (LIMIT 5, ASC)', () => {
      const q = 'Bottom 5 countries by profit';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.limit).toBe(5);
      expect(plan.sort[0].direction).toBe('ASC');
    });
  });

  // -------------------------------------------------------------
  // SECTION C: DERIVED METRICS
  // -------------------------------------------------------------
  describe('C. Derived Metrics', () => {
    it('C1: Profit Margin (AST-based, never alias operand)', () => {
      const q = 'What is the profit margin by item type?';
      const plan = createFallbackQueryPlan(q, tables);
      const sql = generateSQLFromPlan(plan);
      expect(sql).not.toContain('SUM("profit_margin")');
      expect(sql).toContain('NULLIF(SUM("col_100000_sales_records"."total_revenue"), 0)');
    });

    it('C2: Revenue Per Unit', () => {
      const q = 'What is the revenue per unit by item type?';
      const plan = createFallbackQueryPlan(q, tables);
      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('NULLIF(SUM("col_100000_sales_records"."units_sold"), 0)');
    });

    it('C3: Percentage of Total (filtered denominator population)', () => {
      const q = 'What percentage of total revenue comes from each item type in 2015?';
      const plan = createFallbackQueryPlan(q, tables);
      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain("'2015'");
      expect(sql).toContain('NULLIF(SUM("total_revenue"), 0)');
    });
  });

  // -------------------------------------------------------------
  // SECTION D: MULTI-METRIC PRESERVATION (INVARIANT: COUNT(req) = COUNT(out))
  // -------------------------------------------------------------
  describe('D. Multi-Metric Invariant Preservation', () => {
    it('D1: Revenue + Profit', () => {
      const q = 'Compare revenue and profit by region';
      const reqs = extractSemanticRequirements(q, tables);
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.metrics).toHaveLength(2);
      expect(plan.metrics.some((m) => m.alias === 'total_revenue')).toBe(true);
      expect(plan.metrics.some((m) => m.alias === 'total_profit')).toBe(true);
    });

    it('D2: 5-Metric Preservation (Revenue, Profit, Margin, Units, Percentage)', () => {
      const q = 'Identify the top 5 countries by revenue in 2015, showing total revenue, total profit, profit margin, units sold, and percentage contribution to 2015 revenue.';
      const reqs = extractSemanticRequirements(q, tables);
      expect(reqs.metrics).toHaveLength(5);

      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.metrics).toHaveLength(5);
      expect(plan.metrics.some((m) => m.alias === 'total_revenue')).toBe(true);
      expect(plan.metrics.some((m) => m.alias === 'total_profit')).toBe(true);
      expect(plan.metrics.some((m) => m.alias === 'profit_margin')).toBe(true);
      expect(plan.metrics.some((m) => m.alias === 'units_sold')).toBe(true);
      expect(plan.metrics.some((m) => m.alias === 'percentage_of_total')).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"total_revenue"');
      expect(sql).toContain('"total_profit"');
      expect(sql).toContain('"profit_margin"');
      expect(sql).toContain('"units_sold"');
      expect(sql).toContain('"percentage_of_total"');
      expect(sql).toMatch(/\bLIMIT\s+5\b/i);

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);
    });
  });

  // -------------------------------------------------------------
  // SECTION E & F: TEMPORAL COMPARISONS (FLAT & GROUPED)
  // -------------------------------------------------------------
  describe('E & F. Temporal Comparisons', () => {
    it('E1: Revenue Growth 2014 -> 2015 (Scalar, no LIMIT)', () => {
      const q = 'What was the revenue growth from 2014 to 2015?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.periodComparison?.metricField).toBe('total_revenue');
      expect(plan.limit).toBeUndefined();

      const sql = generateSQLFromPlan(plan);
      expect(sql).not.toMatch(/\bLIMIT\b/i);
      expect(sql).toContain('"growth_rate_pct"');
    });

    it('E2: Profit Growth 2014 -> 2015 (Uses Profit, never Revenue)', () => {
      const q = 'What was profit growth from 2014 to 2015?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.periodComparison?.metricField).toBe('total_profit');
      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"total_profit"');
    });

    it('E3: Revenue Difference 2014 -> 2015 (Absolute difference)', () => {
      const q = 'What was the difference in revenue between 2014 and 2015?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.periodComparison?.comparisonFormula).toBe('difference');
      const sql = generateSQLFromPlan(plan);
      expect(sql).not.toContain('* 100.0');
    });

    it('F1: Grouped Revenue Growth by Region', () => {
      const q = 'What was revenue growth by region from 2014 to 2015?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.dimensions.some((d) => d.field === 'region')).toBe(true);
      expect(plan.groupBy).toContain('region');
      expect(plan.limit).toBeUndefined();
    });

    it('F2: Grouped Ranked Growth (Top 5 regions by revenue growth)', () => {
      const q = 'Top 5 regions by revenue growth from 2014 to 2015';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.groupBy).toContain('region');
      expect(plan.limit).toBe(5);
      expect(plan.sort[0].direction).toBe('DESC');
    });
  });

  // -------------------------------------------------------------
  // SECTION G & H: FILTERS & COMPLEX COMPOSITION
  // -------------------------------------------------------------
  describe('G & H. Filters & Complex Queries', () => {
    it('G1: Multi-filter preservation: Online + Europe + 2015', () => {
      const q = 'Which item type generated the most profit from online sales in Europe during 2015?';
      const reqs = extractSemanticRequirements(q, tables);
      const plan = createFallbackQueryPlan(q, tables);

      expect(plan.filters).toHaveLength(3);
      expect(plan.filters.some((f) => f.value === 'Online')).toBe(true);
      expect(plan.filters.some((f) => f.value === 'Europe')).toBe(true);
      expect(plan.filters.some((f) => f.value === '2015')).toBe(true);
      expect(plan.limit).toBe(1);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain("'Online'");
      expect(sql).toContain("'Europe'");
      expect(sql).toContain("'2015'");
      expect(sql).toContain('"total_profit"');
      expect(sql).not.toContain('"total_revenue"');
    });
  });

  // -------------------------------------------------------------
  // SECTION I & J: AMBIGUITY & MISSING-SCHEMA SAFETY
  // -------------------------------------------------------------
  describe('I & J. Ambiguity & Missing Schema Safeguards', () => {
    it('I1: Flag "best-performing" as ambiguous without metric', () => {
      const q = 'What are the best-performing item types?';
      const reqs = extractSemanticRequirements(q, tables);
      expect(reqs.ambiguity.isAmbiguous).toBe(true);
      expect(reqs.ambiguity.clarificationPrompt).toContain('How should "best-performing" be measured');

      const fidelity = validateSemanticFidelity(reqs, null, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(false);
      expect(fidelity.failureType).toBe('CLARIFICATION_REQUIRED');
    });

    it('I2: Flag "what grew the most" as ambiguous without metric', () => {
      const q = 'What grew the most?';
      const reqs = extractSemanticRequirements(q, tables);
      expect(reqs.ambiguity.isAmbiguous).toBe(true);
    });

    it('J1: Reject missing "salesperson" field deterministically', () => {
      const q = 'Which salesperson generated the highest revenue?';
      const reqs = extractSemanticRequirements(q, tables);
      expect(reqs.unresolvedEntities).toHaveLength(1);
      expect(reqs.unresolvedEntities[0].unresolvedTerm).toBe('salesperson');

      const fidelity = validateSemanticFidelity(reqs, null, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(false);
      expect(fidelity.failureType).toBe('UNRESOLVED_FIELD');
    });

    it('J2: Reject out-of-range temporal year 2099', () => {
      const q = 'What was the revenue in 2099?';
      const reqs = extractSemanticRequirements(q, tables);
      const grounding = groundSemanticRequirements(reqs, tables);
      expect(grounding.status).toBe('INVALID_PERIOD');
      expect(grounding.diagnosticMessage).toContain('2099');
    });
  });

  // -------------------------------------------------------------
  // SECTION K & L: SECURITY, DETERMINISM & INVARIANTS
  // -------------------------------------------------------------
  describe('K & L. Security, Determinism & Invariants', () => {
    it('K1: Blocks stacked queries and destructive operations 100/100 times', () => {
      const destructiveSQL = 'SELECT * FROM col_100000_sales_records; DROP TABLE col_100000_sales_records;';
      for (let i = 0; i < 100; i++) {
        const report = validateSQL(destructiveSQL);
        expect(report.isSafe).toBe(false);
        expect(report.blockedReason).toContain('Stacked queries');
      }
    });

    it('L1: Same QueryPlan compiles to identical SQL 100/100 times (Zero Randomness)', () => {
      const q = 'Top 5 countries by revenue in 2015';
      const plan = createFallbackQueryPlan(q, tables);
      const firstSQL = generateSQLFromPlan(plan);

      for (let i = 0; i < 100; i++) {
        const currentSQL = generateSQLFromPlan(plan);
        expect(currentSQL).toBe(firstSQL);
      }
    });

    it('L2: State Isolation: Query A -> Query B -> Query A produces identical output', () => {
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
  });

  // -------------------------------------------------------------
  // 8 GOLDEN PRODUCTION TESTS (VERBATIM ACCEPTANCE)
  // -------------------------------------------------------------
  describe('8 Golden Production Tests', () => {
    it('Golden 1: "What are the top 5 countries by total profit?"', () => {
      const q = 'What are the top 5 countries by total profit?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.dimensions[0].field).toBe('country');
      expect(plan.metrics[0].field).toBe('total_profit');
      expect(plan.sort[0].field).toBe('total_profit');
      expect(plan.sort[0].direction).toBe('DESC');
      expect(plan.limit).toBe(5);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"country"');
      expect(sql).toContain('"total_profit"');
      expect(sql).toMatch(/\bLIMIT\s+5\b/i);
    });

    it('Golden 2: "What is the profit margin by item type, and which item type has the highest profit margin?"', () => {
      const q = 'What is the profit margin by item type, and which item type has the highest profit margin?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.dimensions[0].field).toBe('item_type');
      expect(plan.metrics.some((m) => m.alias === 'profit_margin')).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"item_type"');
      expect(sql).toContain('"profit_margin"');
    });

    it('Golden 3: "What is the revenue per unit by item type?"', () => {
      const q = 'What is the revenue per unit by item type?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.dimensions[0].field).toBe('item_type');
      expect(plan.metrics.some((m) => m.alias === 'revenue_per_unit')).toBe(true);
      expect(plan.limit).toBeUndefined();

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"revenue_per_unit"');
      expect(sql).not.toMatch(/\bLIMIT\b/i);
    });

    it('Golden 4: "What was the revenue growth from 2014 to 2015?"', () => {
      const q = 'What was the revenue growth from 2014 to 2015?';
      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.periodComparison?.metricField).toBe('total_revenue');
      expect(plan.periodComparison?.periodA).toBe('2014');
      expect(plan.periodComparison?.periodB).toBe('2015');

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"growth_rate_pct"');
      expect(sql).toContain('"total_revenue"');
      expect(sql).not.toMatch(/\bLIMIT\b/i);
    });

    it('Golden 5: "Which item type generated the most profit from online sales in Europe during 2015?"', () => {
      const q = 'Which item type generated the most profit from online sales in Europe during 2015?';
      const reqs = extractSemanticRequirements(q, tables);
      const plan = createFallbackQueryPlan(q, tables);

      expect(plan.metrics[0].field).toBe('total_profit');
      expect(plan.filters.some((f) => f.value === 'Online')).toBe(true);
      expect(plan.filters.some((f) => f.value === 'Europe')).toBe(true);
      expect(plan.filters.some((f) => f.value === '2015')).toBe(true);
      expect(plan.limit).toBe(1);

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"total_profit"');
      expect(sql).not.toContain('"total_revenue"');
      expect(sql).toMatch(/\bLIMIT\s+1\b/i);
    });

    it('Golden 6: "Identify the top 5 countries by revenue in 2015, showing total revenue, total profit, profit margin, units sold, and percentage contribution to 2015 revenue."', () => {
      const q = 'Identify the top 5 countries by revenue in 2015, showing total revenue, total profit, profit margin, units sold, and percentage contribution to 2015 revenue.';
      const reqs = extractSemanticRequirements(q, tables);
      expect(reqs.metrics).toHaveLength(5);

      const plan = createFallbackQueryPlan(q, tables);
      expect(plan.metrics).toHaveLength(5);
      expect(plan.limit).toBe(5);

      const fidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(fidelity.isFidelityGuaranteed).toBe(true);

      const sql = generateSQLFromPlan(plan);
      expect(sql).toContain('"total_revenue"');
      expect(sql).toContain('"total_profit"');
      expect(sql).toContain('"profit_margin"');
      expect(sql).toContain('"units_sold"');
      expect(sql).toContain('"percentage_of_total"');
      expect(sql).toMatch(/\bLIMIT\s+5\b/i);
    });

    it('Golden 7: "What are the best-performing item types?"', () => {
      const q = 'What are the best-performing item types?';
      const reqs = extractSemanticRequirements(q, tables);
      expect(reqs.ambiguity.isAmbiguous).toBe(true);
      expect(reqs.ambiguity.clarificationPrompt).toContain('How should "best-performing" be measured');
    });

    it('Golden 8: "Which salesperson generated the highest revenue?"', () => {
      const q = 'Which salesperson generated the highest revenue?';
      const reqs = extractSemanticRequirements(q, tables);
      expect(reqs.unresolvedEntities).toHaveLength(1);
      expect(reqs.unresolvedEntities[0].unresolvedTerm).toBe('salesperson');
    });
  });
});
