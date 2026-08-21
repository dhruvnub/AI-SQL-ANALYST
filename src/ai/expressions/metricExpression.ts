import { TableSchema } from '../../data/dataTypes';

/**
 * Expression AST Node Types
 */
export type MetricExpression =
  | ColumnExpression
  | AggregateExpression
  | BinaryExpression
  | ConstantExpression
  | NullIfExpression
  | RoundExpression
  | SubqueryExpression
  | CaseWhenExpression
  | StrftimeExpression
  | WindowLagExpression;

export interface ColumnExpression {
  type: 'column';
  column: string;
  table?: string;
}

export interface AggregateExpression {
  type: 'aggregate';
  function: 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX' | 'DISTINCT_COUNT';
  expression: MetricExpression;
}

export interface BinaryExpression {
  type: 'binary';
  operator: '+' | '-' | '*' | '/';
  left: MetricExpression;
  right: MetricExpression;
}

export interface ConstantExpression {
  type: 'constant';
  value: number;
}

export interface NullIfExpression {
  type: 'nullIf';
  expression: MetricExpression;
  nullValue: number | MetricExpression;
}

export interface RoundExpression {
  type: 'round';
  expression: MetricExpression;
  decimals: number;
}

export interface SubqueryExpression {
  type: 'subquery';
  subquery: string;
}

export interface CaseWhenBranch {
  condition: string; // e.g. "strftime('%Y', \"orders\".\"order_date\") = '2025'"
  then: MetricExpression;
}

export interface CaseWhenExpression {
  type: 'caseWhen';
  branches: CaseWhenBranch[];
  elseValue?: MetricExpression;
}

export interface StrftimeExpression {
  type: 'strftime';
  format: string; // e.g. '%Y-%m', '%Y', '%m', '%Y-W%W', '%Y-%m-%d'
  column: string;
  table?: string;
}

export interface WindowLagExpression {
  type: 'windowLag';
  expression: MetricExpression;
  orderBy: string;
  offset?: number;
}

// -------------------------------------------------------------
// AST Builders
// -------------------------------------------------------------

export function col(column: string, table?: string): ColumnExpression {
  return { type: 'column', column, table };
}

export function agg(
  fn: 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX' | 'DISTINCT_COUNT',
  expression: MetricExpression | string,
  table?: string
): AggregateExpression {
  const exprNode = typeof expression === 'string' ? col(expression, table) : expression;
  return { type: 'aggregate', function: fn, expression: exprNode };
}

export function sum(columnOrExpr: string | MetricExpression, table?: string): AggregateExpression {
  return agg('SUM', columnOrExpr, table);
}

export function avg(columnOrExpr: string | MetricExpression, table?: string): AggregateExpression {
  return agg('AVG', columnOrExpr, table);
}

export function count(columnOrExpr: string | MetricExpression = '*', table?: string): AggregateExpression {
  return agg('COUNT', columnOrExpr, table);
}

export function min(columnOrExpr: string | MetricExpression, table?: string): AggregateExpression {
  return agg('MIN', columnOrExpr, table);
}

export function max(columnOrExpr: string | MetricExpression, table?: string): AggregateExpression {
  return agg('MAX', columnOrExpr, table);
}

export function constant(value: number): ConstantExpression {
  return { type: 'constant', value };
}

export function binary(
  operator: '+' | '-' | '*' | '/',
  left: MetricExpression,
  right: MetricExpression
): BinaryExpression {
  return { type: 'binary', operator, left, right };
}

export function add(left: MetricExpression, right: MetricExpression): BinaryExpression {
  return binary('+', left, right);
}

export function sub(left: MetricExpression, right: MetricExpression): BinaryExpression {
  return binary('-', left, right);
}

export function mul(left: MetricExpression, right: MetricExpression): BinaryExpression {
  return binary('*', left, right);
}

