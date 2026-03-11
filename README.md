# Supply Chain AI Copilot

> An AI-powered logistics intelligence tool that lets supply chain managers ask natural language questions about order shipment data and get instant, data-driven answers — with live charts and a sleek dashboard.

---

##  Demo

Ask questions like:
- *"Which warehouse has the highest shipping delay?"*
- *"Which orders were delayed more than 3 days?"*
- *"What is the average delay per warehouse?"*
- *"Which product ships fastest?"*
- *"Give me a summary of overall supply chain health"*

---

##  System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                   React Frontend (claude.ai)             │
│                                                         │
│  ┌─────────────────┐    ┌──────────────────────────┐   │
│  │  Dashboard Panel │    │     Chat Interface       │   │
│  │  - KPI Cards     │    │  - Message history       │   │
│  │  - Bar Charts    │    │  - Suggestion chips      │   │
│  │  - WH Table      │    │  - Real-time streaming   │   │
│  └─────────────────┘    └──────────────────────────┘   │
│                                                         │
│  ┌─────────────────────────────────────────────────┐   │
│  │          Data Layer (PapaParse + JS)             │   │
│  │  - CSV parsing  - Delay computation              │   │
│  │  - Stats engine - Per-warehouse/product metrics  │   │
│  └─────────────────────────────────────────────────┘   │
└────────────────────────┬────────────────────────────────┘
                         │ HTTPS
                         ▼
              ┌─────────────────────┐
              │   Anthropic API     │
              │  claude-sonnet-4    │
              │  (Context-injected) │
              └─────────────────────┘
```

---

##  Features

### Core Requirements 
| Requirement | Implementation |
|---|---|
| Order processing time | `Ship_Date - Order_Date` |
| Shipping delay | `Ship_Date - Order_Date` |
| Delivery time | `Delivery_Date - Order_Date` |
| Natural language Q&A | Claude API with injected dataset stats |
| Web interface | React single-page app |

### Bonus Features 
| Bonus | Implementation |
|---|---|
| Chart visualization | Recharts bar charts (warehouse + product) |
|  Upload new CSV | Drag-and-drop + click-to-upload |
|  AI explanations | Claude provides narrative explanations for every stat |
|  Dashboard | Live KPI cards + tabular breakdown |
|  Raw data view | Full scrollable table with color-coded delays |

---

## Tech Stack

| Layer | Technology |
|---|---|
| UI Framework | React 18 with hooks |
| Charting | Recharts |
| CSV Parsing | PapaParse |
| AI Backend | Anthropic Claude API (`claude-sonnet-4`) |
| Styling | Custom CSS (no framework) |
| Fonts | DM Mono + Syne (Google Fonts) |

---

##  Data Processing Logic

```javascript
// Core metrics computed per order:
processing_time = daysBetween(Order_Date, Ship_Date)
shipping_delay  = daysBetween(Order_Date, Ship_Date)
delivery_time   = daysBetween(Order_Date, Delivery_Date)

// Aggregated stats passed to AI context:
warehouseStats = {
  name, avg_delay, total_orders, delayed_3plus
}
productStats = {
  name, avg_delay, total_orders
}
```

The processed statistics are injected directly into Claude's system prompt, enabling accurate, grounded answers without hallucination.

---

##  AI Design Pattern: Context Injection

Rather than using RAG or a vector database (which would be overkill for structured tabular data), this system uses **direct context injection**:

1. Raw CSV is parsed client-side with PapaParse
2. Statistics are computed immediately in JS
3. A structured summary is injected into Claude's system prompt on every request
4. Claude answers grounded in real numbers, not guesses

This approach is **faster**, **cheaper**, and **more accurate** for structured datasets than vector retrieval.

---

##  CSV Format

Your CSV should have these columns (case-sensitive):

```
Order_ID, Warehouse, Product, Order_Date, Ship_Date, Delivery_Date, Quantity, Weight_kg
```

Date format: `YYYY-MM-DD`

---

##  Limitations

**Primary limitation: Context window scaling**

The current design injects pre-aggregated statistics (not raw rows) into Claude's context. This works well for ~1,000 orders but has two constraints:

1. **No row-level access for complex queries** — If a user asks "show me all orders from Warehouse_B with delay > 5 days," Claude gets the count but not the full list (unless injected). For large datasets, injecting all rows would exceed the context limit.

2. **Aggregation is pre-defined** — The system computes specific metrics (avg delay, 3+ day threshold). Ad-hoc groupings (e.g., "delay by product × warehouse") require adding new aggregation logic in JS.

**Solution path:** For very large datasets (10k+ orders), replace direct injection with a tool-use pattern where Claude calls JS functions to run queries on demand — or use a lightweight SQLite-in-browser layer.

---

##  Running Locally

This app is deployed as a React artifact on claude.ai.

To run locally:

```bash

# 1. Create a Vite React app and replace src/App.jsx
npm create vite@latest . -- --template react
npm install recharts papaparse

# 2. Add your Anthropic API key to .env
VITE_ANTHROPIC_API_KEY=your_key_here

# 3. Update the fetch headers to include the API key
# 4. Run
npm run dev
```

---

##  Sample Dataset

The app ships with 30 sample orders across:
- **3 Warehouses**: Warehouse_A, Warehouse_B, Warehouse_C
- **4 Products**: Electronics, Clothing, Furniture, Food
- **Date range**: January 2024

---

*Built for the Trisys AI Engineering Intern Challenge — 48hr submission*

<!-- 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 -->