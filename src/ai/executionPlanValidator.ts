import { currencyFromColumnName } from '../data/schemaAnalyzer';
import { isMonetaryColumn } from './insightsGenerator';
import type { RelationshipCandidate, TableSchema } from '../data/dataTypes';
import { isIdColumn, resolveMetricColumn } from './expressions/metricRegistry';
import type { SemanticRequirements } from './semanticExtractor';
import type { MetricExpression } from './expressions/metricExpression';
import type { QueryPlan } from './queryPlanner';

const aggregations = new Set(['SUM', 'AVG', 'COUNT', 'DISTINCT_COUNT', 'MIN', 'MAX', 'NONE']);
const comparisons = new Set(['=', '!=', '<>', '>', '>=', '<', '<=', 'LIKE', 'IN', 'BETWEEN', 'IS NULL', 'IS NOT NULL', 'YEAR', 'MONTH', 'YEAR_MONTH']);
const dateParts = new Set(['YEAR', 'MONTH', 'YEAR_MONTH', 'QUARTER', 'WEEK', 'DAY']);
const identifier = /^[A-Za-z0-9_][A-Za-z0-9_ ]*$/;
const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value);

export function validateExecutionPlan(
  plan: QueryPlan,
  schemas: TableSchema[],
  relationships: RelationshipCandidate[],
) {
  const fail = (message: string): never => { throw new Error(message); };
  const base = plan.tables[0];
  const schemasByName = new Map(schemas.map(schema => [schema.name, schema]));
  if (!schemasByName.has(base)) fail('The query refers to a table outside the dataset.');

  const external = plan.generatedBy !== 'fallback';
  const joined = new Set([base]);
  for (const join of plan.joins ?? []) {
    if (!joined.has(join.fromTable) || joined.has(join.toTable) ||
      (join.type && join.type !== 'INNER' && join.type !== 'LEFT')) {
      fail('The query plan has an unsupported join path.');
    }
    const confirmed = relationships.some(rel => rel.confirmed &&
      ((rel.sourceTable === join.fromTable && rel.sourceColumn === join.fromColumn &&
        rel.targetTable === join.toTable && rel.targetColumn === join.toColumn) ||
       (rel.targetTable === join.fromTable && rel.targetColumn === join.fromColumn &&
        rel.sourceTable === join.toTable && rel.sourceColumn === join.toColumn)));
    const target = schemasByName.get(join.toTable);
    const key = target?.columns.find(col => col.name === join.toColumn);
    const oneTargetPerKey = key && target &&
      (target.primaryKeys.length === 1 && target.primaryKeys[0] === key.name ||
       key.uniqueCount === target.rowCount);
    if (!confirmed || !oneTargetPerKey) {
      fail('The requested join could duplicate rows or uses an unconfirmed relationship.');
    }
    joined.add(join.toTable);
  }
  if (plan.tables.some(table => !joined.has(table))) fail('A requested table is missing a confirmed join.');

  function column(field: string, table = base, type?: 'numeric' | 'date') {
    const schemaColumn = joined.has(table) && schemasByName.get(table)?.columns.find(col => col.name === field);
    if (!schemaColumn) return fail(`Column "${table}.${field}" is outside the query's confirmed schema.`);
    if (type === 'numeric' && (!['INTEGER', 'REAL'].includes(schemaColumn.inferredType) || isIdColumn(schemaColumn))) {
      fail(`Column "${table}.${field}" is not numeric.`);
    }
    if (type === 'date' && !['DATE', 'TIMESTAMP'].includes(schemaColumn.inferredType)) {
      fail(`Column "${table}.${field}" is not a recognized date.`);
    }
  }

  const safeAlias = (value?: string) => {
    if (value !== undefined && !identifier.test(value)) fail('The query uses an unsupported output label.');
  };
  const safeValue = (value: unknown) => value === null || typeof value === 'string' || typeof value === 'boolean' || finite(value);

  function expression(node: MetricExpression) {
    switch (node.type) {
      case 'column':
        if (node.column !== '*') column(node.column, node.table);
        break;
      case 'strftime':
        if (!/^%[Ymd](?:-%[Ymd]){0,2}$/.test(node.format) && external) fail('The plan uses an unsupported date format.');
        column(node.column, node.table, 'date');
        break;
      case 'aggregate':
        if (!aggregations.has(node.function)) fail('Unsupported aggregation.');
        if (node.expression.type === 'column') {
          const ref = node.expression;
          if (ref.column === '*') {
            if (node.function !== 'COUNT') fail('Only COUNT supports all rows.');
          } else {
            column(ref.column, ref.table, ['SUM', 'AVG'].includes(node.function) ? 'numeric' : undefined);
          }
        } else {
          expression(node.expression);
        }
        break;
      case 'binary':
        if (!['+', '-', '*', '/'].includes(node.operator)) fail('Unsupported arithmetic operator.');
        expression(node.left);
        expression(node.right);
        break;
      case 'constant':
        if (!finite(node.value)) fail('Invalid numeric constant.');
        break;
      case 'nullIf':
        expression(node.expression);
        if (typeof node.nullValue === 'number') {
          if (!finite(node.nullValue)) fail('Invalid numeric constant.');
        } else {
          expression(node.nullValue);
        }
        break;
      case 'round':
        if (!Number.isInteger(node.decimals) || node.decimals < 0 || node.decimals > 15) fail('Unsupported rounding precision.');
        expression(node.expression);
        break;
      case 'caseWhen':
      case 'subquery':
      case 'windowLag':
        if (external) fail('Cloud plans must use structured analytical expressions.');
        break;
      default:
        fail('Unsupported metric expression.');
    }
  }

  for (const dimension of plan.dimensions) {
    if (dimension.dateExtraction && !dateParts.has(dimension.dateExtraction)) fail('Unsupported time grouping.');
    column(dimension.field, dimension.table, dimension.dateExtraction ? 'date' : undefined);
    safeAlias(dimension.alias);
  }
  for (const metric of plan.metrics) {
    safeAlias(metric.alias);
    if (metric.customExpression && external) fail('Cloud plans must use structured analytical expressions.');
    if (metric.aggregation && !aggregations.has(metric.aggregation)) fail('Unsupported aggregation.');
    if (metric.field && metric.field !== '*') {
      column(metric.field, metric.table, metric.aggregation === 'SUM' || metric.aggregation === 'AVG' ? 'numeric' : undefined);
    }
    if (metric.field === '*' && metric.aggregation !== 'COUNT') fail('Only COUNT supports all rows.');
    if (metric.expression) expression(metric.expression);
  }

  for (const filter of plan.filters) {
    if (!comparisons.has(filter.operator)) fail('Unsupported filter operator.');
    if (filter.dateExtraction && !dateParts.has(filter.dateExtraction)) fail('Unsupported date filter.');
    const typedDate = filter.dateExtraction || ['YEAR', 'MONTH', 'YEAR_MONTH'].includes(filter.operator);
    column(filter.field, filter.table, typedDate ? 'date' : undefined);
    if (filter.operator === 'IS NULL' || filter.operator === 'IS NOT NULL') continue;
    const isList = filter.operator === 'IN' || filter.operator === 'BETWEEN';
    if (isList) {
      if (!Array.isArray(filter.value) || !filter.value.length ||
          !filter.value.every((item: unknown) => item !== null && safeValue(item)) ||
          (filter.operator === 'BETWEEN' && filter.value.length !== 2)) fail('Unsupported filter values.');
    } else if (filter.value == null || !safeValue(filter.value)) {
      fail('Unsupported filter value.');
    }
  }
  const dimensionFields = plan.dimensions.flatMap(dimension => [
    dimension.alias,
    dimension.field,
    (dimension.table ?? base) + '.' + dimension.field,
  ]);
  const outputFields = [...dimensionFields, ...plan.metrics.flatMap(metric => [metric.alias, metric.field])];
  for (const group of plan.groupBy) {
    if (!dimensionFields.includes(group) || !group.split('.').every(part => identifier.test(part))) {
      fail('The grouping must match a selected dimension.');
    }
  }
  const aggregate = plan.metrics.some(metric => Boolean(metric.expression || metric.customExpression ||
    (metric.aggregation && metric.aggregation !== 'NONE')));
  if (aggregate && plan.dimensions.length && !plan.groupBy.length) fail('An aggregate needs a group for every selected dimension.');
  const outputLabels = [
    ...plan.dimensions.map(dimension => dimension.alias ?? dimension.field),
    ...plan.metrics.map(metric => metric.alias ?? metric.field).filter(label => label !== undefined),
  ].map(label => label.toLowerCase());
  if (new Set(outputLabels).size !== outputLabels.length) fail('Output column names must be unique.');
  if (plan.groupBy.length && plan.dimensions.some(dimension =>
    ![dimension.alias, dimension.field, (dimension.table ?? base) + '.' + dimension.field]
      .some(field => field && plan.groupBy.includes(field))
  )) {
    fail('All selected dimensions must have a matching group.');
  }
  for (const sort of plan.sort) {
    if (!outputFields.includes(sort.field) || !sort.field.split('.').every(part => identifier.test(part)) ||
        !['ASC', 'DESC'].includes(sort.direction)) fail('Unsupported sort field.');
  }
  for (const having of plan.having ?? []) {
    safeAlias(having.metricAlias);
    if (!['>', '>=', '<', '<=', '=', '!='].includes(having.operator) || !finite(having.value)) {
      fail('Unsupported aggregate filter.');
    }
  }
  if (plan.periodComparison) {
    if (plan.periodComparison.dateField) column(plan.periodComparison.dateField, base, 'date');
    if (plan.periodComparison.metricField) column(plan.periodComparison.metricField, base, 'numeric');
  }
  if (plan.limit !== undefined && (!Number.isSafeInteger(plan.limit) || plan.limit < 1)) fail('Invalid result limit.');
}

