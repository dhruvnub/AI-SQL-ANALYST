import { TableSchema, ColumnSchema } from '../data/dataTypes';
import {
  SemanticRequirements,
  ExtractedMetricRequirement,
  ExtractedDimensionRequirement,
  ExtractedFilterRequirement,
} from './semanticExtractor';
import { resolveMetricColumn, resolveDateColumn, isIdColumn } from './expressions/metricRegistry';

export type GroundingStatus =
  | 'READY'
  | 'AMBIGUOUS'
  | 'UNRESOLVED_FIELD'
  | 'INVALID_PERIOD'
  | 'UNSUPPORTED_REQUIREMENT';

export interface GroundedMetric {
  concept: string;
  sourceColumn: string;
  table: string;
  alias: string;
  isDerived?: boolean;
}

export interface GroundedDimension {
  concept: string;
  sourceColumn: string;
  table: string;
  alias: string;
}

export interface GroundedFilter {
  sourceColumn: string;
  table: string;
  operator: string;
  value: any;
  dateExtraction?: string;
  rawTerm: string;
}

export interface GroundedTime {
  dateColumn: string;
  table: string;
  intent: 'order' | 'ship' | 'created' | 'general';
  year?: string;
  years?: string[];
  isComparison?: boolean;
}

export interface GroundingResult {
  status: GroundingStatus;
  primaryTable: TableSchema;
  groundedMetrics: GroundedMetric[];
  groundedDimensions: GroundedDimension[];
  groundedFilters: GroundedFilter[];
  groundedTime?: GroundedTime;
  groundedRanking?: {
    metricField: string;
    direction: 'ASC' | 'DESC';
  };
  groundedLimit?: number;
  diagnosticMessage?: string;
  clarificationPrompt?: string;
  clarificationOptions?: string[];
  missingField?: string;
}

/**
 * Grounds extracted semantic requirements strictly against the active database schema.
 */
