import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Table2 } from 'lucide-react';
import { AnalystHeader } from './components/AnalystHeader';
import { UploadScreen } from './components/UploadScreen';
import { FloatingQueryBar } from './components/FloatingQueryBar';
import { DevPanel } from './components/DevPanel';
import { PipelineStage } from './components/PipelineProgress';
import { SecurityDemoModal } from './components/SecurityDemoModal';
import { SchemaViewerModal } from './components/SchemaViewerModal';
import { DataUploadModal } from './components/DataUploadModal';
import { QueryHistoryDrawer, HistoryItem } from './components/QueryHistoryDrawer';
import { SettingsModal } from './components/SettingsModal';

import { DatasetMetadata, QueryResult, RawParsedTable, RelationshipCandidate, TableSchema } from './data/dataTypes';
import { generateDemoDataset } from './data/demoDataset';
import { getActiveTables, inspectInWorker, queryDataset, replaceDataset } from './data/browserDatabase';

import { forgetSavedDataset, readSavedDataset, saveDatasetLocally } from './data/savedDataset';

import providerManager from './ai/providers/providerManager';
import { AIEngineMode } from './ai/providers/types';
import { describeDataset } from './ai/schemaInterpreter';
import {
  QueryPlan,
  createQueryPlanWithAI,
  createFallbackQueryPlan,
} from './ai/queryPlanner';
import { generateSQLFromPlan } from './ai/sqlGenerator';
import { computeDeterministicInsights, BusinessInsight } from './ai/insightsGenerator';
import { extractSemanticRequirements } from './ai/semanticExtractor';
import { groundSemanticRequirements } from './ai/schemaGrounding';
import { validateSemanticFidelity } from './ai/semanticFidelityValidator';
import { validateSQLFidelity } from './security/sqlFidelityValidator';
import { validateSQL } from './security/sqlValidator';
import { createDirectQueryPlan } from './ai/directQueryPlanner';
import { validateCurrencyScope, validateExecutionPlan, validateRequestedMeasures } from './ai/executionPlanValidator';
import { SecurityReport } from './security/types';

const newId = () => crypto.randomUUID?.() ?? Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);

const AnalystResponse = lazy(() => import('./components/AnalystResponse')
  .then(module => ({ default: module.AnalystResponse })));

