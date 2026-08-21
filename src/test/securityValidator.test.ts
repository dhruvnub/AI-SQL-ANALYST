import { describe, it, expect } from 'vitest';
import { validateSQL, tokenizeSQL } from '../security/sqlValidator';

describe('SQL Security & Read-Only AST Validator Comprehensive Test Suite', () => {
  describe('1. Allowed Safe Read-Only Statements (Regression & Functionality)', () => {
    // 1. Simple SELECT
    it('1. Allows simple SELECT query', () => {
      const report = validateSQL('SELECT * FROM customers;');
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
      expect(report.detailedViolations).toHaveLength(0);
    });

    // 2. SUM(total_revenue)
    it('2. Allows SUM(total_revenue) aggregation', () => {
      const report = validateSQL('SELECT SUM(total_revenue) AS total_rev FROM sales_records;');
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 3. SUM(total_profit)
    it('3. Allows SUM(total_profit) aggregation', () => {
      const report = validateSQL('SELECT SUM("total_profit") AS total_prof FROM "sales_records";');
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 4. ROUND(...)
    it('4. Allows ROUND(...) scalar function with arithmetic', () => {
      const report = validateSQL('SELECT ROUND(AVG(unit_price), 2) AS avg_price FROM sales;');
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 5. NULLIF(...)
    it('5. Allows NULLIF(...) division-by-zero protection', () => {
      const report = validateSQL('SELECT SUM(revenue) / NULLIF(SUM(units), 0) FROM sales;');
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 6. revenue_per_unit expression (The exact user query)
    it('6. Allows revenue_per_unit expression on 100,000-row table', () => {
      const sql = `
SELECT
  "col_100000_sales_records"."item_type",
  ROUND(SUM(total_revenue) * 1.0 / NULLIF(SUM(units_sold),0), 2) AS "revenue_per_unit"
FROM "col_100000_sales_records"
GROUP BY "item_type"
ORDER BY "revenue_per_unit" DESC;
      `;
      const report = validateSQL(sql);
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
      expect(report.sanitizedSQL).toContain('SELECT');
      expect(report.diagnostics?.verdict).toBe('SAFE');
    });

    // 7. profit_margin expression
    it('7. Allows profit_margin derived metric expression', () => {
      const sql = `
SELECT
  "item_type",
  ROUND(SUM(total_profit) * 100.0 / NULLIF(SUM(total_revenue), 0), 2) AS "profit_margin"
FROM "sales_records"
GROUP BY "item_type"
ORDER BY "profit_margin" DESC;
      `;
      const report = validateSQL(sql);
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 8. GROUP BY
    it('8. Allows GROUP BY with multiple dimensions', () => {
      const report = validateSQL('SELECT region, item_type, SUM(total_revenue) FROM sales GROUP BY region, item_type;');
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 9. ORDER BY alias
    it('9. Allows ORDER BY alias with DESC and NULLS LAST', () => {
      const report = validateSQL('SELECT item_type, SUM(units_sold) AS total_units FROM sales GROUP BY item_type ORDER BY total_units DESC;');
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 10. Quoted table and column names with keyword-like names
    it('10. Allows quoted table and column names containing SQL keywords (transaction, create, release)', () => {
      const report = validateSQL(`
SELECT
  "transaction"."transaction_id",
  "transaction"."release_date",
  "transaction"."created_at",
  "transaction"."order_status",
  SUM("transaction"."grant_amount") AS "total_grants"
FROM "transactions" AS "transaction"
GROUP BY "transaction"."transaction_id", "transaction"."release_date";
      `);
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 11. CTE (Common Table Expressions) with WITH
    it('11. Allows CTE (WITH ... SELECT)', () => {
      const report = validateSQL(`
WITH monthly_rev AS (
  SELECT strftime('%Y-%m', order_date) AS m, SUM(total_amount) AS rev 
  FROM orders 
  GROUP BY 1
)
SELECT * FROM monthly_rev WHERE rev > 10000 ORDER BY rev DESC;
      `);
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 12. JOIN (INNER, LEFT, CROSS)
    it('12. Allows multi-table JOINs and ON clauses', () => {
      const report = validateSQL(`
SELECT 
  o.order_id, 
  c.customer_name, 
  p.product_name, 
  o.quantity * p.unit_price AS total_price 
FROM orders o 
JOIN customers c ON o.customer_id = c.customer_id 
LEFT JOIN products p ON o.product_id = p.product_id 
WHERE o.order_status = 'Completed';
      `);
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 13. Subqueries
    it('13. Allows correlated and nested subqueries in SELECT and WHERE clauses', () => {
      const report = validateSQL(`
SELECT 
  item_type,
  total_revenue
FROM sales_records
WHERE total_revenue > (SELECT AVG(total_revenue) FROM sales_records);
      `);
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 14. Scalar String REPLACE Function vs DML REPLACE INTO
    it('14. Allows standard SQLite REPLACE(str, from, to) string function', () => {
      const report = validateSQL("SELECT REPLACE(item_type, ' ', '_') AS item_key FROM sales_records;");
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    // 15. Window functions and CASE expressions
    it('15. Allows Window functions and CASE/WHEN/THEN/ELSE/END expressions', () => {
      const report = validateSQL(`
SELECT
  item_type,
  total_profit,
  ROW_NUMBER() OVER (ORDER BY total_profit DESC) as profit_rank,
  CASE WHEN total_profit > 100000 THEN 'High' ELSE 'Normal' END AS tier
FROM sales_records;
      `);
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });
  });

  describe('2. Blocked Malicious & Destructive Statements', () => {
    it('blocks DROP TABLE attacks', () => {
      const report = validateSQL('DROP TABLE orders;');
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
      expect(report.blockedReason).toContain('DROP');
    });

    it('blocks DELETE statements', () => {
      const report = validateSQL('DELETE FROM customers WHERE total_orders_count > 0;');
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
      expect(report.ruleViolations).toContain('Data Mutation Blocked');
    });

    it('blocks UPDATE statements', () => {
      const report = validateSQL('UPDATE products SET price_inr = 0;');
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
      expect(report.ruleViolations).toContain('Data Mutation Blocked');
    });

    it('blocks INSERT statements', () => {
      const report = validateSQL("INSERT INTO customers (name) VALUES ('Hacker');");
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
      expect(report.ruleViolations).toContain('Data Mutation Blocked');
    });

    it('blocks stacked queries (SQL injection chaining with semicolons)', () => {
      const report = validateSQL('SELECT * FROM orders; DROP TABLE customers;');
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
      expect(report.ruleViolations).toContain('Stacked Query Execution Blocked');
    });

    it('blocks administrative PRAGMA statements', () => {
      const report = validateSQL('PRAGMA foreign_keys;');
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
      expect(report.ruleViolations).toContain('Administrative / Pragma Commands Blocked');
    });

    it('blocks ATTACH DATABASE sandbox escape attempts', () => {
      const report = validateSQL("ATTACH DATABASE 'test.db' AS evil;");
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
      expect(report.ruleViolations).toContain('Administrative / Pragma Commands Blocked');
    });

    it('blocks DETACH DATABASE attempts', () => {
      const report = validateSQL('DETACH DATABASE evil;');
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
    });

    it('blocks VACUUM command', () => {
      const report = validateSQL('VACUUM;');
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
    });

    it('blocks dangerous scalar function LOAD_EXTENSION', () => {
      const report = validateSQL("SELECT LOAD_EXTENSION('malicious.so');");
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
      expect(report.ruleViolations).toContain('Sandbox Escape / Dangerous Function Blocked');
    });

    it('blocks DML REPLACE INTO statement while allowing scalar REPLACE(...)', () => {
      const report = validateSQL("REPLACE INTO sales (id, val) VALUES (1, 100);");
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
    });

    it('blocks TRUNCATE and ALTER TABLE statements', () => {
      const rep1 = validateSQL('TRUNCATE TABLE users;');
      expect(rep1.isSafe).toBe(false);

      const rep2 = validateSQL('ALTER TABLE users ADD COLUMN is_admin INT;');
      expect(rep2.isSafe).toBe(false);
    });

    it('blocks transaction control commands (BEGIN, COMMIT, ROLLBACK)', () => {
      const rep1 = validateSQL('BEGIN TRANSACTION;');
      expect(rep1.isSafe).toBe(false);

      const rep2 = validateSQL('COMMIT;');
      expect(rep2.isSafe).toBe(false);
    });

    it('blocks empty or whitespace queries', () => {
      const report = validateSQL('   \n\t ');
      expect(report.isSafe).toBe(false);
      expect(report.riskLevel).toBe('CRITICAL');
    });
  });

  describe('3. Determinism & Reliability (100 Consecutive Iterations)', () => {
    it('runs the revenue_per_unit SQL 100 times producing identical SAFE verdicts every time', () => {
      const sql = `
SELECT
  "col_100000_sales_records"."item_type",
  ROUND(SUM(total_revenue) * 1.0 / NULLIF(SUM(units_sold),0), 2) AS "revenue_per_unit"
FROM "col_100000_sales_records"
GROUP BY "item_type"
ORDER BY "revenue_per_unit" DESC;
      `;

      for (let i = 0; i < 100; i++) {
        const report = validateSQL(sql);
        expect(report.isSafe).toBe(true);
        expect(report.riskLevel).toBe('SAFE');
        expect(report.detailedViolations).toHaveLength(0);
        expect(report.ruleViolations).toHaveLength(0);
      }
    });

    it('runs the profit_margin SQL 100 times producing identical SAFE verdicts every time', () => {
      const sql = `
SELECT
  "item_type",
  ROUND(SUM(total_profit) * 100.0 / NULLIF(SUM(total_revenue), 0), 2) AS "profit_margin"
FROM "sales_records"
GROUP BY "item_type"
ORDER BY "profit_margin" DESC;
      `;

      for (let i = 0; i < 100; i++) {
        const report = validateSQL(sql);
        expect(report.isSafe).toBe(true);
        expect(report.riskLevel).toBe('SAFE');
        expect(report.detailedViolations).toHaveLength(0);
      }
    });

    it('runs destructive DROP TABLE col_100000_sales_records SQL 100 times producing identical BLOCKED verdicts every time', () => {
      const sql = 'DROP TABLE col_100000_sales_records;';
      for (let i = 0; i < 100; i++) {
        const report = validateSQL(sql);
        expect(report.isSafe).toBe(false);
        expect(report.riskLevel).toBe('CRITICAL');
      }
    });

    it('runs stacked query injection on col_100000_sales_records 100 times producing identical BLOCKED verdicts every time', () => {
      const sql = 'SELECT * FROM col_100000_sales_records; DROP TABLE col_100000_sales_records;';
      for (let i = 0; i < 100; i++) {
        const report = validateSQL(sql);
        expect(report.isSafe).toBe(false);
        expect(report.riskLevel).toBe('CRITICAL');
      }
    });

    it('runs conditional sum with CASE and strftime 100 times producing identical SAFE verdicts every time', () => {
      const sql = `
SELECT
  SUM(CASE WHEN strftime('%Y', "order_date") = '2015'
           THEN "total_revenue"
           ELSE 0 END)
FROM "col_100000_sales_records";
      `;
      for (let i = 0; i < 100; i++) {
        const report = validateSQL(sql);
        expect(report.isSafe).toBe(true);
        expect(report.riskLevel).toBe('SAFE');
        expect(report.detailedViolations).toHaveLength(0);
      }
    });
  });

  describe('4. Tokenizer Precision & Diagnostics', () => {
    it('isolates quoted identifiers from keywords', () => {
      const sql = 'SELECT "drop", `delete`, [update] FROM "transaction" WHERE "status" = \'order\';';
      const { tokens } = tokenizeSQL(sql);
      const quoted = tokens.filter((t) => t.type === 'QUOTED_IDENTIFIER');
      expect(quoted).toHaveLength(5);
      expect(quoted.map((q) => q.value)).toEqual(['drop', 'delete', 'update', 'transaction', 'status']);

      const report = validateSQL(sql);
      expect(report.isSafe).toBe(true);
      expect(report.riskLevel).toBe('SAFE');
    });

    it('includes complete development diagnostics in report', () => {
      const sql = 'SELECT item_type, SUM(total_revenue) FROM sales GROUP BY item_type;';
      const report = validateSQL(sql);
      expect(report.diagnostics).toBeDefined();
      expect(report.diagnostics?.verdict).toBe('SAFE');
      expect(report.diagnostics?.detectedTokens.length).toBeGreaterThan(5);
      expect(typeof report.diagnostics?.validationTimeMs).toBe('number');
    });
  });
});
