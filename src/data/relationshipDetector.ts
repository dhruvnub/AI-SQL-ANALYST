import { RawParsedTable, RelationshipCandidate, TableSchema } from './dataTypes';

/**
 * Normalizes a table name to singular form for relationship matching.
 * e.g. "customers" -> "customer", "categories" -> "category", "orders" -> "order"
 */
export function singularize(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('ies')) {
    return lower.slice(0, -3) + 'y';
  }
  if (lower.endsWith('ses') || lower.endsWith('xes') || lower.endsWith('ches') || lower.endsWith('shes')) {
    return lower.slice(0, -2);
  }
  if (lower.endsWith('s') && !lower.endsWith('ss')) {
    return lower.slice(0, -1);
  }
  return lower;
}

/**
 * Detects potential foreign-key relationships across tables.
 */
export function detectRelationships(
  tables: TableSchema[],
  rawTables?: RawParsedTable[]
): RelationshipCandidate[] {
  const candidates: RelationshipCandidate[] = [];
  const seenPairs = new Set<string>();

  // Helper map for fast lookup of raw table rows
  const rawTableMap = new Map<string, RawParsedTable>();
  if (rawTables) {
    rawTables.forEach((t) => rawTableMap.set(t.name, t));
  }

  for (let i = 0; i < tables.length; i++) {
    for (let j = 0; j < tables.length; j++) {
      if (i === j) continue;

      const tblA = tables[i];
      const tblB = tables[j];

      for (const colA of tblA.columns) {
        for (const colB of tblB.columns) {
          const colAName = colA.name.toLowerCase();
          const colBName = colB.name.toLowerCase();

          // Incompatible SQLite types
          if (colA.sqliteType !== colB.sqliteType) continue;

          let isMatch = false;
          let matchReason = '';
          let baseConfidence: 'High' | 'Medium' | 'Low' = 'Low';
          let childTable = tblA;
          let childCol = colA;
          let parentTable = tblB;
          let parentCol = colB;

          const singularB = singularize(tblB.name);
          const singularA = singularize(tblA.name);

          // Pattern 1: tblA has "tblB_singular_id" or "id" matching tblB PK
          if (
            (colAName === `${singularB}_id` || colAName === `${singularB}id` || colAName === colBName) &&
            colB.isPrimaryKeyCandidate &&
            (!colA.isPrimaryKeyCandidate || colAName === singularB + '_id')
          ) {
            isMatch = true;
            childTable = tblA;
            childCol = colA;
            parentTable = tblB;
            parentCol = colB;
            matchReason = `Foreign key "${colA.name}" in "${tblA.name}" references primary key of "${tblB.name}"`;
            baseConfidence = 'High';
          }
          // Pattern 2: tblB has "tblA_singular_id" matching tblA PK
          else if (
            (colBName === `${singularA}_id` || colBName === `${singularA}id` || colBName === colAName) &&
            colA.isPrimaryKeyCandidate &&
            (!colB.isPrimaryKeyCandidate || colBName === singularA + '_id')
          ) {
            isMatch = true;
            childTable = tblB;
            childCol = colB;
            parentTable = tblA;
            parentCol = colA;
            matchReason = `Foreign key "${colB.name}" in "${tblB.name}" references primary key of "${tblA.name}"`;
            baseConfidence = 'High';
          }
          // Pattern 3: Exact same column name (e.g. customer_id == customer_id)
          else if (colAName === colBName && (colAName.endsWith('_id') || colAName.endsWith('id') || colAName.endsWith('_key'))) {
            isMatch = true;
            if (colB.isPrimaryKeyCandidate) {
              childTable = tblA;
              childCol = colA;
              parentTable = tblB;
              parentCol = colB;
              baseConfidence = 'High';
            } else if (colA.isPrimaryKeyCandidate) {
              childTable = tblB;
              childCol = colB;
              parentTable = tblA;
              parentCol = colA;
              baseConfidence = 'High';
            } else {
              childTable = tblA;
              childCol = colA;
              parentTable = tblB;
              parentCol = colB;
              baseConfidence = 'Medium';
            }
            matchReason = `Identical key name "${colA.name}" in both tables`;
          }

          if (isMatch) {
            const pairKey = `${childTable.name}.${childCol.name}->${parentTable.name}.${parentCol.name}`;
            if (seenPairs.has(pairKey)) continue;

            // Calculate value overlap percentage if raw data is available
            let overlapPercentage = 100;
            const childRaw = rawTableMap.get(childTable.name);
            const parentRaw = rawTableMap.get(parentTable.name);

            if (childRaw && parentRaw) {
              const childVals = new Set(
                childRaw.rows
                  .map((r) => r[childCol.name])
                  .filter((v) => v !== null && v !== undefined && v !== '')
                  .map(String)
              );
              const parentVals = new Set(
                parentRaw.rows
                  .map((r) => r[parentCol.name])
                  .filter((v) => v !== null && v !== undefined && v !== '')
                  .map(String)
              );

              if (childVals.size > 0 && parentVals.size > 0) {
                let matchCount = 0;
                for (const v of childVals) {
                  if (parentVals.has(v)) matchCount++;
                }
                overlapPercentage = Math.round((matchCount / childVals.size) * 100);
              }
            }

            let confidence = baseConfidence;
            if (overlapPercentage < 30) {
              confidence = 'Low';
            } else if (overlapPercentage >= 80 && baseConfidence === 'Medium') {
              confidence = 'High';
            }

            candidates.push({
              id: `${childTable.name}_${childCol.name}__${parentTable.name}_${parentCol.name}`,
              sourceTable: childTable.name,
              sourceColumn: childCol.name,
              targetTable: parentTable.name,
              targetColumn: parentCol.name,
              confidence,
              overlapPercentage,
              reason: matchReason,
              confirmed: confidence === 'High' && overlapPercentage === 100 && parentCol.isPrimaryKeyCandidate,
            });

            seenPairs.add(pairKey);
          }
        }
      }
    }
  }

  return candidates;
}