export function App() {
  // Dataset & SQLite State
  const [dataset, setDataset] = useState<DatasetMetadata | null>(null);
  const operationInProgress = useRef(false);
  const [isLoadingDataset, setIsLoadingDataset] = useState(false);
  const [savedDataset, setSavedDataset] = useState<Pick<DatasetMetadata, 'id' | 'name'> | null>(null);
  const [storageMessage, setStorageMessage] = useState('');
  const [isSavingDataset, setIsSavingDataset] = useState(false);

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

  const clearAnalysis = () => {
    setCurrentQuestion('');
    setCurrentPlan(null);
    setCurrentSQL('');
    setCurrentResult(null);
    setCurrentInsight(null);
    setSecurityReport(null);
    setQueryError(null);
    setPipelineStage('idle');
  };

  const loadDataset = async (prepare: () => Promise<{ tables: RawParsedTable[]; metadata: DatasetMetadata }>) => {
    if (operationInProgress.current) throw new Error('Wait for the current operation to finish.');
    operationInProgress.current = true;
    setIsLoadingDataset(true);
    try {
      const { tables, metadata } = await prepare();
      await replaceDataset(tables, metadata.tables);
      clearAnalysis();
      setHistory([]);
      setStorageMessage('');
      setDataset(metadata);
    } finally {
      operationInProgress.current = false;
      setIsLoadingDataset(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const saved = await readSavedDataset();
        if (cancelled || !saved) return;
        setSavedDataset({ id: saved.metadata.id, name: saved.metadata.name });
        if (operationInProgress.current) return;
        operationInProgress.current = true;
        setIsLoadingDataset(true);
        try {
          const { schemas, relationships, currency, currencySymbol, currencyCodes } = await inspectInWorker(saved.tables);
          const previousRelationships = new Map(saved.metadata.relationships.map(relationship => [relationship.id, relationship.confirmed]));
          const metadata = {
            ...saved.metadata,
            tables: schemas,
            relationships: relationships.map(relationship => ({
              ...relationship,
              confirmed: previousRelationships.get(relationship.id) ?? relationship.confirmed,
            })),
            currency: saved.metadata.source === 'demo' ? 'INR' : currency,
            currencySymbol: saved.metadata.source === 'demo' ? saved.metadata.currencySymbol : currencySymbol,
            currencyCodes,
          };
          await replaceDataset(saved.tables, schemas);
          if (!cancelled) setDataset(metadata);
        } finally {
          operationInProgress.current = false;
          if (!cancelled) setIsLoadingDataset(false);
        }
      } catch (error) {
        if (!cancelled) {
          setStorageMessage(error instanceof Error ? error.message : 'Could not restore the saved dataset.');
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const updateSavedCopy = async (forget: boolean) => {
    if (!dataset || operationInProgress.current || isSavingDataset) return;
    const tables = getActiveTables();
    if (!tables) return;
    setIsSavingDataset(true);
    setStorageMessage('');
    try {
      if (forget) {
        await forgetSavedDataset();
        setSavedDataset(null);
        setStorageMessage('Saved copy removed. The current dataset stays open in this tab.');
      } else {
        await saveDatasetLocally({ metadata: dataset, tables });
        setSavedDataset({ id: dataset.id, name: dataset.name });
        setStorageMessage('Saved on this device.');
      }
    } catch (error) {
      setStorageMessage(error instanceof Error ? error.message : 'The saved copy could not be updated.');
    } finally {
      setIsSavingDataset(false);
    }
  };

  const metadataFor = (
    name: string,
    tables: TableSchema[],
    relationships: RelationshipCandidate[],
    source: DatasetMetadata['source'],
    currency?: string,
    currencySymbol?: string,
    currencyCodes?: string[],
  ): DatasetMetadata => ({
    id: newId(),
    name,
    source,
    createdAt: new Date(),
    tables,
    relationships,
    totalRows: tables.reduce((sum, table) => sum + table.rowCount, 0),
    totalTables: tables.length,
    aiDescription: describeDataset(tables),
    currency,
    currencySymbol,
    currencyCodes,
  });

  const handleLoadDemo = async () => {
    try {
      await loadDataset(async () => {
        const tables = generateDemoDataset();
        const { schemas, relationships } = await inspectInWorker(tables);
        return {
          tables,
          metadata: metadataFor('E-Commerce Store Demo Dataset', schemas, relationships, 'demo', 'INR', '₹'),
        };
      });
    } catch (error) {
      setQueryError(error instanceof Error ? error.message : 'Could not load the demo dataset.');
      setPipelineStage('error');
    }
  };

  const handleDatasetReady = (
    tables: RawParsedTable[],
    schemas: TableSchema[],
    relationships: RelationshipCandidate[],
    name: string,
    currency?: string,
    currencySymbol?: string,
    currencyCodes?: string[],
  ) => loadDataset(async () => ({
    tables,
    metadata: metadataFor(name, schemas, relationships, 'upload', currency, currencySymbol, currencyCodes),
  }));

  const handleToggleRelationship = (relId: string) => {
    if (operationInProgress.current) return;
    setDataset(current => current && ({
      ...current,
      id: newId(),
      relationships: current.relationships.map(rel => rel.id === relId ? { ...rel, confirmed: !rel.confirmed } : rel),
    }));
    setHistory([]);
    clearAnalysis();
  };

  const handleAsk = async (question: string) => {
    if (!dataset || operationInProgress.current) return;
    operationInProgress.current = true;
    clearAnalysis();
    setCurrentQuestion(question);
    setIsQuerying(true);
    setPipelineStage('understanding');

    const id = newId();
    let sql = '';
    let status: HistoryItem['status'] = 'ERROR';
    let result: QueryResult | undefined;
    let stage: PipelineStage = 'error';
    try {
      let plan = createDirectQueryPlan(question, dataset.tables, dataset.relationships);
      if (!plan) {
        const requirements = extractSemanticRequirements(question, dataset.tables);
        const grounding = groundSemanticRequirements(requirements, dataset.tables);
        if (grounding.status !== 'READY') {
          stage = grounding.status === 'AMBIGUOUS' ? 'ambiguous_blocked' : 'semantic_blocked';
          throw new Error(grounding.diagnosticMessage || 'Specify the measure and columns you want to analyze.');
        }
        setPipelineStage('planning');
        const provider = providerManager.getActiveProvider();
        plan = provider.hasApiKey()
          ? await createQueryPlanWithAI(question, dataset.tables, dataset.relationships, provider)
          : createFallbackQueryPlan(question, dataset.tables, dataset.relationships);

        if (plan.generatedBy === 'fallback' && requirements.metrics.length === 0 && !requirements.time?.isComparison) {
          stage = 'ambiguous_blocked';
          throw new Error('Specify a measure, such as "Total revenue by region", or ask for a table row count.');
        }
        validateRequestedMeasures(question, requirements, plan, dataset.tables);
        const fidelity = validateSemanticFidelity(requirements, plan, dataset.tables);
        if (!fidelity.canExecute) {
          stage = 'semantic_blocked';
          throw new Error(fidelity.userMessage || 'The query plan could not preserve the question requirements.');
        }
      }

      setAiMode(plan.generatedBy === 'groq' || plan.generatedBy === 'openrouter' ? plan.generatedBy : 'fallback');
      validateExecutionPlan(plan, dataset.tables, dataset.relationships);
      validateCurrencyScope(plan, dataset.currencyCodes);
      setCurrentPlan(plan);
      setPipelineStage('generating_sql');
      sql = generateSQLFromPlan(plan);
      setCurrentSQL(sql);

      const fidelity = validateSQLFidelity(plan, sql);
      if (!fidelity.isFidelityGuaranteed) {
        stage = 'sql_fidelity_blocked';
        throw new Error(fidelity.reason || 'Generated SQL did not match the query plan.');
      }
      setPipelineStage('validating_security');
      const report = validateSQL(sql);
      setSecurityReport(report);
      if (!report.isSafe) {
        stage = 'security_blocked';
        status = 'BLOCKED';
        throw new Error(report.blockedReason || 'Only read-only analytical queries can be run.');
      }

      setPipelineStage('executing_sqlite');
      result = await queryDataset(sql);
      setCurrentResult(result);
      setCurrentInsight(computeDeterministicInsights(question, plan, result, dataset.currency, dataset.currencySymbol));
      setPipelineStage('complete');
      status = 'SUCCESS';
    } catch (error) {
      setPipelineStage(stage);
      setQueryError(error instanceof Error ? error.message : 'Could not answer this question.');
    } finally {
      const item: HistoryItem = {
        id,
        question,
        sql,
        timestamp: new Date(),
        status,
        rowCount: result?.rowCount,
        executionTimeMs: result?.executionTimeMs,
      };
      setHistory(previous => [item, ...previous].slice(0, 50));
      operationInProgress.current = false;
      setIsQuerying(false);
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

  return (
    <div className="app-shell">
      <AnalystHeader
        dataset={dataset}
        onOpenUpload={() => setIsUploadOpen(true)}
        onOpenSchema={() => setIsSchemaOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className={dataset ? 'workspace' : 'welcome-main'}>
        {!dataset ? (
          <UploadScreen
            error={queryError ?? (storageMessage || null)}
            onLoadDemo={handleLoadDemo}
            onOpenUpload={() => setIsUploadOpen(true)}
            isLoadingDataset={isLoadingDataset}
          />
        ) : (
          <>
            <FloatingQueryBar onAsk={handleAsk} isProcessing={isQuerying} disabled={isLoadingDataset} dataset={dataset} />
            <section className="workspace-result" aria-label="Analysis">
              {currentResult && currentInsight && !queryError ? (
                <Suspense fallback={<p role="status" className="workspace-notice">Loading results…</p>}>
                  <AnalystResponse
                    question={currentQuestion}
                    result={currentResult}
                    plan={currentPlan || undefined}
                    insight={currentInsight}
                    sql={currentSQL}
                    currency={dataset.currency}
                    currencySymbol={dataset.currencySymbol}
                  />
                </Suspense>
              ) : queryError ? (
                <div className="analysis-ledger" role="alert">
                  <p className="source-label">Question</p>
                  <h1 className="analysis-title">{currentQuestion}</h1>
                  <p className="workspace-notice form-error"><AlertTriangle aria-hidden="true" /> {queryError}</p>
                </div>
              ) : isQuerying ? (
                <div className="analysis-ledger" aria-busy="true">
                  <p className="source-label">Question</p>
                  <h1 className="analysis-title">{currentQuestion}</h1>
                  <p role="status" className="workspace-notice">Running query…</p>
                </div>
              ) : (
                <div className="workspace-ready">
                  <Table2 aria-hidden="true" />
                  <h1>Dataset ready</h1>
                  <p>Ask a question to see the result, chart, and SQL here.</p>
                </div>
              )}
            </section>
          </>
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
        isCurrentSaved={Boolean(savedDataset && savedDataset.id === dataset?.id)}
        savedName={savedDataset?.name}
        onSave={() => void updateSavedCopy(false)}
        onForget={() => void updateSavedCopy(true)}
        isSaving={isSavingDataset || isLoadingDataset}
        storageMessage={storageMessage}
      />

      <SecurityDemoModal
        isOpen={isSecurityDemoOpen}
        onClose={() => setIsSecurityDemoOpen(false)}
      />

      <QueryHistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        history={history}
        onReplay={item => { setIsHistoryOpen(false); void handleAsk(item.question); }}
        onClear={() => setHistory([])}
        onDelete={(id) => setHistory((prev) => prev.filter((h) => h.id !== id))}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onOpenDiagnostics={() => { setIsSettingsOpen(false); setIsDevPanelOpen(true); }}
        onOpenSecurityDemo={() => { setIsSettingsOpen(false); setIsSecurityDemoOpen(true); }}
        onSettingsSaved={() =>
          setAiMode(providerManager.hasActiveApiKey() ? providerManager.getActiveProviderType() : 'fallback')
        }
      />
    </div>
  );
}

export default App;
