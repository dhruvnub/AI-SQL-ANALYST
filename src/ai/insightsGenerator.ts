import { QueryResult } from '../data/dataTypes';
import { QueryPlan } from './queryPlanner';

export interface BusinessInsight {
  headline: string;
  factualFinding: string; // Directly supported by query results
  keyMetrics: { label: string; value: string; trend?: 'up' | 'down' | 'neutral' }[];
  suggestedAnalysis: string; // Hypothesis or suggested next analytical step
  generatedBy: 'groq' | 'openrouter' | 'computed';
}

/**
 * Formats a numeric or monetary value.
 * Only attaches currency symbols when explicitly configured or detected in the dataset.
 */
export function formatValue(
  val: number,
  currency?: string,
  currencySymbol?: string
): string {
  if (isNaN(val) || val === null || val === undefined) return '0';

  const isINR = currency === 'INR' || currencySymbol === '₹';
  const sym = currencySymbol || (currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : isINR ? '₹' : '');

  // 1. Indian Rupee formatting (Lakhs & Crores)
  if (isINR) {
    if (Math.abs(val) >= 10000000) {
      return `₹${(val / 10000000).toFixed(2)} Cr`;
    }
    if (Math.abs(val) >= 100000) {
      return `₹${(val / 100000).toFixed(2)} L`;
    }
    if (Math.abs(val) >= 1000) {
      return `₹${(val / 1000).toFixed(1)}k`;
    }
    return `₹${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }

  // 2. International currency with symbol ($, €, £, etc.)
  if (sym) {
    if (Math.abs(val) >= 1000000) {
      return `${sym}${(val / 1000000).toFixed(2)}M`;
    }
    if (Math.abs(val) >= 1000) {
      return `${sym}${(val / 1000).toFixed(1)}k`;
    }
    return `${sym}${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }

  // 3. Neutral Numeric formatting (Default for arbitrary datasets without explicit currency)
  if (Math.abs(val) >= 1000000) {
    return `${(val / 1000000).toFixed(2)}M`;
  }
  if (Math.abs(val) >= 1000) {
    return `${(val / 1000).toFixed(1)}k`;
  }
  return val.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function formatCompactNumber(val: number): string {
  return formatValue(val);
}

export function isMonetaryColumn(column: string, plan?: QueryPlan): boolean {
  const metric = plan?.metrics.find(item => item.alias === column);
  if (metric?.unit) return metric.unit === 'currency';
  if (metric?.aggregation === 'COUNT' || metric?.aggregation === 'DISTINCT_COUNT') return false;
  const normalized = column.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  if (isPercentageColumn(column) || /(?:^|_)(?:count|qty|quantity|units)(?:_|$)/.test(normalized)) return false;
  return /(?:^|_)(?:revenue|profit|cost|price|amount|income|usd|eur|inr|gbp|turnover)(?:_|$)/.test(normalized);
}

function isPercentageColumn(column: string): boolean {
  return /(?:margin|percentage|_pct$|growth_rate|conversion_rate|%)/i.test(column) && !/margin_amount/i.test(column);
}

export function formatResultValue(
  value: unknown,
  column: string,
  plan?: QueryPlan,
  currency?: string,
  currencySymbol?: string,
  compact = false,
): string {
  if (value === null || value === undefined) return '-';
  if (typeof value !== 'number') return String(value);
  if (isPercentageColumn(column) || plan?.metrics.some(metric => metric.alias === column && metric.unit === '%')) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 2 }) + '%';
  }
  const monetary = isMonetaryColumn(column, plan);
  if (compact && (!monetary || !currency || currencySymbol)) {
    return formatValue(value, monetary ? currency : undefined, monetary ? currencySymbol : undefined);
  }
  if (monetary && currency && /^[A-Z]{3}$/.test(currency)) {
    return value.toLocaleString(undefined, { style: 'currency', currency, maximumFractionDigits: 12 });
  }
  return value.toLocaleString(undefined, { maximumFractionDigits: 15 });
}

