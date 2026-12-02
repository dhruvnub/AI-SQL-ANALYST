import React, { useState, useMemo } from 'react';
import { ArrowRight, ArrowUpRight, Loader2 } from 'lucide-react';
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

    if (dataset.source === 'demo') return [
      'What are the top 5 products by total sales amount?',
      'Show the monthly order trend for 2025.',
      'Which customer segment has the highest total orders?',
      'What is the average order amount by payment method?'
    ];

    const table = dataset.tables[0];
    const numeric = table.columns.find(column =>
      ['INTEGER', 'REAL'].includes(column.inferredType) &&
      !column.isPrimaryKeyCandidate && !column.isForeignKeyCandidate
    );
    const group = table.columns.find(column => column.inferredType === 'TEXT');
    const questions = [`How many rows are there in ${table.name}?`];
    if (dataset.tables.length === 1 && numeric) {
      questions.push(`What is the total ${numeric.name.replaceAll('_', ' ')}?`);
      if (group) questions.push(`What is the average ${numeric.name.replaceAll('_', ' ')} by ${group.name.replaceAll('_', ' ')}?`);
    }
    return questions;
  }, [dataset]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim() || isProcessing || disabled) return;
    onAsk(query.trim());
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSelectSample = (sampleText: string) => {
    if (isProcessing || disabled) return;
    onAsk(sampleText);
    setQuery('');
  };

  return (
    <aside className="query-desk" aria-labelledby="query-desk-title">
      <h2 id="query-desk-title">Ask a question</h2>
      <form className="query-form" onSubmit={handleSubmit}>
        <textarea
          aria-label="Question"
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled || isProcessing}
          placeholder={disabled ? 'Loading dataset…' : 'Ask a question about your data...'}
          rows={3}
        />
        <button className="ui-button ui-button--primary" type="submit" disabled={!query.trim() || isProcessing || disabled} aria-label="Ask question">
          {isProcessing ? 'Running query…' : 'Run query'}
          {isProcessing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
        </button>
      </form>
      {!disabled && (
        <div className="query-examples">
          <h3>Example questions</h3>
          {dynamicQuestions.map(question => (
            <button key={question} type="button" disabled={isProcessing} onClick={() => handleSelectSample(question)}>
              <span>{question}</span><ArrowUpRight aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </aside>
  );
};
