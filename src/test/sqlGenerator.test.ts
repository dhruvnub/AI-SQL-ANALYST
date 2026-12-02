import { describe, it, expect } from 'vitest';
import { generateSQLFromPlan } from '../ai/sqlGenerator';
import { QueryPlan } from '../ai/queryPlanner';

describe('SQLGenerator', () => {
  it('converts a QueryPlan into valid SQLite SQL with aggregations, filters, and group by', () => {
    const plan: QueryPlan = {
      intent: 'ranking',
      entity: 'city',
      tables: ['orders'],
      dimensions: [{ field: 'shipping_city', table: 'orders', alias: 'city' }],
      metrics: [{ field: 'total_amount', table: 'orders', aggregation: 'SUM', alias: 'revenue' }],
      filters: [{ table: 'orders', field: 'order_date', operator: 'YEAR', value: '2025' }],
      groupBy: ['shipping_city'],
      sort: [{ field: 'revenue', direction: 'DESC' }],
      limit: 1,
      explanation: 'Top revenue city in 2025',
      generatedBy: 'openrouter',
    };

    const sql = generateSQLFromPlan(plan);

    expect(sql).toContain('SELECT');
    expect(sql).toContain('"orders"."shipping_city" AS "city"');
    expect(sql).toContain('SUM("orders"."total_amount") AS "revenue"');
    expect(sql).toContain('FROM "orders"');
    expect(sql).toContain("strftime('%Y', \"orders\".\"order_date\") = '2025'");
    expect(sql).toContain('GROUP BY "shipping_city"');
    expect(sql).toContain('ORDER BY "revenue" DESC');
    expect(sql).toContain('LIMIT 1;');
  });

  it('converts a multi-table JOIN QueryPlan into proper SQL', () => {
    const plan: QueryPlan = {
      intent: 'ranking',
      entity: 'product',
      tables: ['products', 'order_items'],
      joins: [
        { fromTable: 'products', fromColumn: 'product_id', toTable: 'order_items', toColumn: 'product_id', type: 'INNER' },
      ],
      dimensions: [{ field: 'product_name', table: 'products', alias: 'product_name' }],
      metrics: [{ field: 'total_item_price', table: 'order_items', aggregation: 'SUM', alias: 'total_sales' }],
      filters: [],
      groupBy: ['products.product_id', 'products.product_name'],
      sort: [{ field: 'total_sales', direction: 'DESC' }],
      limit: 10,
      explanation: 'Top 10 products by sales',
      generatedBy: 'openrouter',
    };

    const sql = generateSQLFromPlan(plan);

    expect(sql).toContain('INNER JOIN "order_items" ON "products"."product_id" = "order_items"."product_id"');
    expect(sql).toContain('GROUP BY "products"."product_id", "products"."product_name"');
  });
});

it('preserves the range when comparing a date component', () => {
  const sql = generateSQLFromPlan({
    intent: 'aggregation',
    tables: ['orders'],
    dimensions: [],
    metrics: [{ field: '*', aggregation: 'COUNT', alias: 'row_count' }],
    filters: [{ field: 'order_date', operator: 'BETWEEN', dateExtraction: 'YEAR', value: [2024, 2025] }],
    groupBy: [],
    sort: [],
  });
  expect(sql).toContain(`strftime('%Y', "order_date") BETWEEN '2024' AND '2025'`);
});
