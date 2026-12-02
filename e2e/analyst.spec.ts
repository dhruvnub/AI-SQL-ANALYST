import { expect, test, type Page } from '@playwright/test';
import * as XLSX from 'xlsx';
import { generateDemoDataset } from '../src/data/demoDataset';

const fixture = [
  { region: 'East', revenue: 10 },
  { region: 'East', revenue: 30 },
  { region: 'West', revenue: 20 },
];
const csv = Buffer.from('region,revenue\nEast,10\nEast,30\nWest,20\n');

async function ask(page: Page, question: string) {
  const input = page.getByPlaceholder('Ask a question about your data...');
  await input.fill(question);
  await input.press('Enter');
  await expect(input).toBeEnabled();
}

async function upload(page: Page, name: string, mimeType: string, buffer: Buffer) {
  await page.getByTitle('Upload Dataset').click();
  await page.locator('input[type=file]').setInputFiles({ name, mimeType, buffer });
  await page.getByRole('button', { name: 'Create SQLite Database' }).click();
  await expect(page.getByRole('heading', { name: 'Upload Business Data' })).toBeHidden();
}

const demo = generateDemoDataset();
const records = (name: string) => demo.find(table => table.name === name)!.rows;
const orders = records('orders');

function valuesBy<T>(items: T[], key: (item: T) => string, value: (item: T) => number) {
  const groups = new Map<string, number[]>();
  for (const item of items) {
    const label = key(item);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(value(item));
  }
  return [...groups];
}
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const descending = (groups: [string, number][]) => groups.sort(([, a], [, b]) => b - a);

test('all four demo questions agree with fixture calculations', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try demo dataset' }).click();
  const tableRows = page.locator('tbody tr');
  async function answer(question: string, expected: [string, number][]) {
    await page.getByRole('button', { name: question, exact: true }).click();
    const visible = expected.slice(0, 5);
    await expect(tableRows).toHaveCount(visible.length);
    for (const [index, [label, value]] of visible.entries()) {
      await expect(tableRows.nth(index).locator('td').first()).toHaveText(label);
      const rendered = await tableRows.nth(index).locator('td').last().innerText();
      expect(Number(rendered.replace(/[^\d.-]/g, ''))).toBeCloseTo(value, 2);
    }
  }

  const products = new Map(records('products').map(row => [row.product_id, row.product_name]));
  const productGroups = valuesBy(records('order_items'), row => products.get(row.product_id), row => row.total_item_price);
  await answer('What are the top 5 products by total sales amount?', descending(productGroups.map(([name, values]) => [name, sum(values)])));

  const months = valuesBy(orders.filter(row => row.order_date.startsWith('2025')), row => row.order_date.slice(0, 7), () => 1);
  await answer('Show the monthly order trend for 2025.', months.sort(([a], [b]) => a.localeCompare(b)).map(([month, values]) => [month, sum(values)]));
  await expect(page.getByText('Showing 5 of 12 rows')).toBeVisible();
  await expect(page.getByLabel('Chart type')).toHaveValue('line');

  const segments = new Map(records('customers').map(row => [row.customer_id, row.segment]));
  const segmentGroups = valuesBy(orders, row => segments.get(row.customer_id), () => 1);
  await answer('Which customer segment has the highest total orders?', descending(segmentGroups.map(([label, values]) => [label, sum(values)])).slice(0, 1));
  await expect(tableRows.first().locator('td').last()).toHaveText(/^\d+$/);

  const amounts = new Map(orders.map(row => [row.order_id, row.total_amount]));
  const paymentGroups = valuesBy(records('payments'), row => row.payment_method, row => amounts.get(row.order_id));
  await answer('What is the average order amount by payment method?',
    descending(paymentGroups.map(([method, values]) => [method, sum(values) / values.length])));
});

