import { QueryResult } from '../data/dataTypes';
import { QueryPlan } from '../ai/queryPlanner';

export type ChartType = 'bar' | 'horizontal_bar' | 'line' | 'area' | 'doughnut' | 'pie' | 'scatter' | 'bubble' | 'radar' | 'polar' | 'heatmap' | 'kpi' | 'table';

export interface ChartRecommendation {
  primaryType: ChartType;
  availableTypes: ChartType[];
  labelColumn: string;
  metricColumns: string[];
  reason: string;
}

/**
 * Automatically detects the best visualization for a query result.
 */
export function detectBestChart(
  result: QueryResult,
  plan?: QueryPlan
): ChartRecommendation {
  const { columns, rows } = result;

  if (!rows || rows.length === 0) {
    return {
      primaryType: 'table',
      availableTypes: ['table'],
      labelColumn: '',
      metricColumns: [],
      reason: 'No data returned',
    };
  }

  // Identify numeric vs string/date columns
  const firstRow = rows[0];
  const numericCols: string[] = [];
  const stringCols: string[] = [];
  const dateCols: string[] = [];

  columns.forEach((col) => {
    const val = firstRow[col];
    const colLower = col.toLowerCase();

    if (
      colLower.includes('date') ||
      colLower.includes('month') ||
      colLower.includes('year') ||
      colLower.includes('day') ||
      (typeof val === 'string' && /^\d{4}[-/]\d{2}/.test(val))
    ) {
      dateCols.push(col);
    } else if (typeof val === 'number') {
      numericCols.push(col);
    } else {
      stringCols.push(col);
    }
  });

  const labelCol = dateCols[0] || stringCols[0] || columns[0];
  let metricCols = numericCols.length > 0 ? [...numericCols] : columns.filter((c) => c !== labelCol);

  // If a derived ratio/percentage/unit-rate metric exists (like profit_margin or revenue_per_unit), prioritize it as primary metric
  const marginCol = metricCols.find((m) => {
    const lower = m.toLowerCase();
    return (
      lower.includes('margin') ||
      lower.includes('percentage') ||
      lower.includes('growth_rate') ||
      lower.includes('conversion_rate') ||
      lower.includes('revenue_per_unit') ||
      lower.includes('price_per_unit') ||
      lower.includes('avg_selling_price') ||
      lower.includes('per_unit')
    );
  });

  if (marginCol) {
    // Put primary derived metric first so the chart displays it
    metricCols = [marginCol, ...metricCols.filter((m) => m !== marginCol)];
  }

  // If user/plan has explicit suggestion
  if (plan?.chartTypeSuggestion) {
    const suggestion = plan.chartTypeSuggestion;
    const available: ChartType[] = [suggestion, 'bar', 'horizontal_bar', 'line', 'table'];
    if (rows.length <= 10) available.push('doughnut');
    return {
      primaryType: suggestion,
      availableTypes: Array.from(new Set(available)),
      labelColumn: labelCol,
      metricColumns: metricCols,
      reason: `Suggested by query planner (${plan.intent})`,
    };
  }

  // 1. Single value or 1 row with 1-2 columns -> KPI
  if (rows.length === 1 && columns.length <= 2) {
    return {
      primaryType: 'kpi',
      availableTypes: ['kpi', 'table', 'bar'],
      labelColumn: labelCol,
      metricColumns: metricCols,
      reason: 'Single aggregated value',
    };
  }

  // 2. Time series (has date/month column) -> Line / Area
  if (dateCols.length > 0 && metricCols.length > 0) {
    return {
      primaryType: 'line',
      availableTypes: ['line', 'area', 'bar', 'table'],
      labelColumn: dateCols[0],
      metricColumns: metricCols,
      reason: 'Time-series trend detected',
    };
  }

  // 3. Proportions / small categorical distribution (e.g. status, payment methods, categories, 2-7 rows)
  if (rows.length >= 2 && rows.length <= 7 && metricCols.length === 1 && !marginCol) {
    return {
      primaryType: 'doughnut',
      availableTypes: ['doughnut', 'pie', 'bar', 'horizontal_bar', 'table'],
      labelColumn: labelCol,
      metricColumns: metricCols,
      reason: 'Categorical distribution with few categories',
    };
  }

  // 4. Products / long text entities -> Horizontal Bar
  if (labelCol.toLowerCase().includes('product') || labelCol.toLowerCase().includes('customer') || rows.length > 10) {
    return {
      primaryType: 'horizontal_bar',
      availableTypes: ['horizontal_bar', 'bar', 'table'],
      labelColumn: labelCol,
      metricColumns: metricCols,
      reason: 'Ranking of items with descriptive labels',
    };
  }

  // 5. Categorical ranking (e.g. item types, cities, categories) -> Bar Chart
  if (metricCols.length > 0) {
    return {
      primaryType: 'bar',
      availableTypes: ['bar', 'horizontal_bar', 'line', 'table'],
      labelColumn: labelCol,
      metricColumns: metricCols,
      reason: marginCol ? 'Profit margin ranking by category' : 'Comparative aggregation',
    };
  }

  // 6. Default fallback -> Table
  return {
    primaryType: 'table',
    availableTypes: ['table'],
    labelColumn: labelCol,
    metricColumns: metricCols,
    reason: 'Multi-column tabular dataset',
  };
}
