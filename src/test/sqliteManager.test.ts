import { describe, it, expect, beforeAll } from 'vitest';
import sqliteManager from '../data/sqliteManager';
import { generateDemoDataset } from '../data/demoDataset';
import { analyzeDataset } from '../data/schemaAnalyzer';

describe('SQLite WASM Database Manager', () => {
  beforeAll(async () => {
    await sqliteManager.init();
  });

  it('initializes the SQLite database instance', () => {
    expect(sqliteManager.isReady()).toBe(true);
  });

  it('loads the 5 demo tables with correct row counts and relations', async () => {
    const demoTables = generateDemoDataset();
    const schemas = analyzeDataset(demoTables);

    sqliteManager.reset();
    await sqliteManager.loadTables(demoTables, schemas);

    const tables = sqliteManager.getTables();
    expect(tables).toContain('customers');
    expect(tables).toContain('products');
    expect(tables).toContain('orders');
    expect(tables).toContain('order_items');
    expect(tables).toContain('payments');

    const customerCount = sqliteManager.getTableRowCount('customers');
    const orderCount = sqliteManager.getTableRowCount('orders');
    const productCount = sqliteManager.getTableRowCount('products');

    expect(customerCount).toBe(100);
    expect(orderCount).toBe(680);
    expect(productCount).toBe(40);
  });

  it('executes analytical aggregation queries accurately', () => {
    const result = sqliteManager.executeQuery(`
      SELECT 
        shipping_city, 
        COUNT(*) AS total_orders, 
        SUM(total_amount) AS total_revenue 
      FROM orders 
      GROUP BY shipping_city 
      ORDER BY total_revenue DESC;
    `);

    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.columns).toContain('shipping_city');
    expect(result.columns).toContain('total_orders');
    expect(result.columns).toContain('total_revenue');
    expect(result.executionTimeMs).toBeGreaterThanOrEqual(0);
    expect(typeof result.rows[0].total_revenue).toBe('number');
  });

  it('executes multi-table joins between orders and order_items and products', () => {
    const result = sqliteManager.executeQuery(`
      SELECT 
        p.product_name,
        p.category,
        SUM(oi.quantity) AS total_units_sold,
        SUM(oi.total_item_price) AS total_revenue
      FROM products p
      INNER JOIN order_items oi ON p.product_id = oi.product_id
      GROUP BY p.product_id, p.product_name, p.category
      ORDER BY total_revenue DESC
      LIMIT 5;
    `);

    expect(result.rows).toHaveLength(5);
    expect(result.columns).toContain('product_name');
    expect(result.columns).toContain('total_units_sold');
  });
});