const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(fixture), 'Sales');
for (const [name, type, buffer] of [
  ['sales.csv', 'text/csv', csv],
  ['sales.json', 'application/json', Buffer.from(JSON.stringify(fixture))],
  ['sales.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', XLSX.write(workbook, { type: 'buffer' }) as Buffer],
] as const) {
  test(name + ' imports locally and returns exact sums and counts', async ({ page }) => {
    const external: string[] = [];
    const errors: string[] = [];
    page.on('request', request => {
      const url = new URL(request.url());
      if (/^https?:$/.test(url.protocol) && url.origin !== 'http://127.0.0.1:4179') external.push(url.href);
    });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    await upload(page, name, type, buffer);
    await ask(page, 'What is total revenue by region?');
    await expect(page.locator('tbody td')).toHaveText(['East', '40', 'West', '20']);
    await ask(page, 'How many rows are there?');
    await expect(page.locator('tbody td')).toHaveText(['3']);
    expect(external).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('new datasets start with empty query history', async ({ page }) => {
  await page.goto('/');
  await upload(page, 'first.csv', 'text/csv', csv);
  await ask(page, 'How many rows are there?');
  await expect(page.locator('tbody td')).toHaveText(['3']);
  await upload(page, 'second.csv', 'text/csv', Buffer.from('region,revenue\nNorth,10\nSouth,20'));
  await page.getByTitle('Query History').click();
  await expect(page.getByText(/no queries/i)).toBeVisible();
});

test('local persistence is explicit and removable', async ({ page }) => {
  await page.goto('/');
  await upload(page, 'first.csv', 'text/csv', csv);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Try demo dataset' })).toBeVisible();
  await upload(page, 'first.csv', 'text/csv', csv);
  await page.getByRole('button', { name: /FIRST Data/ }).click();
  await page.getByRole('button', { name: 'Save dataset on this device' }).click();
  await expect(page.getByText('Saved on this device.')).toBeVisible();
  await page.reload();
  await ask(page, 'How many rows are there?');
  await expect(page.locator('tbody td')).toHaveText(['3']);
  await page.getByRole('button', { name: /FIRST Data/ }).click();
  await page.getByRole('button', { name: 'Forget saved dataset' }).click();
  await expect(page.getByText(/Saved copy removed/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Try demo dataset' })).toBeVisible();
});

test('loads and groups a 100,000-row CSV in the browser worker', async ({ page }) => {
  const fixture = ['region,revenue', ...Array.from({ length: 100_000 }, (_, i) => (i % 2 ? 'West,3' : 'East,2'))];
  const start = Date.now();
  await page.goto('/');
  await upload(page, 'large_sales.csv', 'text/csv', Buffer.from(fixture.join('\n')));
  await ask(page, 'What is total revenue by region?');
  await expect(page.locator('tbody td')).toHaveText(['West', '150,000', 'East', '100,000']);
  test.info().annotations.push({ type: 'elapsed', description: (Date.now() - start) + ' ms including navigation and query' });
});

test('keeps the previous dataset after a malformed replacement', async ({ page }) => {
  await page.goto('/');
  await upload(page, 'good.csv', 'text/csv', csv);
  await page.getByTitle('Upload Dataset').click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'broken.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('region,revenue\nEast,10,extra'),
  });
  await expect(page.getByText(/CSV structure error/)).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await ask(page, 'How many rows are there?');
  await expect(page.locator('tbody td')).toHaveText(['3']);
});

for (const [provider, endpoint] of [
  ['Groq', 'https://api.groq.com/openai/v1/chat/completions'],
  ['OpenRouter', 'https://openrouter.ai/api/v1/chat/completions'],
]) {
  test(provider + ' planning keeps imported cell values local', async ({ page }) => {
    const prompts: string[] = [];
    await page.route(endpoint, async route => {
      const request = route.request().postDataJSON() as { messages: { content: string }[] };
      prompts.push(request.messages.map(message => message.content).join('\n'));
      const plan = {
        intent: 'ranking',
        tables: ['sales'],
        dimensions: [{ table: 'sales', field: 'region' }],
        metrics: [{ table: 'sales', field: 'revenue', aggregation: 'SUM', alias: 'total_revenue' }],
        filters: [],
        groupBy: ['region'],
        sort: [{ field: 'total_revenue', direction: 'DESC' }],
      };
      await route.fulfill({ json: { choices: [{ message: { content: JSON.stringify(plan) } }] } });
    });
    await page.goto('/');
    await page.getByTitle('Settings & Dev Panel').click();
    if (provider === 'OpenRouter') await page.getByRole('button', { name: 'OpenRouter (Optional)' }).click();
    await page.getByLabel(provider + ' API Key:').fill('local-test-fixture');
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await page.getByRole('button', { name: 'Close settings' }).click();
    await upload(page, 'sales.csv', 'text/csv', Buffer.from('region,revenue\nExampleCell,70\n'));
    expect(prompts).toEqual([]);
    await ask(page, 'Rank each region by revenue');
    await expect(page.locator('tbody td')).toHaveText(['ExampleCell', '70']);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('Rank each region by revenue');
    expect(prompts[0]).toContain('Table: "sales"');
    expect(prompts[0]).not.toContain('ExampleCell');
  });
}

test('production headers allow local assets and focus stays inside mobile dialogs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const violations: string[] = [];
  page.on('console', message => {
    if (/Content Security Policy|Content-Security-Policy/.test(message.text())) violations.push(message.text());
  });

  const home = await page.goto('/');
  expect(home?.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(home?.headers()['x-content-type-options']).toBe('nosniff');
  const uploadButton = page.getByTitle('Upload Dataset');
  await uploadButton.click();
  const dialog = page.getByRole('dialog', { name: 'Upload business data' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(uploadButton).toBeFocused();

  const workerBinary = page.waitForResponse(response => /\/assets\/sql-wasm-browser-[\w-]+\.wasm$/.test(response.url()));
  await upload(page, 'sales.csv', 'text/csv', csv);
  expect((await workerBinary).headers()['content-type']).toContain('application/wasm');
  await ask(page, 'How many rows are there?');
  await expect(page.locator('tbody td')).toHaveText(['3']);
  expect(violations).toEqual([]);
});

test('mixed currency totals fail visibly while counts remain available', async ({ page }) => {
  await page.goto('/');
  await upload(page, 'money.csv', 'text/csv', Buffer.from('currency,revenue\nUSD,10\nEUR,20\n'));
  await ask(page, 'What is total revenue?');
  await expect(page.getByText(/contains mixed or unknown currencies/)).toBeVisible();
  await expect(page.locator('tbody td')).toHaveCount(0);
  await ask(page, 'How many rows are there?');
  await expect(page.locator('tbody td')).toHaveText(['2']);
});
