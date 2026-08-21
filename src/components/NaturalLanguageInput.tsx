import React, { useState, useMemo } from 'react';
import {
  Search,
  Sparkles,
  Send,
  Loader2,
  TrendingUp,
  Users,
  ShoppingBag,
  Clock,
  HelpCircle,
  Building2,
  PieChart,
  DollarSign,
  Percent,
} from 'lucide-react';
import { DatasetMetadata } from '../data/dataTypes';

interface NaturalLanguageInputProps {
  onAsk: (question: string) => void;
  isProcessing: boolean;
  disabled?: boolean;
  dataset?: DatasetMetadata | null;
}

interface QuestionItem {
  category: string;
  icon: any;
  text: string;
}

const ECOMMERCE_DEMO_QUESTIONS: QuestionItem[] = [
  {
    category: 'Revenue',
    icon: TrendingUp,
    text: 'Which city generated the highest revenue in 2025?',
  },
  {
    category: 'Comparison',
    icon: Building2,
    text: 'Compare monthly revenue between Mumbai and Bangalore in 2025 and identify the month with the largest difference.',
  },
  {
    category: 'Products',
    icon: ShoppingBag,
    text: 'Which product generated the most revenue?',
  },
  {
    category: 'Time Series',
    icon: Clock,
    text: 'Show monthly sales in 2025.',
  },
  {
    category: 'Categories',
    icon: PieChart,
    text: 'Which category performed best?',
  },
  {
    category: 'Customers',
    icon: Users,
    text: 'Who are my top 10 customers?',
  },
  {
    category: 'Operations',
    icon: HelpCircle,
    text: 'What percentage of orders were cancelled?',
  },
  {
    category: 'Inventory',
    icon: ShoppingBag,
    text: 'Which products have low inventory?',
  },
  {
    category: 'Payments',
    icon: TrendingUp,
    text: 'Show revenue by payment method.',
  },
];

