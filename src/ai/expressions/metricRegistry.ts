import { TableSchema } from '../../data/dataTypes';
import {
  MetricExpression,
  col,
  sum,
  avg,
  count,
  min,
  max,
  add,
  sub,
  mul,
  div,
  constant,
  round,
  nullIf,
  subquery,
  caseWhen,
  strftimeExpr,
  lag,
  createProfitMarginExpression,
  createRatioExpression,
  createPercentageOfTotalExpression,
  createPeriodGrowthExpression,
  createPeriodDifferenceExpression,
  createPeriodRatioExpression,
  createConditionalSumExpression,
} from './metricExpression';

export type DerivedMetricType =
  | 'profit_margin'
  | 'revenue_per_unit'
  | 'average_selling_price'
  | 'percentage_of_total'
  | 'growth_rate'
  | 'growth_rate_pct'
  | 'period_growth'
  | 'average_order_value'
  | 'difference'
  | 'period_difference'
  | 'ratio'
  | 'period_ratio'
  | 'conditional_sum'
  | 'custom';

export interface SemanticMetricDefinition {
  type: DerivedMetricType;
  alias?: string;
  unit?: '%' | 'currency' | 'number';
  numeratorColumn?: string;
  denominatorColumn?: string;
  leftColumn?: string;
  rightColumn?: string;
  dateColumn?: string;
  currentPeriod?: string;
  previousPeriod?: string;
  periodFormat?: string; // e.g. '%Y' for year, '%Y-%m' for month
  condition?: string;
  table?: string;
  decimals?: number;
  whereClause?: string;
}

/**
 * Checks if a column is an identifier / primary key / foreign key.
 */
export function isIdColumn(c: any): boolean {
  if (!c || !c.name) return false;
  const lower = c.name.toLowerCase();
  return (
    c.isPrimaryKeyCandidate === true ||
    c.isForeignKeyCandidate === true ||
    lower === 'id' ||
    lower.endsWith('_id') ||
    lower.endsWith('id') ||
    lower.endsWith('_key') ||
    lower.endsWith('key')
  );
}

/**
 * Resolves a natural-language metric name or semantic category to the correct schema column.
 * Guarantees that revenue, profit, units sold, cost, discount, transactions, etc. resolve independently and extensibly.
 * Never infers the metric from the output alias.
 */
