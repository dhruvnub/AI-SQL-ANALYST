import { TableSchema, ColumnSchema } from '../data/dataTypes';

export interface ExtractedMetricRequirement {
  rawTerm: string;
  normalizedConcept: 'revenue' | 'profit' | 'profit_margin' | 'revenue_per_unit' | 'units_sold' | 'cost' | 'growth' | 'difference' | 'ratio' | 'percentage_of_total' | 'average_selling_price' | 'count' | 'discount' | 'tax' | 'custom';
  isDerived?: boolean;
}

export interface ExtractedDimensionRequirement {
  rawTerm: string;
  suggestedConcept?: string;
}

export interface ExtractedFilterRequirement {
  rawTerm: string;
  fieldCandidate?: string;
  operator: '=' | '!=' | '<>' | '>' | '>=' | '<' | '<=' | 'LIKE' | 'IN' | 'BETWEEN' | 'YEAR' | 'MONTH';
  value: any;
  dateExtraction?: 'YEAR' | 'MONTH' | 'YEAR_MONTH';
}

export interface ExtractedTimeRequirement {
  rawTerm: string;
  year?: string;
  month?: string;
  years?: string[];
  dateTypeIntent?: 'order' | 'ship' | 'created' | 'general';
  isComparison?: boolean;
}

export interface ExtractedRankingRequirement {
  direction: 'ASC' | 'DESC';
  metricTerm?: string;
  isSuperlative: boolean;
  scope: 'single' | 'grouped_winner';
}

export interface AmbiguityDetection {
  isAmbiguous: boolean;
  ambiguousPhrase?: string;
  clarificationPrompt?: string;
  options?: string[];
}

export interface UnresolvedEntityDetection {
  hasUnresolved: boolean;
  unresolvedTerm?: string;
  explanation?: string;
}

export interface SemanticRequirements {
  rawQuestion: string;
  metrics: ExtractedMetricRequirement[];
  dimensions: ExtractedDimensionRequirement[];
  filters: ExtractedFilterRequirement[];
  time?: ExtractedTimeRequirement;
  ranking?: ExtractedRankingRequirement;
  limit?: number;
  ambiguity: AmbiguityDetection;
  unresolvedEntities: UnresolvedEntityDetection[];
}

/**
 * Extracts generic structured semantic requirements from a natural language question.
 */
