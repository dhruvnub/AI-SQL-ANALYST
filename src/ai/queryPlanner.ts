import { TableSchema, ColumnSchema, RelationshipCandidate } from '../data/dataTypes';

export type TableInfo = TableSchema;
export type ColumnInfo = ColumnSchema;
import {
  MetricExpression,
  sum,
} from './expressions/metricExpression';
import {
  MetricRegistry,
  resolveMetricColumn,
  resolveDateColumn,
  isIdColumn,
} from './expressions/metricRegistry';
import { extractSemanticRequirements } from './semanticExtractor';
import { groundSemanticRequirements } from './schemaGrounding';

export type QueryIntent =
  | 'ranking'
  | 'trend'
  | 'time_series'
  | 'comparison'
  | 'distribution'
  | 'matrix'
  | 'aggregation'
  | 'detail';

export type ChartType =
  | 'bar'
  | 'horizontal_bar'
  | 'line'
  | 'area'
  | 'pie'
  | 'doughnut'
  | 'scatter'
  | 'bubble'
  | 'radar'
  | 'polar'
  | 'heatmap'
  | 'kpi'
  | 'table';

export interface QueryPlanDimension {
  field: string;
  table?: string;
  alias?: string;
  dateExtraction?: 'YEAR' | 'MONTH' | 'YEAR_MONTH' | 'QUARTER' | 'WEEK' | 'DAY';
}

export interface QueryPlanMetric {
  field?: string;
  table?: string;
  aggregation?: 'SUM' | 'AVG' | 'COUNT' | 'DISTINCT_COUNT' | 'MIN' | 'MAX' | 'NONE';
  alias?: string;
  customExpression?: string;
  expression?: MetricExpression;
  derivedType?: string;
  unit?: '%' | 'currency' | 'number';
  baseMetric?: string;
}

export interface QueryPlanFilter {
  field: string;
  table?: string;
  operator: '=' | '!=' | '<>' | '>' | '>=' | '<' | '<=' | 'LIKE' | 'IN' | 'BETWEEN' | 'IS NULL' | 'IS NOT NULL' | 'YEAR' | 'MONTH' | 'YEAR_MONTH';
  value: any;
  dateExtraction?: 'YEAR' | 'MONTH' | 'YEAR_MONTH';
}

export interface QueryPlanJoin {
  type?: 'INNER' | 'LEFT' | 'RIGHT' | 'CROSS';
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
}

export interface QueryPlanSort {
  field: string;
  direction: 'ASC' | 'DESC';
}

export interface QueryPlanHaving {
  metricAlias: string;
  operator: '>' | '>=' | '<' | '<=' | '=' | '!=';
  value: number;
}

export interface PeriodComparisonSpec {
  type?: 'YoY' | 'MoM' | 'QoQ' | 'custom';
  dateField?: string;
  periodGranularity?: 'year' | 'month' | 'quarter';
  periodA?: string;
  periodB?: string;
  comparisonFormula?: 'growth_rate' | 'difference' | 'ratio';
  currentPeriod?: string;
  previousPeriod?: string;
  metricField?: string;
}