export function resolveMetricColumn(
  requestedName: string | undefined,
  columns: any[],
  preferredCategory?: string
): string {
  // 1. Strict numeric non-ID columns
  const numericCols = columns.filter(
    (c) =>
      !isIdColumn(c) &&
      (c.sqliteType === 'REAL' ||
       c.sqliteType === 'INTEGER' ||
       c.inferredType === 'REAL' ||
       c.inferredType === 'INTEGER')
  );

  if (numericCols.length === 0) {
    return columns.find((c) => !isIdColumn(c))?.name || columns[0]?.name || 'value';
  }

  const cleanReq = (requestedName || '').toLowerCase().replace(/[_\s]/g, '').trim();

  // 2. Stage 1: Exact Name Match
  if (cleanReq) {
    const exactMatch = numericCols.find(
      (c) =>
        c.name.toLowerCase().replace(/[_\s]/g, '') === cleanReq ||
        c.originalName?.toLowerCase().replace(/[_\s]/g, '') === cleanReq
    );
    if (exactMatch) return exactMatch.name;
  }

  // 3. Stage 2: Substring / Word Match on requested name
  if (cleanReq) {
    const subMatch = numericCols.find(
      (c) =>
        c.name.toLowerCase().replace(/[_\s]/g, '').includes(cleanReq) ||
        cleanReq.includes(c.name.toLowerCase().replace(/[_\s]/g, '')) ||
        c.originalName?.toLowerCase().replace(/[_\s]/g, '').includes(cleanReq) ||
        cleanReq.includes(c.originalName?.toLowerCase().replace(/[_\s]/g, ''))
    );
    if (subMatch) return subMatch.name;
  }

  // 4. Stage 3: Extensible Semantic Category Detection & Synonym Resolution
  let category = preferredCategory?.toLowerCase();
  if (!category && cleanReq) {
    if (cleanReq.includes('profit') || cleanReq.includes('margin') || cleanReq.includes('earning') || cleanReq.includes('net') || cleanReq.includes('income')) {
      category = 'profit';
    } else if (cleanReq.includes('unit') || cleanReq.includes('quantity') || cleanReq.includes('volume') || cleanReq.includes('qty') || cleanReq.includes('sold') || cleanReq.includes('items') || cleanReq.includes('pieces')) {
      category = 'units';
    } else if (cleanReq.includes('cost') || cleanReq.includes('expense') || cleanReq.includes('cogs') || cleanReq.includes('spend')) {
      category = 'cost';
    } else if (cleanReq.includes('price') || cleanReq.includes('rate') || cleanReq.includes('asp') || cleanReq.includes('fee')) {
      category = 'price';
    } else if (cleanReq.includes('discount') || cleanReq.includes('rebate') || cleanReq.includes('coupon') || cleanReq.includes('concession')) {
      category = 'discount';
    } else if (cleanReq.includes('tax') || cleanReq.includes('vat') || cleanReq.includes('gst') || cleanReq.includes('duty')) {
      category = 'tax';
    } else if (cleanReq.includes('transaction') || cleanReq.includes('order') || cleanReq.includes('count') || cleanReq.includes('visit')) {
      category = 'count';
    } else if (cleanReq.includes('revenue') || cleanReq.includes('sales') || cleanReq.includes('amount') || cleanReq.includes('turnover') || cleanReq.includes('gross')) {
      category = 'revenue';
    }
  }

  // Extensible Category Synonym Matrix
  const categoryKeywords: Record<string, string[]> = {
    profit: ['totalprofit', 'grossprofit', 'netprofit', 'profit', 'margin', 'netmargin', 'netincome', 'earnings', 'operatingprofit'],
    units: ['unitssold', 'totalunits', 'quantity', 'qty', 'units', 'volume', 'volumesold', 'count', 'piececount', 'itemcount'],
    revenue: ['totalrevenue', 'grossrevenue', 'revenue', 'totalsales', 'grosssales', 'netsales', 'salesamount', 'totalamount', 'amount', 'sales', 'turnover'],
    cost: ['totalcost', 'unitcost', 'cost', 'cogs', 'expense', 'expenditure', 'spending', 'totalexpense'],
    price: ['unitprice', 'price', 'sellingprice', 'avgprice', 'rate', 'unitrate'],
    discount: ['discountamount', 'discount', 'totaldiscount', 'rebate', 'discountpct'],
    tax: ['taxamount', 'tax', 'totaltax', 'vat', 'gst'],
    count: ['transactioncount', 'ordercount', 'orders', 'transactions', 'count', 'numorders'],
  };

  if (category && categoryKeywords[category]) {
    const keywords = categoryKeywords[category];
    for (const kw of keywords) {
      const found = numericCols.find(
        (c) =>
          c.name.toLowerCase().replace(/[_\s]/g, '') === kw ||
          c.name.toLowerCase().replace(/[_\s]/g, '').includes(kw) ||
          c.originalName?.toLowerCase().replace(/[_\s]/g, '') === kw ||
          c.originalName?.toLowerCase().replace(/[_\s]/g, '').includes(kw)
      );
      if (found) return found.name;
    }
  }

  // 5. Stage 4: Token Overlap / Jaccard-like Scoring for arbitrary domain metrics
  if (cleanReq) {
    let bestCol = numericCols[0];
    let bestScore = -1;

    for (const col of numericCols) {
      const colClean = col.name.toLowerCase().replace(/[_\s]/g, '');
      let score = 0;
      for (let len = 4; len <= cleanReq.length; len++) {
        const sub = cleanReq.substring(0, len);
        if (colClean.includes(sub)) score += len;
      }
      if (score > bestScore) {
        bestScore = score;
        bestCol = col;
      }
    }
    if (bestScore > 0) return bestCol.name;
  }

  // 6. Stage 5: General Financial & Numeric Defaults
  const generalKeywords = ['totalrevenue', 'totalsales', 'totalamount', 'revenue', 'sales', 'amount', 'totalprofit', 'profit', 'unitssold', 'quantity'];
  for (const kw of generalKeywords) {
    const found = numericCols.find(
      (c) =>
        c.name.toLowerCase().replace(/[_\s]/g, '').includes(kw) ||
        c.originalName?.toLowerCase().replace(/[_\s]/g, '').includes(kw)
    );
    if (found) return found.name;
  }

  return numericCols[0].name;
}

/**
 * Resolves the appropriate date column dynamically against the active schema.
 * Never assumes order_date.
 */
