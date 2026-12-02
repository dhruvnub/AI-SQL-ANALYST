import { TableSchema } from '../data/dataTypes';
import { SemanticRequirements } from './semanticExtractor';
import { GroundingResult, groundSemanticRequirements } from './schemaGrounding';
import { QueryPlan } from './queryPlanner';

export interface FidelityViolation {
  code:
    | 'MISSING_FILTER'
    | 'MISSING_METRIC'
    | 'MISSING_DIMENSION'
    | 'MISSING_TIME_CONSTRAINT'
    | 'MISSING_LIMIT'
    | 'UNRESOLVED_FIELD'
    | 'AMBIGUOUS_QUERY'
    | 'INVALID_PERIOD'
    | 'SEMANTIC_SUBSTITUTION';
  message: string;
  expected: string;
  actual?: string;
}

export interface SemanticFidelityReport {
  isFidelityGuaranteed: boolean;
  canExecute: boolean;
  violations: FidelityViolation[];
  groundingResult: GroundingResult;
  failureType?: 'CLARIFICATION_REQUIRED' | 'UNRESOLVED_FIELD' | 'INVALID_PERIOD' | 'FIDELITY_FAILURE';
  userMessage?: string;
}

/**
 * Pre-compilation Semantic Fidelity Gate.
 * Compares extracted/grounded user requirements against the generated QueryPlan.
 * NEVER allows unfaithful, dropped, or guessed queries to compile into SQL.
 */
