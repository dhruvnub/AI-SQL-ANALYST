import { describe, it, expect } from 'vitest';
import { parseCSV, parseJSON, sanitizeIdentifier } from '../data/dataLoader';

describe('DataLoader & Parser', () => {
  it('sanitizes column and table names into valid SQLite identifiers', () => {
    expect(sanitizeIdentifier('Order ID')).toBe('order_id');
    expect(sanitizeIdentifier('Customer Name (Full)')).toBe('customer_name_full');
    expect(sanitizeIdentifier('123_count')).toBe('col_123_count');
    expect(sanitizeIdentifier('')).toBe('unnamed_field');
  });

  it('correctly parses CSV content with headers and rows', () => {
    const csvContent = `id,name,city,revenue\n1,Alpha Corp,Mumbai,50000\n2,Beta LLC,Bangalore,75000\n3,Gamma Inc,Delhi,32000`;
    const result = parseCSV(csvContent, 'companies.csv');

    expect(result.name).toBe('companies');
    expect(result.headers).toEqual(['id', 'name', 'city', 'revenue']);
    expect(result.rows).toHaveLength(3);
    expect(result.rows[0].name).toBe('Alpha Corp');
    expect(result.rows[1].city).toBe('Bangalore');
  });

  it('correctly parses JSON content', () => {
    const jsonContent = JSON.stringify([
      { product_id: 101, title: 'Headphones', price: 2999 },
      { product_id: 102, title: 'Mouse', price: 899 },
    ]);
    const result = parseJSON(jsonContent, 'products.json');

    expect(result.name).toBe('products');
    expect(result.headers).toContain('product_id');
    expect(result.headers).toContain('title');
    expect(result.headers).toContain('price');
    expect(result.rows).toHaveLength(2);
  });
});