export function resolveDateColumn(columns: any[], requestedDateCol?: string): string {
  const isDateType = (c: any) =>
    c.inferredType === 'DATE' ||
    c.inferredType === 'TIMESTAMP' ||
    c.name.toLowerCase().includes('date') ||
    c.name.toLowerCase().includes('time') ||
    c.name.toLowerCase().includes('timestamp') ||
    c.name.toLowerCase().includes('created') ||
    c.name.toLowerCase().includes('period');

  // 1. Explicit requested name
  if (requestedDateCol) {
    const cleanExp = requestedDateCol.toLowerCase().replace(/[_\s]/g, '');
    const found = columns.find(
      (c) =>
        c.name.toLowerCase().replace(/[_\s]/g, '') === cleanExp ||
        c.name.toLowerCase().replace(/[_\s]/g, '').includes(cleanExp) ||
        c.originalName?.toLowerCase().replace(/[_\s]/g, '') === cleanExp
    );
    if (found) return found.name;
  }

  // 2. High priority date keywords: order_date, transaction_date, invoice_date, sale_date, date, timestamp
  const priorityDateKeywords = [
    'orderdate',
    'transactiondate',
    'invoicedate',
    'saledate',
    'salesdate',
    'purchasedate',
    'createdat',
    'eventdate',
    'date',
    'timestamp',
    'shipdate',
  ];

  for (const kw of priorityDateKeywords) {
    const found = columns.find((c) => {
      const cleanName = c.name.toLowerCase().replace(/[_\s]/g, '');
      return cleanName === kw || cleanName.includes(kw);
    });
    if (found) return found.name;
  }

  // 3. Any column inferred as DATE or TIMESTAMP
  const dateCol = columns.find(isDateType);
  if (dateCol) return dateCol.name;

  return columns[0]?.name || 'date';
}

/**
 * Schema-aware Metric Registry:
 * Dynamically resolves and builds strongly-typed MetricExpression ASTs based on metric semantics and schema columns.
 */