/** Confirms the source of explicit measures independently of their result aliases. */
export function validateRequestedMeasures(
  question: string,
  requirements: SemanticRequirements,
  plan: QueryPlan,
  schemas: TableSchema[],
) {
  const requested = question.toLowerCase();
  const aggregation = /\b(?:average|avg|mean)\b/.test(requested) ? 'AVG'
    : /\b(?:count of|number of|how many|order count)\b/.test(requested) ? 'COUNT'
    : /\bminimum\b/.test(requested) ? 'MIN'
    : /\bmaximum\b/.test(requested) ? 'MAX' : undefined;
  const usingDerivedMetric = requirements.metrics.some(metric => metric.isDerived);
  if (aggregation && !usingDerivedMetric && !plan.periodComparison && !plan.metrics.some(metric =>
    metric.expression?.type === 'aggregate' ? metric.expression.function === aggregation : metric.aggregation === aggregation)) {
    throw new Error('The plan could not match the requested aggregation. Try naming the numeric column and operation.');
  }

  const columnMatches = (concept: string, field?: string, table = plan.tables[0]) => {
    const schema = schemas.find(candidate => candidate.name === table);
    if (!schema || !field) return false;
    const category = concept === 'units_sold' ? 'units' : concept;
    const match = resolveMetricColumn(concept, schema.columns, category, true);
    return match !== '' && match === field;
  };

  for (const metric of requirements.metrics) {
    if (metric.isDerived || metric.normalizedConcept === 'custom') continue;
    const concept = metric.normalizedConcept;
    if (concept === 'count') {
      if (plan.metrics.some(item => item.aggregation === 'COUNT' || item.aggregation === 'DISTINCT_COUNT')) continue;
    } else if (columnMatches(concept, plan.periodComparison?.metricField) || plan.metrics.some(item => {
      if (!item.expression) return columnMatches(concept, item.field, item.table);
      const source = item.expression.type === 'aggregate' ? item.expression.expression : item.expression;
      return source.type === 'column' && columnMatches(concept, source.column, source.table ?? item.table);
    })) {
      continue;
    }
    throw new Error('Could not identify a supported column for ' + concept.replaceAll('_', ' ') + '. Specify its exact name.');
  }

  const grouping = requested.match(/\b(?:by|for each)\s+([^?]+)$/);
  const rankingByMeasure = /\b(?:rank|top|bottom|highest|lowest|most)\b/.test(requested.slice(0, grouping?.index));
  if (grouping && !rankingByMeasure && !requirements.time?.isComparison) {
    const normalize = (value: string) => value.replace(/[^a-z0-9]+/g, ' ').trim();
    const namedGroup = normalize(grouping[1].split(/\s+(?:in|for|where|during|with|from|using)\s+/)[0]);
    const hasGrouping = plan.dimensions.some(dimension => {
      const schema = schemas.find(table => table.name === (dimension.table ?? plan.tables[0]));
      const column = schema?.columns.find(col => col.name === dimension.field);
      return [dimension.field, dimension.alias, column?.originalName].some(value => {
        const name = normalize(value?.toLowerCase() ?? '');
        return name !== '' && [name, name + 's'].includes(namedGroup);
      });
    });
    if (!hasGrouping && !requirements.dimensions.length && !usingDerivedMetric) {
      throw new Error('The requested grouping could not be grounded in a column. Specify its exact name.');
    }
  }

  if (/\bwhere\b/.test(requested) && plan.filters.length === 0) {
    throw new Error('The plan could not resolve the requested filter.');
  }

  if (requirements.dimensions.some(dimension => dimension.suggestedConcept === 'month') && !requirements.time?.isComparison &&
      !plan.dimensions.some(dimension => dimension.dateExtraction === 'YEAR_MONTH' || dimension.dateExtraction === 'MONTH')) {
    throw new Error('The plan could not identify a monthly grouping. Specify the date column.');
  }

  if (/\b(?:order trend|monthly orders|monthly order count)\b/.test(requested) &&
      !plan.metrics.some(metric => metric.aggregation === 'COUNT' || metric.aggregation === 'DISTINCT_COUNT')) {
    throw new Error('The plan could not count orders by order date.');
  }
}

export function validateCurrencyScope(plan: QueryPlan, currencyCodes?: string[]) {
  if (!currencyCodes || (currencyCodes.length < 2 && !currencyCodes.includes('unknown'))) return;

  const unsafeMetric = plan.metrics.some(metric => {
    if (metric.aggregation === 'COUNT' || metric.aggregation === 'DISTINCT_COUNT' || metric.aggregation === 'NONE') return false;
    if (metric.customExpression || (metric.expression && metric.expression.type !== 'aggregate')) return true;
    const field = metric.expression?.type === 'aggregate' && metric.expression.expression.type === 'column'
      ? metric.expression.expression.column : metric.field;
    return (metric.unit === 'currency' || isMonetaryColumn(field ?? metric.alias ?? '')) &&
      (!field || !currencyFromColumnName(field));
  });
  if (unsafeMetric || plan.periodComparison) {
    throw new Error('This dataset contains mixed or unknown currencies. Use an amount column with a single currency or convert the values to one currency before uploading.');
  }
}
