import { QueryPlan } from './queryPlanner';

export interface QueryExplanation {
  question: string;
  tablesUsed: string[];
  calculations: string[];
  filtersApplied: string[];
  grouping: string[];
  sorting: string[];
  limitDescription?: string;
  summary: string;
}

/**
 * Produces a clear, non-technical explanation breakdown for a QueryPlan.
 */
export function explainQueryPlan(question: string, plan: QueryPlan): QueryExplanation {
  const tablesUsed = plan.tables || [];
  const dimName = plan.dimensions?.[0]?.field || plan.entity || 'category';

  const calculations: string[] = [];
  if (plan.metrics && plan.metrics.length > 0) {
    plan.metrics.forEach((m) => {
      const alias = m.alias ? ` as "${m.alias}"` : '';
      if (m.derivedType === 'profit_margin' || m.alias === 'profit_margin') {
        calculations.push(`Profit margin is calculated as (profit / revenue) × 100${alias}`);
      } else if (m.aggregation === 'SUM') {
        const fieldName = m.field ? m.field.replace(/_/g, ' ') : 'values';
        calculations.push(`Revenue and profit metrics are summed for each ${dimName}${alias}`);
      } else if (m.aggregation === 'AVG') {
        calculations.push(`Average of ${m.field || 'values'}${alias}`);
      } else if (m.aggregation === 'COUNT') {
        calculations.push(`Total count of records${alias}`);
      } else if (m.aggregation === 'DISTINCT_COUNT') {
        calculations.push(`Unique count of ${m.field}${alias}`);
      } else if (m.aggregation === 'MIN') {
        calculations.push(`Minimum value of ${m.field}${alias}`);
      } else if (m.aggregation === 'MAX') {
        calculations.push(`Maximum value of ${m.field}${alias}`);
      } else if (m.customExpression) {
        calculations.push(`Calculated derived expression: ${m.customExpression}${alias}`);
      }
    });
  } else {
    calculations.push('Direct record retrieval (no aggregation)');
  }

  const filtersApplied: string[] = [];
  if (plan.filters && plan.filters.length > 0) {
    plan.filters.forEach((f) => {
      if (f.operator === 'YEAR') filtersApplied.push(`Filtered for year = ${f.value}`);
      else if (f.operator === 'MONTH') filtersApplied.push(`Filtered for month = ${f.value}`);
      else if (f.operator === 'IN' && Array.isArray(f.value)) filtersApplied.push(`Limited to ${f.field} in [${f.value.join(', ')}]`);
      else filtersApplied.push(`${f.field} ${f.operator} ${f.value}`);
    });
  } else {
    filtersApplied.push('All time / No filter constraints applied');
  }

  const grouping = plan.groupBy && plan.groupBy.length > 0
    ? plan.groupBy.map((g) => `Grouped by ${g}`)
    : ['Ungrouped / Overall summary'];

  const sorting = plan.sort && plan.sort.length > 0
    ? plan.sort.map((s) => `Sorted by ${s.field} (${s.direction === 'DESC' ? 'Highest first' : 'Lowest first'})`)
    : ['Default natural ordering'];

  const limitDescription = plan.limit ? `Top ${plan.limit} result(s)` : 'All matching results';

  return {
    question,
    tablesUsed,
    calculations,
    filtersApplied,
    grouping,
    sorting,
    limitDescription,
    summary: plan.explanation || `Query designed to analyze ${plan.entity} data from ${tablesUsed.join(', ')}.`,
  };
}
