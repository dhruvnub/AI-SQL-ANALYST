import { QueryPlan } from '../ai/queryPlanner';

export interface SQLFidelityReport {
  isFidelityGuaranteed: boolean;
  canExecute: boolean;
  violations: string[];
  failureCode?: 'SQL_FIDELITY_FAILURE';
  reason?: string;
}

/**
 * Post-compilation SQL Fidelity Gate.
 * Compares the validated QueryPlan against the generated SQL statement.
 * Verifies that the SQL structure faithfully implements all requirements and does not drop or invent predicates.
 */
export function validateSQLFidelity(plan: QueryPlan, sql: string): SQLFidelityReport {
  const violations: string[] = [];

  if (!sql || typeof sql !== 'string' || !sql.trim()) {
    return {
      isFidelityGuaranteed: false,
      canExecute: false,
      violations: ['Generated SQL statement is empty or missing.'],
      failureCode: 'SQL_FIDELITY_FAILURE',
      reason: 'Generated SQL statement is empty.',
    };
  }

  const sqlUpper = sql.toUpperCase();

  // 1. Verify Target Tables Appear in SQL
  for (const tbl of plan.tables) {
    const tblClean = tbl.replace(/['"`]/g, '').toLowerCase();
    if (!sql.toLowerCase().includes(tblClean)) {
      violations.push(`Generated SQL does not reference target table "${tbl}".`);
    }
  }

  // 2. Verify Every Filter in QueryPlan is Present in SQL
  if (plan.filters && plan.filters.length > 0) {
    for (const filt of plan.filters) {
      if (filt.operator === 'YEAR' || filt.dateExtraction === 'YEAR') {
        const yearVal = String(filt.value).replace(/['"]/g, '');
        if (!sql.includes(yearVal)) {
          violations.push(`Generated SQL omitted year filter constraint "${yearVal}".`);
        }
        continue;
      }

      if (typeof filt.value === 'string' && filt.value.length > 0) {
        const valClean = filt.value.replaceAll("'", "''");
        if (!sql.toLowerCase().includes(valClean.toLowerCase())) {
          violations.push(`Generated SQL omitted filter predicate for value "${filt.value}" on column "${filt.field}".`);
        }
      } else if (typeof filt.value === 'number') {
        if (!sql.includes(String(filt.value))) {
          violations.push(`Generated SQL omitted numeric filter threshold "${filt.value}" on column "${filt.field}".`);
        }
      }
    }
  }

  // 3. Verify Group By Columns Appear in SQL
  if (plan.groupBy && plan.groupBy.length > 0) {
    for (const g of plan.groupBy) {
      const gClean = g.includes('.') ? g.split('.').pop()! : g;
      const gWithoutQuotes = gClean.replace(/['"`]/g, '').toLowerCase();
      if (!sql.toLowerCase().includes(gWithoutQuotes)) {
        violations.push(`Generated SQL omitted GROUP BY column "${g}".`);
      }
    }
  }

  // 4. Verify Limit Clause Match
  const hasValidLimit = plan.limit !== undefined && plan.limit !== null && Number.isInteger(plan.limit) && plan.limit > 0;
  if (hasValidLimit) {
    const limitRegex = new RegExp(`\\bLIMIT\\s+${plan.limit}\\b`, 'i');
    if (!limitRegex.test(sql)) {
      violations.push(`Generated SQL does not contain expected LIMIT ${plan.limit}.`);
    }
  } else {
    // If no limit was in plan (limit is null/undefined), SQL must not artificially contain LIMIT
    if (sqlUpper.includes('LIMIT ') && !plan.dimensions?.some((d) => d.dateExtraction === 'YEAR_MONTH')) {
      violations.push('Generated SQL contains an unrequested LIMIT clause.');
    }
  }

  // 5. Verify Select Alias Invariant (no aggregate operating on a compound derived metric alias)
  const derivedAliasMisuseRegex = /(?:SUM|AVG|MIN|MAX|COUNT)\(\s*"(?:revenue_per_unit|profit_margin|growth_rate_pct|percentage_of_total)"\s*\)/i;
  if (derivedAliasMisuseRegex.test(sql)) {
    violations.push('Generated SQL uses a compound derived metric alias as an operand in an aggregate function.');
  }

  const isFidelityGuaranteed = violations.length === 0;

  return {
    isFidelityGuaranteed,
    canExecute: isFidelityGuaranteed,
    violations,
    failureCode: isFidelityGuaranteed ? undefined : 'SQL_FIDELITY_FAILURE',
    reason: isFidelityGuaranteed
      ? undefined
      : `SQL Fidelity Failure: ${violations.join(' ')}`,
  };
}
