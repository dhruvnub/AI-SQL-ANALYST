import { QueryPlan, QueryPlanDimension, QueryPlanFilter, QueryPlanJoin, QueryPlanMetric } from './queryPlanner';
import { compileMetricExpression } from './expressions/metricExpression';

/**
 * Safely quotes an identifier (table, column, or alias) for SQLite.
 */
export function quoteIdentifier(ident: string): string {
  if (!ident) return '""';
  if (ident === '*') return '*';

  const trimmed = ident.trim();
  // If already has function calls or quotes
  if (trimmed.includes('(') || trimmed.includes("'") || (trimmed.startsWith('"') && trimmed.endsWith('"'))) {
    return trimmed;
  }

  // If identifier includes table prefix like table.column
  if (trimmed.includes('.')) {
    return trimmed
      .split('.')
      .map((part) => `"${part.replace(/"/g, '""').trim()}"`)
      .join('.');
  }

  return `"${trimmed.replace(/"/g, '""')}"`;
}

/**
 * Formats a column with its optional table prefix.
 */
function quoteColumnWithTable(field: string, table?: string): string {
  if (!field || field === '*') return '*';
  const trimmed = field.trim();

  // If already has function calls like strftime
  if (trimmed.includes('(') || trimmed.includes("'")) {
    return trimmed;
  }

  // If field already has a table prefix like "orders.order_date"
  if (trimmed.includes('.')) {
    return quoteIdentifier(trimmed);
  }

  const tablePrefix = table ? `${quoteIdentifier(table)}.` : '';
  return `${tablePrefix}${quoteIdentifier(trimmed)}`;
}

/**
 * Formats a dimension into a SQL SELECT fragment.
 */
function formatDimensionSelect(dim: QueryPlanDimension): string {
  const rawCol = quoteColumnWithTable(dim.field, dim.table);

  let expr = rawCol;
  if (dim.dateExtraction === 'YEAR') {
    expr = `strftime('%Y', ${rawCol})`;
  } else if (dim.dateExtraction === 'MONTH') {
    expr = `strftime('%m', ${rawCol})`;
  } else if (dim.dateExtraction === 'YEAR_MONTH') {
    expr = `strftime('%Y-%m', ${rawCol})`;
  } else if (dim.dateExtraction === 'QUARTER') {
    expr = `strftime('%Y', ${rawCol}) || '-Q' || ((CAST(strftime('%m', ${rawCol}) AS INTEGER) + 2) / 3)`;
  } else if (dim.dateExtraction === 'WEEK') {
    expr = `strftime('%Y-W%W', ${rawCol})`;
  } else if (dim.dateExtraction === 'DAY') {
    expr = `strftime('%Y-%m-%d', ${rawCol})`;
  }

  if (dim.alias && dim.alias !== dim.field) {
    return `${expr} AS ${quoteIdentifier(dim.alias)}`;
  }
  return expr;
}

/**
 * Formats a metric into a SQL SELECT fragment.
 */