export function div(left: MetricExpression, right: MetricExpression): BinaryExpression {
  return binary('/', left, right);
}

export function nullIf(
  expression: MetricExpression,
  nullValue: number | MetricExpression = 0
): NullIfExpression {
  return { type: 'nullIf', expression, nullValue };
}

export function round(expression: MetricExpression, decimals = 2): RoundExpression {
  return { type: 'round', expression, decimals };
}

export function subquery(query: string): SubqueryExpression {
  return { type: 'subquery', subquery: query };
}

export function caseWhen(
  branches: { condition: string; then: MetricExpression | string | number }[],
  elseValue?: MetricExpression | string | number
): CaseWhenExpression {
  const normBranches: CaseWhenBranch[] = branches.map((b) => ({
    condition: b.condition,
    then: typeof b.then === 'number' ? constant(b.then) : typeof b.then === 'string' ? col(b.then) : b.then,
  }));

  const normElse =
    elseValue !== undefined
      ? typeof elseValue === 'number'
        ? constant(elseValue)
        : typeof elseValue === 'string'
        ? col(elseValue)
        : elseValue
      : constant(0);

  return { type: 'caseWhen', branches: normBranches, elseValue: normElse };
}

export function strftimeExpr(format: string, column: string, table?: string): StrftimeExpression {
  return { type: 'strftime', format, column, table };
}

export function lag(expression: MetricExpression, orderBy: string, offset = 1): WindowLagExpression {
  return { type: 'windowLag', expression, orderBy, offset };
}

// -------------------------------------------------------------
// High-Level Metric Templates (Semantic Definitions)
// -------------------------------------------------------------

/**
 * Margin % = ROUND(SUM(profit) * 100.0 / NULLIF(SUM(revenue), 0), decimals)
 */
export function createProfitMarginExpression(
  profitColumn: string,
  revenueColumn: string,
  table?: string,
  decimals = 2
): RoundExpression {
  return round(
    div(
      mul(sum(profitColumn, table), constant(100.0)),
      nullIf(sum(revenueColumn, table), 0)
    ),
    decimals
  );
}

/**
 * Ratio / Per-Unit = ROUND(SUM(numerator) / NULLIF(SUM(denominator), 0), decimals)
 */
export function createRatioExpression(
  numColumn: string,
  denColumn: string,
  table?: string,
  decimals = 2
): RoundExpression {
  return round(
    div(sum(numColumn, table), nullIf(sum(denColumn, table), 0)),
    decimals
  );
}

/**
 * Percentage of Total = ROUND(SUM(categoryCol) * 100.0 / (SELECT NULLIF(SUM(categoryCol), 0) FROM tableName [WHERE ...]), decimals)
 * Supports explicit filtered denominator population.
 */