/** Builds findings only from the actual result values. */
export function computeDeterministicInsights(
  _question: string,
  plan: QueryPlan,
  result: QueryResult,
  currency?: string,
  currencySymbol?: string,
): BusinessInsight {
  const { columns, rows } = result;
  const format = (value: unknown, column: string) =>
    formatResultValue(value, column, plan, currency, currencySymbol, true);
  const label = (column: string) => column.replaceAll('_', ' ');
  const summary = (headline: string, factualFinding: string, keyMetrics: BusinessInsight['keyMetrics'], suggestedAnalysis = ''): BusinessInsight =>
    ({ headline, factualFinding, keyMetrics, suggestedAnalysis, generatedBy: 'computed' });

  if (rows.length === 0) {
    return summary('No matching records', 'The query returned no matching rows.', []);
  }

  const metricColumns = plan.metrics.map(metric => metric.alias ?? metric.field)
    .filter((column): column is string => Boolean(column) && columns.includes(column!));
  const dimensionColumns = plan.dimensions.map(dimension => dimension.alias ?? dimension.field)
    .filter(column => columns.includes(column));

  if (rows.length === 1) {
    const metrics = (metricColumns.length ? metricColumns : columns)
      .map(column => ({ label: label(column), value: format(rows[0][column], column) }));
    const group = dimensionColumns.map(column => format(rows[0][column], column)).join(' / ');
    const values = metrics.map(item => item.label + ' is ' + item.value).join(', ');
    return summary(group || 'Calculated result',
      (group ? group + ': ' : '') + values + '.', metrics);
  }

  if (!metricColumns.length || plan.intent === 'detail') {
    return summary('Query results', `The query returned ${rows.length.toLocaleString()} rows.`, []);
  }

  const rankedMetric = plan.sort.find(sort => metricColumns.includes(sort.field));
  const unitColumn = metricColumns[0];
  const valueColumn = rankedMetric?.field ?? unitColumn;
  const points = rows.filter(row => typeof row[valueColumn] === 'number' && Number.isFinite(row[valueColumn]));
  if (!points.length) {
    return summary('No numeric result', `The query returned ${rows.length.toLocaleString()} rows with no values for ${label(valueColumn)}.`, []);
  }

  if (plan.intent === 'trend' || plan.intent === 'time_series') {
    const dateDimension = plan.dimensions.find(dimension => dimension.dateExtraction);
    const dateColumn = dateDimension && (dateDimension.alias ?? dateDimension.field);
    if (dateColumn && dimensionColumns.length === 1 && metricColumns.length === 1) {
      const first = points[0];
      const last = points[points.length - 1];
      const start = format(first[valueColumn], valueColumn);
      const end = format(last[valueColumn], valueColumn);
      return summary('Trend over time',
        `${label(valueColumn)} was ${start} in ${first[dateColumn]} and ${end} in ${last[dateColumn]} across ${points.length} periods.`,
        [{ label: String(first[dateColumn]), value: start }, { label: String(last[dateColumn]), value: end }]);
    }
  }

  const ascending = rankedMetric?.direction === 'ASC';
  const extreme = points.reduce((best, row) =>
    (ascending ? row[valueColumn] < best[valueColumn] : row[valueColumn] > best[valueColumn]) ? row : best);
  const group = dimensionColumns.map(column => format(extreme[column], column)).join(' / ');
  if (!group) {
    return summary('Query results', `The query returned ${rows.length.toLocaleString()} rows.`, []);
  }
  const formatted = format(extreme[valueColumn], valueColumn);
  const qualifier = ascending ? 'lowest' : 'highest';
  return summary(qualifier + ' ' + label(valueColumn),
    `Among the ${rows.length} returned rows, ${group} had the ${qualifier} ${label(valueColumn)} at ${formatted}.`,
    [{ label: group, value: formatted }],
    'Further analysis by another grouping or date range could help compare the results.');
}

export async function generateBusinessInsights(
  question: string,
  plan: QueryPlan,
  result: QueryResult,
  currency?: string,
  currencySymbol?: string,
): Promise<BusinessInsight> {
  return computeDeterministicInsights(question, plan, result, currency, currencySymbol);
}
