import type { ColumnSchema, RelationshipCandidate, TableSchema } from '../data/dataTypes';
import { isIdColumn } from './expressions/metricRegistry';
import type { QueryPlan, QueryPlanDimension, QueryPlanJoin, QueryPlanMetric } from './queryPlanner';

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const numeric = (column: ColumnSchema) => !isIdColumn(column) && ['INTEGER', 'REAL'].includes(column.inferredType);
const named = (column: ColumnSchema, name: string) =>
  normalize(column.name) === name || normalize(column.originalName) === name;

function aggregatePlan(
  table: string,
  metric: QueryPlanMetric,
  dimension?: QueryPlanDimension,
  joins: QueryPlanJoin[] = [],
): QueryPlan {
  const group = dimension?.alias ?? dimension?.field;
  const metrics = [{ table, ...metric }];
  return {
    intent: 'aggregation',
    tables: [table, ...joins.map(join => join.toTable)],
    metrics,
    dimensions: dimension ? [dimension] : [],
    filters: [],
    joins,
    groupBy: group ? [group] : [],
    sort: group ? [{ field: metric.alias!, direction: 'DESC' }, { field: group, direction: 'ASC' }] : [],
    generatedBy: 'fallback',
  };
}

function findJoin(
  relationships: RelationshipCandidate[],
  source: string,
  target: string,
  key: string,
): QueryPlanJoin | undefined {
  const edge = relationships.find(rel =>
    rel.confirmed &&
    rel.sourceTable === source && rel.targetTable === target &&
    rel.sourceColumn === key && rel.targetColumn === key
  );
  return edge && { type: 'INNER', fromTable: source, fromColumn: key, toTable: target, toColumn: key };
}

function planCommerceQuery(q: string, tables: TableSchema[], relationships: RelationshipCandidate[]): QueryPlan | null {
  const has = (table: string, ...fields: string[]) =>
    tables.some(schema => schema.name === table && fields.every(field => schema.columns.some(col => col.name === field)));

  const productLimit = q.match(/^(?:what are the )?top ([1-9][0-9]*) products by (?:total )?(?:sales amount|revenue)$/);
  if (productLimit && has('order_items', 'total_item_price', 'product_id') && has('products', 'product_name')) {
    const join = findJoin(relationships, 'order_items', 'products', 'product_id');
    if (!join) throw new Error('Confirm the relationship from order items to products in the dataset schema.');
    return {
      ...aggregatePlan('order_items', { field: 'total_item_price', aggregation: 'SUM', alias: 'total_sales_amount' },
        { field: 'product_name', table: 'products' }, [join]),
      intent: 'ranking',
      limit: Number(productLimit[1]),
    };
  }

  const month = q.match(/^(?:show (?:me )?(?:the )?)?monthly (?:order trend|order count|orders)(?: (?:for|in) ((?:19|20)[0-9]{2}))?$/);
  if (month && has('orders', 'order_date')) {
    const plan = aggregatePlan('orders', { field: '*', aggregation: 'COUNT', alias: 'order_count' },
      { field: 'order_date', table: 'orders', alias: 'month', dateExtraction: 'YEAR_MONTH' });
    return {
      ...plan,
      intent: 'trend',
      filters: month[1] ? [{ field: 'order_date', table: 'orders', operator: 'YEAR', value: month[1] }] : [],
      sort: [{ field: 'month', direction: 'ASC' }],
    };
  }

  if (q === 'which customer segment has the highest total orders' &&
      has('orders', 'customer_id') && has('customers', 'segment')) {
    const join = findJoin(relationships, 'orders', 'customers', 'customer_id');
    if (!join) throw new Error('Confirm the relationship from orders to customers in the dataset schema.');
    return {
      ...aggregatePlan('orders', { field: '*', aggregation: 'COUNT', alias: 'order_count' },
        { field: 'segment', table: 'customers' }, [join]),
      intent: 'ranking',
      limit: 1,
    };
  }

  if (/^(?:what is the )?average order amount by payment method$/.test(q) &&
      has('orders', 'total_amount') && has('payments', 'payment_method', 'order_id')) {
    const join = findJoin(relationships, 'payments', 'orders', 'order_id');
    const payments = tables.find(table => table.name === 'payments')!;
    const orderKey = payments.columns.find(column => column.name === 'order_id')!;
    if (!join || orderKey.uniqueCount !== payments.rowCount || orderKey.nullable) {
      throw new Error('Average order amount by payment method requires one payment record per order.');
    }
    return aggregatePlan('payments', { table: 'orders', field: 'total_amount', aggregation: 'AVG', alias: 'average_order_amount' },
      { field: 'payment_method', table: 'payments' }, [join]);
  }

  return null;
}

