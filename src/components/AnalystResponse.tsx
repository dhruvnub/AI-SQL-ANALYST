import React, { useState, useMemo } from 'react';
import { ChevronDown, ChevronRight, Copy, Check, Table2, BarChart3, ChevronLeft, Download } from 'lucide-react';
import { Bar, Line, Doughnut, Pie } from 'react-chartjs-2';
import { QueryResult } from '../data/dataTypes';
import { QueryPlan } from '../ai/queryPlanner';
import { BusinessInsight, formatValue } from '../ai/insightsGenerator';
import { ChartRecommendation, ChartType, detectBestChart } from '../analytics/chartDetector';
import { buildChartData, getChartOptions } from '../analytics/chartConfigs';

interface AnalystResponseProps {
  question: string;
  result: QueryResult;
  plan?: QueryPlan;
  insight: BusinessInsight;
  sql: string;
  currency?: string;
  currencySymbol?: string;
  timestamp: Date;
}

export const AnalystResponse: React.FC<AnalystResponseProps> = ({
  question,
  result,
  plan,
  insight,
  sql,
  currency,
  currencySymbol,
  timestamp,
}) => {
  const [showSQL, setShowSQL] = useState(false);
  const [copiedSQL, setCopiedSQL] = useState(false);
  const [showFullTable, setShowFullTable] = useState(false);
  const [selectedChartType, setSelectedChartType] = useState<ChartType | null>(null);
  
  // Table state for full view
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  
  const recommendation = useMemo(() => detectBestChart(result, plan), [result, plan]);
  const activeChartType = selectedChartType || recommendation.primaryType;

  // Chart data
  const chartData = useMemo(() => {
    return buildChartData(result, activeChartType, recommendation.labelColumn, recommendation.metricColumns);
  }, [result, activeChartType, recommendation]);

  // Adjust chart colors to match the restrained blue/violet premium theme
  const premiumChartData = useMemo(() => {
    if (!chartData) return chartData;
    return {
      ...chartData,
      datasets: chartData.datasets.map(ds => ({
        ...ds,
        backgroundColor: 'rgba(99, 102, 241, 0.8)', // Indigo 500
        borderColor: 'rgba(99, 102, 241, 1)',
        hoverBackgroundColor: 'rgba(129, 140, 248, 0.9)', // Indigo 400
      }))
    };
  }, [chartData]);

  // Table Data
  const previewRows = result.rows.slice(0, 5);
  const totalPages = Math.ceil(result.rows.length / pageSize) || 1;
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return result.rows.slice(start, start + pageSize);
  }, [result.rows, currentPage]);

  const handleCopySQL = () => {
    navigator.clipboard.writeText(sql);
    setCopiedSQL(true);
    setTimeout(() => setCopiedSQL(false), 2000);
  };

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

  return (
    <div className="w-full max-w-4xl mx-auto py-8">
      {/* 1. User Question */}
      <div className="flex items-start space-x-4 mb-6">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-border)] text-[var(--text-secondary)]">
          <span className="text-xs font-medium">U</span>
        </div>
        <div className="flex-1 pt-1">
          <h2 className="text-lg font-medium text-[var(--text-primary)]">
            {question}
          </h2>
        </div>
      </div>

      {/* 2. Analyst Answer Container */}
      <div className="flex items-start space-x-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-subtle)] text-[var(--accent-color)] border border-[var(--surface-border)]">
          <BarChart3 className="h-4 w-4" />
        </div>
        
        <div className="flex-1 min-w-0 pt-1 space-y-6">
          
          {/* A. Narrative Answer */}
          <div className="prose prose-invert max-w-none">
            <p className="text-[15px] leading-relaxed text-[var(--text-primary)]">
              {insight.factualFinding}
            </p>
            {insight.suggestedAnalysis && (
              <p className="text-[14px] leading-relaxed text-[var(--text-secondary)] mt-2">
                <span className="font-medium mr-1 text-[var(--text-muted)]">Suggestion:</span>
                {insight.suggestedAnalysis}
              </p>
            )}
          </div>

          {/* B. Optional KPI Row */}
          {insight.keyMetrics && insight.keyMetrics.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {insight.keyMetrics.map((km, i) => (
                <div key={i} className="flex flex-col px-4 py-2 rounded bg-[var(--surface-card)] border border-[var(--surface-border)]">
                  <span className="text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">{km.label}</span>
                  <span className="text-lg font-semibold text-[var(--text-primary)]">{km.value}</span>
                </div>
              ))}
            </div>
          )}

          {/* C. Primary Chart */}
          {result.rows.length > 0 && premiumChartData && (
            <div className="w-full p-4 rounded-lg bg-[var(--surface-card)] border border-[var(--surface-border)]">
              <div className="flex justify-end mb-4">
                <select 
                  className="bg-[var(--surface-elevated)] border border-[var(--surface-border)] text-[var(--text-secondary)] text-xs rounded px-2 py-1 outline-none cursor-pointer hover:border-[var(--text-muted)] transition-colors"
                  value={activeChartType}
                  onChange={(e) => setSelectedChartType(e.target.value as ChartType)}
                >
                  <option value="bar">Bar Chart</option>
                  <option value="horizontal_bar">Horizontal Bar</option>
                  <option value="line">Line Chart</option>
                  <option value="pie">Pie Chart</option>
                  <option value="doughnut">Doughnut Chart</option>
                  <option value="table">Data Table Only</option>
                </select>
              </div>
              {activeChartType !== 'kpi' && activeChartType !== 'table' && (
                <div className="h-72 w-full">
                  {activeChartType === 'bar' && (
                    <Bar data={premiumChartData as any} options={getChartOptions('bar', currency, currencySymbol) as any} />
                  )}
                  {activeChartType === 'horizontal_bar' && (
                    <Bar data={premiumChartData as any} options={getChartOptions('horizontal_bar', currency, currencySymbol) as any} />
                  )}
                  {activeChartType === 'line' && (
                    <Line data={premiumChartData as any} options={getChartOptions('line', currency, currencySymbol) as any} />
                  )}
                  {activeChartType === 'pie' && (
                    <Pie data={premiumChartData as any} options={getChartOptions('pie', currency, currencySymbol) as any} />
                  )}
                  {activeChartType === 'doughnut' && (
                    <Doughnut data={premiumChartData as any} options={getChartOptions('doughnut', currency, currencySymbol) as any} />
                  )}
                </div>
              )}
            </div>
          )}

          {/* D. Data Table */}
          <div className="rounded-lg border border-[var(--surface-border)] bg-[var(--surface-card)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-[var(--surface-elevated)] text-[var(--text-secondary)] border-b border-[var(--surface-border)]">
                  <tr>
                    {result.columns.map((col) => (
                      <th key={col} className="px-4 py-3 font-medium text-xs">
                        {col.replace(/_/g, ' ')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--surface-border)] text-[var(--text-primary)]">
                  {(showFullTable ? paginatedRows : previewRows).map((row, idx) => (
                    <tr key={idx} className="hover:bg-[var(--surface-elevated)] transition-colors">
                      {result.columns.map((col) => {
                        const val = row[col];
                        return (
                          <td key={col} className="px-4 py-2.5 text-[13px]">
                            {typeof val === 'number'
                              ? col.toLowerCase().includes('year') || col.toLowerCase().includes('id')
                                ? val
                                : formatValue(val, currency, currencySymbol)
                              : String(val ?? '-')}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Table Footer / Controls */}
            <div className="flex items-center justify-between px-4 py-2 bg-[var(--bg-main)] border-t border-[var(--surface-border)] text-xs text-[var(--text-muted)]">
              <div>
                {!showFullTable && result.rows.length > 5 ? (
                  <span>Showing top 5 of {result.rowCount.toLocaleString()} rows</span>
                ) : (
                  <span>
                    Showing {paginatedRows.length} of {result.rowCount.toLocaleString()} rows
                  </span>
                )}
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={handleExportCSV}
                  className="hover:text-[var(--text-primary)] flex items-center space-x-1"
                >
                  <Download className="h-3 w-3" />
                  <span>CSV</span>
                </button>

                {result.rows.length > 5 && (
                  <button
                    onClick={() => setShowFullTable(!showFullTable)}
                    className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {showFullTable ? 'Show less' : 'View all'}
                  </button>
                )}
              </div>
            </div>

            {/* Pagination Controls for Full Table */}
            {showFullTable && totalPages > 1 && (
              <div className="flex items-center justify-center space-x-4 p-2 border-t border-[var(--surface-border)] bg-[var(--surface-elevated)]">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs text-[var(--text-secondary)]">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* E. View SQL Disclosure */}
          <div className="flex justify-end pt-2">
            <button
              onClick={() => setShowSQL(!showSQL)}
              className="flex items-center space-x-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors"
            >
              {showSQL ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>View SQL</span>
            </button>
          </div>

          {showSQL && (
            <div className="rounded-lg border border-[var(--surface-border)] bg-[var(--surface-elevated)] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--surface-border)] bg-[#0d0d12]">
                <span className="text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                  Generated SQL
                </span>
                <button
                  onClick={handleCopySQL}
                  className="flex items-center space-x-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  {copiedSQL ? (
                    <>
                      <Check className="h-3 w-3 text-[var(--success-color)]" />
                      <span className="text-[var(--success-color)]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 text-[13px] font-mono text-[var(--text-primary)] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                {sql}
              </pre>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
