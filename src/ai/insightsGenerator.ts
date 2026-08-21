import { QueryResult } from '../data/dataTypes';
import providerManager from './providers/providerManager';
import { QueryPlan } from './queryPlanner';

export interface BusinessInsight {
  headline: string;
  factualFinding: string; // Directly supported by query results
  keyMetrics: { label: string; value: string; trend?: 'up' | 'down' | 'neutral' }[];
  suggestedAnalysis: string; // Hypothesis or suggested next analytical step
  generatedBy: 'groq' | 'openrouter' | 'computed';
}

/**
 * Formats a numeric or monetary value.
 * Only attaches currency symbols when explicitly configured or detected in the dataset.
 */
export function formatValue(
  val: number,
  currency?: string,
  currencySymbol?: string
): string {
  if (isNaN(val) || val === null || val === undefined) return '0';

  const isINR = currency === 'INR' || currencySymbol === '₹';
  const sym = currencySymbol || (currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : isINR ? '₹' : '');

  // 1. Indian Rupee formatting (Lakhs & Crores)
  if (isINR) {
    if (Math.abs(val) >= 10000000) {
      return `₹${(val / 10000000).toFixed(2)} Cr`;
    }
    if (Math.abs(val) >= 100000) {
      return `₹${(val / 100000).toFixed(2)} L`;
    }
    if (Math.abs(val) >= 1000) {
      return `₹${(val / 1000).toFixed(1)}k`;
    }
    return `₹${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }

  // 2. International currency with symbol ($, €, £, etc.)
  if (sym) {
    if (Math.abs(val) >= 1000000) {
      return `${sym}${(val / 1000000).toFixed(2)}M`;
    }
    if (Math.abs(val) >= 1000) {
      return `${sym}${(val / 1000).toFixed(1)}k`;
    }
    return `${sym}${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }

  // 3. Neutral Numeric formatting (Default for arbitrary datasets without explicit currency)
  if (Math.abs(val) >= 1000000) {
    return `${(val / 1000000).toFixed(2)}M`;
  }
  if (Math.abs(val) >= 1000) {
    return `${(val / 1000).toFixed(1)}k`;
  }
  return val.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function formatCompactNumber(val: number): string {
  return formatValue(val);
}

/**
 * Computes deterministic business insights strictly from SQLite query results.
 */
export function computeDeterministicInsights(
  question: string,
  plan: QueryPlan,
  result: QueryResult,
  currency?: string,
  currencySymbol?: string
): BusinessInsight {
  const rows = result.rows;
  if (!rows || rows.length === 0) {
    return {
      headline: 'No Data Returned',
      factualFinding: 'The query executed successfully but found zero matching records in the database.',
      keyMetrics: [{ label: 'Matching Records', value: '0' }],
      suggestedAnalysis: 'Try relaxing filter criteria, querying a different date range, or verifying table relationships.',
      generatedBy: 'computed',
    };
  }

  const columns = result.columns;
  const numCol = columns.find((c) => {
    const sample = rows[0][c];
    return typeof sample === 'number';
  }) || columns[columns.length - 1];

  const labelCol = columns.find((c) => c !== numCol) || columns[0];
  const metricDisplayName = numCol.replace(/_/g, ' ');

  // -------------------------------------------------------------
  // 1. Profit Margin / Derived Percentage Metric Insight
  // -------------------------------------------------------------
  const marginCol = columns.find((c) => {
    const lower = c.toLowerCase();
    return lower.includes('margin') || lower.includes('percentage') || lower.includes('growth_rate') || lower.includes('conversion_rate') || lower.endsWith('_pct') || lower.includes('%');
  });

  if (marginCol) {
    const profitCol = columns.find((c) => c.toLowerCase().includes('profit'));
    const revenueCol = columns.find((c) => c.toLowerCase().includes('revenue') || c.toLowerCase().includes('sales'));
    const topRow = rows[0];
    const topEntity = String(topRow[labelCol]);
    const topMargin = Number(topRow[marginCol]) || 0;
    const topProfit = profitCol ? Number(topRow[profitCol]) : null;
    const topRevenue = revenueCol ? Number(topRow[revenueCol]) : null;

    const margins = rows.map((r) => Number(r[marginCol]) || 0);
    const minMargin = Math.min(...margins);
    const avgMargin = (margins.reduce((a, b) => a + b, 0) / margins.length).toFixed(2);

    const profitRevDetails = topProfit !== null && topRevenue !== null
      ? `, based on total profit of ${formatValue(topProfit, currency, currencySymbol)} divided by total revenue of ${formatValue(topRevenue, currency, currencySymbol)}`
      : '';

    return {
      headline: `${topEntity} Leads Profitability with ${topMargin.toFixed(2)}% Margin`,
      factualFinding: `${topEntity} has the highest profit margin at ${topMargin.toFixed(2)}%${profitRevDetails}. Across all ${rows.length} analyzed ${labelCol.replace(/_/g, ' ')}s, profit margins range from ${minMargin.toFixed(2)}% to ${topMargin.toFixed(2)}% (average: ${avgMargin}%).`,
      keyMetrics: [
        { label: 'Highest Margin Entity', value: topEntity },
        { label: 'Peak Profit Margin', value: `${topMargin.toFixed(2)}%` },
        ...(topProfit !== null ? [{ label: 'Total Profit', value: formatValue(topProfit, currency, currencySymbol) }] : []),
        ...(topRevenue !== null ? [{ label: 'Total Revenue', value: formatValue(topRevenue, currency, currencySymbol) }] : []),
        { label: 'Average Margin', value: `${avgMargin}%` },
      ],
      suggestedAnalysis: `Further analysis of sales volume, unit pricing, cost structures, and sales channels across ${topEntity} and lower-margin categories could help identify optimization opportunities.`,
      generatedBy: 'computed',
    };
  }

  // -------------------------------------------------------------
  // 1b. Revenue Per Unit / Average Selling Price Insight
  // -------------------------------------------------------------
  const perUnitCol = columns.find((c) => {
    const lower = c.toLowerCase();
    return lower.includes('revenue_per_unit') || lower.includes('price_per_unit') || lower.includes('avg_selling_price') || lower.includes('per_unit');
  });

  if (perUnitCol) {
    const topRow = rows[0];
    const topEntity = String(topRow[labelCol]);
    const topVal = Number(topRow[perUnitCol]) || 0;
    const revCol = columns.find((c) => c.toLowerCase().includes('revenue') && c !== perUnitCol);
    const unitsCol = columns.find((c) => c.toLowerCase().includes('unit') && c !== perUnitCol);
    const topRev = revCol ? Number(topRow[revCol]) : null;
    const topUnits = unitsCol ? Number(topRow[unitsCol]) : null;

    const values = rows.map((r) => Number(r[perUnitCol]) || 0);
    const minVal = Math.min(...values);
    const avgVal = (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2);

    return {
      headline: `${topEntity} Leads Revenue Per Unit at ${formatValue(topVal, currency, currencySymbol)}`,
      factualFinding: `${topEntity} generated the highest revenue per unit at ${formatValue(topVal, currency, currencySymbol)}${topRev !== null && topUnits !== null ? ` (total revenue: ${formatValue(topRev, currency, currencySymbol)}, units: ${topUnits.toLocaleString()})` : ''}. Across all ${rows.length} ${labelCol.replace(/_/g, ' ')}s, values range from ${formatValue(minVal, currency, currencySymbol)} to ${formatValue(topVal, currency, currencySymbol)} (average: ${formatValue(Number(avgVal), currency, currencySymbol)}).`,
      keyMetrics: [
        { label: 'Highest Revenue/Unit', value: topEntity },
        { label: 'Peak Revenue Per Unit', value: formatValue(topVal, currency, currencySymbol) },
        ...(topRev !== null ? [{ label: 'Total Revenue', value: formatValue(topRev, currency, currencySymbol) }] : []),
        ...(topUnits !== null ? [{ label: 'Total Units', value: topUnits.toLocaleString() }] : []),
        { label: 'Average Revenue/Unit', value: formatValue(Number(avgVal), currency, currencySymbol) },
      ],
      suggestedAnalysis: `Investigate customer willingness-to-pay, product mix, and discount structures across ${topEntity} and lower-yield categories.`,
      generatedBy: 'computed',
    };
  }

  // -------------------------------------------------------------
  // 1c. Two-Period Growth Rate & Comparison Insight
  // -------------------------------------------------------------
  const growthCol = columns.find((c) => {
    const lower = c.toLowerCase();
    return lower.includes('growth') || lower.includes('growth_rate');
  });

  if (growthCol && rows.length === 1) {
    const growthVal = Number(rows[0][growthCol]) || 0;
    const periodCols = columns.filter((c) => c !== growthCol && typeof rows[0][c] === 'number');
    const isPositive = growthVal >= 0;
    const trendText = isPositive ? `+${growthVal.toFixed(2)}% Growth` : `${growthVal.toFixed(2)}% Decline`;

    const metricItems = periodCols.map((c) => ({
      label: c.replace(/_/g, ' '),
      value: formatValue(Number(rows[0][c]) || 0, currency, currencySymbol),
    }));

    return {
      headline: `Period Growth: ${trendText}`,
      factualFinding: `Performance changed by ${growthVal.toFixed(2)}% between the analyzed periods${periodCols.length >= 2 ? ` (Period 1: ${formatValue(Number(rows[0][periodCols[0]]) || 0, currency, currencySymbol)}, Period 2: ${formatValue(Number(rows[0][periodCols[1]]) || 0, currency, currencySymbol)})` : ''}.`,
      keyMetrics: [
        { label: 'Growth Rate', value: `${growthVal.toFixed(2)}%`, trend: isPositive ? ('up' as const) : ('down' as const) },
        ...metricItems,
      ],
      suggestedAnalysis: `Examine seasonal drivers, product category shifts, or market factors that influenced this ${isPositive ? 'growth' : 'contraction'}.`,
      generatedBy: 'computed',
    };
  }

  // -------------------------------------------------------------
  // 2. Comparison Queries (e.g. Monthly comparison between entities)
  // -------------------------------------------------------------
  if (plan.intent === 'comparison' || (columns.some((c) => c.toLowerCase().includes('month')) && columns.some((c) => c.toLowerCase().includes('city') || c.toLowerCase().includes('type') || c.toLowerCase().includes('region')))) {
    const monthCol = columns.find((c) => c.toLowerCase().includes('month') || c.toLowerCase().includes('date')) || 'month';
    const entityCol = columns.find((c) => c !== monthCol && c !== numCol) || labelCol;

    if (monthCol && entityCol && numCol) {
      const monthMap = new Map<string, Record<string, number>>();
      rows.forEach((r) => {
        const m = String(r[monthCol]);
        const ent = String(r[entityCol]);
        const v = Number(r[numCol]) || 0;
        if (!monthMap.has(m)) monthMap.set(m, {});
        monthMap.get(m)![ent] = v;
      });

      let maxDiff = -1;
      let maxDiffMonth = '';
      let maxDiffDetails = '';
      let entityNames: string[] = [];

      monthMap.forEach((entVals, month) => {
        const names = Object.keys(entVals);
        entityNames = names;
        if (names.length >= 2) {
          const diff = Math.abs(entVals[names[0]] - entVals[names[1]]);
          if (diff > maxDiff) {
            maxDiff = diff;
            maxDiffMonth = month;
            const leader = entVals[names[0]] >= entVals[names[1]] ? names[0] : names[1];
            const trailer = leader === names[0] ? names[1] : names[0];
            maxDiffDetails = `${leader} (${formatValue(entVals[leader], currency, currencySymbol)}) exceeded ${trailer} (${formatValue(entVals[trailer], currency, currencySymbol)}) by ${formatValue(diff, currency, currencySymbol)}`;
          }
        }
      });

      if (maxDiffMonth) {
        return {
          headline: `Largest Gap in ${maxDiffMonth}: ${formatValue(maxDiff, currency, currencySymbol)} Difference`,
          factualFinding: `Across the analyzed comparison period, ${maxDiffMonth} recorded the largest divergence between compared entities. Specifically, ${maxDiffDetails}.`,
          keyMetrics: [
            { label: 'Peak Divergence Period', value: maxDiffMonth },
            { label: 'Variance Gap', value: formatValue(maxDiff, currency, currencySymbol) },
            { label: 'Periods Analyzed', value: String(monthMap.size) },
          ],
          suggestedAnalysis: `Further analysis of volume trends, unit margins, or seasonal factors across ${entityNames.join(' and ')} could help explain the underlying drivers of the ${maxDiffMonth} variance.`,
          generatedBy: 'computed',
        };
      }
    }
  }

  // -------------------------------------------------------------
  // 3. Single Value / KPI
  // -------------------------------------------------------------
  if (rows.length === 1 && columns.length <= 2) {
    const val = Number(rows[0][numCol]) || 0;
    const formattedVal = formatValue(val, currency, currencySymbol);
    const label = rows[0][labelCol] !== undefined && labelCol !== numCol ? String(rows[0][labelCol]) : numCol;

    return {
      headline: `${label}: ${formattedVal}`,
      factualFinding: `The calculated ${metricDisplayName} for ${label} is ${formattedVal} based on current database records.`,
      keyMetrics: [
        { label: 'Calculated Result', value: formattedVal },
        { label: 'Entity / Metric', value: String(label) },
      ],
      suggestedAnalysis: `Compare this metric against historical periods or complementary attributes to assess relative performance.`,
      generatedBy: 'computed',
    };
  }

  // -------------------------------------------------------------
  // 4. Multi-row ranking or distribution
  // -------------------------------------------------------------
  const totalVal = rows.reduce((sum, r) => sum + (Number(r[numCol]) || 0), 0);
  const topRow = rows[0];
  const topEntity = String(topRow[labelCol]);
  const topVal = Number(topRow[numCol]) || 0;
  const topShare = totalVal > 0 ? ((topVal / totalVal) * 100).toFixed(1) : '0';
  const avgVal = totalVal / rows.length;

  const formattedTopVal = formatValue(topVal, currency, currencySymbol);
  const formattedTotal = formatValue(totalVal, currency, currencySymbol);
  const formattedAvg = formatValue(avgVal, currency, currencySymbol);

  return {
    headline: `${topEntity} Leads with ${formattedTopVal} (${topShare}% of Total)`,
    factualFinding: `${topEntity} generated the highest total ${metricDisplayName} at ${formattedTopVal}, accounting for ${topShare}% of overall ${metricDisplayName} across the ${rows.length} analyzed items (total: ${formattedTotal}, average: ${formattedAvg}).`,
    keyMetrics: [
      { label: 'Top Performer', value: topEntity },
      { label: `Top ${metricDisplayName}`, value: formattedTopVal },
      { label: 'Share of Total', value: `${topShare}%` },
      { label: 'Total Analyzed', value: formattedTotal },
    ],
    suggestedAnalysis: `Further analysis of unit margins, order counts, customer segments, or sales channels could help determine what is driving ${topEntity}'s revenue performance.`,
    generatedBy: 'computed',
  };
}

/**
 * Generates rich business insights, using OpenRouter when available or computed fallback.
 */
export async function generateBusinessInsights(
  question: string,
  plan: QueryPlan,
  result: QueryResult,
  currency?: string,
  currencySymbol?: string
): Promise<BusinessInsight> {
  const deterministicInsight = computeDeterministicInsights(question, plan, result, currency, currencySymbol);

  const activeProvider = providerManager.getActiveProvider();
  if (!activeProvider.hasApiKey() || result.rows.length === 0) {
    return deterministicInsight;
  }

  try {
    const sampleRows = result.rows.slice(0, 10);
    const systemPrompt = `You are a Senior Business Intelligence Analyst. You are given a user question, query plan, and exact query result metrics from SQLite WASM.
Your task is to produce two strictly separated outputs:
1. FACTUAL FINDINGS: A factual summary stating ONLY what the query numbers prove (e.g. entity X has highest profit margin of Y%, based on profit of A and revenue of B). Do NOT make prescriptive business assertions, causal claims, or unproven recommendations.
2. SUGGESTED NEXT ANALYSIS: 1-2 objective suggestions for next analytical dimensions or exploratory queries (e.g. investigating margins, regional breakdown, or sales channels) that could help understand the result.

CRITICAL RULES:
- STRICT NUMERICAL INTEGRITY: Use ONLY the exact numbers provided. Do not invent or estimate different figures.
- NO UNSUPPORTED PRESCRIPTIVE COMMANDS: Do not assert business directives like "increase marketing on X" unless proven by multi-dimensional data. Frame next steps as suggested exploratory analysis.
- NEUTRAL CURRENCY: Do not assume currency is INR or USD unless explicitly indicated.

Return a JSON object matching:
{
  "headline": "Punchy 1-line headline summarizing top entity and exact value",
  "factualFinding": "2 sentences summarizing the verified factual findings from the query result",
  "suggestedAnalysis": "1-2 sentences suggesting exploratory next analytical queries to investigate drivers"
}

Output ONLY valid JSON.`;

    const userContent = JSON.stringify({
      question,
      planIntent: plan.intent,
      planEntity: plan.entity,
      computedMetrics: deterministicInsight.keyMetrics,
      sampleResultRows: sampleRows,
      totalRows: result.rowCount,
      currency: currency || 'neutral',
    });

    const response = await activeProvider.chatCompletion([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ], {
      temperature: 0.1,
      responseFormat: { type: 'json_object' },
      timeoutMs: 12000,
    });

    let raw = response.content.trim();
    if (raw.startsWith('```')) {
      raw = raw.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
    }

    const aiJson = JSON.parse(raw);
    return {
      headline: aiJson.headline || deterministicInsight.headline,
      factualFinding: aiJson.factualFinding || deterministicInsight.factualFinding,
      keyMetrics: deterministicInsight.keyMetrics, // Always preserve exact calculated metrics
      suggestedAnalysis: aiJson.suggestedAnalysis || deterministicInsight.suggestedAnalysis,
      generatedBy: activeProvider.providerType === 'groq' ? 'groq' : 'openrouter',
    };
  } catch (err: any) {
    console.warn(`Could not generate AI insights with ${activeProvider.providerType}:`, err.message);
    return deterministicInsight;
  }
}
