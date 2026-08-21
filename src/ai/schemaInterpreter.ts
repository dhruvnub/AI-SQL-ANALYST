import { RelationshipCandidate, TableSchema } from '../data/dataTypes';
import providerManager from './providers/providerManager';

/**
 * Formats table schemas and relationships into a concise schema description for the LLM.
 */
export function formatSchemaForPrompt(
  tables: TableSchema[],
  relationships: RelationshipCandidate[] = []
): string {
  const tableDescriptions = tables.map((tbl) => {
    const colLines = tbl.columns.map((c) => {
      const pkBadge = c.isPrimaryKeyCandidate ? ' [PRIMARY KEY - NOT A FINANCIAL VALUE METRIC]' : '';
      const fkBadge = c.isForeignKeyCandidate ? ' [FOREIGN KEY]' : '';
      const dateInfo = c.availableYears && c.availableYears.length > 0
        ? ` [Available Years in Dataset: ${c.availableYears.join(', ')}]`
        : '';
      const samples = c.sampleValues && c.sampleValues.length > 0
        ? ` (e.g. ${c.sampleValues.slice(0, 3).map((v) => JSON.stringify(v)).join(', ')})`
        : '';
      return `  - ${c.name} (${c.sqliteType})${pkBadge}${fkBadge}${dateInfo}${samples}`;
    });

    return `TABLE "${tbl.name}" (${tbl.rowCount} rows):\n${colLines.join('\n')}`;
  });

  const activeRelationships = relationships.filter((r) => r.confirmed);
  let relSection = '';
  if (activeRelationships.length > 0) {
    const relLines = activeRelationships.map(
      (r) => `  - "${r.sourceTable}"."${r.sourceColumn}" ➔ "${r.targetTable}"."${r.targetColumn}" (${r.reason})`
    );
    relSection = `\nRELATIONSHIPS:\n${relLines.join('\n')}`;
  }

  return `DATABASE SCHEMA (SQLite WASM):\n${tableDescriptions.join('\n\n')}${relSection}`;
}

/**
 * Uses active AI provider (Groq / OpenRouter) to generate an AI summary of the dataset.
 * Ingestion is NEVER blocked if AI is unavailable, unconfigured, or rate-limited.
 */
export async function generateDatasetSummary(
  tables: TableSchema[],
  relationships: RelationshipCandidate[] = []
): Promise<string> {
  const schemaText = formatSchemaForPrompt(tables, relationships);
  const activeProvider = providerManager.getActiveProvider();

  if (!activeProvider.hasApiKey()) {
    const tableNames = tables.map((t) => t.name).join(', ');
    const totalRows = tables.reduce((sum, t) => sum + t.rowCount, 0);
    return `Relational business dataset containing ${tables.length} table${tables.length > 1 ? 's' : ''} (${tableNames}) with ${totalRows.toLocaleString()} records ready for SQL analytics. (AI summary unavailable — dataset is ready.)`;
  }

  try {
    const systemPrompt = `You are a Senior Data Architect and Business Intelligence Analyst.
Analyze the following SQLite database schema and generate a concise 2-3 sentence executive business description explaining what business domain this dataset covers, what entities it tracks, and key business metrics that can be analyzed.
Be clear, professional, and concise. Do NOT include markdown code blocks or technical jargon.`;

    const response = await activeProvider.chatCompletion([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: schemaText },
    ], { temperature: 0.2, timeoutMs: 15000 });

    return response.content.trim();
  } catch (err: any) {
    console.warn(`Could not generate AI dataset summary with ${activeProvider.providerType}:`, err.message);
    const tableNames = tables.map((t) => t.name).join(', ');
    const totalRows = tables.reduce((sum, t) => sum + t.rowCount, 0);
    return `Relational business dataset containing ${tables.length} table${tables.length > 1 ? 's' : ''} (${tableNames}) with ${totalRows.toLocaleString()} records. (AI summary unavailable — dataset is ready.)`;
  }
}
