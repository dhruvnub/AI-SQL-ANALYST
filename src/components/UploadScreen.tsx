import { useMemo } from 'react';
import { ArrowRight, Database, FileUp } from 'lucide-react';
import { generateDemoDataset } from '../data/demoDataset';

interface UploadScreenProps {
  onLoadDemo: () => void;
  onOpenUpload: () => void;
  isLoadingDataset: boolean;
  error: string | null;
}

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function UploadScreen({ onLoadDemo, onOpenUpload, isLoadingDataset, error }: UploadScreenProps) {
  const numbers = useMemo(() => {
    const orders = generateDemoDataset().find(table => table.name === 'orders')?.rows ?? [];
    const counts = Array<number>(12).fill(0);
    for (const order of orders) {
      const date = String(order.order_date);
      if (date.startsWith('2025-')) counts[Number(date.slice(5, 7)) - 1]++;
    }
    return { counts, maximum: Math.max(...counts), total: counts.reduce((sum, count) => sum + count, 0) };
  }, []);

  return (
    <div className="welcome">
      <section className="welcome-grid">
        <div className="welcome-copy">
          <p className="source-label"><span aria-hidden="true" /> Spreadsheet analysis</p>
          <h1>Ask your data.<br /><span>See the SQL</span></h1>
          <p className="welcome-description">Turn a spreadsheet into a queryable database. Ask a question in plain English and see the chart, rows, and SQL behind the answer.</p>
          <div className="welcome-actions">
            <button className="ui-button ui-button--primary" disabled={isLoadingDataset}
              onClick={event => { event.currentTarget.focus(); onOpenUpload(); }}>
              <FileUp aria-hidden="true" /> Upload Dataset
            </button>
            <button className="ui-button ui-button--secondary" onClick={onLoadDemo} disabled={isLoadingDataset}>
              {isLoadingDataset ? 'Loading dataset…' : 'Try demo dataset'} <ArrowRight aria-hidden="true" />
            </button>
          </div>
          <p className="welcome-formats">CSV, JSON, XLSX, XLS</p>
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
        <figure className="demo-preview" aria-label="Preview of monthly orders in the demo dataset">
          <header className="demo-preview-top">
            <span><Database aria-hidden="true" /> E-commerce demo</span>
            <span>Jan–Dec 2025</span>
          </header>
          <div className="demo-report">
            <div className="demo-report-heading">
              <div><p className="source-label">Demo result</p><h2>Monthly orders</h2></div>
              <div className="demo-report-total"><strong>{numbers.total.toLocaleString()}</strong><span>orders in 2025</span></div>
            </div>
            <div className="demo-plot">
              <div className="demo-grid-labels" aria-hidden="true"><span>40</span><span>30</span><span>20</span><span>10</span><span>0</span></div>
              <ol className="demo-bars" aria-label="Order count by month">
                {numbers.counts.map((count, index) => (
                  <li key={monthNames[index]} aria-label={monthNames[index] + ': ' + count + ' orders'}>
                    <span className={count === numbers.maximum ? 'demo-bar is-peak' : 'demo-bar'} style={{ height: (count / 40) * 100 + '%' }} title={count + ' orders'} />
                    <span className="demo-month" aria-hidden="true">{monthNames[index]}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <figcaption className="demo-source">
            <span>Query excerpt</span>
            <code><b>SELECT</b> strftime('%Y-%m', order_date), <b>COUNT</b>(*)<br /><b>FROM</b> orders</code>
          </figcaption>
        </figure>
      </section>
      <div className="welcome-footer"><Database aria-hidden="true" /> Data imported and queried in your browser</div>
    </div>
  );
}
