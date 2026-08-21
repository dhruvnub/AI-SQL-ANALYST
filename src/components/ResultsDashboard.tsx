import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  Table as TableIcon,
  Clock,
  Database,
  Download,
  Copy,
  Check,
  Edit3,
  Play,
  Sparkles,
  TrendingUp,
  Award,
  Hash,
  ChevronLeft,
  ChevronRight,
  Search,
  ShieldCheck,
  CheckCircle2,
  Lightbulb,
} from 'lucide-react';
import { Bar, Line, Doughnut, Pie } from 'react-chartjs-2';
import { QueryResult } from '../data/dataTypes';
import { QueryPlan } from '../ai/queryPlanner';
import { BusinessInsight, formatValue } from '../ai/insightsGenerator';
import { ChartRecommendation, ChartType, detectBestChart } from '../analytics/chartDetector';
import { buildChartData, getChartOptions } from '../analytics/chartConfigs';
import { validateSQL } from '../security/sqlValidator';
import { QueryPlanInspector } from './QueryPlanInspector';

interface ResultsDashboardProps {
  result: QueryResult;
  plan?: QueryPlan;
  insight: BusinessInsight;
  sql: string;
  currency?: string;
  currencySymbol?: string;
  onExecuteCustomSQL: (sql: string) => void;
  isExecuting?: boolean;
}

