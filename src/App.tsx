import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Database,
  Shield,
  UploadCloud,
  AlertOctagon,
  AlertTriangle,
} from 'lucide-react';
import { AnalystHeader } from './components/AnalystHeader';
import { UploadScreen } from './components/UploadScreen';
import { FloatingQueryBar } from './components/FloatingQueryBar';
import { AnalystResponse } from './components/AnalystResponse';
import { DevPanel } from './components/DevPanel';
import { PipelineStage } from './components/PipelineProgress';
import { SecurityDemoModal } from './components/SecurityDemoModal';
import { SchemaViewerModal } from './components/SchemaViewerModal';
import { DataUploadModal } from './components/DataUploadModal';
import { QueryHistoryDrawer, HistoryItem } from './components/QueryHistoryDrawer';
import { SettingsModal } from './components/SettingsModal';

import { DatasetMetadata, QueryResult, RawParsedTable, RelationshipCandidate, TableSchema } from './data/dataTypes';
import { generateDemoDataset } from './data/demoDataset';
import { analyzeDataset, detectDatasetCurrency } from './data/schemaAnalyzer';
import { detectRelationships } from './data/relationshipDetector';
import sqliteManager from './data/sqliteManager';

import providerManager from './ai/providers/providerManager';
import { AIEngineMode } from './ai/providers/types';
import { generateDatasetSummary } from './ai/schemaInterpreter';
import {
  QueryPlan,
  createQueryPlanWithAI,
  createFallbackQueryPlan,
} from './ai/queryPlanner';
import { generateSQLFromPlan } from './ai/sqlGenerator';
import { explainQueryPlan, QueryExplanation } from './ai/sqlExplainer';
import { generateBusinessInsights, computeDeterministicInsights, BusinessInsight } from './ai/insightsGenerator';
import { extractSemanticRequirements } from './ai/semanticExtractor';
import { groundSemanticRequirements } from './ai/schemaGrounding';
import { validateSemanticFidelity } from './ai/semanticFidelityValidator';
import { validateSQLFidelity } from './security/sqlFidelityValidator';
import { validateSQL, ENABLE_SQL_SECURITY } from './security/sqlValidator';
import { SecurityReport } from './security/types';

