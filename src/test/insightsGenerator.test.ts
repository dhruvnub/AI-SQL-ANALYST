import { describe, it, expect } from 'vitest';
import { formatValue, computeDeterministicInsights } from '../ai/insightsGenerator';
import { detectDatasetCurrency } from '../data/schemaAnalyzer';
import { QueryPlan } from '../ai/queryPlanner';
import { QueryResult, RawParsedTable } from '../data/dataTypes';

describe('Currency and Number Formatter', () => {
  it('formats neutral numbers without currency symbols', () => {
    expect(formatValue(3660000)).toBe('3.66M');
    expect(formatValue(15400)).toBe('15.4k');
    expect(formatValue(450.75)).toBe('450.75');
    // Ensure NO INR symbol
    expect(formatValue(3660000)).not.toContain('₹');
    expect(formatValue(3660000)).not.toContain('Cr');
    expect(formatValue(3660000)).not.toContain('L');
  });

  it('formats INR explicitly when currency is INR', () => {
    expect(formatValue(36600000, 'INR', '₹')).toBe('₹3.66 Cr');
    expect(formatValue(1540000, 'INR', '₹')).toBe('₹15.40 L');
    expect(formatValue(15400, 'INR', '₹')).toBe('₹15.4k');
  });

  it('formats USD when currency is USD', () => {
    expect(formatValue(3660000, 'USD', '$')).toBe('$3.66M');
    expect(formatValue(15400, 'USD', '$')).toBe('$15.4k');
  });
});

describe('Dataset Currency Detection', () => {
  it('returns undefined (neutral) for standard sales dataset without explicit currency column', () => {
    const rawTables: RawParsedTable[] = [
      {
        name: 'sales_records',
        fileName: '100_Sales_Records.csv',
        headers: ['Region', 'Country', 'Item Type', 'Sales Channel', 'Units Sold', 'Unit Price', 'Total Revenue', 'Total Profit'],
        rows: [
          { 'Item Type': 'Cosmetics', 'Total Revenue': 3660000, 'Total Profit': 1200000 },
        ],
      },
    ];

    const detected = detectDatasetCurrency(rawTables);
    expect(detected.currency).toBeUndefined();
    expect(detected.currencySymbol).toBeUndefined();
  });

  it('detects explicit currency when column has currency suffix or currency column', () => {
    const inrTable: RawParsedTable[] = [
      {
        name: 'orders',
        fileName: 'orders.csv',
        headers: ['order_id', 'total_amount_inr'],
        rows: [{ order_id: 1, total_amount_inr: 5000 }],
      },
    ];
    expect(detectDatasetCurrency(inrTable).currency).toBe('INR');

    const usdTable: RawParsedTable[] = [
      {
        name: 'transactions',
        fileName: 'transactions.csv',
        headers: ['tx_id', 'currency', 'amount'],
        rows: [{ tx_id: 1, currency: 'USD', amount: 100 }],
      },
    ];
    expect(detectDatasetCurrency(usdTable).currency).toBe('USD');
  });
});

describe('Insight Engine Separation: Factual Findings vs Suggested Next Analysis', () => {
  it('generates factual findings strictly based on query results without causal assertions', () => {
    const plan: QueryPlan = {
      intent: 'ranking',
      entity: 'Item Type',
      tables: ['sales_records'],
      dimensions: [{ field: 'Item Type', table: 'sales_records' }],
      metrics: [{ field: 'Total Revenue', table: 'sales_records', aggregation: 'SUM', alias: 'total_revenue' }],
      filters: [],
      groupBy: ['Item Type'],
      sort: [{ field: 'total_revenue', direction: 'DESC' }],
      explanation: 'Ranks item types by total revenue descending.',
      generatedBy: 'fallback',
    };

    const result: QueryResult = {
      columns: ['Item Type', 'total_revenue'],
      rows: [
        { 'Item Type': 'Cosmetics', total_revenue: 3660000 },
        { 'Item Type': 'Clothes', total_revenue: 2100000 },
        { 'Item Type': 'Beverages', total_revenue: 1400000 },
      ],
      values: [
        ['Cosmetics', 3660000],
        ['Clothes', 2100000],
        ['Beverages', 1400000],
      ],
      executionTimeMs: 1.5,
      rowCount: 3,
    };

    // Neutral dataset (no currency)
    const insight = computeDeterministicInsights('Which item type generated the highest total revenue?', plan, result);

    // 1. Factual finding must describe exact numbers
    expect(insight.factualFinding).toContain('Cosmetics');
    expect(insight.factualFinding).toContain('3.66M');
    expect(insight.factualFinding).not.toContain('₹');

    // 2. Must not contain unsupported marketing assertions
    expect(insight.factualFinding).not.toContain('Prioritize promotional initiatives');

    // 3. Suggested analysis must be exploratory
    expect(insight.suggestedAnalysis).toContain('Further analysis');
  });
});
