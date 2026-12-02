import React, { useState, useMemo } from 'react';
import { ChevronDown, ChevronRight, Copy, Check, ChevronLeft, Download } from 'lucide-react';
import { Bar, Line, Doughnut, Pie } from 'react-chartjs-2';
import { QueryResult } from '../data/dataTypes';
import { QueryPlan } from '../ai/queryPlanner';
import { BusinessInsight, formatResultValue, isMonetaryColumn } from '../ai/insightsGenerator';
import { ChartType, detectBestChart } from '../analytics/chartDetector';
import { buildChartData, getChartOptions } from '../analytics/chartConfigs';

interface AnalystResponseProps {
  question: string;
  result: QueryResult;
  plan?: QueryPlan;
  insight: BusinessInsight;
  sql: string;
  currency?: string;
  currencySymbol?: string;
}

export const AnalystResponse: React.FC<AnalystResponseProps> = ({
  question,
  result,
  plan,
  insight,
  sql,
  currency,
  currencySymbol,
}) => {
  const [showSQL, setShowSQL] = useState(false);
  const [copiedSQL, setCopiedSQL] = useState(false);
  const [showFullTable, setShowFullTable] = useState(false);
  const [selectedChartType, setSelectedChartType] = useState<ChartType | null>(null);
  
  // Table state for full view
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  
  const recommendation = useMemo(() => detectBestChart(result, plan), [result, plan]);
  const suggestedType = recommendation.primaryType;
  const activeChartType = selectedChartType ?? (
    ['bar', 'horizontal_bar', 'line', 'area', 'pie', 'doughnut', 'table', 'kpi'].includes(suggestedType) ? suggestedType : 'bar'
  );

  // Chart data
  const chartData = useMemo(() => {
    return buildChartData(result, activeChartType, recommendation.labelColumn, recommendation.metricColumns);
  }, [result, activeChartType, recommendation]);

  const monetaryChart = recommendation.metricColumns.length > 0 &&
    recommendation.metricColumns.every(column => isMonetaryColumn(column, plan));
  const chartCurrency = monetaryChart ? currency : undefined;
  const chartCurrencySymbol = monetaryChart ? currencySymbol : undefined;
  const chartOptions = getChartOptions(activeChartType, chartCurrency, chartCurrencySymbol,
    recommendation.metricColumns[0], recommendation.metricColumns.length > 1);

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
    function csvCell(value: unknown) {
      if (value == null) return '';
      const text = String(value);
      const neutralized = typeof value === 'string' && /^[=+@-]/.test(text.trimStart()) ? "'" + text : text;
      return '"' + neutralized.replaceAll('"', '""') + '"';
    }
    const headers = result.columns.map(csvCell).join(',');
    const csvRows = result.values.map(row => row.map(csvCell).join(','));
    const blob = new Blob([`${headers}\n${csvRows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `query_result_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const numericColumns = new Set(result.columns.filter(column =>
    result.rows.some(row => typeof row[column] === 'number')
  ));
  const prettyLabel = (value: string) => value.replaceAll('_', ' ').replace(/^./, first => first.toUpperCase());
  const visibleRows = showFullTable ? paginatedRows : previewRows;

  return (
    <article className="analysis-ledger">
      <header className="analysis-heading">
        <p className="source-label">Question</p>
        <h1 className="analysis-title">{question}</h1>
      </header>

      <div className="answer-note">
        <p className="source-label">Result</p>
        <p>{insight.factualFinding.replace(/^./, first => first.toUpperCase())}</p>
        {insight.suggestedAnalysis && <p className="answer-suggestion">{insight.suggestedAnalysis}</p>}
      </div>

      {insight.keyMetrics.length > 0 && (
        <dl className="answer-metrics">
          {insight.keyMetrics.map((metric, index) => (
            <div key={index}>
              <dt>{prettyLabel(metric.label)}</dt>
              <dd>{metric.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {result.rows.length > 0 && chartData && (
        <section className="report-panel" aria-label="Result chart">
          <header className="report-panel-head">
            <div><h2>Chart</h2><p>{recommendation.metricColumns.map(prettyLabel).join(' · ')}</p></div>
            <select aria-label="Chart type" className="ui-select" value={activeChartType}
              onChange={event => setSelectedChartType(event.target.value as ChartType)}>
              {activeChartType === 'kpi' && <option value="kpi">Summary only</option>}
              {activeChartType === 'area' && <option value="area">Area chart</option>}
              <option value="bar">Bar chart</option>
              <option value="horizontal_bar">Horizontal bar</option>
              <option value="line">Line chart</option>
              <option value="pie">Pie chart</option>
              <option value="doughnut">Doughnut chart</option>
              <option value="table">Data table only</option>
            </select>
          </header>
          {activeChartType !== 'kpi' && activeChartType !== 'table' && (
            <div className="result-chart">
              {(activeChartType === 'bar' || activeChartType === 'horizontal_bar') &&
                <Bar data={chartData as any} options={chartOptions as any} />}
              {(activeChartType === 'line' || activeChartType === 'area') &&
                <Line data={chartData as any} options={chartOptions as any} />}
              {activeChartType === 'pie' && <Pie data={chartData as any} options={chartOptions as any} />}
              {activeChartType === 'doughnut' && <Doughnut data={chartData as any} options={chartOptions as any} />}
            </div>
          )}
        </section>
      )}

      <section className="report-panel" aria-label="Result table">
        <header className="report-panel-head">
          <h2>Result rows</h2>
          <button type="button" className="ui-button ui-button--secondary ui-button--small" onClick={handleExportCSV} disabled={!result.rows.length}>
            <Download aria-hidden="true" /> CSV
          </button>
        </header>
        <div className="result-table-scroll" tabIndex={0} role="region" aria-label="Scrollable result rows">
          <table className="result-table">
            <thead><tr>{result.columns.map(column => (
              <th scope="col" key={column} className={numericColumns.has(column) ? 'numeric-cell' : undefined}>{prettyLabel(column)}</th>
            ))}</tr></thead>
            <tbody>{visibleRows.map((row, index) => (
              <tr key={index}>{result.columns.map(column => (
                <td key={column} className={numericColumns.has(column) ? 'numeric-cell' : undefined}>
                  {formatResultValue(row[column], column, plan, currency, currencySymbol)}
                </td>
              ))}</tr>
            ))}</tbody>
          </table>
        </div>
        <footer className="report-panel-foot">
          <span>Showing {visibleRows.length} of {result.rowCount.toLocaleString()} rows</span>
          <div>
            {result.rows.length > 5 && (
              <button className="plain-action" type="button" aria-expanded={showFullTable} onClick={() => setShowFullTable(!showFullTable)}>
                {showFullTable ? 'Show less' : 'View all'}
              </button>
            )}
            {showFullTable && totalPages > 1 && (
              <div className="report-pages">
                <button className="icon-button" type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setCurrentPage(currentPage - 1)}>
                  <ChevronLeft aria-hidden="true" />
                </button>
                <span>Page {currentPage} of {totalPages}</span>
                <button className="icon-button" type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setCurrentPage(currentPage + 1)}>
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </footer>
      </section>

      <section className="report-panel sql-panel" aria-label="SQL source">
        <div className="report-panel-head">
          <button type="button" className="plain-action" aria-expanded={showSQL} onClick={() => setShowSQL(!showSQL)}>
            {showSQL ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />} View SQL
          </button>
          {showSQL && (
            <button type="button" className="ui-button ui-button--secondary ui-button--small" onClick={handleCopySQL}>
              {copiedSQL ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copiedSQL ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
        {showSQL && <pre><code>{sql}</code></pre>}
      </section>
    </article>
  );
};