export function App() {
  // Dataset & SQLite State
  const [dataset, setDataset] = useState<DatasetMetadata | null>(null);
  const [_rawTables, setRawTables] = useState<RawParsedTable[]>([]);
  const [dbReady, setDbReady] = useState(false);
  const [isLoadingDataset, setIsLoadingDataset] = useState(false);

  // AI Engine State
  const [aiMode, setAiMode] = useState<AIEngineMode>(
    providerManager.hasActiveApiKey() ? providerManager.getActiveProviderType() : 'fallback'
  );

  // Active Query & Pipeline State
  const [isQuerying, setIsQuerying] = useState(false);
  const [pipelineStage, setPipelineStage] = useState<PipelineStage>('idle');
  const [currentQuestion, setCurrentQuestion] = useState<string>('');
  const [currentPlan, setCurrentPlan] = useState<QueryPlan | null>(null);
  const [currentSQL, setCurrentSQL] = useState<string>('');
  const [currentResult, setCurrentResult] = useState<QueryResult | null>(null);
  const [currentInsight, setCurrentInsight] = useState<BusinessInsight | null>(null);
  const [currentExplanation, setCurrentExplanation] = useState<QueryExplanation | null>(null);
  const [securityReport, setSecurityReport] = useState<SecurityReport | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);

  // Modals & Drawers
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isSchemaOpen, setIsSchemaOpen] = useState(false);
  const [isSecurityDemoOpen, setIsSecurityDemoOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDevPanelOpen, setIsDevPanelOpen] = useState(false);

  // Query History
  const [history, setHistory] = useState<HistoryItem[]>([]);

  // Initialize SQLite WASM on startup
  useEffect(() => {
    sqliteManager
      .init()
      .then(() => setDbReady(true))
      .catch((err) => console.error('SQLite init error:', err));
  }, []);

  // Load Built-in Demo Dataset (Explicitly configured as INR)
  const handleLoadDemo = async () => {
    setIsLoadingDataset(true);
    setQueryError(null);

    try {
      if (!sqliteManager.isReady()) {
        await sqliteManager.init();
        setDbReady(true);
      }

      sqliteManager.reset();

      const demoTables = generateDemoDataset();
      const analyzedSchemas = analyzeDataset(demoTables);
      const detectedRels = detectRelationships(analyzedSchemas, demoTables);

      // Load into SQLite WASM
      await sqliteManager.loadTables(demoTables, analyzedSchemas);

      // AI Dataset Understanding
      const aiDesc = await generateDatasetSummary(analyzedSchemas, detectedRels);

      const totalRows = demoTables.reduce((sum, t) => sum + t.rows.length, 0);

      const newDataset: DatasetMetadata = {
        id: 'demo-ecommerce',
        name: 'E-Commerce Store Demo Dataset',
        source: 'demo',
        createdAt: new Date(),
        tables: analyzedSchemas,
        relationships: detectedRels,
        totalRows,
        totalTables: analyzedSchemas.length,
        aiDescription: aiDesc,
        currency: 'INR',
        currencySymbol: '₹',
      };

      setRawTables(demoTables);
      setDataset(newDataset);

      // Clear previous query state
      setCurrentResult(null);
      setCurrentPlan(null);
      setCurrentSQL('');
      setCurrentInsight(null);
      setCurrentExplanation(null);
      setSecurityReport(null);
      setPipelineStage('idle');
    } catch (err: any) {
      console.error('Failed to load demo dataset:', err);
      setQueryError(`Failed to load demo dataset: ${err.message}`);
    } finally {
      setIsLoadingDataset(false);
    }
  };

  // Upload Custom Dataset (Detect currency if explicit, otherwise neutral)
  const handleDatasetReady = async (
    tables: RawParsedTable[],
    schemas: TableSchema[],
    relationships: RelationshipCandidate[],
    datasetName: string
  ) => {
    setIsLoadingDataset(true);
    setQueryError(null);

    try {
      if (!sqliteManager.isReady()) {
        await sqliteManager.init();
        setDbReady(true);
      }

      sqliteManager.reset();
      await sqliteManager.loadTables(tables, schemas);

      const aiDesc = await generateDatasetSummary(schemas, relationships);
      const totalRows = tables.reduce((sum, t) => sum + t.rows.length, 0);
      const { currency, currencySymbol } = detectDatasetCurrency(tables);

      const newDataset: DatasetMetadata = {
        id: `upload-${Date.now()}`,
        name: datasetName,
        source: 'upload',
        createdAt: new Date(),
        tables: schemas,
        relationships,
        totalRows,
        totalTables: schemas.length,
        aiDescription: aiDesc,
        currency,
        currencySymbol,
      };

      setRawTables(tables);
      setDataset(newDataset);

      // Clear previous query state
      setCurrentResult(null);
      setCurrentPlan(null);
      setCurrentSQL('');
      setCurrentInsight(null);
      setCurrentExplanation(null);
      setSecurityReport(null);
      setPipelineStage('idle');
    } catch (err: any) {
      console.error('Failed to build custom dataset:', err);
      throw err;
    } finally {
      setIsLoadingDataset(false);
    }
  };

  // Toggle Relationship confirmation in schema viewer
  const handleToggleRelationship = (relId: string) => {
    if (!dataset) return;
    const updatedRels = dataset.relationships.map((r) =>
      r.id === relId ? { ...r, confirmed: !r.confirmed } : r
    );
    setDataset({
      ...dataset,
      relationships: updatedRels,
    });
  };

  // Execute Natural Language Query
  const handleAsk = async (question: string) => {
    if (!dataset || isQuerying) return;

    const queryStartTime = performance.now();
    const historyId = `hist-${Date.now()}`;

    console.log(`[QUERY_START] id=${historyId} timestamp=${new Date().toISOString()} question="${question}"`);
    
    // 1. Reset ALL previous query results, plans, SQL, explanations, and insights immediately
    setCurrentPlan(null);
    setCurrentSQL('');
    setCurrentResult(null);
    setCurrentInsight(null);
    setCurrentExplanation(null);
    setSecurityReport(null);
    setQueryError(null);
    setCurrentQuestion(question);
    setIsQuerying(true);
    setPipelineStage('understanding');

    try {
      // Step 0: Semantic Requirement Extraction & Schema Grounding
      console.log(`[SEMANTIC_VALIDATION_START] id=${historyId}`);
      const reqs = extractSemanticRequirements(question, dataset.tables);
      const grounding = groundSemanticRequirements(reqs, dataset.tables);

      if (grounding.status === 'AMBIGUOUS') {
        const msg = grounding.diagnosticMessage || 'This question is ambiguous. Please specify how you would like it measured (e.g. revenue, profit, units sold, or margin).';
        console.warn(`[SEMANTIC_VALIDATION_END] AMBIGUOUS: ${msg}`);
        setPipelineStage('ambiguous_blocked');
        setQueryError(msg);
        const item: HistoryItem = { id: historyId, question, sql: 'N/A', timestamp: new Date(), status: 'ERROR' };
        setHistory((prev) => [item, ...prev].slice(0, 50));
        return;
      }

      if (grounding.status === 'UNRESOLVED_FIELD') {
        const msg = grounding.diagnosticMessage || `Requested field "${grounding.missingField}" is not present in the active dataset.`;
        console.warn(`[SEMANTIC_VALIDATION_END] UNRESOLVED_FIELD: ${msg}`);
        setPipelineStage('error');
        setQueryError(msg);
        const item: HistoryItem = { id: historyId, question, sql: 'N/A', timestamp: new Date(), status: 'ERROR' };
        setHistory((prev) => [item, ...prev].slice(0, 50));
        return;
      }

      if (grounding.status === 'INVALID_PERIOD') {
        const msg = grounding.diagnosticMessage || 'Requested time period is out of range for this dataset.';
        console.warn(`[SEMANTIC_VALIDATION_END] INVALID_PERIOD: ${msg}`);
        setPipelineStage('error');
        setQueryError(msg);
        const item: HistoryItem = { id: historyId, question, sql: 'N/A', timestamp: new Date(), status: 'ERROR' };
        setHistory((prev) => [item, ...prev].slice(0, 50));
        return;
      }
      console.log(`[SEMANTIC_VALIDATION_END] status=VALID`);

      // Step 1: AI Provider (Groq / OpenRouter) or Fallback Query Planning
      console.log(`[QUERY_PLAN_START] id=${historyId}`);
      let plan: QueryPlan;
      let _usedEngine: AIEngineMode = 'fallback';
      const activeProvider = providerManager.getActiveProvider();

      if (activeProvider.hasApiKey()) {
        console.log(`[PROVIDER_START] provider=${activeProvider.providerType}`);
        const providerStart = performance.now();
        try {
          plan = await createQueryPlanWithAI(
            question,
            dataset.tables,
            dataset.relationships,
            activeProvider
          );
          _usedEngine = activeProvider.providerType;
          setAiMode(activeProvider.providerType);
          console.log(`[PROVIDER_END] status=SUCCESS duration=${(performance.now() - providerStart).toFixed(1)}ms`);
        } catch (llmErr: any) {
          console.warn(`[PROVIDER_END] status=FALLBACK error="${llmErr.message}"`);
          plan = createFallbackQueryPlan(question, dataset.tables, dataset.relationships);
          _usedEngine = 'fallback';
          setAiMode('fallback');
        }
      } else {
        plan = createFallbackQueryPlan(question, dataset.tables, dataset.relationships);
        _usedEngine = 'fallback';
        setAiMode('fallback');
      }
      console.log(`[QUERY_PLAN_END] planIntent=${plan.intent} engine=${_usedEngine}`);

      // Step 1.5: Pre-compilation Semantic Fidelity Gate
      const semanticFidelity = validateSemanticFidelity(reqs, plan, dataset.tables);
      if (!semanticFidelity.isFidelityGuaranteed) {
        const msg = semanticFidelity.userMessage || 'Semantic fidelity failure: query plan does not represent all user requirements.';
        console.warn(`[FIDELITY_GATE_FAIL] semantic fidelity rejected: ${msg}`);
        setPipelineStage('semantic_blocked');
        setQueryError(msg);
        const item: HistoryItem = { id: historyId, question, sql: 'N/A', timestamp: new Date(), status: 'BLOCKED' };
        setHistory((prev) => [item, ...prev].slice(0, 50));
        return;
      }

      setCurrentPlan(plan);
      setPipelineStage('generating_sql');

      // Step 2: Application Generates SQL from QueryPlan
      console.log(`[SQL_GENERATION_START] id=${historyId}`);
      const generatedSQL = generateSQLFromPlan(plan);
      setCurrentSQL(generatedSQL);
      console.log(`[SQL_GENERATION_END] sql="${generatedSQL.replace(/\n/g, ' ')}"`);

      // Step 2.5: Post-compilation SQL Fidelity Gate
      const sqlFidelity = validateSQLFidelity(plan, generatedSQL);
      if (!sqlFidelity.isFidelityGuaranteed) {
        const msg = sqlFidelity.reason || 'SQL fidelity failure: generated SQL diverged from validated query plan.';
        console.warn(`[FIDELITY_GATE_FAIL] SQL fidelity rejected: ${msg}`);
        setPipelineStage('sql_fidelity_blocked');
        setQueryError(msg);
        const item: HistoryItem = { id: historyId, question, sql: generatedSQL || 'N/A', timestamp: new Date(), status: 'BLOCKED' };
        setHistory((prev) => [item, ...prev].slice(0, 50));
        return;
      }

      // Step 3: AST / Lexical Security Diagnostics (Non-blocking by default in development mode)
      const secReport = validateSQL(generatedSQL);
      setSecurityReport(secReport);

      if (ENABLE_SQL_SECURITY && !secReport.isSafe) {
        setPipelineStage('security_blocked');
        const blockedItem: HistoryItem = {
          id: historyId,
          question,
          sql: generatedSQL,
          timestamp: new Date(),
          status: 'BLOCKED',
        };
        setHistory((prev) => [blockedItem, ...prev].slice(0, 50));
        setQueryError(secReport.blockedReason || 'Query blocked by security filter');
        return;
      }

      // Step 4: Execute in SQLite WASM
      console.log(`[SQL_EXECUTION_START] id=${historyId}`);
      setPipelineStage('executing_sqlite');
      const safeSqlToRun = generatedSQL;
      const result = sqliteManager.executeQuery(safeSqlToRun);
      setCurrentResult(result);
      console.log(`[SQL_EXECUTION_END] rowCount=${result.rowCount} execTime=${result.executionTimeMs}ms`);

      // Step 4.5: Immediate Deterministic Insights (Zero Latency & 100% Reliable from verified SQLite rows)
      const immediateInsight = computeDeterministicInsights(
        question,
        plan,
        result,
        dataset.currency,
        dataset.currencySymbol
      );
      setCurrentInsight(immediateInsight);

      const explanation = explainQueryPlan(question, plan);
      setCurrentExplanation(explanation);

      // Step 5: Optional AI Enhancement for Insights (Non-blocking & Safe)
      console.log(`[INSIGHTS_START] id=${historyId}`);
      setPipelineStage('generating_insights');
      if (activeProvider.hasApiKey() && _usedEngine !== 'fallback') {
        try {
          const aiInsight = await Promise.race([
            generateBusinessInsights(
              question,
              plan,
              result,
              dataset.currency,
              dataset.currencySymbol
            ),
            new Promise<BusinessInsight>((_, reject) =>
              setTimeout(() => reject(new Error('Insight enhancement timed out')), 6000)
            ),
          ]);
          if (aiInsight) {
            setCurrentInsight(aiInsight);
          }
        } catch (insightErr: any) {
          console.warn('AI insight enhancement skipped, using deterministic findings:', insightErr.message);
        }
      }
      console.log(`[INSIGHTS_END] id=${historyId}`);

      setPipelineStage('complete');

      // Save to lightweight history (bounded to 50 items)
      const successItem: HistoryItem = {
        id: historyId,
        question,
        sql: safeSqlToRun,
        timestamp: new Date(),
        executionTimeMs: result.executionTimeMs,
        status: 'SUCCESS',
        rowCount: result.rowCount,
      };
      setHistory((prev) => [successItem, ...prev].slice(0, 50));
    } catch (err: any) {
      console.error(`[QUERY_ERROR] id=${historyId}:`, err);
      setPipelineStage('error');
      setQueryError(err.message || 'An unexpected error occurred during query execution.');

      const errorItem: HistoryItem = {
        id: historyId,
        question,
        sql: currentSQL || 'N/A',
        timestamp: new Date(),
        status: 'ERROR',
      };
      setHistory((prev) => [errorItem, ...prev].slice(0, 50));
    } finally {
      setIsQuerying(false);
      console.log(`[QUERY_COMPLETE] id=${historyId} totalDuration=${(performance.now() - queryStartTime).toFixed(1)}ms`);
    }
  };

  // Keyboard shortcut for Dev Panel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setIsDevPanelOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Execute Custom Edited SQL (from SQL Sandbox)
  const handleExecuteCustomSQL = async (customSQL: string) => {
    if (!dataset || isQuerying) return;

    setIsQuerying(true);
    setQueryError(null);
    setPipelineStage('validating_security');

    try {
      const secReport = validateSQL(customSQL);
      setSecurityReport(secReport);

      if (ENABLE_SQL_SECURITY && !secReport.isSafe) {
        setPipelineStage('blocked');
        setQueryError(`🚨 Security Blocked (${secReport.riskLevel}): ${secReport.blockedReason}`);
        return;
      }

      setPipelineStage('executing_sqlite');
      const safeSql = customSQL;
      const result = sqliteManager.executeQuery(safeSql);
      setCurrentResult(result);
      setCurrentSQL(safeSql);

      // Generate updated insight
      setPipelineStage('generating_insights');
      const syntheticPlan: QueryPlan = {
        intent: 'detail',
        entity: 'custom_sql_query',
        tables: dataset.tables.map((t) => t.name),
        dimensions: [],
        metrics: [],
        filters: [],
        groupBy: [],
        sort: [],
        explanation: 'Custom SQL query executed in sandbox.',
        generatedBy: 'openrouter',
      };

      const explanation = explainQueryPlan(currentQuestion || 'Custom SQL Execution', syntheticPlan);
      setCurrentExplanation(explanation);

      const insight = await generateBusinessInsights(
        currentQuestion || 'Custom Query',
        syntheticPlan,
        result,
        dataset.currency,
        dataset.currencySymbol
      );
      setCurrentInsight(insight);

      setPipelineStage('complete');
    } catch (err: any) {
      console.error('Custom SQL execution error:', err);
      setPipelineStage('error');
      setQueryError(err.message);
    } finally {
      setIsQuerying(false);
    }
  };

  // Replay historical query
  const handleReplayHistory = (item: HistoryItem) => {
    if (item.sql && item.status === 'SUCCESS') {
      handleExecuteCustomSQL(item.sql);
    } else {
      handleAsk(item.question);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] flex flex-col selection:bg-indigo-500/30">
      {/* Top Navigation */}
      <AnalystHeader
        dataset={dataset}
        onOpenUpload={() => setIsUploadOpen(true)}
        onOpenSchema={() => setIsSchemaOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Main Content Body */}
      <main className="flex-1 w-full mx-auto relative flex flex-col">
        {!dataset ? (
          <UploadScreen
            onLoadDemo={handleLoadDemo}
            onOpenUpload={() => setIsUploadOpen(true)}
            isLoadingDataset={isLoadingDataset}
          />
        ) : (
          <div className="flex-1 pb-32">
            
            {/* Conversational Error States */}
            {['error', 'ambiguous_blocked', 'semantic_blocked', 'sql_fidelity_blocked', 'security_blocked', 'blocked'].includes(pipelineStage) && queryError && (
              <div className="w-full max-w-4xl mx-auto py-8 px-4">
                <div className="flex items-start space-x-4 mb-6">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-border)] text-[var(--text-secondary)]">
                    <span className="text-xs font-medium">U</span>
                  </div>
                  <div className="flex-1 pt-1">
                    <h2 className="text-lg font-medium text-[var(--text-primary)]">
                      {currentQuestion}
                    </h2>
                  </div>
                </div>

                <div className="flex items-start space-x-4">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-elevated)] text-[var(--warning-color)] border border-[var(--surface-border)]">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  
                  <div className="flex-1 min-w-0 pt-1 space-y-4">
                    <div className="prose prose-invert max-w-none">
                      <p className="text-[15px] leading-relaxed text-[var(--text-primary)]">
                        {pipelineStage === 'ambiguous_blocked' 
                          ? "I need a bit more clarification to answer that accurately."
                          : pipelineStage === 'security_blocked' || pipelineStage === 'blocked'
                          ? "For security reasons, I can only run read-only analytical queries."
                          : "I couldn't answer that reliably based on the current dataset."}
                      </p>
                      <p className="text-[14px] leading-relaxed text-[var(--text-secondary)] mt-2">
                        {queryError}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Current Analysis View */}
            {currentResult && currentInsight && !['blocked', 'security_blocked', 'semantic_blocked', 'sql_fidelity_blocked', 'ambiguous_blocked', 'error'].includes(pipelineStage) && (
              <div className="px-4">
                <AnalystResponse
                  question={currentQuestion}
                  result={currentResult}
                  plan={currentPlan || undefined}
                  insight={currentInsight}
                  sql={currentSQL}
                  currency={dataset?.currency}
                  currencySymbol={dataset?.currencySymbol}
                  timestamp={new Date()}
                />
              </div>
            )}
          </div>
        )}

        {/* Floating Query Composer */}
        {dataset && (
          <FloatingQueryBar
            onAsk={handleAsk}
            isProcessing={isQuerying}
            disabled={!dataset}
            dataset={dataset}
          />
        )}
      </main>

      {/* Slide-in Developer Diagnostics Panel */}
      <DevPanel
        isOpen={isDevPanelOpen}
        onClose={() => setIsDevPanelOpen(false)}
        pipelineStage={pipelineStage}
        securityRisk={securityReport?.riskLevel}
        executionTimeMs={currentResult?.executionTimeMs}
        aiEngine={aiMode}
        question={currentQuestion}
        plan={currentPlan}
        sql={currentSQL}
        securityReport={securityReport}
        result={currentResult}
        queryError={queryError}
      />

      {/* Modals & Drawers */}
      <DataUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onDatasetReady={handleDatasetReady}
      />

      <SchemaViewerModal
        isOpen={isSchemaOpen}
        onClose={() => setIsSchemaOpen(false)}
        tables={dataset?.tables || []}
        relationships={dataset?.relationships || []}
        onToggleRelationship={handleToggleRelationship}
      />

      <SecurityDemoModal
        isOpen={isSecurityDemoOpen}
        onClose={() => setIsSecurityDemoOpen(false)}
      />

      <QueryHistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        history={history}
        onReplay={handleReplayHistory}
        onClear={() => setHistory([])}
        onDelete={(id) => setHistory((prev) => prev.filter((h) => h.id !== id))}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSettingsSaved={() =>
          setAiMode(providerManager.hasActiveApiKey() ? providerManager.getActiveProviderType() : 'fallback')
        }
      />
    </div>
  );
}

export default App;