export function validateSemanticFidelity(
  requirements: SemanticRequirements,
  plan: QueryPlan | null,
  tables: TableSchema[]
): SemanticFidelityReport {
  const grounding = groundSemanticRequirements(requirements, tables);
  const violations: FidelityViolation[] = [];

  // 1. Ambiguity Check
  if (grounding.status === 'AMBIGUOUS') {
    return {
      isFidelityGuaranteed: false,
      canExecute: false,
      violations: [
        {
          code: 'AMBIGUOUS_QUERY',
          message: grounding.diagnosticMessage || 'Ambiguous query requires clarification.',
          expected: 'Explicit metric definition',
        },
      ],
      groundingResult: grounding,
      failureType: 'CLARIFICATION_REQUIRED',
      userMessage: grounding.clarificationPrompt,
    };
  }

  // 2. Unresolved Entity / Missing Field Check
  if (grounding.status === 'UNRESOLVED_FIELD') {
    return {
      isFidelityGuaranteed: false,
      canExecute: false,
      violations: [
        {
          code: 'UNRESOLVED_FIELD',
          message: grounding.diagnosticMessage || `Requested field "${grounding.missingField}" does not exist in dataset schema.`,
          expected: grounding.missingField || 'Valid schema column',
        },
      ],
      groundingResult: grounding,
      failureType: 'UNRESOLVED_FIELD',
      userMessage: grounding.diagnosticMessage,
    };
  }

  // 3. Invalid Period Check
  if (grounding.status === 'INVALID_PERIOD') {
    return {
      isFidelityGuaranteed: false,
      canExecute: false,
      violations: [
        {
          code: 'INVALID_PERIOD',
          message: grounding.diagnosticMessage || 'Requested period is out of range for this dataset.',
          expected: 'Valid dataset date range',
        },
      ],
      groundingResult: grounding,
      failureType: 'INVALID_PERIOD',
      userMessage: grounding.diagnosticMessage,
    };
  }

  if (!plan) {
    return {
      isFidelityGuaranteed: false,
      canExecute: false,
      violations: [
        {
          code: 'SEMANTIC_SUBSTITUTION',
          message: 'No QueryPlan generated.',
          expected: 'Valid QueryPlan',
        },
      ],
      groundingResult: grounding,
      failureType: 'FIDELITY_FAILURE',
      userMessage: 'Failed to construct a valid query plan.',
    };
  }

  // 4. Verify Every Grounded Filter Exists in QueryPlan
  for (const gf of grounding.groundedFilters) {
    if (gf.operator === 'YEAR') {
      const yearStr = String(gf.value);
      const hasYearFilter = plan.filters?.some(
        (f) =>
          (f.operator === 'YEAR' || (f.dateExtraction === 'YEAR' && f.operator === '=')) &&
          f.field.toLowerCase() === gf.sourceColumn.toLowerCase() &&
          (f.table ?? plan.tables[0]) === gf.table &&
          String(f.value) === yearStr
      );
      const hasPeriodComparisonYear =
        plan.periodComparison?.periodA === yearStr ||
        plan.periodComparison?.periodB === yearStr ||
        plan.periodComparison?.currentPeriod === yearStr ||
        plan.periodComparison?.previousPeriod === yearStr;

      if (!hasYearFilter && !hasPeriodComparisonYear) {
        violations.push({
          code: 'MISSING_TIME_CONSTRAINT',
          message: `Query plan omitted the requested temporal filter for year "${yearStr}".`,
          expected: `Year constraint = ${yearStr}`,
          actual: 'None',
        });
      }
      continue;
    }

    // Categorical / value filters (e.g. Region = Europe, Channel = Online)
    const filterFound = plan.filters?.some((f) => {
      const colMatches =
        f.field.toLowerCase() === gf.sourceColumn.toLowerCase() ||
        f.field.toLowerCase().replace(/_/g, ' ') === gf.sourceColumn.toLowerCase().replace(/_/g, ' ');
      const valMatches =
        String(f.value).toLowerCase() === String(gf.value).toLowerCase() ||
        (Array.isArray(f.value) && f.value.some((v) => String(v).toLowerCase() === String(gf.value).toLowerCase()));
      const sameOperator = f.operator === gf.operator ||
        (['!=', '<>'].includes(f.operator) && ['!=', '<>'].includes(gf.operator));
      return colMatches && valMatches && sameOperator && (f.table ?? plan.tables[0]) === gf.table;
    });

    if (!filterFound) {
      violations.push({
        code: 'MISSING_FILTER',
        message: `Query plan omitted the explicit constraint: ${gf.sourceColumn} = "${gf.value}".`,
        expected: `${gf.sourceColumn} = ${gf.value}`,
        actual: 'Dropped from query plan',
      });
    }
  }

  // 5. Verify Every Grounded Metric Exists in QueryPlan
  for (const gm of grounding.groundedMetrics) {
    const isCoveredByPeriodComparison = Boolean(
      plan.periodComparison && (
        plan.periodComparison.metricField?.toLowerCase() === gm.sourceColumn.toLowerCase() ||
        plan.periodComparison.metricField?.toLowerCase() === gm.concept.toLowerCase() ||
        plan.periodComparison.metricField?.toLowerCase().replace(/_/g, ' ') === gm.concept.toLowerCase().replace(/_/g, ' ') ||
        gm.concept.toLowerCase().includes('growth') ||
        gm.concept.toLowerCase().includes('change') ||
        gm.concept.toLowerCase().includes('rate') ||
        gm.alias.toLowerCase().includes('growth') ||
        (gm.isDerived && (plan.periodComparison.comparisonFormula === 'growth_rate' || plan.periodComparison.type === 'YoY'))
      )
    );

    const metricFound = isCoveredByPeriodComparison || plan.metrics?.some((m) => {
      if (gm.isDerived) {
        const aliasLower = m.alias?.toLowerCase() || '';
        const derivedLower = m.derivedType?.toLowerCase() || '';
        const exprLower = m.customExpression?.toLowerCase() || '';
        const conceptLower = gm.concept.toLowerCase();
        const aliasClean = gm.alias.toLowerCase();

        return (
          aliasLower === aliasClean ||
          derivedLower === conceptLower ||
          aliasLower.includes(conceptLower) ||
          aliasLower.includes(aliasClean) ||
          exprLower.includes(conceptLower) ||
          exprLower.includes(aliasClean) ||
          (conceptLower === 'profit_margin' && (aliasLower.includes('margin') || exprLower.includes('margin'))) ||
          (conceptLower === 'revenue_per_unit' && (aliasLower.includes('revenue_per_unit') || aliasLower.includes('unit') || exprLower.includes('units_sold')))
        );
      }

      return (
        m.field?.toLowerCase() === gm.sourceColumn.toLowerCase() ||
        m.alias?.toLowerCase() === gm.alias.toLowerCase() ||
        m.alias?.toLowerCase().includes(gm.concept.toLowerCase()) ||
        (m.customExpression && m.customExpression.toLowerCase().includes(gm.sourceColumn.toLowerCase()))
      );
    });

    if (!metricFound) {
      violations.push({
        code: 'MISSING_METRIC',
        message: `Query plan omitted the requested metric: "${gm.concept}".`,
        expected: `Metric "${gm.concept}" (${gm.sourceColumn})`,
        actual: 'Dropped from query plan',
      });
    }
  }

  // 6. Verify Every Grounded Dimension Exists in QueryPlan
  for (const gd of grounding.groundedDimensions) {
    const dimFound = plan.dimensions?.some(
      (d) =>
        d.field.toLowerCase() === gd.sourceColumn.toLowerCase() ||
        d.alias?.toLowerCase() === gd.alias.toLowerCase() ||
        d.field.toLowerCase().replace(/_/g, ' ') === gd.sourceColumn.toLowerCase().replace(/_/g, ' ')
    );

    if (!dimFound) {
      violations.push({
        code: 'MISSING_DIMENSION',
        message: `Query plan omitted the requested grouping/dimension: "${gd.sourceColumn}".`,
        expected: `Dimension "${gd.sourceColumn}"`,
        actual: 'Dropped from query plan',
      });
    }
  }

  // 7. Verify Limit Preservation
  const expectedLimit = grounding.groundedLimit !== undefined && grounding.groundedLimit !== null ? grounding.groundedLimit : undefined;
  const actualPlanLimit = plan.limit !== undefined && plan.limit !== null ? plan.limit : undefined;

  if (expectedLimit !== undefined && actualPlanLimit !== expectedLimit) {
    violations.push({
      code: 'MISSING_LIMIT',
      message: `Query plan limit (${actualPlanLimit ?? 'None'}) does not match the user's requested limit (${expectedLimit}).`,
      expected: `LIMIT ${expectedLimit}`,
      actual: actualPlanLimit !== undefined ? `LIMIT ${actualPlanLimit}` : 'No LIMIT',
    });
  }

  const isFidelityGuaranteed = violations.length === 0;

  return {
    isFidelityGuaranteed,
    canExecute: isFidelityGuaranteed,
    violations,
    groundingResult: grounding,
    failureType: isFidelityGuaranteed ? undefined : 'FIDELITY_FAILURE',
    userMessage: isFidelityGuaranteed
      ? undefined
      : `The query plan does not represent all explicit constraints from the question: ${violations.map((v) => v.message).join(' ')}`,
  };
}