export interface QueryPlan {
  intent: QueryIntent;
  entity?: string;
  tables: string[];
  dimensions: QueryPlanDimension[];
  metrics: QueryPlanMetric[];
  filters: QueryPlanFilter[];
  joins?: QueryPlanJoin[];
  groupBy: string[];
  having?: QueryPlanHaving[];
  sort: QueryPlanSort[];
  limit?: number;
  periodComparison?: PeriodComparisonSpec;
  timeDimension?: {
    field: string;
    dateExtraction?: string;
    alias?: string;
    granularity?: string;
  };
  explanation?: string;
  chartTypeSuggestion?: ChartType;
  generatedBy?: 'groq' | 'openrouter' | 'fallback' | 'llm';
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Extracts explicit limit from question text only when user asks for top/bottom N, highest/lowest, or specific count.
 * Returns undefined for general grouped analytical queries (e.g. "by item type", "by country", "monthly sales", "for each item type").
 */
export function extractExplicitLimit(question: string): number | undefined {
  const q = question.toLowerCase().trim();

  // If query specifically asks for breakdown or "for each", do NOT limit!
  if (
    q.includes('for each') ||
    q.includes('for every') ||
    q.includes('breakdown by') ||
    q.includes('across each') ||
    q.includes('across all') ||
    q.includes('all categories') ||
    q.includes('all products')
  ) {
    return undefined;
  }

  // Explicit top N / bottom N / first N / limit N
  const topMatch = q.match(/\b(?:top|first|highest|best|bottom|lowest|worst|limit)\s+(\d+)\b/i);
  if (topMatch && topMatch[1]) {
    const num = parseInt(topMatch[1], 10);
    if (!isNaN(num) && num > 0) return num;
  }

  // "10 highest", "5 worst", etc.
  const numFirstMatch = q.match(/\b(\d+)\s+(?:highest|top|best|lowest|worst|bottom)\b/i);
  if (numFirstMatch && numFirstMatch[1]) {
    const num = parseInt(numFirstMatch[1], 10);
    if (!isNaN(num) && num > 0) return num;
  }

  // Single extreme ("which item type has highest...", "what is the best country...", "highest margin product")
  // Must be a superlative query asking for the single extreme record
  if (
    (q.startsWith('which ') || q.startsWith('what is the highest') || q.startsWith('what is the lowest') || q.startsWith('find the highest') || q.startsWith('find the lowest') || q.includes('the highest ') || q.includes('the lowest ')) &&
    (q.includes('highest') || q.includes('lowest') || q.includes('best') || q.includes('worst') || q.includes('top ') || q.includes('bottom ')) &&
    !q.includes('by ') &&
    !q.includes('per ') &&
    !q.includes('monthly') &&
    !q.includes('yearly')
  ) {
    return 1;
  }

  return undefined;
}

/**
 * Intelligently extracts generic filters (numeric thresholds, text values, years) from natural language for any table schema.
 */
export function extractGenericFilters(question: string, tables: (TableInfo | TableSchema)[]): QueryPlanFilter[] {
  const filters: QueryPlanFilter[] = [];

  for (const tbl of tables) {
    for (const col of tbl.columns) {
      const colNameLower = col.name.toLowerCase();
      const colClean = colNameLower.replace(/_/g, ' ');

      // 1. Numeric comparisons: e.g. price > 100, units >= 50, amount < 500
      const compRegexes = [
        new RegExp(`(?:${colNameLower}|${colClean})\\s*(>=|<=|>|<|=|!=|==)\\s*\\$?([0-9]+(?:\\.[0-9]+)?)`, 'i'),
        new RegExp(`(?:${colNameLower}|${colClean})\\s+(?:greater than|more than|over|above|exceeding)\\s+\\$?([0-9]+(?:\\.[0-9]+)?)`, 'i'),
        new RegExp(`(?:${colNameLower}|${colClean})\\s+(?:less than|under|below)\\s+\\$?([0-9]+(?:\\.[0-9]+)?)`, 'i'),
        new RegExp(`(?:${colNameLower}|${colClean})\\s+(?:equal to|equals|is)\\s+\\$?([0-9]+(?:\\.[0-9]+)?)`, 'i'),
      ];

      const m1 = compRegexes[0].exec(question);
      if (m1) {
        const op = m1[1] === '==' ? '=' : m1[1];
        const val = parseFloat(m1[2]);
        if (!isNaN(val)) {
          filters.push({ field: col.name, table: tbl.name, operator: op as any, value: val });
          continue;
        }
      }

      const m2 = compRegexes[1].exec(question);
      if (m2) {
        const val = parseFloat(m2[1]);
        if (!isNaN(val)) {
          filters.push({ field: col.name, table: tbl.name, operator: '>', value: val });
          continue;
        }
      }

      const m3 = compRegexes[2].exec(question);
      if (m3) {
        const val = parseFloat(m3[1]);
        if (!isNaN(val)) {
          filters.push({ field: col.name, table: tbl.name, operator: '<', value: val });
          continue;
        }
      }

      // 2. String equality / matching: e.g. status is 'shipped' or status = 'completed'
      const strRegex = new RegExp(`(?:${colNameLower}|${colClean})\\s+(?:is|equals|=|in)\\s+['"]?([a-zA-Z0-9_-]+)['"]?`, 'i');
      const mStr = strRegex.exec(question);
      if (mStr && (col.sqliteType === 'TEXT' || col.inferredType === 'TEXT')) {
        const val = mStr[1].trim();
        if (val && !['null', 'undefined', 'not', 'the', 'a', 'an', 'and', 'or'].includes(val.toLowerCase())) {
          filters.push({ field: col.name, table: tbl.name, operator: '=', value: val });
          continue;
        }
      }

      // 3. Date / Year extraction: e.g. "in 2024", "for 2023", "year 2022" if column is date
      if (col.inferredType === 'DATE' || colNameLower.includes('date') || colNameLower.includes('year') || colNameLower.includes('time')) {
        const yearMatch = /\b(20[12][0-9]|19[89][0-9])\b/.exec(question);
        if (yearMatch) {
          const alreadyHasYear = filters.some((f) => f.field === col.name && f.operator === 'YEAR');
          if (!alreadyHasYear) {
            filters.push({
              field: col.name,
              table: tbl.name,
              operator: 'YEAR',
              value: yearMatch[1],
              dateExtraction: 'YEAR',
            });
          }
        }
      }
    }
  }

  return filters;
}

/**
 * Validates a QueryPlan against the given database schema.
 */
export function validateQueryPlan(plan: QueryPlan, tables: (TableInfo | TableSchema)[]): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!tables || tables.length === 0) {
    errors.push('No database tables available in the current context.');
    return { isValid: false, errors, warnings };
  }

  // Create table lookup map
  const tableMap = new Map<string, TableInfo | TableSchema>();
  tables.forEach((t) => tableMap.set(t.name.toLowerCase(), t));

  // 1. Validate primary tables
  if (!plan.tables || plan.tables.length === 0) {
    errors.push('QueryPlan must specify at least one target table.');
  } else {
    for (let i = 0; i < plan.tables.length; i++) {
      const tblName = plan.tables[i];
      const match =
        tableMap.get(tblName.toLowerCase()) ||
        tableMap.get(tblName.toLowerCase().replace(/^(tbl_|col_)/, '')) ||
        tables.find((t) => t.name.toLowerCase().includes(tblName.toLowerCase()));

      if (!match) {
        errors.push(`Table "${tblName}" does not exist in the active dataset schema.`);
      } else {
        plan.tables[i] = match.name;
      }
    }
  }

  const primaryTable = tables.find((t) => t.name.toLowerCase() === plan.tables?.[0]?.toLowerCase()) || tables[0];

  // 2. Validate Dimensions
  if (plan.dimensions) {
    for (const dim of plan.dimensions) {
      const targetTable = dim.table
        ? tableMap.get(dim.table.toLowerCase()) || primaryTable
        : primaryTable;

      if (!targetTable) {
        errors.push(`Dimension table "${dim.table}" not found.`);
        continue;
      }

      dim.table = targetTable.name;
      const cleanField = dim.field.replace(/['"`]/g, '').trim();

      // Check if field exists
      const colMatch = targetTable.columns.find(
        (c: any) =>
          c.name.toLowerCase() === cleanField.toLowerCase() ||
          c.name.toLowerCase().replace(/_/g, '') === cleanField.toLowerCase().replace(/_/g, '') ||
          c.name.toLowerCase().replace(/\s+/g, '_') === cleanField.toLowerCase().replace(/\s+/g, '_')
      );

      if (!colMatch && cleanField !== '*' && !cleanField.includes('(')) {
        errors.push(`Dimension column "${dim.field}" does not exist in table "${targetTable.name}".`);
      } else if (colMatch) {
        dim.field = colMatch.name;
      }
    }
  }

  // 3. Validate Metrics
  if (plan.metrics) {
    for (const metric of plan.metrics) {
      if (metric.customExpression || metric.expression) continue;

      const targetTable = metric.table
        ? tableMap.get(metric.table.toLowerCase()) || primaryTable
        : primaryTable;

      if (!targetTable) {
        errors.push(`Metric table "${metric.table}" not found.`);
        continue;
      }

      metric.table = targetTable.name;

      if (metric.field && metric.field !== '*') {
        const cleanField = metric.field.replace(/['"`]/g, '').trim();
        const colMatch = targetTable.columns.find(
          (c: any) =>
            c.name.toLowerCase() === cleanField.toLowerCase() ||
            c.name.toLowerCase().replace(/_/g, '') === cleanField.toLowerCase().replace(/_/g, '') ||
            c.name.toLowerCase().replace(/\s+/g, '_') === cleanField.toLowerCase().replace(/\s+/g, '_')
        );

        if (colMatch && isIdColumn(colMatch) && (metric.aggregation === 'SUM' || metric.aggregation === 'AVG')) {
          errors.push(`Cannot perform ${metric.aggregation} on entity identifier column "${colMatch.name}".`);
        } else if (!colMatch && !cleanField.includes('(')) {
          errors.push(`Metric column "${metric.field}" does not exist in table "${targetTable.name}".`);
        } else if (colMatch) {
          metric.field = colMatch.name;
        }
      }
    }
  }

  // 4. Validate Filters
  if (plan.filters) {
    for (const filter of plan.filters) {
      const targetTable = filter.table
        ? tableMap.get(filter.table.toLowerCase()) || primaryTable
        : primaryTable;

      if (targetTable) {
        filter.table = targetTable.name;
        const cleanField = filter.field.replace(/['"`]/g, '').trim();
        const colMatch = targetTable.columns.find(
          (c: any) =>
            c.name.toLowerCase() === cleanField.toLowerCase() ||
            c.name.toLowerCase().replace(/_/g, '') === cleanField.toLowerCase().replace(/_/g, '') ||
            c.name.toLowerCase().replace(/\s+/g, '_') === cleanField.toLowerCase().replace(/\s+/g, '_')
        );
        if (colMatch) {
          filter.field = colMatch.name;
        }
      }
    }
  }

  // 5. Validate Joins
  if (plan.joins) {
    for (const j of plan.joins) {
      const fromTbl = tableMap.get(j.fromTable.toLowerCase()) || tableMap.get(j.fromTable.toLowerCase().replace(/^(tbl_|col_)/, ''));
      const toTbl = tableMap.get(j.toTable.toLowerCase()) || tableMap.get(j.toTable.toLowerCase().replace(/^(tbl_|col_)/, ''));
      if (!fromTbl) errors.push(`Join source table "${j.fromTable}" does not exist.`);
      if (!toTbl) errors.push(`Join target table "${j.toTable}" does not exist.`);
      if (fromTbl) {
        j.fromTable = fromTbl.name;
        const matchingCol = fromTbl.columns.find((c: any) => c.name.toLowerCase() === j.fromColumn.toLowerCase() || c.name.toLowerCase().replace(/_/g, '') === j.fromColumn.toLowerCase().replace(/_/g, ''));
        if (matchingCol) j.fromColumn = matchingCol.name;
        else errors.push(`Join column "${j.fromColumn}" does not exist in table "${j.fromTable}".`);
      }
      if (toTbl) {
        j.toTable = toTbl.name;
        const matchingCol = toTbl.columns.find((c: any) => c.name.toLowerCase() === j.toColumn.toLowerCase() || c.name.toLowerCase().replace(/_/g, '') === j.toColumn.toLowerCase().replace(/_/g, ''));
        if (matchingCol) j.toColumn = matchingCol.name;
        else errors.push(`Join column "${j.toColumn}" does not exist in table "${j.toTable}".`);
      }
    }
  }

  // 6. Normalize GroupBy
  if (plan.groupBy) {
    plan.groupBy = plan.groupBy.map((g) => {
      if (g.includes('(')) return g;

      const gClean = g.includes('.') ? g.split('.').pop()! : g;
      const matchingDim = plan.dimensions?.find(
        (d) =>
          d.alias?.toLowerCase() === gClean.toLowerCase() ||
          d.field.toLowerCase() === gClean.toLowerCase() ||
          d.field.toLowerCase().replace(/_/g, ' ') === gClean.toLowerCase().replace(/_/g, ' ') ||
          d.field.toLowerCase().replace(/\s+/g, '_') === gClean.toLowerCase().replace(/\s+/g, '_')
      );
      if (matchingDim) {
        if (matchingDim.alias) return matchingDim.alias;
        return matchingDim.table ? `${matchingDim.table}.${matchingDim.field}` : matchingDim.field;
      }
      return g;
    });
  }

  // 7. Normalize Sort
  if (plan.sort) {
    plan.sort.forEach((s) => {
      s.direction = s.direction?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
      const cleanField = s.field.includes('.') ? s.field.split('.').pop()! : s.field;
      const cleanFieldLower = cleanField.toLowerCase().replace(/_/g, ' ');

      // Match against metric alias or field
      const matchingMet = plan.metrics?.find(
        (m) =>
          m.alias?.toLowerCase() === cleanField.toLowerCase() ||
          m.field?.toLowerCase() === cleanField.toLowerCase() ||
          (m.alias && m.alias.toLowerCase().replace(/_/g, ' ') === cleanFieldLower) ||
          (m.field && m.field.toLowerCase().replace(/_/g, ' ') === cleanFieldLower)
      );
      if (matchingMet) {
        s.field = matchingMet.alias || matchingMet.field!;
        return;
      }

      // Match against dimension alias or field
      const matchingDim = plan.dimensions?.find(
        (d) =>
          d.alias?.toLowerCase() === cleanField.toLowerCase() ||
          d.field?.toLowerCase() === cleanField.toLowerCase() ||
          (d.alias && d.alias.toLowerCase().replace(/_/g, ' ') === cleanFieldLower) ||
          (d.field && d.field.toLowerCase().replace(/_/g, ' ') === cleanFieldLower)
      );
      if (matchingDim) {
        s.field = matchingDim.alias || matchingDim.field;
      }
    });
  }

  // 8. Validate Period Comparison & Bounds
  if (plan.periodComparison) {
    const pc = plan.periodComparison;
    const dateColName = pc.dateField || resolveDateColumn(primaryTable.columns);
    const dateCol = primaryTable.columns.find(
      (c: any) => c.name.toLowerCase() === dateColName.toLowerCase()
    ) as (ColumnSchema & { availableYears?: string[] }) | undefined;

    // Check available years
    let availableYears: string[] = [];
    if (dateCol?.availableYears && dateCol.availableYears.length > 0) {
      availableYears = dateCol.availableYears;
    } else if (dateCol?.sampleValues) {
      const yearMatches = dateCol.sampleValues
        .map((s) => String(s).match(/\b(19|20)\d{2}\b/))
        .filter(Boolean)
        .map((m) => m![0]);
      availableYears = Array.from(new Set(yearMatches));
    }

    if (availableYears.length > 0) {
      const sortedYears = [...availableYears].sort();
      const minYear = sortedYears[0];
      const maxYear = sortedYears[sortedYears.length - 1];

      const periodsToCheck = [pc.periodA, pc.periodB, pc.currentPeriod, pc.previousPeriod].filter(Boolean) as string[];
      const outOfRange = periodsToCheck.filter((p) => /^\d{4}$/.test(p) && !availableYears.includes(p));
      const uniqueOutOfRange = Array.from(new Set(outOfRange));

      if (uniqueOutOfRange.length > 0) {
        errors.push(
          `The dataset contains data from ${minYear}–${maxYear}. Requested period "${uniqueOutOfRange.join(', ')}" is out of range and growth cannot be calculated.`
        );
      }
    }

    // Check metricField for period comparison - reject ID columns or non-existent columns
    if (pc.metricField) {
      const targetCol = primaryTable.columns.find(
        (c: any) => c.name.toLowerCase() === pc.metricField?.toLowerCase()
      );
      if (!targetCol) {
        errors.push(`Metric field "${pc.metricField}" does not exist in table "${primaryTable.name}".`);
      } else if (isIdColumn(targetCol)) {
        errors.push(`Cannot compute growth rate on entity identifier column "${pc.metricField}".`);
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Normalizes temporal period comparison queries into first-class QueryPlan representations with explicit MetricExpressions.
 */
export function normalizeTemporalQueryPlan(
  plan: QueryPlan,
  rawTables: (TableInfo | TableSchema)[],
  question: string
): QueryPlan {
  const tables = rawTables as TableSchema[];
  const primaryTable = tables.find((t) => plan.tables.includes(t.name)) || tables[0];
  if (!primaryTable) return plan;

  const q = question.toLowerCase();
  const yearMatches = q.match(/\b(19|20)\d{2}\b/g);
  const isPeriodComparisonQuery = Boolean(
    plan.periodComparison ||
    ((q.includes('growth') || q.includes('compare') || q.includes('vs') || q.includes('versus') || q.includes('between') || q.includes('difference') || q.includes('diff') || q.includes('ratio')) &&
      yearMatches &&
      yearMatches.length >= 2)
  );

  if (!isPeriodComparisonQuery) return plan;

  // 1. Determine Periods
  let periodA = plan.periodComparison?.periodA || plan.periodComparison?.previousPeriod;
  let periodB = plan.periodComparison?.periodB || plan.periodComparison?.currentPeriod;

  if (!periodA || !periodB) {
    if (yearMatches && yearMatches.length >= 2) {
      const sortedYears = Array.from(new Set(yearMatches)).sort();
      periodA = sortedYears[0];
      periodB = sortedYears[1];
    }
  }

  if (!periodA || !periodB) return plan;

  // 2. Determine Date Column (respecting explicit ship date or other date columns)
  let dateCol = plan.periodComparison?.dateField;
  if (!dateCol) {
    if (q.includes('ship')) {
      const shipCol = primaryTable.columns.find((c) => c.name.toLowerCase().includes('ship'));
      if (shipCol) dateCol = shipCol.name;
    }
  }
  if (!dateCol) {
    dateCol = resolveDateColumn(primaryTable.columns);
  }

  // 3. Determine Base Metric Column
  let baseMetric = plan.periodComparison?.metricField;
  if (!baseMetric) {
    const metricInPlan = plan.metrics?.find((m) => m.field && !m.derivedType && !isIdColumn(m));
    if (metricInPlan && metricInPlan.field) {
      baseMetric = metricInPlan.field;
    }
  }
  if (!baseMetric) {
    if (q.includes('profit')) {
      baseMetric = resolveMetricColumn('profit', primaryTable.columns, 'profit');
    } else if (q.includes('unit') || q.includes('quantity') || q.includes('volume') || q.includes('sold')) {
      baseMetric = resolveMetricColumn('units', primaryTable.columns, 'units');
    } else if (q.includes('cost')) {
      baseMetric = resolveMetricColumn('cost', primaryTable.columns, 'cost');
    } else {
      baseMetric = resolveMetricColumn('revenue', primaryTable.columns, 'revenue');
    }
  }

  // 4. Determine Formula Type (growth_rate vs difference vs ratio)
  let formula: 'growth_rate' | 'difference' | 'ratio' = plan.periodComparison?.comparisonFormula || 'growth_rate';
  if (q.includes('difference') || q.includes('diff') || q.includes('variance') || q.includes('gap')) {
    if (!q.includes('percentage') && !q.includes('percent') && !q.includes('%')) {
      formula = 'difference';
    }
  } else if (q.includes('ratio') || q.includes('multiple')) {
    formula = 'ratio';
  }

  // 5. Construct Period Comparison Spec
  plan.periodComparison = {
    type: 'YoY',
    dateField: dateCol,
    periodGranularity: 'year',
    periodA,
    periodB,
    comparisonFormula: formula,
    currentPeriod: periodB,
    previousPeriod: periodA,
    metricField: baseMetric,
  };

  plan.intent = 'comparison';

  // 6. Construct Explicit MetricExpressions
  const sumPeriodA = MetricRegistry.buildDerivedExpression(
    {
      type: 'conditional_sum',
      numeratorColumn: baseMetric,
      dateColumn: dateCol,
      currentPeriod: periodA,
      periodFormat: '%Y',
      table: primaryTable.name,
    },
    tables
  );

  const sumPeriodB = MetricRegistry.buildDerivedExpression(
    {
      type: 'conditional_sum',
      numeratorColumn: baseMetric,
      dateColumn: dateCol,
      currentPeriod: periodB,
      periodFormat: '%Y',
      table: primaryTable.name,
    },
    tables
  );

  let compMetric: { alias: string; expression: MetricExpression; unit?: string };
  if (formula === 'difference') {
    compMetric = MetricRegistry.buildDerivedExpression(
      {
        type: 'period_difference',
        leftColumn: baseMetric,
        dateColumn: dateCol,
        currentPeriod: periodB,
        previousPeriod: periodA,
        periodFormat: '%Y',
        table: primaryTable.name,
      },
      tables
    );
  } else if (formula === 'ratio') {
    compMetric = MetricRegistry.buildDerivedExpression(
      {
        type: 'period_ratio',
        leftColumn: baseMetric,
        dateColumn: dateCol,
        currentPeriod: periodB,
        previousPeriod: periodA,
        periodFormat: '%Y',
        table: primaryTable.name,
      },
      tables
    );
  } else {
    compMetric = MetricRegistry.buildDerivedExpression(
      {
        type: 'period_growth',
        leftColumn: baseMetric,
        dateColumn: dateCol,
        currentPeriod: periodB,
        previousPeriod: periodA,
        periodFormat: '%Y',
        table: primaryTable.name,
      },
      tables
    );
  }

  plan.metrics = [
    {
      field: baseMetric,
      table: primaryTable.name,
      alias: sumPeriodA.alias,
      derivedType: 'conditional_sum',
      expression: sumPeriodA.expression,
      unit: sumPeriodA.unit as any,
      baseMetric,
    },
    {
      field: baseMetric,
      table: primaryTable.name,
      alias: sumPeriodB.alias,
      derivedType: 'conditional_sum',
      expression: sumPeriodB.expression,
      unit: sumPeriodB.unit as any,
      baseMetric,
    },
    {
      field: baseMetric,
      table: primaryTable.name,
      alias: compMetric.alias || (formula === 'difference' ? `${baseMetric}_diff` : 'growth_rate_pct'),
      derivedType: formula === 'difference' ? 'difference' : formula === 'ratio' ? 'ratio' : 'growth_rate_pct',
      expression: compMetric.expression,
      unit: formula === 'growth_rate' ? '%' : (compMetric.unit as any),
      baseMetric,
    },
  ];

  // 7. Ensure Grounded Dimensions & GroupBy are preserved
  const reqs = extractSemanticRequirements(question, tables);
  const grounding = groundSemanticRequirements(reqs, tables);
  if (grounding.groundedDimensions.length > 0 && (!plan.dimensions || plan.dimensions.length === 0)) {
    plan.dimensions = grounding.groundedDimensions.map((gd) => ({
      field: gd.sourceColumn,
      table: gd.table,
      alias: gd.alias,
    }));
    plan.groupBy = grounding.groundedDimensions.map((gd) => gd.alias || gd.sourceColumn);
  }

  // 8. Ensure Non-Temporal Categorical Filters are preserved
  if (grounding.groundedFilters.length > 0) {
    if (!plan.filters) plan.filters = [];
    const nonYearGrounded = grounding.groundedFilters.filter((gf) => gf.operator !== 'YEAR');
    for (const ny of nonYearGrounded) {
      if (!plan.filters.some((f) => f.field.toLowerCase() === ny.sourceColumn.toLowerCase())) {
        plan.filters.push({
          field: ny.sourceColumn,
          table: ny.table,
          operator: ny.operator as any,
          value: ny.value,
        });
      }
    }
  }

  // 9. Limit & Ranking Handling (Temporal comparison != ranking unless user explicitly requested top/bottom N)
  if (grounding.groundedLimit !== undefined && grounding.groundedLimit !== null && grounding.groundedLimit > 0) {
    plan.limit = grounding.groundedLimit;
    const sortMetric = compMetric.alias || (formula === 'difference' ? `${baseMetric}_diff` : 'growth_rate_pct');
    plan.sort = [{ field: sortMetric, direction: reqs.ranking?.direction || 'DESC' }];
  } else {
    delete plan.limit;
    plan.sort = [];
  }

  // 10. Suggestions & Explanation
  plan.chartTypeSuggestion = plan.dimensions && plan.dimensions.length > 0 ? 'bar' : 'kpi';
  plan.explanation = `Calculates ${baseMetric} for ${periodA}, ${periodB}, and the ${formula === 'difference' ? 'absolute difference' : formula === 'ratio' ? 'ratio' : 'growth rate percentage'} from ${primaryTable.name}${plan.dimensions && plan.dimensions.length > 0 ? ` grouped by ${plan.dimensions.map((d) => d.field).join(', ')}` : ''}.`;

  return plan;
}

/**
 * Intelligent deterministic fallback query planner for high-accuracy standard & custom analytics.
 */
export function createFallbackQueryPlan(
  question: string,
  rawTables: (TableInfo | TableSchema)[],
  _relationships?: any[]
): QueryPlan {
  const tables = rawTables as TableSchema[];
  const q = question.toLowerCase();

  const reqs = extractSemanticRequirements(question, tables);
  const grounding = groundSemanticRequirements(reqs, tables);
  const primaryTable = tables[0];

  // Convert grounded filters to QueryPlanFilters
  const groundedPlanFilters: QueryPlanFilter[] = grounding.groundedFilters.map((gf) => ({
    field: gf.sourceColumn,
    table: gf.table,
    operator: gf.operator as any,
    value: gf.value,
    dateExtraction: gf.dateExtraction as any,
  }));

  // Helper to find table containing specified column names
  const findTableWithCols = (colNames: string[]): TableSchema | undefined => {
    return tables.find((t) =>
      colNames.every((req) =>
        t.columns.some(
          (c) =>
            c.name.toLowerCase() === req.toLowerCase() ||
            c.name.toLowerCase().replace(/_/g, ' ') === req.toLowerCase() ||
            c.name.toLowerCase().replace(/\s+/g, '_') === req.toLowerCase()
        )
      )
    );
  };

  // Helper to resolve the best dimension column
  const resolveDimension = (tbl: TableSchema): string => {
    if (grounding.groundedDimensions.length > 0) {
      return grounding.groundedDimensions[0].sourceColumn;
    }
    if (q.includes('country')) {
      const c = tbl.columns.find((col: any) => col.name.toLowerCase().includes('country'));
      if (c) return c.name;
    }
    if (q.includes('region')) {
      const c = tbl.columns.find((col: any) => col.name.toLowerCase().includes('region'));
      if (c) return c.name;
    }
    if (q.includes('item') || q.includes('category') || q.includes('product')) {
      const c = tbl.columns.find((col: any) => col.name.toLowerCase().includes('item') || col.name.toLowerCase().includes('product') || col.name.toLowerCase().includes('category'));
      if (c) return c.name;
    }
    if (q.includes('channel')) {
      const c = tbl.columns.find((col: any) => col.name.toLowerCase().includes('channel'));
      if (c) return c.name;
    }
    if (q.includes('customer')) {
      const c = tbl.columns.find((col: any) => col.name.toLowerCase().includes('customer'));
      if (c) return c.name;
    }
    const textCol = tbl.columns.find((c: any) => (c.sqliteType === 'TEXT' || c.inferredType === 'TEXT') && !isIdColumn(c));
    return textCol ? textCol.name : tbl.columns[0]?.name;
  };

  // -------------------------------------------------------------
  // 0. Multi-metric Comprehensive Query (e.g. "revenue, profit, margin, units, and percentage contribution")
  // -------------------------------------------------------------
  if (reqs.metrics.length > 1 && !q.includes('order priority') && !reqs.time?.isComparison) {
    const tbl = primaryTable;
    const dimField = resolveDimension(tbl);
    const profitCol = resolveMetricColumn('profit', tbl.columns, 'profit');
    const revCol = resolveMetricColumn('revenue', tbl.columns, 'revenue');
    const unitsCol = resolveMetricColumn('units', tbl.columns, 'units');
    const constructedMetrics: QueryPlanMetric[] = [];

    for (const mReq of reqs.metrics) {
      if (mReq.normalizedConcept === 'revenue') {
        if (!constructedMetrics.some((m) => m.alias === 'total_revenue')) {
          constructedMetrics.push({
            field: revCol,
            table: tbl.name,
            aggregation: 'SUM',
            alias: 'total_revenue',
            expression: sum(revCol, tbl.name),
          });
        }
      } else if (mReq.normalizedConcept === 'profit') {
        if (!constructedMetrics.some((m) => m.alias === 'total_profit')) {
          constructedMetrics.push({
            field: profitCol,
            table: tbl.name,
            aggregation: 'SUM',
            alias: 'total_profit',
            expression: sum(profitCol, tbl.name),
          });
        }
      } else if (mReq.normalizedConcept === 'profit_margin') {
        if (!constructedMetrics.some((m) => m.alias === 'profit_margin')) {
          const marginDerived = MetricRegistry.buildDerivedExpression(
            { type: 'profit_margin', numeratorColumn: profitCol, denominatorColumn: revCol, table: tbl.name },
            tables
          );
          constructedMetrics.push({
            alias: marginDerived.alias,
            expression: marginDerived.expression,
            unit: marginDerived.unit,
          });
        }
      } else if (mReq.normalizedConcept === 'units_sold') {
        if (!constructedMetrics.some((m) => m.alias === 'units_sold')) {
          constructedMetrics.push({
            field: unitsCol,
            table: tbl.name,
            aggregation: 'SUM',
            alias: 'units_sold',
            expression: sum(unitsCol, tbl.name),
          });
        }
      } else if (mReq.normalizedConcept === 'percentage_of_total') {
        if (!constructedMetrics.some((m) => m.alias === 'percentage_of_total' || m.alias === 'percentage_contribution')) {
          const whereConditions = groundedPlanFilters.map((f) => {
            if (f.operator === 'YEAR' || f.dateExtraction === 'YEAR') {
              return `strftime('%Y', "${tbl.name}"."${f.field}") = '${f.value}'`;
            }
            return `"${tbl.name}"."${f.field}" = '${f.value}'`;
          });
          const whereClause = whereConditions.length > 0 ? whereConditions.join(' AND ') : undefined;

          const pctDerived = MetricRegistry.buildDerivedExpression(
            { type: 'percentage_of_total', numeratorColumn: revCol, table: tbl.name, whereClause },
            tables
          );
          constructedMetrics.push({
            alias: pctDerived.alias,
            expression: pctDerived.expression,
            unit: pctDerived.unit,
          });
        }
      }
    }

    let sortMetric = 'total_revenue';
    if (q.includes('by profit') || q.includes('in profit')) {
      sortMetric = 'total_profit';
    } else if (q.includes('by revenue') || q.includes('in revenue') || q.includes('by sales')) {
      sortMetric = 'total_revenue';
    } else if (q.includes('by margin') || q.includes('by profit margin')) {
      sortMetric = 'profit_margin';
    } else if (q.includes('by unit') || q.includes('by units sold')) {
      sortMetric = 'units_sold';
    } else if (constructedMetrics.length > 0) {
      sortMetric = constructedMetrics[0].alias || 'total_revenue';
    }

    const isAsc = reqs.ranking?.direction === 'ASC';
    const limit = reqs.limit;

    return {
      intent: 'ranking',
      entity: dimField,
      tables: [tbl.name],
      dimensions: [{ field: dimField, table: tbl.name, alias: dimField }],
      metrics: constructedMetrics,
      filters: groundedPlanFilters,
      groupBy: [dimField],
      sort: [{ field: sortMetric, direction: isAsc ? 'ASC' : 'DESC' }],
      limit,
      explanation: `Calculates ${constructedMetrics.map((m) => m.alias).join(', ')} grouped by ${dimField} from ${tbl.name}.`,
      chartTypeSuggestion: 'table',
      generatedBy: 'fallback',
    };
  }

  // -------------------------------------------------------------
  // 1. Derived Metric: Profit Margin
  // -------------------------------------------------------------
  if ((q.includes('profit margin') || q.includes('margin')) && !q.includes('order priority')) {
    const tbl = primaryTable;
    const profitCol = resolveMetricColumn('profit', tbl.columns, 'profit');
    const revCol = resolveMetricColumn('revenue', tbl.columns, 'revenue');
    const dimField = resolveDimension(tbl);
    const isAsc = q.includes('lowest') || q.includes('least') || q.includes('worst') || q.includes('bottom');
    const limit = extractExplicitLimit(q);

    const marginDerived = MetricRegistry.buildDerivedExpression(
      {
        type: 'profit_margin',
        numeratorColumn: profitCol,
        denominatorColumn: revCol,
        table: tbl.name,
      },
      tables
    );

    return {
      intent: 'ranking',
      entity: dimField,
      tables: [tbl.name],
      dimensions: [{ field: dimField, table: tbl.name, alias: dimField }],
      metrics: [
        {
          field: profitCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_profit',
          expression: sum(profitCol, tbl.name),
        },
        {
          field: revCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_revenue',
          expression: sum(revCol, tbl.name),
        },
        {
          alias: marginDerived.alias,
          expression: marginDerived.expression,
          unit: marginDerived.unit,
        },
      ],
      filters: groundedPlanFilters,
      groupBy: [dimField],
      sort: [{ field: 'profit_margin', direction: isAsc ? 'ASC' : 'DESC' }],
      limit,
      explanation: `Calculates total profit, total revenue, and profit margin % grouped by ${dimField} from ${tbl.name}.`,
      chartTypeSuggestion: limit === 1 ? 'bar' : 'horizontal_bar',
      generatedBy: 'fallback',
    };
  }

  // -------------------------------------------------------------
  // 2. Derived Metric: Revenue Per Unit / Average Selling Price
  // -------------------------------------------------------------
  if (q.includes('revenue per unit') || q.includes('selling price') || q.includes('price per unit') || q.includes('asp')) {
    const tbl = primaryTable;
    const revCol = resolveMetricColumn('revenue', tbl.columns, 'revenue');
    const unitsCol = resolveMetricColumn('units', tbl.columns, 'units');
    const dimField = resolveDimension(tbl);
    const limit = extractExplicitLimit(q);

    const rpuDerived = MetricRegistry.buildDerivedExpression(
      {
        type: q.includes('selling price') ? 'average_selling_price' : 'revenue_per_unit',
        numeratorColumn: revCol,
        denominatorColumn: unitsCol,
        table: tbl.name,
      },
      tables
    );

    return {
      intent: 'ranking',
      entity: dimField,
      tables: [tbl.name],
      dimensions: [{ field: dimField, table: tbl.name, alias: dimField }],
      metrics: [
        {
          alias: rpuDerived.alias,
          expression: rpuDerived.expression,
          unit: rpuDerived.unit,
        },
      ],
      filters: groundedPlanFilters.length > 0 ? groundedPlanFilters : [],
      groupBy: [dimField],
      sort: [{ field: rpuDerived.alias, direction: 'DESC' }],
      limit,
      explanation: `Calculates revenue per unit (${revCol} / ${unitsCol}) grouped by ${dimField} from ${tbl.name}.`,
      chartTypeSuggestion: 'bar',
      generatedBy: 'fallback',
    };
  }

  // -------------------------------------------------------------
  // 3. Derived Metric: Percentage of Total Revenue
  // -------------------------------------------------------------
  if (q.includes('percentage of total') || q.includes('% of total') || q.includes('share of total')) {
    const tbl = primaryTable;
    const revCol = resolveMetricColumn('revenue', tbl.columns, 'revenue');
    const dimField = resolveDimension(tbl);
    const limit = extractExplicitLimit(q);

    const whereConditions = groundedPlanFilters.map((f) => {
      if (f.operator === 'YEAR' || f.dateExtraction === 'YEAR') {
        return `strftime('%Y', "${tbl.name}"."${f.field}") = '${f.value}'`;
      }
      return `"${tbl.name}"."${f.field}" = '${f.value}'`;
    });
    const whereClause = whereConditions.length > 0 ? whereConditions.join(' AND ') : undefined;

    const pctDerived = MetricRegistry.buildDerivedExpression(
      {
        type: 'percentage_of_total',
        numeratorColumn: revCol,
        table: tbl.name,
        whereClause,
      },
      tables
    );

    return {
      intent: 'distribution',
      entity: dimField,
      tables: [tbl.name],
      dimensions: [{ field: dimField, table: tbl.name, alias: dimField }],
      metrics: [
        {
          alias: pctDerived.alias,
          expression: pctDerived.expression,
          unit: pctDerived.unit,
        },
      ],
      filters: groundedPlanFilters.length > 0 ? groundedPlanFilters : [],
      groupBy: [dimField],
      sort: [{ field: pctDerived.alias, direction: 'DESC' }],
      limit,
      explanation: `Calculates percentage share of total revenue for each ${dimField} from ${tbl.name}.`,
      chartTypeSuggestion: 'pie',
      generatedBy: 'fallback',
    };
  }

  // -------------------------------------------------------------
  // 4. Temporal Comparisons & Growth Rate % (e.g. 2012 vs 2013, 2014 to 2015, differences, ratios)
  // -------------------------------------------------------------
  const yearMatches = q.match(/\b(19|20)\d{2}\b/g);
  if ((q.includes('growth') || q.includes('compare') || q.includes('vs') || q.includes('versus') || q.includes('between') || q.includes('difference') || q.includes('diff') || q.includes('ratio')) && yearMatches && yearMatches.length >= 2) {
    const rawPlan: QueryPlan = {
      intent: 'comparison',
      entity: 'temporal_comparison',
      tables: [primaryTable.name],
      dimensions: grounding.groundedDimensions.map((gd) => ({
        field: gd.sourceColumn,
        table: gd.table,
        alias: gd.alias,
      })),
      metrics: [],
      filters: groundedPlanFilters.filter((f) => f.operator !== 'YEAR'),
      groupBy: grounding.groundedDimensions.map((gd) => gd.alias || gd.sourceColumn),
      sort: [],
      generatedBy: 'fallback',
    };

    return normalizeTemporalQueryPlan(rawPlan, tables, question);
  }

  // -------------------------------------------------------------
  // 5. Cross-Entity Monthly Comparison (e.g. Online vs Offline in 2012)
  // -------------------------------------------------------------
  if (q.includes('monthly') && (q.includes('between') || q.includes('vs')) && yearMatches && yearMatches.length >= 1) {
    const tbl = primaryTable;
    const dateCol = resolveDateColumn(tbl.columns);
    const channelCol = tbl.columns.find((c: any) => c.name.toLowerCase().includes('channel'))?.name || 'sales_channel';
    const revCol = resolveMetricColumn('revenue', tbl.columns, 'revenue');
    const targetYear = yearMatches[0];

    return {
      intent: 'comparison',
      entity: 'channel_monthly',
      tables: [tbl.name],
      dimensions: [
        {
          field: dateCol,
          table: tbl.name,
          alias: 'month',
          dateExtraction: 'YEAR_MONTH',
        },
        {
          field: channelCol,
          table: tbl.name,
          alias: channelCol,
        },
      ],
      metrics: [
        {
          field: revCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_revenue',
          expression: sum(revCol, tbl.name),
        },
      ],
      filters: [
        {
          field: dateCol,
          table: tbl.name,
          operator: 'YEAR',
          value: targetYear,
          dateExtraction: 'YEAR',
        },
        {
          field: channelCol,
          table: tbl.name,
          operator: 'IN',
          value: ['Online', 'Offline'],
        },
      ],
      groupBy: ['month', channelCol],
      sort: [{ field: 'month', direction: 'ASC' }],
      explanation: `Compares monthly ${revCol} between Online and Offline channels in ${targetYear} from ${tbl.name}.`,
      chartTypeSuggestion: 'line',
      generatedBy: 'fallback',
    };
  }

  // -------------------------------------------------------------
  // 6. Time-series Monthly Trend for specific year (e.g. Show monthly revenue trend in 2012)
  // -------------------------------------------------------------
  if ((q.includes('monthly') || q.includes('quarterly') || q.includes('trend')) && yearMatches && yearMatches.length >= 1) {
    const tbl = primaryTable;
    const dateCol = resolveDateColumn(tbl.columns);
    const revCol = resolveMetricColumn('revenue', tbl.columns, 'revenue');
    const targetYear = yearMatches[0];
    const isQuarterly = q.includes('quarterly');

    return {
      intent: 'time_series',
      entity: isQuarterly ? 'quarter' : 'month',
      tables: [tbl.name],
      dimensions: [
        {
          field: dateCol,
          table: tbl.name,
          alias: isQuarterly ? 'quarter' : 'month',
          dateExtraction: isQuarterly ? 'QUARTER' : 'YEAR_MONTH',
        },
      ],
      metrics: [
        {
          field: revCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_revenue',
          expression: sum(revCol, tbl.name),
        },
      ],
      filters: [
        {
          field: dateCol,
          table: tbl.name,
          operator: 'YEAR',
          value: targetYear,
          dateExtraction: 'YEAR',
        },
      ],
      groupBy: [isQuarterly ? 'quarter' : 'month'],
      sort: [{ field: isQuarterly ? 'quarter' : 'month', direction: 'ASC' }],
      explanation: `Shows ${isQuarterly ? 'quarterly' : 'monthly'} ${revCol} trend for year ${targetYear} from ${tbl.name}.`,
      chartTypeSuggestion: 'area',
      generatedBy: 'fallback',
    };
  }

  // -------------------------------------------------------------
  // 7. General Monthly Profit / Revenue Trend
  // -------------------------------------------------------------
  if (q.includes('monthly') || (q.includes('month') && (q.includes('profit') || q.includes('revenue') || q.includes('trend')))) {
    const tbl = primaryTable;
    const dateCol = resolveDateColumn(tbl.columns);
    const profitCol = resolveMetricColumn('profit', tbl.columns, 'profit');
    const revCol = resolveMetricColumn('revenue', tbl.columns, 'revenue');

    return {
      intent: 'trend',
      entity: 'month',
      tables: [tbl.name],
      dimensions: [
        {
          field: dateCol,
          table: tbl.name,
          alias: 'order_month',
          dateExtraction: 'YEAR_MONTH',
        },
      ],
      metrics: [
        {
          field: profitCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_profit',
          expression: sum(profitCol, tbl.name),
        },
        {
          field: revCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_revenue',
          expression: sum(revCol, tbl.name),
        },
      ],
      filters: groundedPlanFilters.length > 0 ? groundedPlanFilters : [],
      groupBy: ['order_month'],
      sort: [{ field: 'order_month', direction: 'ASC' }],
      explanation: `Aggregates total profit and revenue by month (YYYY-MM) from ${tbl.name} ordered chronologically.`,
      chartTypeSuggestion: 'line',
      generatedBy: 'fallback',
    };
  }

  // -------------------------------------------------------------
  // 8. Order Priority Margin Analysis
  // -------------------------------------------------------------
  if (q.includes('order priority') || (q.includes('priority') && (q.includes('margin') || q.includes('profit')))) {
    const tbl = findTableWithCols(['order_priority']) || primaryTable;
    const priorityCol = tbl.columns.find((c: any) => c.name.toLowerCase().includes('priority'))?.name || 'order_priority';
    const profitCol = resolveMetricColumn('profit', tbl.columns, 'profit');
    const revCol = resolveMetricColumn('revenue', tbl.columns, 'revenue');
    const unitsCol = resolveMetricColumn('units', tbl.columns, 'units');

    const marginDerived = MetricRegistry.buildDerivedExpression(
      {
        type: 'profit_margin',
        numeratorColumn: profitCol,
        denominatorColumn: revCol,
        table: tbl.name,
      },
      tables
    );

    return {
      intent: 'comparison',
      entity: 'order_priority',
      tables: [tbl.name],
      dimensions: [{ field: priorityCol, table: tbl.name, alias: priorityCol }],
      metrics: [
        {
          field: profitCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_profit',
          expression: sum(profitCol, tbl.name),
        },
        {
          field: revCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_revenue',
          expression: sum(revCol, tbl.name),
        },
        {
          alias: marginDerived.alias,
          expression: marginDerived.expression,
          unit: marginDerived.unit,
        },
        {
          field: unitsCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_units_sold',
          expression: sum(unitsCol, tbl.name),
        },
      ],
      filters: groundedPlanFilters.length > 0 ? groundedPlanFilters : [],
      groupBy: [priorityCol],
      sort: [{ field: 'total_profit', direction: 'DESC' }],
      explanation: `Breaks down total profit, total revenue, profit margin %, and unit sales across each order priority level from ${tbl.name}.`,
      chartTypeSuggestion: 'bar',
      generatedBy: 'fallback',
    };
  }

  // -------------------------------------------------------------
  // 9. Multi-metric Comparison (e.g. Compare revenue and profit by region)
  // -------------------------------------------------------------
  if (q.includes('compare') && (q.includes('revenue') || q.includes('profit')) && (q.includes('region') || q.includes('country') || q.includes('item'))) {
    const tbl = primaryTable;
    const dimField = resolveDimension(tbl);
    const profitCol = resolveMetricColumn('profit', tbl.columns, 'profit');
    const revCol = resolveMetricColumn('revenue', tbl.columns, 'revenue');

    return {
      intent: 'comparison',
      entity: dimField,
      tables: [tbl.name],
      dimensions: [{ field: dimField, table: tbl.name, alias: dimField }],
      metrics: [
        {
          field: profitCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_profit',
          expression: sum(profitCol, tbl.name),
        },
        {
          field: revCol,
          table: tbl.name,
          aggregation: 'SUM',
          alias: 'total_revenue',
          expression: sum(revCol, tbl.name),
        },
      ],
      filters: groundedPlanFilters.length > 0 ? groundedPlanFilters : [],
      groupBy: [dimField],
      sort: [{ field: 'total_revenue', direction: 'DESC' }],
      explanation: `Compares total revenue and total profit across ${dimField} from ${tbl.name}.`,
      chartTypeSuggestion: 'bar',
      generatedBy: 'fallback',
    };
  }

  // -------------------------------------------------------------
  // 10. Intelligent Generic Matching for Arbitrary Uploaded Datasets
  // -------------------------------------------------------------
  let bestTable = tables[0];
  let bestDimension: string | null = null;
  let bestMetric: string | null = null;
  let bestDimScore = -1;
  let bestMetScore = -1;

  const candidateMetrics: { colName: string; tblName: string; score: number }[] = [];

  for (const tbl of tables) {
    for (const col of tbl.columns) {
      const colNameLower = col.name.toLowerCase();
      const colClean = colNameLower.replace(/_/g, ' ');

      // Helper to check stem matches
      const hasStemMatch = (word: string): boolean => {
        const w = word.toLowerCase().trim();
        if (!w || w.length < 2) return false;
        if (q.includes(w)) return true;
        if (w.endsWith('y') && q.includes(w.slice(0, -1) + 'ies')) return true;
        if (w.endsWith('ies') && q.includes(w.slice(0, -3) + 'y')) return true;
        if (w.endsWith('s') && q.includes(w.slice(0, -1))) return true;
        if (!w.endsWith('s') && q.includes(w + 's')) return true;
        return false;
      };

      // Dimension scoring
      if (col.sqliteType === 'TEXT' || col.inferredType === 'TEXT' || col.inferredType === 'DATE') {
        let score = 0;
        if (hasStemMatch(colNameLower) || hasStemMatch(colClean)) score += 10;
        const words = colClean.split(' ');
        words.forEach((w) => {
          if (w.length > 2 && hasStemMatch(w)) score += 5;
        });

        if (score > bestDimScore) {
          bestDimScore = score;
          bestDimension = col.name;
          bestTable = tbl;
        }
      }

      // Metric scoring
      if (!isIdColumn(col) && (col.sqliteType !== 'TEXT' || col.inferredType === 'INTEGER' || col.inferredType === 'REAL')) {
        let score = 0;
        if (hasStemMatch(colNameLower) || hasStemMatch(colClean)) score += 10;
        const words = colClean.split(' ');
        words.forEach((w) => {
          if (w.length > 2 && hasStemMatch(w)) score += 4;
        });
        if (colNameLower.includes('revenue') && (q.includes('revenue') || q.includes('sales'))) score += 8;
        if (colNameLower.includes('profit') && q.includes('profit')) score += 8;
        if (colNameLower.includes('cost') && q.includes('cost')) score += 8;
        if (colNameLower.includes('unit') && (q.includes('unit') || q.includes('quantity') || q.includes('volume'))) score += 6;
        if (colNameLower.includes('total') && q.includes('total')) score += 3;

        if (score > 0) {
          candidateMetrics.push({ colName: col.name, tblName: tbl.name, score });
        }

        if (score > bestMetScore) {
          bestMetScore = score;
          bestMetric = col.name;
          bestTable = tbl;
        }
      }
    }
  }

  // Extract any generic filters
  const genericFilters = extractGenericFilters(question, tables);
  const effectiveFilters = groundedPlanFilters.length > 0 ? groundedPlanFilters : genericFilters;

  // Prioritize Grounded Metric and Dimension if available
  if (grounding.groundedMetrics.length > 0 && !bestMetric) {
    bestMetric = grounding.groundedMetrics[0].sourceColumn;
    bestTable = tables.find((t) => t.name === grounding.groundedMetrics[0].table) || primaryTable;
  } else if (grounding.groundedMetrics.length > 0) {
    bestMetric = grounding.groundedMetrics[0].sourceColumn;
  }

  if (grounding.groundedDimensions.length > 0 && !bestDimension) {
    bestDimension = grounding.groundedDimensions[0].sourceColumn;
  } else if (grounding.groundedDimensions.length > 0) {
    bestDimension = grounding.groundedDimensions[0].sourceColumn;
  }

  // 10a. Global Aggregation (e.g. "What is total revenue?", "What is total profit?")
  const isGlobalAgg =
    (grounding.groundedDimensions.length === 0 && bestDimScore <= 0) &&
    !q.includes('by ') &&
    !q.includes('for each ') &&
    !q.includes('per ') &&
    !q.includes('breakdown') &&
    !q.includes('distribution') &&
    !q.includes('top') &&
    !q.includes('highest') &&
    !q.includes('lowest') &&
    !q.includes('least') &&
    !q.includes('worst') &&
    !q.startsWith('which ');

  if (bestMetric && isGlobalAgg) {
    const cleanMet = bestMetric.toLowerCase().replace(/[\s_]+/g, '_');
    const alias = cleanMet.startsWith('total_') ? cleanMet : `total_${cleanMet}`;
    return {
      intent: 'aggregation',
      entity: bestMetric,
      tables: [bestTable.name],
      dimensions: [],
      metrics: [
        {
          field: bestMetric,
          table: bestTable.name,
          aggregation: 'SUM',
          alias: alias,
          expression: sum(bestMetric, bestTable.name),
        },
      ],
      filters: effectiveFilters,
      groupBy: [],
      sort: [],
      explanation: `Calculates the total sum of ${bestMetric} across all records in ${bestTable.name}.`,
      chartTypeSuggestion: 'kpi',
      generatedBy: 'fallback',
    };
  }

  // 10b. Grouped / Dimension Ranking
  if (!bestDimension) {
    const textCol = bestTable.columns.find((c: any) => (c.sqliteType === 'TEXT' || c.inferredType === 'TEXT') && !isIdColumn(c));
    bestDimension = textCol ? textCol.name : bestTable.columns[0]?.name;
  }
  if (!bestMetric) {
    const numCol = bestTable.columns.find((c: any) => !isIdColumn(c) && (c.sqliteType !== 'TEXT' && (c.inferredType === 'INTEGER' || c.inferredType === 'REAL')));
    bestMetric = numCol ? numCol.name : bestTable.columns[1]?.name;
  }

  const isAsc = reqs.ranking?.direction === 'ASC' || q.includes('lowest') || q.includes('least') || q.includes('worst') || q.includes('bottom');
  const limitCount = reqs.limit !== undefined ? reqs.limit : (grounding.groundedLimit !== undefined ? grounding.groundedLimit : extractExplicitLimit(q));

  if (bestDimension && bestMetric) {
    const cleanMet = bestMetric.toLowerCase().replace(/[\s_]+/g, '_');
    const alias = cleanMet.startsWith('total_') ? cleanMet : `total_${cleanMet}`;
    return {
      intent: 'ranking',
      entity: bestDimension,
      tables: [bestTable.name],
      dimensions: [{ field: bestDimension, table: bestTable.name, alias: bestDimension }],
      metrics: [
        {
          field: bestMetric,
          table: bestTable.name,
          aggregation: 'SUM',
          alias: alias,
          expression: sum(bestMetric, bestTable.name),
        },
      ],
      filters: effectiveFilters,
      groupBy: [bestDimension],
      sort: [{ field: alias, direction: isAsc ? 'ASC' : 'DESC' }],
      limit: limitCount,
      explanation: `Calculates ${bestMetric} grouped by ${bestDimension} from table ${bestTable.name}, sorted ${isAsc ? 'ascending' : 'descending'}.`,
      chartTypeSuggestion: limitCount === 1 ? 'bar' : 'horizontal_bar',
      generatedBy: 'fallback',
    };
  }

  // Default record selection
  return {
    intent: 'detail',
    entity: bestTable.name,
    tables: [bestTable.name],
    dimensions: bestTable.columns.slice(0, 6).map((c: any) => ({ field: c.name, table: bestTable.name, alias: c.name })),
    metrics: [],
    filters: effectiveFilters,
    groupBy: [],
    sort: [],
    limit: 25,
    explanation: `Selects overview records from ${bestTable.name}.`,
    chartTypeSuggestion: 'table',
    generatedBy: 'fallback',
  };
}

/**
 * Builds the LLM prompt instructing Gemini to produce a structured QueryPlan JSON.
 */
export function buildQueryPlanPrompt(
  question: string,
  rawTables: TableSchema[],
  relationships: RelationshipCandidate[] = [],
): string {
  const schemaSummary = rawTables
    .map((t) => {
      const colDefs = t.columns
        .map((c: any) => `    - ${c.name} (${c.sqliteType}${c.inferredType !== c.sqliteType ? `, inferred ${c.inferredType}` : ''})`)
        .join('\n');
      return `Table: "${t.name}"\n  Columns:\n${colDefs}`;
    })
    .join('\n\n');

  const confirmedJoins = relationships.filter(rel => rel.confirmed)
    .map(rel => rel.sourceTable + '.' + rel.sourceColumn + ' -> ' + rel.targetTable + '.' + rel.targetColumn)
    .join('\n');

  return `You are an expert analytical SQL planner. You are planning a SQLite query to answer the user's natural language analytical question.

DATABASE SCHEMA:
${schemaSummary}

CONFIRMED RELATIONSHIPS:
${confirmedJoins || 'None'}

USER QUESTION:
"${question}"

CRITICAL INSTRUCTIONS:
1. Return ONLY a valid JSON object representing a QueryPlan. Do not include markdown code block backticks, conversational preamble, or explanations outside the JSON object.
2. Structure of QueryPlan:
{
  "intent": "ranking" | "trend" | "time_series" | "comparison" | "distribution" | "matrix" | "aggregation" | "detail",
  "entity": string (main entity being analyzed, e.g. "item_type", "order_month", "customer"),
  "tables": string[] (array of exact table names from the schema),
  "dimensions": [
    {
      "field": string (exact column name),
      "table": string (exact table name),
      "alias": string (readable snake_case identifier),
      "dateExtraction": "YEAR" | "MONTH" | "YEAR_MONTH" | "QUARTER" | "WEEK" | "DAY" (optional, for date columns)
    }
  ],
  "metrics": [
    {
      "field": string (exact column name),
      "table": string (exact table name),
      "aggregation": "SUM" | "AVG" | "COUNT" | "DISTINCT_COUNT" | "MIN" | "MAX" | "NONE",
      "alias": string (descriptive alias),
      "expression": object (optional typed expression tree for derived metrics)
    }
  ],
  "filters": [
    {
      "field": string (exact column name),
      "table": string,
      "operator": "=" | "!=" | ">" | ">=" | "<" | "<=" | "LIKE" | "IN" | "BETWEEN" | "IS NULL" | "IS NOT NULL" | "YEAR" | "MONTH" | "YEAR_MONTH",
      "value": string | number | array,
      "dateExtraction": "YEAR" | "MONTH" | "YEAR_MONTH" (optional)
    }
  ],
  "joins": [
    {
      "type": "INNER" | "LEFT",
      "fromTable": string,
      "fromColumn": string,
      "toTable": string,
      "toColumn": string
    }
  ],
  "groupBy": string[] (array of dimension aliases or fields),
  "sort": [
    {
      "field": string (metric alias or dimension alias),
      "direction": "ASC" | "DESC"
    }
  ],
  "limit": number | undefined (ONLY set a limit if user explicitly requests top/bottom N or single extreme. DO NOT set limit for general breakdown queries),
  "explanation": string (clear 1-2 sentence business explanation of what this query computes),
  "chartTypeSuggestion": "bar" | "horizontal_bar" | "line" | "area" | "pie" | "doughnut" | "scatter" | "bubble" | "radar" | "polar" | "heatmap" | "kpi" | "table"
}

3. Calculations:
   - Use only the confirmed relationships. Never add a table that has no join.
   - Never include SQL strings. Expression nodes use "type" values "column", "aggregate", "constant", "binary", "nullIf", or "round". For example {"type":"aggregate","function":"SUM","expression":{"type":"column","column":"total_revenue"}}.
   - If an explicit measure or time column cannot be resolved, leave the plan empty so the app can request clarification.
   - For period growth rate % (e.g. 2014 to 2015), set "periodComparison": { "type": "YoY", "metricField": "<metric_column>", "periodA": "2014", "periodB": "2015", "comparisonFormula": "growth_rate" } and include metric with alias "growth_rate_pct"
   - For period absolute difference (e.g. difference between 2014 and 2015), set "periodComparison": { "type": "YoY", "metricField": "<metric_column>", "periodA": "2014", "periodB": "2015", "comparisonFormula": "difference" } and include metric with alias "<metric_column>_diff"
   - For monthly trend, extract date with "dateExtraction": "YEAR_MONTH" and alias "order_month"
   - For order priority margin breakdown, include total_profit, total_revenue, and profit_margin grouped by order_priority
   - When no grouping is requested and user asks for total metrics, leave dimensions and groupBy empty and suggest "kpi" chart.

Produce the QueryPlan JSON now:`;
}

import providerManager from './providers/providerManager';
import { AIProvider } from './providers/types';

/**
 * Plans query with active AI Provider (Groq / OpenRouter), falling back to deterministic planning if unavailable or on error.
 */
export async function createQueryPlanWithAI(
  question: string,
  tables: (TableInfo | TableSchema)[],
  relationships?: any[],
  provider?: AIProvider
): Promise<QueryPlan> {
  const activeProvider = provider || providerManager.getActiveProvider();
  if (!activeProvider.hasApiKey()) {
    return createFallbackQueryPlan(question, tables, relationships);
  }

  const prompt = buildQueryPlanPrompt(question, tables, relationships);

  try {
    const res = await activeProvider.chatCompletion([
      {
        role: 'system',
        content: 'You are an expert analytical SQL planner. You produce ONLY valid JSON representing a structured QueryPlan for SQLite analytics.',
      },
      { role: 'user', content: prompt },
    ], {
      temperature: 0.1,
      responseFormat: { type: 'json_object' },
      timeoutMs: 25000,
    });

    const content = res.content.trim();
    const cleanContent = content.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim();
    let parsed = JSON.parse(cleanContent) as QueryPlan;
    parsed.generatedBy = activeProvider.providerType === 'groq' ? 'groq' : 'openrouter';

    // Normalize temporal comparison specifications and expressions
    parsed = normalizeTemporalQueryPlan(parsed, tables, question);

    const validation = validateQueryPlan(parsed, tables);
    if (!validation.isValid) {
      console.warn(`${activeProvider.providerType} plan validation issues:`, validation.errors);
      return createFallbackQueryPlan(question, tables, relationships);
    }

    return parsed;
  } catch (err: any) {
    console.warn(`${activeProvider.providerType} query plan failed, falling back to deterministic engine:`, err.message);
    return createFallbackQueryPlan(question, tables, relationships);
  }
}

/**
 * Backward compatibility alias for OpenRouter/Groq planner callers.
 */
export const createQueryPlanWithGroq = createQueryPlanWithAI;
export const createQueryPlanWithOpenRouter = createQueryPlanWithAI;

