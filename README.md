<div align="center">
  <img src="https://img.shields.io/badge/React-19.2.8-blue?style=for-the-badge&logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Vite-8.2.0-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/TypeScript-5.0-blue?style=for-the-badge&logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/SQLite_WASM-Local_First-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Tests-219_Passing-brightgreen?style=for-the-badge&logo=vitest" alt="Tests" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
</div>

<br />

<div align="center">
  <h1 align="center">AI SQL Analyst 🚀</h1>
  <p align="center">
    <strong>A secure, local-first, browser-based AI Business Intelligence platform.</strong>
    <br />
    Turn your natural language questions into executable SQL, instantly run them against your custom datasets completely within the browser, and visualize the results.
    <br />
  </p>
</div>

---

## 🚀 Quick Overview

**AI SQL Analyst** is a sophisticated client-side BI tool designed to democratize data analysis. It bridges the gap between natural language and database queries without sacrificing privacy or requiring complex infrastructure.

Instead of uploading your sensitive CSV or Excel data to a cloud server, the platform builds an **in-memory SQLite database locally inside your browser using WebAssembly**. The application securely negotiates the schema semantics with an LLM, generates optimized SQL, validates the query against a custom Abstract Syntax Tree (AST) for security, and executes it directly on your machine.

**[👉 View Live Demo](https://ai-sql-analyst-dun.vercel.app/)**

*(Note: If you don't have CSV/Excel data on hand, you can load the built-in "100 Sales Records" demo dataset to test the AI capabilities instantly).*

---

## ✨ Key Features

- **Local-First Processing Engine**: Powered by `sql.js` (SQLite WASM), your row data is securely processed, mapped, and queried entirely within your browser. No data exfiltration.
- **Natural Language to SQL**: Interrogates your custom datasets by leveraging Groq/OpenRouter LLMs. Ask questions like *"What are the top 5 products by total sales amount?"* and receive immediate data tables and charts.
- **Abstract Syntax Tree (AST) Security Pipeline**: Generated SQL is never trusted blindly. A built-in AST parser strictly enforces read-only `SELECT` statements and blocks schema mutation (`DROP`, `DELETE`, `UPDATE`), preventing injection.
- **Dynamic Schema Detection**: Upload multiple CSV/Excel files and the platform will automatically infer data types, establish primary keys, detect foreign key relationships, and generate an interactive ER Diagram.
- **Semantic Fidelity Validation**: Verifies that the AI's generated query mathematically and logically aligns with your exact question intent before execution.
- **Auto-Generated Visualizations**: Intelligently auto-detects the best Chart.js visualization (Bar, Line, Pie, Doughnut, Area) based on the resultant dataset, while still allowing manual overrides.

---

## 🏗️ How It Works

The platform operates on a rigid multi-stage pipeline designed for security, accuracy, and speed:

```mermaid
graph TD
    User([User Uploads CSVs]) --> |PapaParse / SheetJS| Schema[Dynamic Schema Inference]
    Schema --> |Table Creation| SQLite[(SQLite WASM In-Memory DB)]
    
    Query([Natural Language Query]) --> Extractor[Semantic Requirement Extraction]
    Extractor --> Grounding[Schema Grounding]
    Grounding --> Planner[AI Query Planner]
    Planner --> Gen[SQL Generator]
    
    Gen --> AST[AST Security Validator]
    AST --> |Safe SELECT| SQLite
    
    SQLite --> |Rows| Insights[Business Insights Generator]
    SQLite --> |Rows| Chart[Chart & Visualization Engine]
    
    Insights --> UI([Premium Dashboard UI])
    Chart --> UI
```

### Pipeline Stages
1. **Schema Inference**: Files are processed locally. The engine detects delimiters, infers strict types (Numbers, Dates, Strings), builds relationships, and creates the SQLite instance.
2. **Semantic Extraction & Grounding**: Natural language is parsed to identify requested metrics, dimensions, and filters, mapping them specifically to the inferred local schema.
3. **Planning & Generation**: The LLM acts purely as a semantic reasoning engine to generate a `QueryPlan`, which the application deterministically compiles into SQLite-dialect SQL.
4. **AST Validation & Execution**: The AST validator asserts the query is a safe, read-only analytical query before passing it to the WebAssembly database.
5. **Visualization**: The resulting rows are sent to a chart recommendation engine and rendered beautifully.

---

## 🔒 Security & Privacy

**Your row-level data never leaves your device.**

To generate accurate queries, only the **schema skeleton** (table names, column names, and data types) is securely transmitted to the LLM (Groq/OpenRouter). 

To ensure complete safety against AI hallucinations or injection attempts:
- The `sqlValidator.ts` pipeline constructs a real Abstract Syntax Tree of the generated SQL.
- **Blocked Operations**: `DROP`, `DELETE`, `UPDATE`, `INSERT`, `ALTER`, `GRANT`, `REVOKE`, `PRAGMA`.
- **Allowed Operations**: Strict `SELECT` statements with analytical clauses (`JOIN`, `GROUP BY`, `ORDER BY`, `LIMIT`, `HAVING`).
- **Data Isolation**: Since the database is instantiated in-memory via WASM, refreshing the page permanently destroys the local database.

---

## 🛠️ Technology Stack

| Layer | Technology | Purpose |
|------|------------|---------|
| **Frontend Framework** | React 19, Vite, TypeScript | Type-safe, high-performance UI foundation. |
| **Styling & UI** | Tailwind CSS v4, Lucide Icons | Responsive, premium dark-mode SaaS aesthetics. |
| **Local Database** | `sql.js` (SQLite WASM) | In-browser relational database querying. |
| **Data Processing** | PapaParse, SheetJS | Lightning-fast client-side file parsing. |
| **AI Integration** | Groq / OpenRouter | High-speed LLM semantic reasoning layer. |
| **Visualization** | Chart.js (`react-chartjs-2`) | Dynamic data visualization. |
| **Testing** | Vitest | 200+ unit & integration tests covering the pipeline. |

---

## 💻 Running Locally

### Prerequisites
Make sure you have Node.js (v18+) installed.

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/dhruvnub/AI-SQL-ANALYST.git
   cd AI-SQL-ANALYST
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure Environment Variables:
   Create a `.env` file in the root directory (or use `.env.example` if available) and add your AI provider keys (e.g., `VITE_GROQ_API_KEY`).

4. Start the development server:
   ```bash
   npm run dev
   ```

5. Open your browser and navigate to `http://localhost:5173`.

---

## 📸 Screenshots & Demo

*(Note: To include screenshots in your fork/clone, add your images to the `public/` directory or a `docs/` folder, and link them here using standard Markdown syntax, e.g., `![Dashboard](docs/screenshot.png)`).*

Recommended shots to capture:
1. The **Upload & Schema ER Diagram** modal.
2. The **Main Dashboard** with a generated Chart.js visualization.
3. The **Query History Drawer**.

---

## 🧪 Testing

The platform includes a robust test suite ensuring the absolute reliability of the semantic engine, query planners, and AST security validators.

Currently, **219 tests are passing** across the architecture.

```bash
# Run the complete Vitest test suite
npm run test
```

---

## 🤔 Design Decisions & Architecture

### Why SQLite WebAssembly?
Processing gigabytes of CSV data in standard JavaScript arrays for analytical grouping, joining, and window functions is highly inefficient. Compiling SQLite to WASM provides a robust, standardized relational engine natively in the browser without network latency.

### Why AST validation?
LLMs are probabilistic. Even with strict prompting, they can hallucinate malicious or destructive SQL (e.g., `DROP TABLE`). Validating via Regex is inherently flawed. Parsing the query into a deterministic AST guarantees that only analytical reads are executed.

### Why separate "Semantic Planning" from "SQL Generation"?
Rather than asking the LLM to output raw SQL immediately, the architecture forces the LLM to output a structured JSON `QueryPlan`. This allows the application to cleanly intercept the logic, perform schema grounding, validate fidelity, and fall back to deterministic algorithms if the LLM struggles with dialect syntax.

---

## ⚠️ Limitations

- **Browser Memory Limits**: Because the SQLite database is mounted in-memory via WASM, dataset size is practically constrained by the browser's available RAM allocation (typically smooth up to ~250MB of raw CSV data).
- **Ephemeral State**: Data is not persistently stored. Refreshing the browser flushes the WASM memory pool completely.
- **Complex Analytics**: Advanced window functions or recursive CTEs may occasionally confuse the AI planner, though it gracefully degrades to simpler grouping logic.

---

## 👨‍💻 Author

**Dhruv Raturi**  
B.Tech Artificial Intelligence & Data Science  
Ramrao Adik Institute of Technology  
- GitHub: [@dhruvnub](https://github.com/dhruvnub)

---
<div align="center">
  <i>If you found this project interesting, please consider leaving a ⭐ on the repository!</i>
</div>
