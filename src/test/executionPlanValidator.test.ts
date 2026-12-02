import { describe, expect, it } from 'vitest';
import { createDirectQueryPlan } from '../ai/directQueryPlanner';
import { validateExecutionPlan, validateRequestedMeasures } from '../ai/executionPlanValidator';
import { extractSemanticRequirements } from '../ai/semanticExtractor';
import { analyzeDataset } from '../data/schemaAnalyzer';

const schemas = analyzeDataset([{
  name: 'sales', fileName: 'sales.csv', headers: ['region', 'revenue', 'cost'],
  rows: [{ region: 'East', revenue: 40, cost: 3 }, { region: 'West', revenue: 20, cost: 2 }],
}]);
const question = 'What is total revenue by region?';

describe('executing a query plan', () => {
  it('rejects aggregating text columns', () => {
    const plan = createDirectQueryPlan(question, schemas, [])!;
    plan.metrics[0].field = 'region';
    expect(() => validateExecutionPlan(plan, schemas, [])).toThrow('not numeric');
  });

  it('checks the requested source column independently of a result alias', () => {
    const plan = createDirectQueryPlan(question, schemas, [])!;
    plan.metrics[0].field = 'cost';
    expect(() => validateRequestedMeasures(question, extractSemanticRequirements(question, schemas), plan, schemas))
      .toThrow('Could not identify a supported column for revenue');
  });

  it('asks which table to count when multiple tables are open', () => {
    const tables = [schemas[0], { ...schemas[0], name: 'other' }];
    expect(() => createDirectQueryPlan('How many rows are there?', tables, [])).toThrow('Specify the table');
    expect(createDirectQueryPlan('How many rows are there in other?', tables, [])?.tables).toEqual(['other']);
  });
});