export function createPercentageOfTotalExpression(
  metricColumn: string,
  tableName: string,
  decimals = 2,
  whereClause?: string
): RoundExpression {
  const safeTable = tableName.replace(/"/g, '""');
  const safeCol = metricColumn.replace(/"/g, '""');
  const wherePart = whereClause && whereClause.trim() ? ` WHERE ${whereClause.trim()}` : '';
  const totalSubquery = `(SELECT NULLIF(SUM("${safeCol}"), 0) FROM "${safeTable}"${wherePart})`;

  return round(
    div(
      mul(sum(metricColumn, tableName), constant(100.0)),
      subquery(totalSubquery)
    ),
    decimals
  );
}

/**
 * Conditional Metric Sum for a specific period (supporting Year, Month, Quarter, and Date Ranges):
 * SUM(CASE WHEN strftime('%Y', dateCol) = '2025' THEN metricCol ELSE 0 END)
 */
export function createConditionalSumExpression(
  metricColumn: string,
  dateColumn: string,
  periodValue: string,
  periodFormat = '%Y',
  table?: string
): AggregateExpression {
  const tblPrefix = table ? `"${table.replace(/"/g, '""')}".` : '';
  const dateColRef = `${tblPrefix}"${dateColumn.replace(/"/g, '""')}"`;
  const cleanVal = periodValue.replace(/'/g, "''");

  let condition = '';
  if (cleanVal.includes('..') || cleanVal.includes(' TO ') || cleanVal.includes(' to ')) {
    // Range format: "2014-01-01..2014-06-30" or "2014-01-01 to 2014-06-30"
    const parts = cleanVal.split(/\.\.|\s+to\s+|\s+TO\s+/);
    condition = `${dateColRef} BETWEEN '${parts[0].trim()}' AND '${parts[1].trim()}'`;
  } else if (periodFormat.includes('Q') || cleanVal.includes('-Q') || cleanVal.includes('Q')) {
    // Quarter format: e.g. "2014-Q1"
    condition = `strftime('%Y', ${dateColRef}) || '-Q' || ((CAST(strftime('%m', ${dateColRef}) AS INTEGER) + 2) / 3) = '${cleanVal}'`;
  } else if (periodFormat === '%Y-%m' || /^\d{4}-\d{2}$/.test(cleanVal)) {
    // Monthly format: e.g. "2014-03"
    condition = `strftime('%Y-%m', ${dateColRef}) = '${cleanVal}'`;
  } else if (periodFormat === '%m' || /^\d{1,2}$/.test(cleanVal)) {
    // Month number: e.g. "03"
    condition = `strftime('%m', ${dateColRef}) = '${cleanVal.padStart(2, '0')}'`;
  } else {
    // Default yearly: e.g. "2014"
    condition = `strftime('${periodFormat}', ${dateColRef}) = '${cleanVal}'`;
  }

  return sum(
    caseWhen([{ condition, then: col(metricColumn, table) }], 0)
  );
}

/**
 * Direct 2-Period Growth Rate %:
 * ROUND((SUM(CASE WHEN period=curr THEN metric ELSE 0 END) - SUM(CASE WHEN period=prev THEN metric ELSE 0 END)) * 100.0 / NULLIF(SUM(CASE WHEN period=prev THEN metric ELSE 0 END), 0), decimals)
 */
export function createPeriodGrowthExpression(
  metricColumn: string,
  dateColumn: string,
  currentPeriodValue: string,
  previousPeriodValue: string,
  periodFormat = '%Y',
  table?: string,
  decimals = 2
): RoundExpression {
  const currSum = createConditionalSumExpression(metricColumn, dateColumn, currentPeriodValue, periodFormat, table);
  const prevSum = createConditionalSumExpression(metricColumn, dateColumn, previousPeriodValue, periodFormat, table);

  return round(
    div(
      mul(sub(currSum, prevSum), constant(100.0)),
      nullIf(prevSum, 0)
    ),
    decimals
  );
}

/**
 * Direct 2-Period Absolute Difference:
 * ROUND(SUM(CASE WHEN period=curr THEN metric ELSE 0 END) - SUM(CASE WHEN period=prev THEN metric ELSE 0 END), decimals)
 */
export function createPeriodDifferenceExpression(
  metricColumn: string,
  dateColumn: string,
  currentPeriodValue: string,
  previousPeriodValue: string,
  periodFormat = '%Y',
  table?: string,
  decimals = 2
): RoundExpression {
  const currSum = createConditionalSumExpression(metricColumn, dateColumn, currentPeriodValue, periodFormat, table);
  const prevSum = createConditionalSumExpression(metricColumn, dateColumn, previousPeriodValue, periodFormat, table);

  return round(sub(currSum, prevSum), decimals);
}

/**
 * Direct 2-Period Ratio:
 * ROUND(SUM(CASE WHEN period=curr THEN metric ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN period=prev THEN metric ELSE 0 END), 0), decimals)
 */
export function createPeriodRatioExpression(
  metricColumn: string,
  dateColumn: string,
  currentPeriodValue: string,
  previousPeriodValue: string,
  periodFormat = '%Y',
  table?: string,
  decimals = 2
): RoundExpression {
  const currSum = createConditionalSumExpression(metricColumn, dateColumn, currentPeriodValue, periodFormat, table);
  const prevSum = createConditionalSumExpression(metricColumn, dateColumn, previousPeriodValue, periodFormat, table);

  return round(div(mul(currSum, constant(1.0)), nullIf(prevSum, 0)), decimals);
}

// -------------------------------------------------------------
// Schema Validation
// -------------------------------------------------------------

export interface ExpressionValidationResult {
  isValid: boolean;
  errors: string[];
}

/**
 * Recursively validates and normalizes an expression tree against database schemas.
 */
export function validateMetricExpression(
  expr: MetricExpression,
  tables: TableSchema[],
  tableContext: string[] = []
): ExpressionValidationResult {
  const errors: string[] = [];

  const tableMap = new Map<string, TableSchema>();
  tables.forEach((t) => {
    tableMap.set(t.name.toLowerCase(), t);
    if (t.originalName) tableMap.set(t.originalName.toLowerCase(), t);
    tableMap.set(t.name.toLowerCase().replace(/^(tbl_|col_)/, ''), t);
  });

  function resolveColumn(
    colName: string,
    explicitTable?: string
  ): { found: boolean; exactTable?: string; exactColumn?: string } {
    if (colName === '*') return { found: true, exactColumn: '*' };

    let searchCol = colName;
    let searchTable = explicitTable;
    if (colName.includes('.')) {
      const parts = colName.split('.');
      searchTable = parts[0];
      searchCol = parts[1];
    }

    const cleanSearch = searchCol.toLowerCase().replace(/_/g, ' ').trim();
    const cleanSearchUnderscore = searchCol.toLowerCase().replace(/\s+/g, '_').trim();

    const targetTables = searchTable
      ? [searchTable]
      : tableContext.length > 0
      ? tableContext
      : tables.map((t) => t.name);

    for (const tName of targetTables) {
      const tbl =
        tableMap.get(tName.toLowerCase()) ||
        tableMap.get(tName.toLowerCase().replace(/^(tbl_|col_)/, ''));
      if (tbl) {
        const foundCol = tbl.columns.find(
          (c) =>
            c.name.toLowerCase() === searchCol.toLowerCase() ||
            c.name.toLowerCase().replace(/_/g, ' ').trim() === cleanSearch ||
            c.name.toLowerCase().replace(/\s+/g, '_').trim() === cleanSearchUnderscore ||
            c.originalName?.toLowerCase() === searchCol.toLowerCase() ||
            c.originalName?.toLowerCase().replace(/_/g, ' ').trim() === cleanSearch
        );
        if (foundCol) {
          return { found: true, exactTable: tbl.name, exactColumn: foundCol.name };
        }
      }
    }

    return { found: false };
  }

  function walk(node: MetricExpression): void {
    if (!node) return;

    switch (node.type) {
      case 'column': {
        const res = resolveColumn(node.column, node.table);
        if (!res.found) {
          errors.push(`Referenced column "${node.column}" does not exist in the active schema.`);
        } else {
          if (res.exactColumn) node.column = res.exactColumn;
          if (res.exactTable) node.table = res.exactTable;
        }
        break;
      }
      case 'aggregate': {
        walk(node.expression);
        break;
      }
      case 'binary': {
        walk(node.left);
        walk(node.right);
        break;
      }
      case 'nullIf': {
        walk(node.expression);
        if (typeof node.nullValue === 'object') {
          walk(node.nullValue);
        }
        break;
      }
      case 'round': {
        walk(node.expression);
        break;
      }
      case 'caseWhen': {
        node.branches.forEach((b) => walk(b.then));
        if (node.elseValue) walk(node.elseValue);
        break;
      }
      case 'strftime': {
        const res = resolveColumn(node.column, node.table);
        if (res.found) {
          if (res.exactColumn) node.column = res.exactColumn;
          if (res.exactTable) node.table = res.exactTable;
        }
        break;
      }
      case 'windowLag': {
        walk(node.expression);
        break;
      }
      case 'constant':
      case 'subquery':
        break;
      default:
        break;
    }
  }

  walk(expr);

  return {
    isValid: errors.length === 0,
    errors,
  };
}

// -------------------------------------------------------------
// Recursive SQL Expression Compiler
// -------------------------------------------------------------

function quoteIdent(name: string): string {
  if (!name || name === '*') return name;
  const trimmed = name.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) return trimmed;
  return `"${trimmed.replace(/"/g, '""')}"`;
}

function getOperatorPrecedence(op: string): number {
  if (op === '*' || op === '/') return 2;
  if (op === '+' || op === '-') return 1;
  return 0;
}

/**
 * Compiles a MetricExpression AST into a safe, valid SQLite SQL expression.
 */
export function compileMetricExpression(expr: MetricExpression): string {
  if (!expr) return 'NULL';

  switch (expr.type) {
    case 'column': {
      if (expr.column === '*') return '*';
      const tablePrefix = expr.table ? `${quoteIdent(expr.table)}.` : '';
      return `${tablePrefix}${quoteIdent(expr.column)}`;
    }

    case 'aggregate': {
      const inner = compileMetricExpression(expr.expression);
      if (expr.function === 'DISTINCT_COUNT') {
        return `COUNT(DISTINCT ${inner})`;
      }
      return `${expr.function}(${inner})`;
    }

    case 'constant': {
      if (Number.isInteger(expr.value)) {
        return expr.value.toFixed(1);
      }
      return String(expr.value);
    }

    case 'binary': {
      const leftCompiled = compileMetricExpression(expr.left);
      const rightCompiled = compileMetricExpression(expr.right);

      const parentPrec = getOperatorPrecedence(expr.operator);
      const leftPrec = expr.left.type === 'binary' ? getOperatorPrecedence(expr.left.operator) : 99;
      const rightPrec = expr.right.type === 'binary' ? getOperatorPrecedence(expr.right.operator) : 99;

      const leftStr = leftPrec < parentPrec ? `(${leftCompiled})` : leftCompiled;
      const rightStr = rightPrec <= parentPrec && expr.operator === '/' ? `(${rightCompiled})` : rightCompiled;

      return `${leftStr} ${expr.operator} ${rightStr}`;
    }

    case 'nullIf': {
      const inner = compileMetricExpression(expr.expression);
      const nullVal = typeof expr.nullValue === 'object' ? compileMetricExpression(expr.nullValue) : String(expr.nullValue);
      return `NULLIF(${inner}, ${nullVal})`;
    }

    case 'round': {
      const inner = compileMetricExpression(expr.expression);
      return `ROUND(${inner}, ${expr.decimals})`;
    }

    case 'caseWhen': {
      const branchSql = expr.branches
        .map((b) => `WHEN ${b.condition} THEN ${compileMetricExpression(b.then)}`)
        .join(' ');
      const elseSql = expr.elseValue ? ` ELSE ${compileMetricExpression(expr.elseValue)}` : ' ELSE 0';
      return `CASE ${branchSql}${elseSql} END`;
    }

    case 'strftime': {
      const tablePrefix = expr.table ? `${quoteIdent(expr.table)}.` : '';
      return `strftime('${expr.format}', ${tablePrefix}${quoteIdent(expr.column)})`;
    }

    case 'windowLag': {
      const inner = compileMetricExpression(expr.expression);
      const offset = expr.offset || 1;
      return `LAG(${inner}, ${offset}) OVER (ORDER BY ${expr.orderBy})`;
    }

    case 'subquery': {
      return expr.subquery;
    }

    default:
      return 'NULL';
  }
}