export const ResultsDashboard: React.FC<ResultsDashboardProps> = ({
  result,
  plan,
  insight,
  sql,
  currency,
  currencySymbol,
  onExecuteCustomSQL,
  isExecuting = false,
}) => {
  // Chart recommendation and manual switcher
  const recommendation: ChartRecommendation = useMemo(() => {
    return detectBestChart(result, plan);
  }, [result, plan]);

  const [activeChartType, setActiveChartType] = useState<ChartType>(recommendation.primaryType);
  const [copiedSQL, setCopiedSQL] = useState(false);
  const [copiedInsight, setCopiedInsight] = useState(false);

  // SQL Sandbox Editor
  const [isEditingSQL, setIsEditingSQL] = useState(false);
  const [editedSQL, setEditedSQL] = useState(sql);
  const [sandboxError, setSandboxError] = useState<string | null>(null);

  // Table State: Search, Sort, Pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Update active chart when new query runs
  React.useEffect(() => {
    setActiveChartType(recommendation.primaryType);
    setEditedSQL(sql);
    setIsEditingSQL(false);
    setSandboxError(null);
    setCurrentPage(1);
  }, [sql, recommendation.primaryType]);

  // Copy helpers
  const handleCopySQL = () => {
    navigator.clipboard.writeText(isEditingSQL ? editedSQL : sql);
    setCopiedSQL(true);
    setTimeout(() => setCopiedSQL(false), 2000);
  };

  const handleCopyInsight = () => {
    const text = `${insight.headline}\n\n[FACTUAL FINDINGS]\n${insight.factualFinding}\n\n[SUGGESTED NEXT ANALYSIS]\n${insight.suggestedAnalysis}`;
    navigator.clipboard.writeText(text);
    setCopiedInsight(true);
    setTimeout(() => setCopiedInsight(false), 2000);
  };

  // Run edited SQL through same security layer
  const handleRunSandbox = () => {
    setSandboxError(null);
    const securityReport = validateSQL(editedSQL);

    if (!securityReport.isSafe) {
      setSandboxError(`🚨 Security Blocked (${securityReport.riskLevel}): ${securityReport.blockedReason}`);
      return;
    }

    onExecuteCustomSQL(editedSQL);
  };

  // Export CSV
  const handleExportCSV = () => {
    if (!result.rows || result.rows.length === 0) return;
    const headers = result.columns.join(',');
    const csvRows = result.rows.map((row) =>
      result.columns
        .map((col) => {
          const val = row[col];
          if (val === null || val === undefined) return '';
          const str = String(val);
          return str.includes(',') || str.includes('"') || str.includes('\n')
            ? `"${str.replace(/"/g, '""')}"`
            : str;
        })
        .join(',')
    );
    const blob = new Blob([`${headers}\n${csvRows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `query_result_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export JSON
  const handleExportJSON = () => {
    if (!result.rows || result.rows.length === 0) return;
    const blob = new Blob([JSON.stringify(result.rows, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `query_result_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Filtered and Sorted Table Rows
  const processedRows = useMemo(() => {
    let rows = [...result.rows];

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      rows = rows.filter((r) =>
        result.columns.some((c) => String(r[c] ?? '').toLowerCase().includes(term))
      );
    }

    if (sortColumn) {
      rows.sort((a, b) => {
        const valA = a[sortColumn];
        const valB = b[sortColumn];
        if (valA === valB) return 0;
        if (valA === null || valA === undefined) return 1;
        if (valB === null || valB === undefined) return -1;

        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortDirection === 'asc' ? valA - valB : valB - valA;
        }
        return sortDirection === 'asc'
          ? String(valA).localeCompare(String(valB))
          : String(valB).localeCompare(String(valA));
      });
    }

    return rows;
  }, [result.rows, result.columns, searchTerm, sortColumn, sortDirection]);

  // Paginated Rows
  const totalPages = Math.ceil(processedRows.length / pageSize) || 1;
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return processedRows.slice(start, start + pageSize);
  }, [processedRows, currentPage, pageSize]);

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('desc');
    }
  };

  // Chart data
  const chartData = useMemo(() => {
    return buildChartData(
      result,
      activeChartType,
      recommendation.labelColumn,
      recommendation.metricColumns
    );
  }, [result, activeChartType, recommendation]);

  const primaryMetric = recommendation.metricColumns[0];
  const isPrimaryPct = useMemo(() => {
    if (!primaryMetric) return false;
    const lower = primaryMetric.toLowerCase();
    return (
      lower.includes('margin') ||
      lower.includes('percentage') ||
      lower.includes('growth_rate') ||
      lower.includes('conversion_rate') ||
      lower.includes('rate') ||
      lower.endsWith('_pct') ||
      lower.includes('%')
    );
  }, [primaryMetric]);

  // KPI calculations
  const totalMetricVal = useMemo(() => {
    if (!primaryMetric || result.rows.length === 0) return null;
    if (isPrimaryPct) {
      // For percentage metrics, show top entity's percentage or average
      return Number(result.rows[0][primaryMetric]) || 0;
    }
    return result.rows.reduce((sum, r) => sum + (Number(r[primaryMetric]) || 0), 0);
  }, [result.rows, primaryMetric, isPrimaryPct]);

  const topEntityName = useMemo(() => {
    if (result.rows.length === 0) return null;
    const lCol = recommendation.labelColumn;
    return String(result.rows[0][lCol] ?? '');
  }, [result.rows, recommendation.labelColumn]);

  const secReport = useMemo(() => validateSQL(sql), [sql]);

  return (
    <div className="space-y-6">
      {/* 0. Development / Debug QueryPlan Inspector */}
      <QueryPlanInspector
        question={plan?.explanation || 'Query Execution'}
        plan={plan || null}
        sql={sql}
        securityReport={secReport}
        result={result}
      />

      {/* 1. Top KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* KPI 1: Primary Value */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-medium">
              {isPrimaryPct
                ? primaryMetric?.toLowerCase().includes('growth')
                  ? 'Growth Rate %'
                  : 'Top Rate %'
                : result.rows.length === 1
                ? 'Result Value'
                : 'Total Aggregate'}
            </span>
            <TrendingUp className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            {totalMetricVal !== null
              ? isPrimaryPct
                ? `${totalMetricVal > 0 && primaryMetric?.toLowerCase().includes('growth') ? '+' : ''}${totalMetricVal.toFixed(2)}%`
                : formatValue(totalMetricVal, currency, currencySymbol)
              : `${result.rowCount} records`}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            {primaryMetric
              ? `Metric: ${primaryMetric.replace(/_/g, ' ')}`
              : 'Direct query rows'}
          </div>
        </div>

        {/* KPI 2: Top Entity */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-medium">Top Performer</span>
            <Award className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-cyan-300 tracking-tight truncate">
            {topEntityName || 'N/A'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            Rank #1 in result set
          </div>
        </div>

        {/* KPI 3: Record Count */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-medium">Records Returned</span>
            <Hash className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            {result.rowCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {result.columns.length} columns in result
          </div>
        </div>

        {/* KPI 4: Execution Latency */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-medium">SQLite Execution</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-emerald-400 font-mono tracking-tight">
            {result.executionTimeMs} ms
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            In-Browser SQLite WASM
          </div>
        </div>
      </div>

      {/* 2. AI Business Insight Card with Factual Findings vs Suggested Next Analysis */}
      <div className="rounded-xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/40 via-slate-900/80 to-slate-900/80 p-5 backdrop-blur-md shadow-glow-primary/20 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                AI Business Insight
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-400 border border-slate-700">
              {insight.generatedBy === 'openrouter' ? 'OpenRouter LLM + Verified Math' : 'Computed Metrics'}
            </span>
            <button
              onClick={handleCopyInsight}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
              title="Copy Insight"
            >
              {copiedInsight ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Headline */}
        <h3 className="text-base sm:text-lg font-bold text-white">
          {insight.headline}
        </h3>

        {/* Metric Chips */}
        {insight.keyMetrics && insight.keyMetrics.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {insight.keyMetrics.map((km, i) => (
              <div
                key={i}
                className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs"
              >
                <span className="text-slate-400 block text-[10px]">{km.label}</span>
                <span className="font-bold text-indigo-300 font-mono">{km.value}</span>
              </div>
            ))}
          </div>
        )}

        {/* Clear Distinction: 1. FACTUAL FINDINGS */}
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3.5 space-y-1.5">
          <div className="flex items-center space-x-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Factual Findings
            </span>
            <span className="text-[10px] text-emerald-300/70 font-medium ml-1">
              (Directly supported by query results)
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            {insight.factualFinding}
          </p>
        </div>

        {/* Clear Distinction: 2. OPTIONAL RECOMMENDATION / SUGGESTED NEXT ANALYSIS */}
        <div className="rounded-lg border border-indigo-500/30 bg-indigo-950/20 p-3.5 space-y-1.5">
          <div className="flex items-center space-x-1.5">
            <Lightbulb className="h-4 w-4 text-cyan-400 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
              Optional Recommendation / Suggested Next Analysis
            </span>
            <span className="text-[10px] text-cyan-300/70 font-medium ml-1">
              (Exploratory hypothesis / next queries)
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {insight.suggestedAnalysis}
          </p>
        </div>
      </div>

      {/* 3. Interactive Visualization Card */}
      {activeChartType !== 'kpi' && activeChartType !== 'table' && result.rows.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 backdrop-blur-md">
          {/* Header & Chart Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6 pb-3 border-b border-slate-800/80">
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight flex items-center space-x-2">
                <BarChart3 className="h-4 w-4 text-indigo-400" />
                <span>Visual Analytics</span>
              </h3>
              <p className="text-xs text-slate-400">
                {recommendation.reason}
              </p>
            </div>

            {/* Chart Type Switcher */}
            <div className="flex items-center space-x-1 bg-slate-950/80 p-1 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setActiveChartType('bar')}
                className={`flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium transition-all ${
                  activeChartType === 'bar'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Vertical Bar Chart"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Bar</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveChartType('horizontal_bar')}
                className={`flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium transition-all ${
                  activeChartType === 'horizontal_bar'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Horizontal Bar Chart"
              >
                <BarChart3 className="h-3.5 w-3.5 rotate-90" />
                <span className="hidden md:inline">Horizontal</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveChartType('line')}
                className={`flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium transition-all ${
                  activeChartType === 'line'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Line Chart"
              >
                <LineChartIcon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Line</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveChartType('area')}
                className={`flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium transition-all ${
                  activeChartType === 'area'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Area Chart"
              >
                <LineChartIcon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Area</span>
              </button>

              {result.rows.length <= 12 && (
                <button
                  type="button"
                  onClick={() => setActiveChartType('doughnut')}
                  className={`flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium transition-all ${
                    activeChartType === 'doughnut'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="Doughnut Chart"
                >
                  <PieChartIcon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Doughnut</span>
                </button>
              )}
            </div>
          </div>

          {/* Chart Canvas */}
          <div className="h-72 sm:h-80 w-full">
            {activeChartType === 'bar' || activeChartType === 'horizontal_bar' ? (
              <Bar
                data={chartData}
                options={getChartOptions(activeChartType, currency, currencySymbol, primaryMetric) as any}
              />
            ) : activeChartType === 'line' || activeChartType === 'area' ? (
              <Line
                data={chartData}
                options={getChartOptions(activeChartType, currency, currencySymbol, primaryMetric) as any}
              />
            ) : activeChartType === 'doughnut' ? (
              <Doughnut
                data={chartData}
                options={getChartOptions('doughnut', currency, currencySymbol, primaryMetric) as any}
              />
            ) : (
              <Pie
                data={chartData}
                options={getChartOptions('pie', currency, currencySymbol, primaryMetric) as any}
              />
            )}
          </div>
        </div>
      )}

      {/* 4. SQL Viewer & Sandbox Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
          <div className="flex items-center space-x-2">
            <Database className="h-4 w-4 text-cyan-400" />
            <span className="text-sm font-bold text-white tracking-tight">
              Generated SQL
            </span>
            <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-500/20 flex items-center space-x-1">
              <ShieldCheck className="h-3 w-3" />
              <span>Read-Only AST Verified</span>
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                setIsEditingSQL(!isEditingSQL);
                setSandboxError(null);
              }}
              className="inline-flex items-center space-x-1 rounded bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700 transition-colors"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{isEditingSQL ? 'Cancel Edit' : 'Edit & Run in Sandbox'}</span>
            </button>

            <button
              onClick={handleCopySQL}
              className="inline-flex items-center space-x-1 rounded bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700 transition-colors"
            >
              {copiedSQL ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedSQL ? 'Copied' : 'Copy SQL'}</span>
            </button>
          </div>
        </div>

        {/* Sandbox alert if error */}
        {sandboxError && (
          <div className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300 font-mono">
            {sandboxError}
          </div>
        )}

        {/* SQL Display or Edit Box */}
        {isEditingSQL ? (
          <div className="space-y-3">
            <textarea
              value={editedSQL}
              onChange={(e) => setEditedSQL(e.target.value)}
              rows={5}
              className="w-full rounded-lg border border-indigo-500/50 bg-slate-950 p-3 font-mono text-xs text-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                🔒 Sandbox queries must pass the same strict read-only security validator.
              </span>
              <button
                onClick={handleRunSandbox}
                disabled={isExecuting}
                className="inline-flex items-center space-x-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-all disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Execute Safe Query</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-slate-200 overflow-x-auto">
            <pre className="text-indigo-300">
              <code>{sql}</code>
            </pre>
          </div>
        )}
      </div>

      {/* 5. Interactive Data Table Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 backdrop-blur-md space-y-4">
        {/* Table Header: Search & Export */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight flex items-center space-x-2">
              <TableIcon className="h-4 w-4 text-emerald-400" />
              <span>Query Results Table</span>
            </h3>
            <p className="text-xs text-slate-400">
              Showing {processedRows.length} matching rows
            </p>
          </div>

          <div className="flex items-center space-x-2">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Filter table rows..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none w-44 sm:w-56"
              />
            </div>

            {/* Export CSV */}
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center space-x-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 hover:text-white transition-colors"
              title="Export as CSV"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">CSV</span>
            </button>

            {/* Export JSON */}
            <button
              onClick={handleExportJSON}
              className="inline-flex items-center space-x-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 hover:text-white transition-colors"
              title="Export as JSON"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">JSON</span>
            </button>
          </div>
        </div>

        {/* Table View */}
        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="border-b border-slate-800 bg-slate-900/90 text-[11px] uppercase tracking-wider text-slate-400 font-mono">
              <tr>
                <th className="py-2.5 px-3 w-10 text-slate-500">#</th>
                {result.columns.map((col) => (
                  <th
                    key={col}
                    onClick={() => handleSort(col)}
                    className="py-2.5 px-3 font-semibold hover:text-white cursor-pointer select-none"
                  >
                    <div className="flex items-center space-x-1">
                      <span>{col}</span>
                      {sortColumn === col && (
                        <span className="text-indigo-400">
                          {sortDirection === 'asc' ? '▲' : '▼'}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-sans">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={result.columns.length + 1} className="py-8 text-center text-slate-500">
                    No matching records found.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row, rowIdx) => (
                  <tr key={rowIdx} className="hover:bg-slate-900/60 transition-colors">
                    <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">
                      {(currentPage - 1) * pageSize + rowIdx + 1}
                    </td>
                    {result.columns.map((col) => {
                      const val = row[col];
                      const isNum = typeof val === 'number';
                      const isColPct =
                        col.toLowerCase().includes('margin') ||
                        col.toLowerCase().includes('percentage') ||
                        col.toLowerCase().includes('growth_rate') ||
                        col.toLowerCase().includes('conversion_rate') ||
                        col.endsWith('_pct') ||
                        col.includes('%');

                      return (
                        <td
                          key={col}
                          className={`py-2 px-3 ${isNum ? 'font-mono text-indigo-300' : 'text-slate-200'}`}
                        >
                          {val === null || val === undefined ? (
                            <span className="text-slate-600 italic">null</span>
                          ) : isNum ? (
                            isColPct ? (
                              <span className="font-semibold text-emerald-400 font-mono">
                                {(Number(val) || 0).toFixed(2)}%
                              </span>
                            ) : (
                              formatValue(val, currency, currencySymbol)
                            )
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {processedRows.length > pageSize && (
          <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
            <div>
              Showing {(currentPage - 1) * pageSize + 1} to{' '}
              {Math.min(currentPage * pageSize, processedRows.length)} of{' '}
              {processedRows.length} rows
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1 rounded bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <span className="font-mono text-slate-200">
                Page {currentPage} of {totalPages}
              </span>

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1 rounded bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
