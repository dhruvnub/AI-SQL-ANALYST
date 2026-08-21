import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ChartOptions,
} from 'chart.js';
import { QueryResult } from '../data/dataTypes';
import { ChartType } from './chartDetector';
import { formatValue } from '../ai/insightsGenerator';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export const PALETTE = [
  '#6366F1', // Indigo primary
  '#06B6D4', // Cyan
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#F43F5E', // Rose
  '#8B5CF6', // Purple
  '#EC4899', // Pink
  '#3B82F6', // Blue
  '#14B8A6', // Teal
  '#EAB308', // Yellow
];

export const PALETTE_BG = [
  'rgba(99, 102, 241, 0.75)',
  'rgba(6, 182, 212, 0.75)',
  'rgba(16, 185, 129, 0.75)',
  'rgba(245, 158, 11, 0.75)',
  'rgba(244, 63, 94, 0.75)',
  'rgba(139, 92, 246, 0.75)',
  'rgba(236, 72, 153, 0.75)',
  'rgba(59, 130, 246, 0.75)',
  'rgba(20, 184, 166, 0.75)',
  'rgba(234, 179, 8, 0.75)',
];

function isPercentageMetric(metricName?: string): boolean {
  if (!metricName) return false;
  const lower = metricName.toLowerCase();
  return (
    lower.includes('margin') ||
    lower.includes('percentage') ||
    lower.includes('growth_rate') ||
    lower.includes('conversion_rate') ||
    lower.includes('rate') ||
    lower.endsWith('_pct') ||
    lower.includes('%')
  );
}

/**
 * Builds Chart.js dataset and labels for a given query result and chart type.
 */
export function buildChartData(
  result: QueryResult,
  chartType: ChartType,
  labelCol: string,
  metricCols: string[]
) {
  const labels = result.rows.map((r) => String(r[labelCol] ?? 'Unknown'));

  // If there is a derived margin/percentage metric along with component totals,
  // isolate the percentage metric for bar/line charts so the scales aren't distorted
  const marginMetric = metricCols.find((m) => isPercentageMetric(m));
  const activeMetricCols =
    marginMetric && (chartType === 'bar' || chartType === 'horizontal_bar')
      ? [marginMetric]
      : metricCols;

  if (chartType === 'doughnut' || chartType === 'pie') {
    const primaryMetric = activeMetricCols[0] || result.columns[1];
    const data = result.rows.map((r) => Number(r[primaryMetric]) || 0);

    return {
      labels,
      datasets: [
        {
          label: primaryMetric,
          data,
          backgroundColor: PALETTE_BG.slice(0, labels.length),
          borderColor: PALETTE.slice(0, labels.length),
          borderWidth: 2,
          hoverOffset: 8,
        },
      ],
    };
  }

  // Multi-metric / Single-metric bar, horizontal bar, line, area
  const datasets = activeMetricCols.map((mCol, idx) => {
    const color = PALETTE[idx % PALETTE.length];
    const bgColor = PALETTE_BG[idx % PALETTE_BG.length];
    const data = result.rows.map((r) => Number(r[mCol]) || 0);

    const isArea = chartType === 'area';

    return {
      label: mCol.replace(/_/g, ' ').toUpperCase(),
      data,
      backgroundColor: isArea ? `rgba(${idx === 0 ? '99, 102, 241' : '6, 182, 212'}, 0.25)` : bgColor,
      borderColor: color,
      borderWidth: 2,
      borderRadius: chartType === 'bar' || chartType === 'horizontal_bar' ? 6 : 0,
      fill: isArea,
      tension: 0.35,
      pointBackgroundColor: color,
      pointBorderColor: '#0B0F19',
      pointBorderWidth: 2,
      pointRadius: 4,
      pointHoverRadius: 7,
    };
  });

  return { labels, datasets };
}

/**
 * Returns customized dark theme options for Chart.js.
 */
export function getChartOptions(
  chartType: ChartType,
  currency?: string,
  currencySymbol?: string,
  primaryMetricName?: string
): ChartOptions<'bar' | 'line' | 'doughnut' | 'pie'> {
  const isHorizontal = chartType === 'horizontal_bar';
  const isPct = isPercentageMetric(primaryMetricName);

  return {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: isHorizontal ? 'y' : 'x',
    plugins: {
      legend: {
        display: chartType === 'doughnut' || chartType === 'pie' || chartType === 'line' || chartType === 'area',
        position: 'top',
        labels: {
          color: '#94A3B8',
          font: { family: 'Inter', size: 12, weight: 500 },
          boxWidth: 12,
          boxHeight: 12,
          usePointStyle: true,
        },
      },
      tooltip: {
        backgroundColor: 'rgba(15, 23, 42, 0.95)',
        titleColor: '#F8FAFC',
        bodyColor: '#E2E8F0',
        borderColor: 'rgba(255, 255, 255, 0.12)',
        borderWidth: 1,
        padding: 12,
        cornerRadius: 8,
        titleFont: { family: 'Inter', size: 13, weight: 600 },
        bodyFont: { family: 'Inter', size: 12 },
        callbacks: {
          label: (context) => {
            const rawVal = context.raw as number;
            const dsLabel = context.dataset.label || 'Value';
            const isThisPct = isPercentageMetric(dsLabel) || isPct;

            const formatted = isThisPct
              ? `${rawVal.toFixed(2)}%`
              : formatValue(rawVal, currency, currencySymbol);
            return `  ${dsLabel}: ${formatted}`;
          },
        },
      },
    },
    scales: chartType === 'doughnut' || chartType === 'pie'
      ? undefined
      : {
          x: {
            grid: {
              color: 'rgba(255, 255, 255, 0.05)',
            },
            ticks: {
              color: '#94A3B8',
              font: { family: 'Inter', size: 11 },
              maxRotation: 45,
              callback: function (value, index) {
                if (isHorizontal) {
                  const num = Number(this.getLabelForValue(index as number) || value);
                  if (isPct) return `${num.toFixed(1)}%`;
                  return formatValue(num, currency, currencySymbol);
                }
                return this.getLabelForValue(value as number);
              },
            },
          },
          y: {
            grid: {
              color: 'rgba(255, 255, 255, 0.05)',
            },
            ticks: {
              color: '#94A3B8',
              font: { family: 'Inter', size: 11 },
              callback: (value) => {
                const num = Number(value);
                if (isPct) {
                  return `${num.toFixed(1)}%`;
                }
                return formatValue(num, currency, currencySymbol);
              },
            },
          },
        },
  };
}
