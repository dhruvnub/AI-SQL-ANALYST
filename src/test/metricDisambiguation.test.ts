import { describe, it, expect } from 'vitest';
import { TableSchema } from '../data/dataTypes';
import { createFallbackQueryPlan } from '../ai/queryPlanner';
import { extractSemanticRequirements } from '../ai/semanticExtractor';
import { groundSemanticRequirements } from '../ai/schemaGrounding';
import { validateSemanticFidelity } from '../ai/semanticFidelityValidator';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { validateSQLFidelity } from '../security/sqlFidelityValidator';
import { validateSQL } from '../security/sqlValidator';
import { resolveMetricColumn } from '../ai/expressions/metricRegistry';

describe('Metric Disambiguation & Canonical Resolution Test Suite', () => {
  const salesSchema: TableSchema = {
    name: 'col_100000_sales_records',
    originalName: '100000_Sales_Records.csv',
    rowCount: 100000,
    columnCount: 14,
    primaryKeys: ['order_id'],
    foreignKeys: [],
    columns: [
      { name: 'region', originalName: 'Region', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 7, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Europe', 'Asia', 'North America', 'Sub-Saharan Africa'] },
      { name: 'country', originalName: 'Country', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 185, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Germany', 'France', 'United Kingdom'] },
      { name: 'item_type', originalName: 'Item Type', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Cosmetics', 'Clothes', 'Office Supplies', 'Beverages'] },
      { name: 'sales_channel', originalName: 'Sales Channel', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 2, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Online', 'Offline'] },
      { name: 'order_priority', originalName: 'Order Priority', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 4, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['H', 'M', 'L', 'C'] },
      { name: 'order_date', originalName: 'Order Date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 2700, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2012-05-18', '2015-02-14'], availableYears: ['2010', '2011', '2012', '2013', '2014', '2015', '2016', '2017'] },
      { name: 'order_id', originalName: 'Order ID', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 100000, totalCount: 100000, isPrimaryKeyCandidate: true, isForeignKeyCandidate: false, sampleValues: [10001] },
      { name: 'ship_date', originalName: 'Ship Date', sqliteType: 'TEXT', inferredType: 'DATE', nullable: false, nullPercentage: 0, uniqueCount: 2700, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['2012-05-25', '2015-02-20'], availableYears: ['2010', '2011', '2012', '2013', '2014', '2015', '2016', '2017'] },
      { name: 'units_sold', originalName: 'Units Sold', sqliteType: 'INTEGER', inferredType: 'INTEGER', nullable: false, nullPercentage: 0, uniqueCount: 9999, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [120, 500, 2400] },
      { name: 'unit_price', originalName: 'Unit Price', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [437.20, 651.21] },
      { name: 'unit_cost', originalName: 'Unit Cost', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [263.33, 524.96] },
      { name: 'total_revenue', originalName: 'Total Revenue', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 85000, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [52464.00, 120500.25] },
      { name: 'total_cost', originalName: 'Total Cost', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 85000, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [31599.60, 85400.10] },
      { name: 'total_profit', originalName: 'Total Profit', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 85000, totalCount: 100000, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [20864.40, 35100.15] },
    ],
  };

  const tables = [salesSchema];

  it('1. "What is the total profit?" -> resolves strictly to total_profit', () => {
    const question = 'What is the total profit?';
    const reqs = extractSemanticRequirements(question, tables);
    expect(reqs.metrics).toHaveLength(1);
    expect(reqs.metrics[0].normalizedConcept).toBe('profit');

    const grounding = groundSemanticRequirements(reqs, tables);
    expect(grounding.groundedMetrics).toHaveLength(1);
    expect(grounding.groundedMetrics[0].sourceColumn).toBe('total_profit');

    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.metrics[0].field).toBe('total_profit');
    expect(plan.metrics[0].alias).toBe('total_profit');

    const semFidelity = validateSemanticFidelity(reqs, plan, tables);
    expect(semFidelity.isFidelityGuaranteed).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"total_profit"');
    expect(sql).not.toContain('"total_revenue"');
  });

  it('2. "What is the total revenue?" -> resolves strictly to total_revenue', () => {
    const question = 'What is the total revenue?';
    const reqs = extractSemanticRequirements(question, tables);
    expect(reqs.metrics).toHaveLength(1);
    expect(reqs.metrics[0].normalizedConcept).toBe('revenue');

    const grounding = groundSemanticRequirements(reqs, tables);
    expect(grounding.groundedMetrics).toHaveLength(1);
    expect(grounding.groundedMetrics[0].sourceColumn).toBe('total_revenue');

    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.metrics[0].field).toBe('total_revenue');

    const semFidelity = validateSemanticFidelity(reqs, plan, tables);
    expect(semFidelity.isFidelityGuaranteed).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"total_revenue"');
    expect(sql).not.toContain('"total_profit"');
  });

  it('3. "Which country has the highest profit?" -> resolves to total_profit, country dimension, limit 1', () => {
    const question = 'Which country has the highest profit?';
    const reqs = extractSemanticRequirements(question, tables);
    expect(reqs.metrics[0].normalizedConcept).toBe('profit');
    expect(reqs.dimensions[0].suggestedConcept).toBe('country');

    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.dimensions[0].field).toBe('country');
    expect(plan.metrics[0].field).toBe('total_profit');
    expect(plan.sort[0].field).toBe('total_profit');
    expect(plan.sort[0].direction).toBe('DESC');
    expect(plan.limit).toBe(1);

    const semFidelity = validateSemanticFidelity(reqs, plan, tables);
    expect(semFidelity.isFidelityGuaranteed).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"country"');
    expect(sql).toContain('"total_profit"');
    expect(sql).not.toContain('"total_revenue"');
    expect(sql).toMatch(/\bLIMIT\s+1\b/i);
  });

  it('4. "Which country has the highest revenue?" -> resolves to total_revenue, country dimension, limit 1', () => {
    const question = 'Which country has the highest revenue?';
    const reqs = extractSemanticRequirements(question, tables);
    expect(reqs.metrics[0].normalizedConcept).toBe('revenue');
    expect(reqs.dimensions[0].suggestedConcept).toBe('country');

    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.dimensions[0].field).toBe('country');
    expect(plan.metrics[0].field).toBe('total_revenue');
    expect(plan.sort[0].field).toBe('total_revenue');
    expect(plan.limit).toBe(1);

    const semFidelity = validateSemanticFidelity(reqs, plan, tables);
    expect(semFidelity.isFidelityGuaranteed).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"country"');
    expect(sql).toContain('"total_revenue"');
    expect(sql).not.toContain('"total_profit"');
  });

  it('5. "What is the profit margin by item type?" -> total_profit / total_revenue', () => {
    const question = 'What is the profit margin by item type?';
    const reqs = extractSemanticRequirements(question, tables);
    expect(reqs.metrics[0].normalizedConcept).toBe('profit_margin');

    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.dimensions[0].field).toBe('item_type');
    const marginMetric = plan.metrics.find((m) => m.alias === 'profit_margin');
    expect(marginMetric).toBeDefined();

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"item_type"');
    expect(sql).toContain('"total_profit"');
    expect(sql).toContain('"total_revenue"');
    expect(sql).toContain('"profit_margin"');
  });

  it('6. "What is the revenue per unit by item type?" -> total_revenue / units_sold', () => {
    const question = 'What is the revenue per unit by item type?';
    const reqs = extractSemanticRequirements(question, tables);
    expect(reqs.metrics[0].normalizedConcept).toBe('revenue_per_unit');

    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.dimensions[0].field).toBe('item_type');
    const rpuMetric = plan.metrics.find((m) => m.alias === 'revenue_per_unit');
    expect(rpuMetric).toBeDefined();

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"item_type"');
    expect(sql).toContain('"total_revenue"');
    expect(sql).toContain('"units_sold"');
    expect(sql).toContain('"revenue_per_unit"');
  });

  it('7. CRITICAL ACCEPTANCE TEST: "Which item type generated the most profit from online sales in Europe during 2015?"', () => {
    const question = 'Which item type generated the most profit from online sales in Europe during 2015?';
    const reqs = extractSemanticRequirements(question, tables);

    // 1. Requirements must contain ONLY profit (NOT revenue from "online sales")
    expect(reqs.metrics).toHaveLength(1);
    expect(reqs.metrics[0].normalizedConcept).toBe('profit');

    // 2. Filters must include all 3 constraints
    expect(reqs.filters.some((f) => f.value === 'Online')).toBe(true);
    expect(reqs.filters.some((f) => f.value === 'Europe')).toBe(true);
    expect(reqs.filters.some((f) => f.value === '2015')).toBe(true);

    // 3. Grounding must ground total_profit, item_type, and all filters
    const grounding = groundSemanticRequirements(reqs, tables);
    expect(grounding.groundedMetrics).toHaveLength(1);
    expect(grounding.groundedMetrics[0].sourceColumn).toBe('total_profit');
    expect(grounding.groundedDimensions[0].sourceColumn).toBe('item_type');
    expect(grounding.groundedFilters).toHaveLength(3);

    // 4. QueryPlan must be 100% faithful
    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.intent).toBe('ranking');
    expect(plan.dimensions[0].field).toBe('item_type');
    expect(plan.metrics).toHaveLength(1);
    expect(plan.metrics[0].field).toBe('total_profit');
    expect(plan.metrics[0].alias).toBe('total_profit');
    expect(plan.filters).toHaveLength(3);
    expect(plan.groupBy).toEqual(['item_type']);
    expect(plan.sort[0].field).toBe('total_profit');
    expect(plan.sort[0].direction).toBe('DESC');
    expect(plan.limit).toBe(1);

    // 5. Semantic Fidelity Gate must PASS
    const semFidelity = validateSemanticFidelity(reqs, plan, tables);
    expect(semFidelity.isFidelityGuaranteed).toBe(true);
    expect(semFidelity.violations).toHaveLength(0);

    // 6. SQL Generation & Fidelity
    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"item_type"');
    expect(sql).toContain('"total_profit"');
    expect(sql).not.toContain('"total_revenue"');
    expect(sql).toContain("'Online'");
    expect(sql).toContain("'Europe'");
    expect(sql).toContain("'2015'");
    expect(sql).toContain('GROUP BY "item_type"');
    expect(sql).toContain('ORDER BY "total_profit" DESC');
    expect(sql).toMatch(/\bLIMIT\s+1\b/i);

    const sqlFidelity = validateSQLFidelity(plan, sql);
    expect(sqlFidelity.isFidelityGuaranteed).toBe(true);

    const secReport = validateSQL(sql);
    expect(secReport.isSafe).toBe(true);
  });

  it('8. "Which item type generated the most revenue from online sales in Europe during 2015?" -> total_revenue', () => {
    const question = 'Which item type generated the most revenue from online sales in Europe during 2015?';
    const reqs = extractSemanticRequirements(question, tables);

    expect(reqs.metrics).toHaveLength(1);
    expect(reqs.metrics[0].normalizedConcept).toBe('revenue');

    const plan = createFallbackQueryPlan(question, tables);
    expect(plan.metrics[0].field).toBe('total_revenue');

    const semFidelity = validateSemanticFidelity(reqs, plan, tables);
    expect(semFidelity.isFidelityGuaranteed).toBe(true);

    const sql = generateSQLFromPlan(plan);
    expect(sql).toContain('"total_revenue"');
    expect(sql).not.toContain('"total_profit"');
  });

  it('9. Revenue vs profit queries executed in reverse order produce identical canonical metric resolution', () => {
    const qRevenue = 'Which item type generated the most revenue from online sales in Europe during 2015?';
    const qProfit = 'Which item type generated the most profit from online sales in Europe during 2015?';

    // Run revenue first, then profit
    const planRev1 = createFallbackQueryPlan(qRevenue, tables);
    const planProf1 = createFallbackQueryPlan(qProfit, tables);
    expect(planRev1.metrics[0].field).toBe('total_revenue');
    expect(planProf1.metrics[0].field).toBe('total_profit');

    // Run profit first, then revenue
    const planProf2 = createFallbackQueryPlan(qProfit, tables);
    const planRev2 = createFallbackQueryPlan(qRevenue, tables);
    expect(planProf2.metrics[0].field).toBe('total_profit');
    expect(planRev2.metrics[0].field).toBe('total_revenue');

    // Canonical identity equality
    expect(planRev1.metrics[0].field).toBe(planRev2.metrics[0].field);
    expect(planProf1.metrics[0].field).toBe(planProf2.metrics[0].field);
  });

  it('10. 100-Iteration Determinism: verify the metric NEVER changes from total_profit', () => {
    const question = 'Which item type generated the most profit from online sales in Europe during 2015?';

    for (let i = 0; i < 100; i++) {
      const reqs = extractSemanticRequirements(question, tables);
      expect(reqs.metrics[0].normalizedConcept).toBe('profit');

      const plan = createFallbackQueryPlan(question, tables);
      expect(plan.metrics[0].field).toBe('total_profit');
      expect(plan.sort[0].field).toBe('total_profit');
      expect(plan.limit).toBe(1);

      const semFidelity = validateSemanticFidelity(reqs, plan, tables);
      expect(semFidelity.isFidelityGuaranteed).toBe(true);
    }
  });
});
