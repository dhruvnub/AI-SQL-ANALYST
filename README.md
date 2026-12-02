<h1 align="center">AI SQL Analyst</h1>

<p align="center"><strong>Ask your data. See the SQL.</strong></p>
<p align="center">Turn a spreadsheet into a browser-based SQLite database, ask a question in plain English, and inspect the chart, rows, and SQL behind the answer.</p>
<p align="center">
  <a href="https://ai-sql-analyst-dun.vercel.app/"><strong>Open the live demo</strong></a>
  &nbsp;·&nbsp; <a href="#see-it-in-action">Screenshots</a>
  &nbsp;·&nbsp; <a href="#run-locally">Run locally</a>
</p>

[![AI SQL Analyst home screen with the monthly orders chart and a SQL excerpt from the demo dataset](docs/screenshots/home.png)](https://ai-sql-analyst-dun.vercel.app/)

## See it in action

Choose **Try demo dataset** to explore a five-table e-commerce database. Ask “Show the monthly order trend for 2025,” switch the chart type, or open **View SQL** to inspect how the result was calculated.

[![Query workspace with example questions, a teal monthly orders chart, result rows, and the generated SQL](docs/screenshots/query-workspace.png)](docs/screenshots/query-workspace.png)

<table>
  <thead>
    <tr>
      <th scope="col">Database schema</th>
      <th scope="col">Mobile</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td valign="top">
        <a href="docs/screenshots/database-schema.png"><img src="docs/screenshots/database-schema.png" width="620" alt="Schema viewer with e-commerce tables, column types, keys, and relationships"></a>
        <p>Inspect tables and confirm relationships before querying across them.</p>
      </td>
      <td valign="top">
        <a href="docs/screenshots/mobile.png"><img src="docs/screenshots/mobile.png" width="220" alt="AI SQL Analyst home screen on a phone"></a>
        <p>Upload a dataset or try the demo from a phone.</p>
      </td>
    </tr>
  </tbody>
</table>

## From spreadsheet to answer

| Step | What you can do |
| --- | --- |
| **Import** | Open CSV, JSON, XLSX, or XLS files and review the inferred tables and relationships. |
| **Ask** | Run common counts, aggregates, rankings, and time-based queries with the local planner. Groq and OpenRouter are optional. |
| **Verify** | Inspect the result rows and generated SQL, change the chart, or download the result as CSV. |
| **Come back later** | Save one dataset in this browser or keep it open for the current tab. Query history belongs to the active dataset. |

The app parses files and runs SQLite WebAssembly in a Web Worker. It checks the query plan against the schema and enforces read-only execution. A failed import leaves the previous dataset available.

## Run locally

Use Node.js 24 and npm.

```sh
git clone https://github.com/dhruvnub/AI-SQL-ANALYST.git
cd AI-SQL-ANALYST
npm ci
npm run dev
```

Open the URL printed by Vite. You can use the built-in demo and the local planner immediately.

## Data and privacy

- **Local by default.** Imports, planning, queries, and summaries run in the browser when no provider is configured.
- **Optional cloud planning.** A personal Groq or OpenRouter key enables cloud planning for the current tab. The provider receives the question and schema metadata, including confirmed relationship names. Imported cells, result rows, and summaries stay in the browser. The key is kept in memory and cleared on reload.
- **Saving is opt-in.** **Save dataset on this device** stores one copy in IndexedDB for this browser profile. **Forget saved dataset** removes that copy. Query history is session-only.

<details>
<summary>Supported questions and operating limits</summary>

The local planner supports counts, common aggregates, rankings, date groupings, and selected derived metrics. Use exact field names when asking about unfamiliar data. Complex or ambiguous questions may require rephrasing.

Files can be up to 25 MiB. A dataset can contain up to 20 tables and 2 million cells, with up to 250,000 rows and 100 columns per table. Browser memory can impose a lower limit. Queries have a 15-second deadline, a 10,000-row limit, and an 8 MiB result budget.

Use ISO dates such as `2025-02-03` when the day and month order is ambiguous. The app blocks cross-currency totals when it detects conflicting or missing currency codes.

</details>

## Build and verify

```sh
npx playwright install chromium firefox webkit
npm run verify
```

The release check runs lint, automated tests, a dependency audit, and browser tests against the production build. Browser coverage includes the demo queries, CSV, JSON, and XLSX imports, a 100,000-row CSV, persistence, keyboard navigation, and mocked provider requests.

The [Vercel configuration](vercel.json) publishes `dist` as a static site with security headers. The hosted app uses the same local-first architecture and requires no deployment credentials or database service.

**Built with** React, TypeScript, Vite, SQLite via sql.js, Chart.js, Papa Parse, SheetJS, Vitest, and Playwright.

**Author** · [Dhruv Raturi](https://github.com/dhruvnub)