function formatMetricSelect(metric: QueryPlanMetric, allMetrics: QueryPlanMetric[], defaultTable?: string): string {
  // 1. If explicit MetricExpression AST is provided
  if (metric.expression) {
    const compiled = compileMetricExpression(metric.expression);
    if (metric.alias) {
      return `${compiled} AS ${quoteIdentifier(metric.alias)}`;
    }
    return compiled;
  }

  // 2. If explicit customExpression is provided
  if (metric.customExpression) {
    let expr = metric.customExpression.trim();
    if (expr.endsWith(';')) expr = expr.slice(0, -1).trim();

    const hasAliasInExpr = /\bAS\b\s+["']?[\w]+["']?\s*$/i.test(expr);
    if (hasAliasInExpr) {
      return expr;
    }
    if (metric.alias) {
      return `${expr} AS ${quoteIdentifier(metric.alias)}`;
    }
    return expr;
  }

  // 3. Fallback standard aggregations
  const rawCol = quoteColumnWithTable(metric.field || '*', metric.table || defaultTable);

  let expr = '';
  switch (metric.aggregation) {
    case 'SUM':
      expr = `SUM(${rawCol})`;
      break;
    case 'AVG':
      expr = `AVG(${rawCol})`;
      break;
    case 'COUNT':
      expr = `COUNT(${rawCol})`;
      break;
    case 'DISTINCT_COUNT':
      expr = `COUNT(DISTINCT ${rawCol})`;
      break;
    case 'MIN':
      expr = `MIN(${rawCol})`;
      break;
    case 'MAX':
      expr = `MAX(${rawCol})`;
      break;
    case 'NONE':
    default:
      expr = rawCol;
      break;
  }

  if (metric.alias) {
    return `${expr} AS ${quoteIdentifier(metric.alias)}`;
  }
  return expr;
}

/**
 * Formats a filter into a SQL WHERE fragment.
 */
function formatFilter(filter: QueryPlanFilter): string {
  const rawColumn = quoteColumnWithTable(filter.field, filter.table);
  const formats = { YEAR: '%Y', MONTH: '%m', YEAR_MONTH: '%Y-%m' };
  const operator = filter.operator;
  const datePart = operator === 'YEAR' || operator === 'MONTH' || operator === 'YEAR_MONTH'
    ? operator : filter.dateExtraction;
  const column = datePart ? 'strftime(' + sqlString(formats[datePart]) + ', ' + rawColumn + ')' : rawColumn;

  if (operator === 'IS NULL' || operator === 'IS NOT NULL') return column + ' ' + operator;

  function literal(value: unknown) {
    if (datePart) return sqlString(datePart === 'MONTH' ? String(value).padStart(2, '0') : String(value));
    if (typeof value === 'number') return String(value);
    if (typeof value === 'boolean') return value ? '1' : '0';
    return sqlString(String(value));
  }

  if (operator === 'BETWEEN') {
    if (!Array.isArray(filter.value) || filter.value.length !== 2) throw new Error('BETWEEN requires two endpoints.');
    return column + ' BETWEEN ' + literal(filter.value[0]) + ' AND ' + literal(filter.value[1]);
  }
  if (operator === 'IN') {
    if (!Array.isArray(filter.value) || !filter.value.length) throw new Error('IN requires at least one value.');
    return column + ' IN (' + filter.value.map(literal).join(', ') + ')';
  }
  if (operator === 'LIKE') return column + ' LIKE ' + sqlString('%' + String(filter.value) + '%');

  const comparison = operator === 'YEAR' || operator === 'MONTH' || operator === 'YEAR_MONTH' ? '=' : operator;
  return column + ' ' + comparison + ' ' + literal(filter.value);
}

function sqlString(value: string): string {
  return "'" + value.replaceAll("'", "''") + "'";
}

/**
 * Formats JOIN clause.
 */
function formatJoin(join: QueryPlanJoin): string {
  const joinType = join.type || 'INNER';
  const toTbl = quoteIdentifier(join.toTable);
  const fromCol = quoteColumnWithTable(join.fromColumn, join.fromTable);
  const toCol = quoteColumnWithTable(join.toColumn, join.toTable);

  return `${joinType} JOIN ${toTbl} ON ${fromCol} = ${toCol}`;
}

/**
 * Converts a validated QueryPlan into standard, formatted SQLite SQL.
 */
export function generateSQLFromPlan(plan: QueryPlan): string {
  // 2. FROM clause
  const primaryTable = plan.tables[0] || 'unknown_table';
  let fromClause = `FROM ${quoteIdentifier(primaryTable)}`;

  // 1. SELECT items
  const selectItems: string[] = [];

  if (plan.dimensions && plan.dimensions.length > 0) {
    plan.dimensions.forEach((dim) => selectItems.push(formatDimensionSelect(dim)));
  }

  if (plan.metrics && plan.metrics.length > 0) {
    plan.metrics.forEach((metric) => selectItems.push(formatMetricSelect(metric, plan.metrics, primaryTable)));
  }

  if (selectItems.length === 0) {
    selectItems.push('*');
  }

  // 3. JOIN clauses
  if (plan.joins && plan.joins.length > 0) {
    const joinClauses = plan.joins.map(formatJoin);
    fromClause += `\n${joinClauses.join('\n')}`;
  }

  // 4. WHERE clause
  let whereClause = '';
  if (plan.filters && plan.filters.length > 0) {
    const filterClauses = plan.filters.map(formatFilter);
    whereClause = `WHERE ${filterClauses.join('\n  AND ')}`;
  }

  // 5. GROUP BY clause
  let groupByClause = '';
  if (plan.groupBy && plan.groupBy.length > 0) {
    const groupItems = plan.groupBy.map((g) => quoteIdentifier(g));
    groupByClause = `GROUP BY ${groupItems.join(', ')}`;
  }

  // 6. HAVING clause
  let havingClause = '';
  if (plan.having && plan.having.length > 0) {
    const havingItems = plan.having.map(
      (h) => `${quoteIdentifier(h.metricAlias)} ${h.operator} ${h.value}`
    );
    havingClause = `HAVING ${havingItems.join(' AND ')}`;
  }

  // 7. ORDER BY clause
  let orderByClause = '';
  if (plan.sort && plan.sort.length > 0) {
    const orderItems = plan.sort.map((s) => {
      const field = quoteIdentifier(s.field);
      return `${field} ${s.direction}`;
    });
    orderByClause = `ORDER BY ${orderItems.join(', ')}`;
  }

  // 8. LIMIT clause
  let limitClause = '';
  if (plan.limit !== undefined && plan.limit !== null && Number.isInteger(plan.limit) && plan.limit > 0) {
    limitClause = `LIMIT ${plan.limit}`;
  }

  // Combine into formatted SQL
  const sections: string[] = [`SELECT\n  ${selectItems.join(',\n  ')}`, fromClause];

  if (whereClause) sections.push(whereClause);
  if (groupByClause) sections.push(groupByClause);
  if (havingClause) sections.push(havingClause);
  if (orderByClause) sections.push(orderByClause);
  if (limitClause) sections.push(limitClause);

  return sections.join('\n') + ';';
}

