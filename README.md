# AI SQL Analyst

Ask questions about a spreadsheet and inspect the SQL, table, chart, and calculations behind the answer. The app runs SQLite in the browser and can answer common questions without a provider account.

## Try it locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Choose **Try demo dataset** to explore a five-table e-commerce dataset with four prewritten questions, or upload CSV, JSON, XLSX, and XLS files. The upload dialog previews the inferred schema and proposed relationships before creating the database. Review and confirm relationships before using them in an analysis.

For your own data, try questions such as “How many rows are there in sales?” or “What is the total revenue by region?” Use the actual names in your dataset. **View SQL** shows the query, and **CSV** exports the returned values. Open the dataset name to inspect its schema, save a copy on this device, or forget a saved copy.

## How it works

1. A Web Worker parses imported files, inspects types and relationships, and loads a replacement SQLite database transactionally. A failed replacement leaves the previous dataset available.
2. The question planner handles common aggregates and counts locally. When available, an explicitly configured Groq or OpenRouter account can help plan other questions.
3. The execution path checks tables, columns, joins, and analytical requirements before compiling the plan. A SQL validator and SQLite's read-only setting enforce the query boundary.
4. The app builds findings from SQLite results and displays the underlying table alongside the chart. Query history belongs to the active dataset.

## Data and privacy

- With no provider configured, import, planning, execution, and summaries run in your browser. The app serves its fonts and other runtime assets locally or uses system fonts.
- Saving a personal Groq or OpenRouter key in Settings enables optional cloud planning for the current tab. When cloud planning is used, the provider receives the question, table and column names and types, and confirmed relationship names. Imported cells, query results, and summaries stay in the browser. Provider credentials are kept in memory and cleared on reload.
- The **Save dataset on this device** action stores one copy in this browser profile's IndexedDB. **Forget saved dataset** removes that copy. Query history is session-only.

## Supported queries and operating limits

The local planner supports row counts, common aggregates, rankings, date groupings, and selected derived metrics. Use exact field names for unfamiliar datasets. Unsupported or ambiguous questions can require a rephrase.

Query execution has a 15-second deadline, a 10,000-row limit, and an 8 MiB result budget. Imports support files up to 25 MiB and datasets up to 20 tables and 2 million cells, with a maximum of 250,000 rows and 100 columns per table. Browser memory can impose a lower limit. Use filters or smaller files if a query or import reaches these bounds.

Use ISO dates such as `2025-02-03` when a column's day and month order would otherwise be ambiguous. Currency values require a common currency for totals and averages. The app blocks cross-currency totals when it detects conflicting or missing currency codes.

## Release

The public release is a static browser app. The Vercel configuration builds with Node.js 24 and publishes the `dist` directory. It sets a content security policy, prevents framing, restricts network connections to the app and its optional providers, and caches versioned assets. Deploy the build over HTTPS. For another host, apply the same headers and serve WebAssembly as `application/wasm`. The build needs no credentials or database service.

After publishing, confirm that the hosted page loads over HTTPS, the response carries the security headers, and the built-in demo runs. If you enable optional cloud planning for a release, test your provider and model with a synthetic dataset and a personal key.

## Verification

```sh
npx playwright install chromium firefox webkit
npm run verify
```

The release check runs lint, unit tests, the dependency audit, and browser tests against the production build with its content security policy. Browser tests cover Chromium, Firefox, and WebKit. They verify the four demo answers, file imports, a 100,000-row CSV, failed replacement and persistence, keyboard navigation, security headers, and provider requests using mocked responses. GitHub Actions runs the same release check.

## Built with

React, TypeScript, Vite, sql.js, Chart.js, Papa Parse, SheetJS, Vitest, and Playwright.

**Author** · Dhruv Raturi ([dhruvnub](https://github.com/dhruvnub))