export function groundSemanticRequirements(
  requirements: SemanticRequirements,
  tables: TableSchema[]
): GroundingResult {
  if (!tables || tables.length === 0) {
    return {
      status: 'UNSUPPORTED_REQUIREMENT',
      primaryTable: { name: '', originalName: '', rowCount: 0, columnCount: 0, primaryKeys: [], foreignKeys: [], columns: [] },
      groundedMetrics: [],
      groundedDimensions: [],
      groundedFilters: [],
      diagnosticMessage: 'No active dataset tables available in the current context.',
    };
  }

  const primaryTable = tables[0];
  const columns = primaryTable.columns;

  // -------------------------------------------------------------
  // 1. Check for Ambiguity
  // -------------------------------------------------------------
  if (requirements.ambiguity.isAmbiguous) {
    return {
      status: 'AMBIGUOUS',
      primaryTable,
      groundedMetrics: [],
      groundedDimensions: [],
      groundedFilters: [],
      diagnosticMessage: requirements.ambiguity.clarificationPrompt,
      clarificationPrompt: requirements.ambiguity.clarificationPrompt,
      clarificationOptions: requirements.ambiguity.options,
    };
  }

  // -------------------------------------------------------------
  // 2. Check for Unresolved Entities (e.g. "salesperson")
  // -------------------------------------------------------------
  if (requirements.unresolvedEntities.length > 0) {
    const unres = requirements.unresolvedEntities[0];
    return {
      status: 'UNRESOLVED_FIELD',
      primaryTable,
      groundedMetrics: [],
      groundedDimensions: [],
      groundedFilters: [],
      diagnosticMessage: unres.explanation,
      missingField: unres.unresolvedTerm,
    };
  }

  // -------------------------------------------------------------
  // 3. Ground Date Column & Temporal Requirements
  // -------------------------------------------------------------
  let groundedTime: GroundedTime | undefined;
  if (requirements.time) {
    let dateColName: string;
    if (requirements.time.dateTypeIntent === 'ship') {
      const shipCol = columns.find((c) => c.name.toLowerCase().includes('ship'));
      if (shipCol) {
        dateColName = shipCol.name;
      } else {
        dateColName = resolveDateColumn(columns);
      }
    } else {
      dateColName = resolveDateColumn(columns);
    }

    // Verify temporal bounds
    const dateCol = columns.find((c) => c.name.toLowerCase() === dateColName.toLowerCase()) as (ColumnSchema & { availableYears?: string[] }) | undefined;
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
      const yearsToCheck = requirements.time.years || (requirements.time.year ? [requirements.time.year] : []);
      const outOfRange = yearsToCheck.filter((y) => /^\d{4}$/.test(y) && !availableYears.includes(y));
      if (outOfRange.length > 0) {
        const sortedYears = [...availableYears].sort();
        const minYear = sortedYears[0];
        const maxYear = sortedYears[sortedYears.length - 1];
        return {
          status: 'INVALID_PERIOD',
          primaryTable,
          groundedMetrics: [],
          groundedDimensions: [],
          groundedFilters: [],
          diagnosticMessage: `The dataset contains data from ${minYear}–${maxYear}. Requested period "${outOfRange.join(', ')}" is out of range and cannot be calculated.`,
        };
      }
    }

    groundedTime = {
      dateColumn: dateColName,
      table: primaryTable.name,
      intent: requirements.time.dateTypeIntent || 'order',
      year: requirements.time.year,
      years: requirements.time.years,
      isComparison: requirements.time.isComparison,
    };
  }

  // -------------------------------------------------------------
  // 4. Ground Dimensions
  // -------------------------------------------------------------
  const groundedDimensions: GroundedDimension[] = [];
  for (const dimReq of requirements.dimensions) {
    let matchedCol: ColumnSchema | undefined;

    if (dimReq.suggestedConcept === 'item_type') {
      matchedCol = columns.find((c) => c.name.toLowerCase().includes('item') || c.name.toLowerCase().includes('product') || c.name.toLowerCase().includes('category'));
    } else if (dimReq.suggestedConcept === 'country') {
      matchedCol = columns.find((c) => c.name.toLowerCase().includes('country'));
    } else if (dimReq.suggestedConcept === 'region') {
      matchedCol = columns.find((c) => c.name.toLowerCase().includes('region') || c.name.toLowerCase().includes('area'));
    } else if (dimReq.suggestedConcept === 'sales_channel') {
      matchedCol = columns.find((c) => c.name.toLowerCase().includes('channel'));
    } else if (dimReq.suggestedConcept === 'order_priority') {
      matchedCol = columns.find((c) => c.name.toLowerCase().includes('priority'));
    } else if (dimReq.suggestedConcept === 'month' || dimReq.suggestedConcept === 'quarter') {
      const dateCol = resolveDateColumn(columns);
      matchedCol = columns.find((c) => c.name.toLowerCase() === dateCol.toLowerCase());
    } else {
      const cleanTerm = dimReq.rawTerm.toLowerCase().replace(/[_\s]+/g, '');
      matchedCol = columns.find((c) => c.name.toLowerCase().replace(/[_\s]+/g, '').includes(cleanTerm));
    }

    if (matchedCol) {
      groundedDimensions.push({
        concept: dimReq.suggestedConcept || matchedCol.name,
        sourceColumn: matchedCol.name,
        table: primaryTable.name,
        alias: dimReq.suggestedConcept === 'month' ? 'order_month' : matchedCol.name,
      });
    }
  }

  // -------------------------------------------------------------
  // 5. Ground Metrics
  // -------------------------------------------------------------
  const groundedMetrics: GroundedMetric[] = [];
  for (const metReq of requirements.metrics) {
    if (metReq.normalizedConcept === 'profit_margin') {
      groundedMetrics.push({
        concept: 'profit_margin',
        sourceColumn: 'profit_margin',
        table: primaryTable.name,
        alias: 'profit_margin',
        isDerived: true,
      });
    } else if (metReq.normalizedConcept === 'revenue_per_unit' || metReq.normalizedConcept === 'average_selling_price') {
      groundedMetrics.push({
        concept: 'revenue_per_unit',
        sourceColumn: 'revenue_per_unit',
        table: primaryTable.name,
        alias: 'revenue_per_unit',
        isDerived: true,
      });
    } else if (metReq.normalizedConcept === 'percentage_of_total') {
      groundedMetrics.push({
        concept: 'percentage_of_total',
        sourceColumn: 'percentage_of_total',
        table: primaryTable.name,
        alias: 'percentage_of_total',
        isDerived: true,
      });
    } else if (metReq.normalizedConcept === 'growth') {
      groundedMetrics.push({
        concept: 'growth_rate_pct',
        sourceColumn: 'growth_rate_pct',
        table: primaryTable.name,
        alias: 'growth_rate_pct',
        isDerived: true,
      });
    } else if (metReq.normalizedConcept === 'difference') {
      groundedMetrics.push({
        concept: 'difference',
        sourceColumn: 'difference',
        table: primaryTable.name,
        alias: 'difference',
        isDerived: true,
      });
    } else if (metReq.normalizedConcept === 'ratio') {
      groundedMetrics.push({
        concept: 'ratio',
        sourceColumn: 'ratio',
        table: primaryTable.name,
        alias: 'ratio',
        isDerived: true,
      });
    } else {
      const colName = resolveMetricColumn(metReq.normalizedConcept, columns, metReq.normalizedConcept);
      if (colName) {
        const cleanCol = colName.toLowerCase().replace(/[\s_]+/g, '_');
        const alias = cleanCol.startsWith('total_') ? cleanCol : `total_${cleanCol}`;
        groundedMetrics.push({
          concept: metReq.normalizedConcept,
          sourceColumn: colName,
          table: primaryTable.name,
          alias: alias,
        });
      }
    }
  }

  // Default metric if none was explicitly extracted
  if (groundedMetrics.length === 0) {
    const defaultCol = resolveMetricColumn('revenue', columns, 'revenue');
    const cleanDef = defaultCol.toLowerCase().replace(/[\s_]+/g, '_');
    const alias = cleanDef.startsWith('total_') ? cleanDef : `total_${cleanDef}`;
    groundedMetrics.push({
      concept: 'revenue',
      sourceColumn: defaultCol,
      table: primaryTable.name,
      alias: alias,
    });
  }

  // -------------------------------------------------------------
  // 6. Ground Filters (Categorical Values, Numerical Conditions, Year)
  // -------------------------------------------------------------
  const groundedFilters: GroundedFilter[] = [];

  for (const filt of requirements.filters) {
    let resolvedCol: ColumnSchema | undefined;

    if (filt.operator === 'YEAR') {
      const dateCol = resolveDateColumn(columns);
      groundedFilters.push({
        sourceColumn: dateCol,
        table: primaryTable.name,
        operator: 'YEAR',
        value: filt.value,
        dateExtraction: 'YEAR',
        rawTerm: filt.rawTerm,
      });
      continue;
    }

    if (filt.fieldCandidate) {
      resolvedCol = columns.find((c) =>
        c.name.toLowerCase() === filt.fieldCandidate?.toLowerCase() ||
        c.name.toLowerCase().replace(/_/g, ' ') === filt.fieldCandidate?.toLowerCase() ||
        c.name.toLowerCase().replace(/\s+/g, '_') === filt.fieldCandidate?.toLowerCase()
      );
    }

    if (!resolvedCol && typeof filt.value === 'string') {
      // Find text column containing this sample value
      const targetVal = String(filt.value).toLowerCase();
      resolvedCol = columns.find((c) => {
        if (c.sqliteType === 'TEXT' || c.inferredType === 'TEXT') {
          return c.sampleValues?.some((sv) => String(sv).toLowerCase() === targetVal);
        }
        return false;
      });
    }

    if (resolvedCol) {
      groundedFilters.push({
        sourceColumn: resolvedCol.name,
        table: primaryTable.name,
        operator: filt.operator,
        value: filt.value,
        dateExtraction: filt.dateExtraction,
        rawTerm: filt.rawTerm,
      });
    }
  }

  // -------------------------------------------------------------
  // 7. Ground Ranking & Limit
  // -------------------------------------------------------------
  let groundedRanking: { metricField: string; direction: 'ASC' | 'DESC' } | undefined;
  if (requirements.ranking) {
    const targetMetric = groundedMetrics[0]?.alias || groundedMetrics[0]?.sourceColumn || 'total_revenue';
    groundedRanking = {
      metricField: targetMetric,
      direction: requirements.ranking.direction,
    };
  }

  return {
    status: 'READY',
    primaryTable,
    groundedMetrics,
    groundedDimensions,
    groundedFilters,
    groundedTime,
    groundedRanking,
    groundedLimit: requirements.limit,
  };
}