export const NaturalLanguageInput: React.FC<NaturalLanguageInputProps> = ({
  onAsk,
  isProcessing,
  disabled = false,
  dataset = null,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Compute dynamic questions tailored to the active dataset
  const dynamicQuestions: QuestionItem[] = useMemo(() => {
    if (!dataset || dataset.tables.length === 0) return ECOMMERCE_DEMO_QUESTIONS;

    // 1. E-Commerce Demo Dataset
    if (dataset.id === 'demo-ecommerce' || dataset.tables.some((t) => t.name === 'orders')) {
      return ECOMMERCE_DEMO_QUESTIONS;
    }

    const firstTable = dataset.tables[0];
    const colNamesLower = firstTable.columns.map((c) => c.name.toLowerCase());
    const hasItemType = colNamesLower.some((c) => c.includes('item') || c.includes('type') || c.includes('product'));
    const hasRevenue = colNamesLower.some((c) => c.includes('revenue') || c.includes('sales') || c.includes('amount'));
    const hasProfit = colNamesLower.some((c) => c.includes('profit'));
    const hasCountry = colNamesLower.some((c) => c.includes('country'));
    const hasRegion = colNamesLower.some((c) => c.includes('region'));

    // 2. Sales Records Benchmark Dataset (100 Sales Records)
    if (hasItemType && (hasRevenue || hasProfit)) {
      const hasDate = colNamesLower.some((c) => c.includes('date') || c.includes('time') || c.includes('year'));
      const questions: QuestionItem[] = [
        {
          category: 'Derived Metrics',
          icon: Percent,
          text: 'What is the total profit margin by item type?',
        },
        {
          category: 'Unit Economics',
          icon: DollarSign,
          text: 'What is the revenue per unit by item type?',
        },
      ];

      if (hasDate) {
        questions.push({
          category: 'Time Series',
          icon: Clock,
          text: 'Show monthly revenue trend',
        });
        questions.push({
          category: 'Period Growth',
          icon: TrendingUp,
          text: 'Compare 2012 and 2013 revenue and calculate growth rate',
        });
        questions.push({
          category: 'Comparison',
          icon: Building2,
          text: 'Compare monthly revenue between Online and Offline in 2012',
        });
      }

      questions.push({
        category: 'Distribution',
        icon: PieChart,
        text: 'What percentage of total revenue comes from each item type?',
      });

      if (hasRegion) {
        questions.push({
          category: 'Revenue',
          icon: TrendingUp,
          text: 'What is the total revenue by region?',
        });
      }

      if (hasCountry) {
        questions.push({
          category: 'Ranking',
          icon: TrendingUp,
          text: 'Which country has the highest profit margin?',
        });
      }

      return questions;
    }

    // 3. Generic Dataset Generator from detected columns
    const textCols = firstTable.columns.filter((c) => c.sqliteType === 'TEXT' || c.inferredType === 'TEXT');
    const numCols = firstTable.columns.filter((c) => c.sqliteType !== 'TEXT' && (c.inferredType === 'INTEGER' || c.inferredType === 'REAL'));

    const dim = textCols[0]?.originalName || textCols[0]?.name || 'category';
    const metric = numCols[0]?.originalName || numCols[0]?.name || 'total';
    const metric2 = numCols[1]?.originalName || numCols[1]?.name;

    const genericQuestions: QuestionItem[] = [
      {
        category: 'Aggregation',
        icon: TrendingUp,
        text: `What is the total ${metric} by ${dim}?`,
      },
      {
        category: 'Ranking',
        icon: TrendingUp,
        text: `Which ${dim} has the highest ${metric}?`,
      },
      {
        category: 'Distribution',
        icon: PieChart,
        text: `What percentage of total ${metric} comes from each ${dim}?`,
      },
    ];

    if (metric2) {
      genericQuestions.push({
        category: 'Comparison',
        icon: Building2,
        text: `Compare ${metric} and ${metric2} by ${dim}`,
      });
    }

    return genericQuestions;
  }, [dataset]);

  const categories = useMemo(() => {
    const cats = new Set(dynamicQuestions.map((q) => q.category));
    return ['All', ...Array.from(cats)];
  }, [dynamicQuestions]);

  const filteredQuestions = selectedCategory === 'All'
    ? dynamicQuestions
    : dynamicQuestions.filter((q) => q.category === selectedCategory);


  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || isProcessing || disabled) return;
    onAsk(query.trim());
  };

  const handleSelectSample = (sampleText: string) => {
    setQuery(sampleText);
    onAsk(sampleText);
  };

  return (
    <div className="space-y-4">
      {/* Main Input Form */}
      <form onSubmit={handleSubmit} className="relative">
        <div className="relative flex items-center rounded-2xl border border-slate-700/80 bg-slate-900/80 shadow-2xl backdrop-blur-xl focus-within:border-indigo-500/80 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
          <div className="pl-4 text-indigo-400">
            <Sparkles className="h-5 w-5 animate-pulse" />
          </div>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={disabled || isProcessing}
            placeholder={
              disabled
                ? 'Please load a dataset or try the demo first...'
                : 'Ask anything about your data in plain English (e.g. Which city generated the highest revenue in 2025?)...'
            }
            className="w-full bg-transparent py-4 pl-3 pr-32 text-sm sm:text-base text-white placeholder-slate-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />

          <div className="absolute right-2.5 flex items-center space-x-2">
            <button
              type="submit"
              disabled={!query.trim() || isProcessing || disabled}
              className="inline-flex items-center space-x-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-glow-primary hover:from-indigo-500 hover:to-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-50 transition-all active:scale-95"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="hidden sm:inline">Analyzing...</span>
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  <span>Ask AI</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Suggested Questions Pills */}
      {!disabled && (
        <div className="space-y-2">
          {/* Category tabs */}
          <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 text-xs scrollbar-none">
            <span className="text-slate-400 font-medium mr-1 shrink-0">Suggestions:</span>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200 border border-transparent'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Sample pills */}
          <div className="flex flex-wrap gap-2">
            {filteredQuestions.map((sq, idx) => {
              const Icon = sq.icon;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectSample(sq.text)}
                  disabled={isProcessing}
                  className="group inline-flex items-center space-x-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs text-slate-300 hover:border-indigo-500/40 hover:bg-slate-800/80 hover:text-white transition-all disabled:opacity-50 text-left"
                >
                  <Icon className="h-3.5 w-3.5 text-indigo-400 group-hover:text-cyan-400 transition-colors" />
                  <span>{sq.text}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
