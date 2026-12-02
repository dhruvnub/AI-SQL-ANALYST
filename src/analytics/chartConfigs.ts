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

export const PALETTE = ['#176858', '#73867f', '#a5947b', '#a6ada0', '#485c55'];
export const PALETTE_BG = ['#278574', '#8d9f96', '#baa88c', '#bac2b4', '#5f7569'];

const chartFont = 'Aptos, Segoe UI, system-ui, sans-serif';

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
          backgroundColor: labels.map((_, index) => PALETTE_BG[index % PALETTE_BG.length]),
          borderColor: '#fffefa',
          borderWidth: 2,
          hoverOffset: 2,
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
      label: mCol.replace(/_/g, ' ').replace(/^./, first => first.toUpperCase()),
      data,
      backgroundColor: isArea ? color + '36' : bgColor,
      borderColor: color,
      borderWidth: 2,
      borderRadius: chartType === 'bar' || chartType === 'horizontal_bar' ? 2 : 0,
      fill: isArea,
      tension: 0.18,
      pointBackgroundColor: color,
      pointBorderColor: '#fffefa',
      pointBorderWidth: 2,
      pointRadius: 4,
      pointHoverRadius: 5,
    };
  });

  return { labels, datasets };
}

/**
 * Returns workspace options for Chart.js.
 */
export function getChartOptions(
  chartType: ChartType,
  currency?: string,
  currencySymbol?: string,
  primaryMetricName?: string,
  showSeriesLegend = true,
): ChartOptions<'bar' | 'line' | 'doughnut' | 'pie'> {
  const isHorizontal = chartType === 'horizontal_bar';
  const isPct = isPercentageMetric(primaryMetricName);

  return {
    responsive: true,
    animation: false,
    maintainAspectRatio: false,
    indexAxis: isHorizontal ? 'y' : 'x',
    plugins: {
      legend: {
        display: chartType === 'doughnut' || chartType === 'pie' || showSeriesLegend,
        position: 'top',
        labels: {
          color: '#58625c',
          font: { family: chartFont, size: 12, weight: 500 },
          boxWidth: 12,
          boxHeight: 12,
          usePointStyle: true,
        },
      },
      tooltip: {
        backgroundColor: '#24352f',
        titleColor: '#fffefa',
        bodyColor: '#eeeae3',
        borderColor: 'rgba(255, 255, 255, 0.12)',
        borderWidth: 1,
        padding: 12,
        cornerRadius: 8,
        titleFont: { family: chartFont, size: 13, weight: 600 },
        bodyFont: { family: chartFont, size: 12 },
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
            grid: { display: isHorizontal, color: '#e7e5de' },
            ticks: {
              color: '#58625c',
              font: { family: chartFont, size: 11 },
              maxRotation: 45,
              callback: function (value) {
                if (isHorizontal) {
                  const num = Number(value);
                  if (isPct) return `${num.toFixed(1)}%`;
                  return formatValue(num, currency, currencySymbol);
                }
                return this.getLabelForValue(value as number);
              },
            },
          },
          y: {
            grid: {
              color: '#e7e5de',
            },
            ticks: {
              color: '#58625c',
              font: { family: chartFont, size: 11 },
              callback: function (value) {
                if (isHorizontal) return this.getLabelForValue(value as number);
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
