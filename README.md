<div align="center">
  <img src="https://img.shields.io/badge/React-19.2.8-blue?style=for-the-badge&logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Vite-8.2.0-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/TypeScript-5.0-blue?style=for-the-badge&logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/SQLite_WASM-Local_First-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
</div>

<br />

<div align="center">
  <h1 align="center">AI SQL Analyst 🚀</h1>
  <p align="center">
    <strong>A fully local, browser-based AI Business Intelligence platform.</strong>
    <br />
    Turn your natural language questions into executable SQL, instantly run them against your custom datasets in the browser, and visualize the results.
    <br />
  </p>
</div>

---

## ✨ Features

- **Local-First Database Architecture**: Powered by `sql.js` (SQLite WASM), your data is securely parsed, mapped, and queried entirely within your browser. No backend servers, no data exfiltration.
- **Natural Language to SQL**: Interrogates your custom CSV/Excel datasets by leveraging Groq/OpenRouter LLMs. Ask questions like *"What was the highest grossing product in Q3?"* and get immediate answers.
- **Multi-Stage Security Pipeline**: Includes a built-in Abstract Syntax Tree (AST) parser to strictly enforce read-only `SELECT` statements, preventing schema mutation (`DROP`, `DELETE`, `UPDATE`) and ensuring robust security.
- **Dynamic Schema Detection**: Upload multiple CSV/Excel files and the platform will automatically infer data types, establish primary keys, and detect foreign key relationships to generate an interactive ER Diagram.
- **Beautiful Analytical UI**: Designed with a premium, dark-mode SaaS aesthetic. Features comprehensive data tables, dynamically generated Chart.js visualizations, and a detailed query execution history drawer.

## 🚀 Live Demo

*(Add your Vercel deployment link here once deployed!)*  
**[👉 View Live Demo](https://your-vercel-link-here.vercel.app/)**

> **Note**: Don't have data on hand? You can use the built-in **"100 Sales Records"** demo dataset directly from the UI to test the AI capabilities instantly.

## 🏗️ Architecture

1. **Upload & Parse**: Datasets (CSV/XLSX) are parsed locally via `PapaParse` and `xlsx`.
2. **Schema Engine**: Tables are dynamically analyzed to infer primary keys, foreign keys, and column types.
3. **SQLite WASM**: A virtual in-memory SQLite database is instantiated and populated.
4. **AI Query Pipeline**: 
   - Natural Language is parsed to a **Semantic QueryPlan**.
   - QueryPlan is translated into highly optimized **SQL**.
   - SQL is sanitized via the **AST Security Validator**.
5. **Execution & Visualization**: The query runs against the local WASM database, and results are fed into the UI/Charting engine.

## 💻 Running Locally

### Prerequisites
Make sure you have Node.js (v18+) installed.

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/dhruvnub/aisql-antigravity.git
   cd aisql-antigravity
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the Vite development server:
   ```bash
   npm run dev
   ```

4. Open your browser and navigate to `http://localhost:5173`.

## 🧪 Testing

The platform includes a robust, 200+ test suite ensuring the reliability of the semantic engine, query planners, and AST validators.

```bash
# Run the complete Vitest test suite
npm run test
```

## 🛠️ Tech Stack

- **Frontend Framework**: React 19, Vite, TypeScript
- **Styling**: Tailwind CSS, Lucide Icons, Custom CSS Variables
- **Local Database**: `sql.js` (SQLite compiled to WebAssembly)
- **Data Parsing**: PapaParse (CSV), SheetJS (Excel)
- **Charts**: Chart.js (`react-chartjs-2`)
- **Testing**: Vitest, React Testing Library

## 🔒 Privacy & Security

**Your data never leaves your device.** 
While the natural language prompt and schema skeleton (table names, column names) are securely transmitted to the LLM (Groq/OpenRouter) to generate the SQL query, **the actual row data is processed and stays entirely locally within your browser's WASM runtime.** 

## 👨‍💻 Author

**Your Name**  
- GitHub: [@dhruvnub](https://github.com/dhruvnub)
- LinkedIn: [Your Profile](https://linkedin.com/in/your-profile)

---
<div align="center">
  <i>If you found this project interesting, please consider leaving a ⭐ on the repository!</i>
</div>
