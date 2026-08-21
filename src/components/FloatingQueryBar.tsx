import React, { useState, useMemo, useEffect } from 'react';
import { Send, Loader2 } from 'lucide-react';
import { DatasetMetadata } from '../data/dataTypes';

interface FloatingQueryBarProps {
  onAsk: (question: string) => void;
  isProcessing: boolean;
  disabled?: boolean;
  dataset?: DatasetMetadata | null;
}

export const FloatingQueryBar: React.FC<FloatingQueryBarProps> = ({
  onAsk,
  isProcessing,
  disabled = false,
  dataset = null,
}) => {
  const [query, setQuery] = useState('');

  const dynamicQuestions = useMemo(() => {
    if (!dataset || dataset.tables.length === 0) return [
      'Which city generated the highest revenue in 2025?',
      'Which product generated the most revenue?',
      'Show monthly sales in 2025.',
      'Which category performed best?'
    ];

    if (dataset.id === 'demo-ecommerce') return [
      'What are the top 5 products by total sales amount?',
      'Show the monthly order trend for 2025.',
      'Which customer segment has the highest total orders?',
      'What is the average order amount by payment method?'
    ];

    const firstTable = dataset.tables[0];
    const colNamesLower = firstTable.columns.map((c) => c.name.toLowerCase());
    const hasItemType = colNamesLower.some((c) => c.includes('item') || c.includes('type') || c.includes('product'));
    const hasRevenue = colNamesLower.some((c) => c.includes('revenue') || c.includes('sales') || c.includes('amount'));
    const hasProfit = colNamesLower.some((c) => c.includes('profit'));
    const hasDate = colNamesLower.some((c) => c.includes('date') || c.includes('time') || c.includes('year'));
    const hasCountry = colNamesLower.some((c) => c.includes('country'));
    const hasRegion = colNamesLower.some((c) => c.includes('region'));

    if (hasItemType && (hasRevenue || hasProfit)) {
      const q = [
        'What is the total profit margin by item type?',
        'What is the revenue per unit by item type?',
        'What percentage of total revenue comes from each item type?'
      ];
      if (hasDate) q.push('Show monthly revenue trend');
      if (hasRegion) q.push('What is the total revenue by region?');
      if (hasCountry) q.push('Which country has the highest profit margin?');
      return q.slice(0, 4);
    }

    return [
      `What is the total sum by category?`,
      `Which item has the highest total?`,
      `Show distribution of totals.`
    ];
  }, [dataset]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim() || isProcessing || disabled) return;
    onAsk(query.trim());
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSelectSample = (sampleText: string) => {
    setQuery(sampleText);
    onAsk(sampleText);
    setQuery('');
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 pb-6 px-4 bg-gradient-to-t from-[var(--bg-main)] via-[var(--bg-main)] to-transparent pt-12">
      <div className="max-w-3xl mx-auto">
        
        {/* Suggestions (only show if no query and not disabled) */}
        {!disabled && query.length === 0 && !isProcessing && (
          <div className="flex overflow-x-auto gap-2 mb-3 px-2 sm:px-0 sm:flex-wrap sm:justify-center scrollbar-none">
            {dynamicQuestions.map((q, idx) => (
              <button
                key={idx}
                onClick={() => handleSelectSample(q)}
                className="shrink-0 px-3 py-1.5 rounded-full border border-[var(--surface-border)] bg-[var(--surface-card)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--text-muted)] transition-colors whitespace-nowrap"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <form 
          onSubmit={handleSubmit}
          className={`relative flex items-center rounded-2xl border bg-[var(--surface-card)] shadow-lg transition-colors ${
            isProcessing ? 'border-[var(--accent-subtle)] animate-pulse' : 'border-[var(--surface-border)] focus-within:border-[var(--text-muted)]'
          }`}
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled || isProcessing}
            placeholder={
              disabled
                ? 'Please load a dataset first...'
                : 'Ask a question about your data...'
            }
            className="w-full bg-transparent py-3.5 pl-4 pr-12 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={!query.trim() || isProcessing || disabled}
            className="absolute right-2 p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] disabled:opacity-30 disabled:hover:bg-transparent transition-all"
          >
            {isProcessing ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-color)]" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