export function extractSemanticRequirements(question: string, tables: TableSchema[] = []): SemanticRequirements {
  const q = question.toLowerCase();
  const rawQ = question;

  // -------------------------------------------------------------
  // 1. Ambiguity Detection
  // -------------------------------------------------------------
  // Phrases like "best-performing", "top performing", "most successful", "worst performing", "grew the most"
  // when NO concrete metric (revenue, profit, units, margin, cost, etc.) is specified in the question.
  const hasConcreteMetricTerm =
    /\b(revenue|sales|profit|margin|cost|units|quantity|volume|orders|price|turnover|asp|cogs|amount)\b/i.test(q);

  const ambiguousPhrases = [
    'best-performing',
    'best performing',
    'top-performing',
    'top performing',
    'worst-performing',
    'worst performing',
    'most successful',
    'least successful',
    'highest performing',
    'lowest performing',
  ];

  let ambiguity: AmbiguityDetection = { isAmbiguous: false };
  for (const phrase of ambiguousPhrases) {
    if (q.includes(phrase) && !hasConcreteMetricTerm) {
      ambiguity = {
        isAmbiguous: true,
        ambiguousPhrase: phrase,
        clarificationPrompt: `How should "${phrase}" be measured — revenue, profit, profit margin, units sold, or growth?`,
        options: ['revenue', 'profit', 'profit margin', 'units sold', 'growth'],
      };
      break;
    }
  }

  // Also check "grew the most" / "fastest growing" without concrete metric
  if (!ambiguity.isAmbiguous && !hasConcreteMetricTerm) {
    if (/\b(grew\s+the\s+most|fastest\s+growing|highest\s+growth|most\s+growth|grew\s+fastest|growth\s+leader|what\s+grew)\b/i.test(q)) {
      ambiguity = {
        isAmbiguous: true,
        ambiguousPhrase: 'unspecified growth metric',
        clarificationPrompt: 'How should growth be measured — revenue growth, profit growth, or units sold growth?',
        options: ['revenue growth', 'profit growth', 'units sold growth'],
      };
    }
  }

  // Also check single "best" / "worst" without metric or entity (e.g. "What are the best item types?")
  if (!ambiguity.isAmbiguous && !hasConcreteMetricTerm) {
    if (/\b(best|worst|top|bottom)\s+(items?|products?|categories|types?|countries|regions?|customers?)\b/i.test(q)) {
      const match = q.match(/\b(best|worst|top|bottom)\s+(items?|products?|categories|types?|countries|regions?|customers?)\b/i);
      const phrase = match ? match[0] : 'best';
      ambiguity = {
        isAmbiguous: true,
        ambiguousPhrase: phrase,
        clarificationPrompt: `How should "${phrase}" be measured — revenue, profit, profit margin, units sold, or growth?`,
        options: ['revenue', 'profit', 'profit margin', 'units sold', 'growth'],
      };
    }
  }

  // -------------------------------------------------------------
  // 2. Unresolved Entity Detection (e.g. "salesperson", "manager", "store", "city")
  // -------------------------------------------------------------
  // Detects when the user explicitly asks about a business entity that does not exist in any table columns or sample values.
  const commonDomainEntities = [
    { term: 'salesperson', synonyms: ['salesperson', 'sales person', 'sales rep', 'sales representative', 'sales agent'] },
    { term: 'manager', synonyms: ['manager', 'supervisor', 'lead'] },
    { term: 'store', synonyms: ['store', 'shop', 'outlet', 'branch'] },
    { term: 'city', synonyms: ['city', 'town', 'municipality'] },
    { term: 'department', synonyms: ['department', 'division', 'dept'] },
    { term: 'vendor', synonyms: ['vendor', 'supplier', 'manufacturer'] },
    { term: 'customer', synonyms: ['customer', 'client', 'buyer', 'account'] },
    { term: 'employee', synonyms: ['employee', 'staff', 'worker'] },
  ];

  const unresolvedEntities: UnresolvedEntityDetection[] = [];

  if (tables.length > 0) {
    // Collect all column names and sample values across tables
    const allColNames = tables.flatMap((t) => t.columns.map((c) => c.name.toLowerCase()));
    const allColTokens = allColNames.flatMap((n) => n.split(/[_\s]+/));

    for (const entity of commonDomainEntities) {
      const matchedSynonym = entity.synonyms.find((syn) => {
        const regex = new RegExp(`\\b${syn}\\b`, 'i');
        return regex.test(q);
      });

      if (matchedSynonym) {
        // Check if this entity exists in any column name
        const existsInSchema = entity.synonyms.some((syn) => {
          const synClean = syn.replace(/\s+/g, '_');
          return allColNames.some((colName) => {
            const colClean = colName.replace(/\s+/g, '_');
            return colClean === synClean || colClean.includes(synClean);
          });
        });

        if (!existsInSchema) {
          unresolvedEntities.push({
            hasUnresolved: true,
            unresolvedTerm: matchedSynonym,
            explanation: `I can't answer this because the uploaded dataset does not contain a "${matchedSynonym}" field.`,
          });
        }
      }
    }
  }

  // -------------------------------------------------------------
  // 3. Metric Requirements Extraction
  // -------------------------------------------------------------
  const metrics: ExtractedMetricRequirement[] = [];

  // Check Profit Margin %
  if (/\b(profit\s*margin|margin\s*pct|margin\s*%|margin)\b/i.test(q)) {
    metrics.push({ rawTerm: 'profit margin', normalizedConcept: 'profit_margin', isDerived: true });
  }

  // Check Revenue Per Unit / Average Selling Price
  if (/\b(revenue\s*per\s*unit|sales\s*per\s*unit|price\s*per\s*unit|selling\s*price|avg\s*price|average\s*selling\s*price|asp)\b/i.test(q)) {
    metrics.push({ rawTerm: 'revenue per unit', normalizedConcept: 'revenue_per_unit', isDerived: true });
  }

  // Check Percentage of Total / Contribution
  if (/\b(percentage\s*of\s*total|percentage\s*contribution|%?\s*contribution|share\s*of\s*total|%?\s*of\s*total|revenue\s*contribution)\b/i.test(q)) {
    metrics.push({ rawTerm: 'percentage contribution', normalizedConcept: 'percentage_of_total', isDerived: true });
  }

  // Check Growth Rate %
  if (/\b(growth\s*rate|growth\s*%|growth|yoy|year-over-year|year\s+over\s+year)\b/i.test(q) && /\b(19|20)\d{2}\b/.test(q)) {
    metrics.push({ rawTerm: 'growth rate', normalizedConcept: 'growth', isDerived: true });
  }

  // Check Absolute Difference (e.g. difference in revenue between 2014 and 2015)
  if (/\b(difference|diff|variance|gap)\b/i.test(q) && !/\b(percentage|percent|%)\b/i.test(q) && /\b(19|20)\d{2}\b/.test(q)) {
    metrics.push({ rawTerm: 'difference', normalizedConcept: 'difference', isDerived: true });
  }

  // Check Ratio (e.g. ratio of revenue in 2015 to 2014)
  if (/\b(ratio|multiple)\b/i.test(q) && /\b(19|20)\d{2}\b/.test(q)) {
    metrics.push({ rawTerm: 'ratio', normalizedConcept: 'ratio', isDerived: true });
  }

  // Check Total Profit (only if not solely inside "profit margin")
  const hasDerivedProfitOnly =
    metrics.some((m) => m.normalizedConcept === 'profit_margin') &&
    !/\b(total\s*profit|gross\s*profit|net\s*profit|profit\s*(?:and|,|by|showing|in|\$)|profits)\b/i.test(q);

  if (!hasDerivedProfitOnly && /\b(total\s*profit|gross\s*profit|net\s*profit|profit|profits|earnings|net\s*income)\b/i.test(q)) {
    if (!metrics.some((m) => m.normalizedConcept === 'profit')) {
      metrics.push({ rawTerm: 'total profit', normalizedConcept: 'profit' });
    }
  }

  // Check Units Sold / Volume / Quantity (only if not solely inside "revenue per unit")
  const hasDerivedUnitsOnly =
    metrics.some((m) => m.normalizedConcept === 'revenue_per_unit') &&
    !/\b(units\s*sold|units\s*(?:and|,|by|showing|in|\$)|quantity|volume)\b/i.test(q);

  if (!hasDerivedUnitsOnly && /\b(units\s*sold|total\s*units|units|quantity|qty|volume|items\s*sold|number\s*of\s*units)\b/i.test(q)) {
    if (!metrics.some((m) => m.normalizedConcept === 'units_sold')) {
      metrics.push({ rawTerm: 'units sold', normalizedConcept: 'units_sold' });
    }
  }

  // Check Cost
  if (/\b(total\s*cost|unit\s*cost|cost|costs|cogs|expense|expenses|spending)\b/i.test(q)) {
    if (!metrics.some((m) => m.normalizedConcept === 'cost')) {
      metrics.push({ rawTerm: 'total cost', normalizedConcept: 'cost' });
    }
  }

  // Check Total Revenue / Sales
  // Determine if revenue is explicitly requested vs "sales" being a channel, transaction context, or prepositional qualifier for another metric
  const hasDerivedRevenueOnly =
    (metrics.some((m) => m.normalizedConcept === 'revenue_per_unit') && !/\b(total\s*revenue|gross\s*revenue|revenue\s*(?:and|,|by|showing|in|\$)|sales\s*(?:and|,|by|showing|in|\$))\b/i.test(q)) ||
    (metrics.some((m) => m.normalizedConcept === 'percentage_of_total') && !/\b(total\s*revenue|gross\s*revenue|revenue\s*(?:and|,|by|showing|in|\$))\b/i.test(q));

  const hasExplicitRevenueKeyword = /\b(total\s*revenue|gross\s*revenue|revenue|revenues|turnover|sales\s*revenue|sales\s*amount|total\s*sales\s*amount)\b/i.test(q);
  const hasCoordinatedRevenue = /\b(?:revenue|sales)\s*(?:and|&|\+|,)\s*(?:profit|profits|margin|earnings|cost|units)\b/i.test(q) || /\b(?:profit|profits|margin|earnings|cost|units)\s*(?:and|&|\+|,)\s*(?:revenue|sales)\b/i.test(q);
  const isChannelSalesPhrase = /\b(?:online|offline|in-store|retail|direct|channel)\s+sales\b/i.test(q);
  const isContextualSalesQualifier = /\b(?:profit|margin|units|cost|earnings)\s+(?:from|in|of|for|on)\s+(?:online\s+|offline\s+|the\s+)?sales\b/i.test(q);

  const shouldExtractRevenue =
    !hasDerivedRevenueOnly &&
    (hasExplicitRevenueKeyword ||
      hasCoordinatedRevenue ||
      (/\b(total\s*sales|sales|amount)\b/i.test(q) &&
        !isChannelSalesPhrase &&
        !isContextualSalesQualifier &&
        !metrics.some((m) => m.normalizedConcept === 'profit' || m.normalizedConcept === 'units_sold' || m.normalizedConcept === 'cost')));

  if (shouldExtractRevenue) {
    const alreadyHasRevenue = metrics.some((m) => m.normalizedConcept === 'revenue');
    if (!alreadyHasRevenue) {
      metrics.push({ rawTerm: 'total revenue', normalizedConcept: 'revenue' });
    }
  }

  // Check Count / Transactions / Orders
  if (/\b(number\s*of\s*orders|order\s*count|transaction\s*count|count\s*of\s*orders|how\s*many\s*orders)\b/i.test(q)) {
    metrics.push({ rawTerm: 'order count', normalizedConcept: 'count' });
  }

  // -------------------------------------------------------------
  // 4. Dimension Requirements Extraction
  // -------------------------------------------------------------
  const dimensions: ExtractedDimensionRequirement[] = [];

  if (/\b(item\s*types?|items?|products?|categories|category)\b/i.test(q)) {
    dimensions.push({ rawTerm: 'item type', suggestedConcept: 'item_type' });
  }
  if (/\b(country|countries|nation|nations)\b/i.test(q)) {
    dimensions.push({ rawTerm: 'country', suggestedConcept: 'country' });
  }
  if (/\b(regions?|continents?|territor(y|ies)|areas?)\b/i.test(q)) {
    dimensions.push({ rawTerm: 'region', suggestedConcept: 'region' });
  }
  if (/\b(sales\s*channel|channels?|online\s*vs\s*offline|sales\s*mode)\b/i.test(q)) {
    dimensions.push({ rawTerm: 'sales channel', suggestedConcept: 'sales_channel' });
  }
  if (/\b(order\s*priority|priorit(y|ies))\b/i.test(q)) {
    dimensions.push({ rawTerm: 'order priority', suggestedConcept: 'order_priority' });
  }
  if (/\b(monthly|months?)\b/i.test(q) && !q.includes('between 20') && !q.includes('growth from')) {
    dimensions.push({ rawTerm: 'month', suggestedConcept: 'month' });
  }
  if (/\b(quarterly|quarters?)\b/i.test(q)) {
    dimensions.push({ rawTerm: 'quarter', suggestedConcept: 'quarter' });
  }

  // -------------------------------------------------------------
  // 5. Time Requirements Extraction
  // -------------------------------------------------------------
  let time: ExtractedTimeRequirement | undefined;
  const rawYearMatches = q.match(/\b(19|20)\d{2}\b/g);
  const yearMatches = rawYearMatches ? Array.from(new Set(rawYearMatches)) : null;

  // Date intent detection: order timing vs shipping timing
  let dateTypeIntent: 'order' | 'ship' | 'created' | 'general' = 'order';
  if (/\b(shipped|ship\s*date|shipping\s*date|delivered|dispatch)\b/i.test(q)) {
    dateTypeIntent = 'ship';
  } else if (/\b(created|registered|signed\s*up)\b/i.test(q)) {
    dateTypeIntent = 'created';
  }

  if (yearMatches && yearMatches.length > 0) {
    if (yearMatches.length === 1) {
      time = {
        rawTerm: yearMatches[0],
        year: yearMatches[0],
        years: [yearMatches[0]],
        dateTypeIntent,
        isComparison: false,
      };
    } else {
      time = {
        rawTerm: yearMatches.join(', '),
        years: yearMatches,
        year: yearMatches[yearMatches.length - 1],
        dateTypeIntent,
        isComparison: true,
      };
    }
  }

  // -------------------------------------------------------------
  // 6. Explicit Filter Requirements Extraction
  // -------------------------------------------------------------
  const filters: ExtractedFilterRequirement[] = [];

  // 6a. Explicit Year Filter (if not a comparison)
  if (time && time.year && !time.isComparison) {
    filters.push({
      rawTerm: `year ${time.year}`,
      fieldCandidate: 'order_date',
      operator: 'YEAR',
      value: time.year,
      dateExtraction: 'YEAR',
    });
  }

  // 6b. Categorical Value Filters (e.g. "Europe", "Asia", "Online", "Offline", "High", "Low")
  // Search against tables if available
  if (tables.length > 0) {
    for (const tbl of tables) {
      for (const col of tbl.columns) {
        if (col.sqliteType === 'TEXT' || col.inferredType === 'TEXT') {
          // Check sample values and unique values
          const samples = col.sampleValues || [];
          for (const sample of samples) {
            const sampleStr = String(sample).trim();
            if (sampleStr.length >= 3) {
              const sampleRegex = new RegExp(`\\b${sampleStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
              if (sampleRegex.test(rawQ)) {
                // Ensure we don't duplicate
                const alreadyExists = filters.some((f) => f.fieldCandidate === col.name && f.value === sampleStr);
                if (!alreadyExists) {
                  filters.push({
                    rawTerm: sampleStr,
                    fieldCandidate: col.name,
                    operator: '=',
                    value: sampleStr,
                  });
                }
              }
            }
          }
        }
      }
    }
  }

  // 6c. Numeric Threshold Filters (e.g. profit exceeds 5 million, revenue > 100000)
  const numericThresholdPatterns = [
    { regex: /(?:profit|revenue|sales|cost|amount|price)\s+(?:exceeds?|greater than|more than|over|above|>)\s+\$?([0-9]+(?:\.[0-9]+)?)\s*(million|m|k|thousand|billion|b)?/i, op: '>' as const },
    { regex: /(?:profit|revenue|sales|cost|amount|price)\s+(?:less than|under|below|<)\s+\$?([0-9]+(?:\.[0-9]+)?)\s*(million|m|k|thousand|billion|b)?/i, op: '<' as const },
    { regex: /(?:profit|revenue|sales|cost|amount|price)\s*(?:>=)\s*\$?([0-9]+(?:\.[0-9]+)?)\s*(million|m|k|thousand|billion|b)?/i, op: '>=' as const },
    { regex: /(?:profit|revenue|sales|cost|amount|price)\s*(?:<=)\s*\$?([0-9]+(?:\.[0-9]+)?)\s*(million|m|k|thousand|billion|b)?/i, op: '<=' as const },
  ];

  for (const pat of numericThresholdPatterns) {
    const m = pat.regex.exec(question);
    if (m) {
      let val = parseFloat(m[1]);
      const multiplier = (m[2] || '').toLowerCase();
      if (multiplier === 'million' || multiplier === 'm') val *= 1000000;
      else if (multiplier === 'billion' || multiplier === 'b') val *= 1000000000;
      else if (multiplier === 'thousand' || multiplier === 'k') val *= 1000;

      const fieldCandidate = m[0].toLowerCase().includes('profit')
        ? 'total_profit'
        : m[0].toLowerCase().includes('cost')
        ? 'total_cost'
        : 'total_revenue';

      filters.push({
        rawTerm: m[0],
        fieldCandidate,
        operator: pat.op,
        value: val,
      });
    }
  }

  // -------------------------------------------------------------
  // 7. Ranking & Limit Extraction
  // -------------------------------------------------------------
  let ranking: ExtractedRankingRequirement | undefined;
  let limit: number | undefined;

  const isAsc = /\b(lowest|least|worst|bottom|slowest)\b/i.test(q);
  const isDesc = /\b(highest|most|best|top|greatest|maximum|max)\b/i.test(q);

  // Check explicit numeric limit: "top 5", "top 10", "first 3"
  const limitMatch = q.match(/\b(?:top|first|bottom|limit|highest|lowest)\s+(\d+)\b/i);
  if (limitMatch) {
    limit = parseInt(limitMatch[1], 10);
  }

  const numFirstMatch = q.match(/\b(\d+)\s+(?:highest|top|best|lowest|worst|bottom)\b/i);
  if (numFirstMatch) {
    limit = parseInt(numFirstMatch[1], 10);
  }

  // Determine ranking direction & scope
  if (isAsc || isDesc) {
    const hasGroupedIndicator =
      /\bby\s+[a-z_]+/i.test(q) ||
      q.includes('for each') ||
      q.includes('for every') ||
      q.includes('across all') ||
      q.includes('breakdown') ||
      q.includes('distribution') ||
      q.includes('per ');

    const isGroupedPreservation =
      hasGroupedIndicator ||
      q.includes('for each') ||
      q.includes('for every') ||
      q.includes('across all') ||
      q.includes('breakdown by');

    ranking = {
      direction: isAsc ? 'ASC' : 'DESC',
      isSuperlative: true,
      scope: isGroupedPreservation ? 'grouped_winner' : 'single',
    };

    if (!limit && !isGroupedPreservation && (q.startsWith('which ') || q.includes('the most') || q.includes('the highest') || q.includes('the lowest') || q.includes('the best') || q.includes('the worst'))) {
      limit = 1;
    }
  }

  return {
    rawQuestion: question,
    metrics,
    dimensions,
    filters,
    time,
    ranking,
    limit,
    ambiguity,
    unresolvedEntities,
  };
}