function findGrouping(
  base: TableSchema,
  name: string,
  tables: TableSchema[],
  relationships: RelationshipCandidate[],
): { dimension: QueryPlanDimension; joins: QueryPlanJoin[] }[] {
  const byName = new Map(tables.map(table => [table.name, table]));
  const queue = [{ table: base, joins: [] as QueryPlanJoin[] }];
  const visited = new Set([base.name]);

  while (queue.length) {
    const depth = queue[0].joins.length;
    const options = [];
    while (queue[0]?.joins.length === depth) {
      const { table, joins } = queue.shift()!;
      for (const column of table.columns.filter(candidate => named(candidate, name))) {
        options.push({ dimension: { field: column.name, table: table.name }, joins });
      }
      for (const edge of relationships) {
        const target = byName.get(edge.targetTable);
        const key = target?.columns.find(column => column.name === edge.targetColumn);
        if (!edge.confirmed || edge.sourceTable !== table.name || !target || visited.has(target.name) ||
            !key || key.uniqueCount !== target.rowCount || key.nullable) continue;

        visited.add(target.name);
        queue.push({
          table: target,
          joins: [...joins, {
            type: 'LEFT', fromTable: table.name, fromColumn: edge.sourceColumn,
            toTable: target.name, toColumn: edge.targetColumn,
          }],
        });
      }
    }
    if (options.length) return options;
  }
  return [];
}

export function createDirectQueryPlan(
  question: string,
  tables: TableSchema[],
  relationships: RelationshipCandidate[],
): QueryPlan | null {
  const q = normalize(question);
  const commercePlan = planCommerceQuery(q, tables, relationships);
  if (commercePlan) return commercePlan;

  const count = q.match(/^(?:(?:what is |show )?(?:the )?(?:total )?(?:row count|(?:number|count) of (?:rows|records))|count (?:all )?(?:rows|records)|how many (?:rows|records)(?: are there)?)(?: (?:in|from) (.+))?$/);
  if (count) {
    const candidates = count[1] ? tables.filter(table => normalize(table.name) === count[1]) : tables;
    if (candidates.length !== 1) throw new Error('Specify the table whose rows should be counted.');
    return aggregatePlan(candidates[0].name, { field: '*', aggregation: 'COUNT', alias: 'row_count' });
  }

  const requested = q.match(/^(?:(?:show|calculate|give me|what is) (?:me )?)?(?:the )?(total|sum(?: of)?|average|mean|minimum|maximum) (.+?)(?: (?:by|per|for each) (.+))?$/);
  if (!requested) return null;
  const [, operation, metricName, groupName] = requested;
  const candidates = tables.flatMap(table => {
    const measures = table.columns.filter(column => numeric(column) && named(column, metricName));
    const totalColumn = table.columns.find(column => numeric(column) && named(column, 'total ' + metricName));
    const metric = measures[0] ?? totalColumn;
    if (!metric) return [];
    const groups = groupName ? findGrouping(table, groupName, tables, relationships) : [{ dimension: undefined, joins: [] }];
    return groups.map(group => ({ table, metric, ...group }));
  });

  if (candidates.length === 0) return null;
  if (candidates.length > 1) throw new Error('The measure or grouping is ambiguous. Use a unique column name.');
  const { table, metric, dimension, joins } = candidates[0];
  const aggregation =
    operation === 'average' || operation === 'mean' ? 'AVG' :
    operation === 'minimum' ? 'MIN' :
    operation === 'maximum' ? 'MAX' : 'SUM';
  const label = aggregation === 'SUM' ? 'total' : aggregation === 'AVG' ? 'average' : operation;
  const alias = metric.name.startsWith(label + '_') ? metric.name : label + '_' + metric.name;
  return aggregatePlan(table.name, { field: metric.name, aggregation, alias },
    dimension, joins);
}
