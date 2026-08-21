import { describe, it, expect } from 'vitest';
import { TableSchema } from '../data/dataTypes';
import { createFallbackQueryPlan, validateQueryPlan } from '../ai/queryPlanner';
import { generateSQLFromPlan } from '../ai/sqlGenerator';

describe('Derived Metric Isolation & Contamination Prevention Test Suite', () => {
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

  it('Sequential Test 1: Profit Margin followed by Revenue Per Unit (No Leaks)', () => {
    // Step 1: Query 1 = Profit Margin
    const q1 = 'What is the profit margin by item type?';
    const plan1 = createFallbackQueryPlan(q1, tables);
    const sql1 = generateSQLFromPlan(plan1);

    expect(sql1).toContain('"profit_margin"');
    expect(sql1).toContain('Total Profit');
    expect(sql1).not.toContain('revenue_per_unit');
    expect(sql1).not.toContain('Units Sold');

    // Step 2: Query 2 = Revenue Per Unit
    const q2 = 'What is the revenue per unit by item type?';
    const plan2 = createFallbackQueryPlan(q2, tables);
    const sql2 = generateSQLFromPlan(plan2);

    // Verify Query 2 contains ONLY revenue per unit and units sold
    expect(sql2).toContain('"revenue_per_unit"');
    expect(sql2).toContain('Total Revenue');
    expect(sql2).toContain('Units Sold');

    // Verify Query 2 contains NONE of profit_margin or Total Profit
    expect(sql2).not.toContain('profit_margin');
    expect(sql2).not.toContain('Total Profit');
    expect(sql2).not.toContain('total_profit');
  });

  it('Sequential Test 2: Revenue Per Unit followed by Profit Margin (No Leaks in Reverse)', () => {
    // Step 1: Query 1 = Revenue Per Unit
    const q1 = 'What is the revenue per unit by item type?';
    const plan1 = createFallbackQueryPlan(q1, tables);
    const sql1 = generateSQLFromPlan(plan1);

    expect(sql1).toContain('"revenue_per_unit"');
    expect(sql1).not.toContain('profit_margin');
    expect(sql1).not.toContain('Total Profit');

    // Step 2: Query 2 = Profit Margin
    const q2 = 'What is the profit margin by item type?';
    const plan2 = createFallbackQueryPlan(q2, tables);
    const sql2 = generateSQLFromPlan(plan2);

    expect(sql2).toContain('"profit_margin"');
    expect(sql2).toContain('Total Profit');
    expect(sql2).not.toContain('revenue_per_unit');
    expect(sql2).not.toContain('Units Sold');
  });

  it('Diverse Derived Metrics: Dynamic Dimension and Metric Distinctions', () => {
    // Metric 1: Profit Margin by Country (No explicit limit requested -> no LIMIT clause)
    const planCountryMargin = createFallbackQueryPlan('What is the profit margin by country?', tables);
    const sqlCountryMargin = generateSQLFromPlan(planCountryMargin);
    expect(sqlCountryMargin).toContain('"Country"');
    expect(sqlCountryMargin).toContain('"profit_margin"');
    expect(sqlCountryMargin).not.toContain('"revenue_per_unit"');
    expect(sqlCountryMargin).not.toContain('LIMIT');

    // Metric 2: Percentage of Total Revenue by Item Type (No explicit limit requested -> no LIMIT clause)
    const planPctTotal = createFallbackQueryPlan('What percentage of total revenue comes from each item type?', tables);
    const sqlPctTotal = generateSQLFromPlan(planPctTotal);
    expect(sqlPctTotal).toContain('"Item Type"');
    expect(sqlPctTotal).toContain('"percentage_of_total"');
    expect(sqlPctTotal).not.toContain('"profit_margin"');
    expect(sqlPctTotal).not.toContain('"revenue_per_unit"');
    expect(sqlPctTotal).not.toContain('LIMIT');

    // Metric 3: Highest Profit Margin Country (Explicit "highest" superlative -> LIMIT 1)
    const planHighestMarginCountry = createFallbackQueryPlan('Which country has the highest profit margin?', tables);
    const sqlHighestMarginCountry = generateSQLFromPlan(planHighestMarginCountry);
    expect(sqlHighestMarginCountry).toContain('"Country"');
    expect(sqlHighestMarginCountry).toContain('ORDER BY "profit_margin" DESC');
    expect(sqlHighestMarginCountry).toContain('LIMIT 1');
  });
});