export class MetricRegistry {
  /**
   * Resolves appropriate schema columns and builds the correct MetricExpression AST for a derived metric.
   */
  static buildDerivedExpression(
    def: SemanticMetricDefinition,
    tables: TableSchema[],
    targetTable?: string
  ): { expression: MetricExpression; alias: string; unit: '%' | 'currency' | 'number' } {
    const table = targetTable || def.table || tables[0]?.name;
    const decimals = def.decimals ?? 2;
    const tbl = tables.find((t) => t.name === table) || tables[0];
    const columns = tbl?.columns || [];

    const dateCol = resolveDateColumn(columns, def.dateColumn);

    switch (def.type) {
      case 'profit_margin': {
        const profitCol = resolveMetricColumn(def.numeratorColumn || def.leftColumn, columns, 'profit');
        const revCol = resolveMetricColumn(def.denominatorColumn || def.rightColumn, columns, 'revenue');
        return {
          alias: def.alias || 'profit_margin',
          expression: createProfitMarginExpression(profitCol, revCol, table, decimals),
          unit: '%',
        };
      }

      case 'revenue_per_unit':
      case 'average_selling_price': {
        const revCol = resolveMetricColumn(def.numeratorColumn || def.leftColumn, columns, 'revenue');
        const unitCol = resolveMetricColumn(def.denominatorColumn || def.rightColumn, columns, 'units');
        return {
          alias: def.alias || 'revenue_per_unit',
          expression: createRatioExpression(revCol, unitCol, table, decimals),
          unit: 'currency',
        };
      }

      case 'percentage_of_total': {
        const metricCol = resolveMetricColumn(def.numeratorColumn || def.leftColumn, columns, 'revenue');
        return {
          alias: def.alias || 'percentage_of_total',
          expression: createPercentageOfTotalExpression(metricCol, table, decimals, def.whereClause),
          unit: '%',
        };
      }

      case 'growth_rate':
      case 'period_growth': {
        const metricCol = resolveMetricColumn(def.leftColumn || def.numeratorColumn, columns);
        if (def.currentPeriod && def.previousPeriod) {
          const format = def.periodFormat || '%Y';
          return {
            alias: def.alias || 'growth_rate_pct',
            expression: createPeriodGrowthExpression(
              metricCol,
              dateCol,
              def.currentPeriod,
              def.previousPeriod,
              format,
              table,
              decimals
            ),
            unit: '%',
          };
        }

        const currCol = resolveMetricColumn(def.leftColumn || def.numeratorColumn, columns);
        const prevCol = resolveMetricColumn(def.rightColumn || def.denominatorColumn, columns);
        return {
          alias: def.alias || 'growth_rate',
          expression: round(
            div(mul(sub(sum(currCol, table), sum(prevCol, table)), constant(100.0)), nullIf(sum(prevCol, table), 0)),
            decimals
          ),
          unit: '%',
        };
      }

      case 'difference':
      case 'period_difference': {
        const metricCol = resolveMetricColumn(def.leftColumn || def.numeratorColumn, columns);
        if (def.currentPeriod && def.previousPeriod) {
          const format = def.periodFormat || '%Y';
          return {
            alias: def.alias || `${metricCol}_diff`,
            expression: createPeriodDifferenceExpression(
              metricCol,
              dateCol,
              def.currentPeriod,
              def.previousPeriod,
              format,
              table,
              decimals
            ),
            unit: metricCol.includes('unit') || metricCol.includes('qty') ? 'number' : 'currency',
          };
        }

        const currCol = resolveMetricColumn(def.leftColumn || def.numeratorColumn, columns);
        const prevCol = resolveMetricColumn(def.rightColumn || def.denominatorColumn, columns);
        return {
          alias: def.alias || `${currCol}_diff`,
          expression: round(sub(sum(currCol, table), sum(prevCol, table)), decimals),
          unit: currCol.includes('unit') || currCol.includes('qty') ? 'number' : 'currency',
        };
      }

      case 'ratio':
      case 'period_ratio': {
        const metricCol = resolveMetricColumn(def.leftColumn || def.numeratorColumn, columns);
        if (def.currentPeriod && def.previousPeriod) {
          const format = def.periodFormat || '%Y';
          return {
            alias: def.alias || `${metricCol}_ratio`,
            expression: createPeriodRatioExpression(
              metricCol,
              dateCol,
              def.currentPeriod,
              def.previousPeriod,
              format,
              table,
              decimals
            ),
            unit: 'number',
          };
        }

        const currCol = resolveMetricColumn(def.leftColumn || def.numeratorColumn, columns);
        const prevCol = resolveMetricColumn(def.rightColumn || def.denominatorColumn, columns);
        return {
          alias: def.alias || 'ratio',
          expression: round(div(mul(sum(currCol, table), constant(1.0)), nullIf(sum(prevCol, table), 0)), decimals),
          unit: 'number',
        };
      }

      case 'conditional_sum': {
        const metricCol = resolveMetricColumn(def.numeratorColumn || def.leftColumn, columns);
        if (def.currentPeriod) {
          const format = def.periodFormat || '%Y';
          const defaultAlias =
            metricCol.toLowerCase().startsWith('total_') ||
            metricCol.toLowerCase().startsWith('units_') ||
            metricCol.toLowerCase().includes('quantity') ||
            metricCol.toLowerCase().includes('sold')
              ? `${metricCol}_${def.currentPeriod}`
              : `total_${metricCol}_${def.currentPeriod}`;

          return {
            alias: def.alias || defaultAlias,
            expression: createConditionalSumExpression(
              metricCol,
              dateCol,
              def.currentPeriod,
              format,
              table
            ),
            unit: def.unit || (metricCol.includes('unit') || metricCol.includes('qty') ? 'number' : 'currency'),
          };
        }
        return {
          alias: def.alias || 'conditional_sum',
          expression: sum(metricCol, table),
          unit: 'currency',
        };
      }

      case 'average_order_value': {
        const amountCol = resolveMetricColumn(def.numeratorColumn || def.leftColumn, columns, 'revenue');
        const orderIdCol = resolveMetricColumn(def.denominatorColumn || def.rightColumn, columns);
        return {
          alias: def.alias || 'average_order_value',
          expression: round(div(sum(amountCol, table), nullIf(count(orderIdCol, table), 0)), decimals),
          unit: 'currency',
        };
      }

      case 'difference': {
        const leftCol = resolveMetricColumn(def.leftColumn || def.numeratorColumn, columns, 'revenue');
        const rightCol = resolveMetricColumn(def.rightColumn || def.denominatorColumn, columns, 'cost');
        return {
          alias: def.alias || 'metric_difference',
          expression: sub(sum(leftCol, table), sum(rightCol, table)),
          unit: 'currency',
        };
      }

      case 'ratio': {
        const numCol = resolveMetricColumn(def.numeratorColumn || def.leftColumn, columns, 'revenue');
        const denCol = resolveMetricColumn(def.denominatorColumn || def.rightColumn, columns, 'units');
        return {
          alias: def.alias || 'metric_ratio',
          expression: createRatioExpression(numCol, denCol, table, decimals),
          unit: 'number',
        };
      }

      default: {
        const numCol = resolveMetricColumn(def.numeratorColumn || def.leftColumn, columns);
        const denCol = resolveMetricColumn(def.denominatorColumn || def.rightColumn, columns);
        return {
          alias: def.alias || 'custom_metric',
          expression: createRatioExpression(numCol, denCol, table, decimals),
          unit: def.unit || 'number',
        };
      }
    }
  }
}


