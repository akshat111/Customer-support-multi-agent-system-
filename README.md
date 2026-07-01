<div align="center">

# 🤖 Customer Support Multi-Agent System

### An intelligent, production-grade AI support desk powered by LangGraph orchestration

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100%2B-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![LangGraph](https://img.shields.io/badge/LangGraph-Orchestrator-FF6B35?style=for-the-badge&logo=chainlink&logoColor=white)](https://langchain-ai.github.io/langgraph/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

<br/>

**A fully orchestrated multi-agent AI system** that classifies, routes, and resolves customer inquiries in real-time through specialized LLM-powered agents — with a stunning live dashboard to visualize every step of the workflow.

[🚀 Quick Start](#-getting-started) • [🏗️ Architecture](#️-system-architecture) • [📡 API Reference](#-api-reference) • [🔮 Roadmap](#-future-roadmap)

</div>

---

## ✨ What This Project Does

When a customer submits a query, the system:

1. **Classifies** the intent using a **Router Agent** (billing / technical / sales) with confidence scoring
2. **Routes** the request via a **LangGraph `StateGraph`** conditional edge to the correct specialist
3. **Resolves** the issue using a **domain-specific AI agent** with customer-tier-aware context
4. **Returns** a structured response with full trace logs visible on the live dashboard

All of this happens in a single synchronous request, with every state transition logged and streamed to the frontend in real-time.

---

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FastAPI HTTP Layer                           │
│              POST /api/chat  ←──  React Frontend                    │
└─────────────────────────┬───────────────────────────────────────────┘
                          │  SupportState initialized
                          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    LangGraph StateGraph                             │
│                                                                     │
│   ┌──────────────┐    routing_decision     ┌───────────────────┐   │
│   │ Router Node  │──────────────────────▶  │  Conditional Edge │   │
│   │  (temp=0.0)  │                         └─────┬──────┬──────┘   │
│   └──────────────┘                               │      │      │   │
│         ▲                                        ▼      ▼      ▼   │
│         │                                  ┌────────┐ ┌────┐ ┌────┐│
│   SupportState                             │Billing │ │Tech│ │Sale││
│   (shared memory)                          │Agent   │ │nical│ │s  ││
│                                            │(0.2t)  │ │(0.1)│ │(0.4)│
│                                            └───┬────┘ └──┬─┘ └──┬─┘│
│                                                │         │      │  │
│                                                └────┬────┘──────┘  │
│                                                     ▼              │
│                                                   [END]            │
└─────────────────────────────────────────────────────────────────────┘
```

### Graph Definition (LangGraph)

```python
workflow = StateGraph(SupportState)
workflow.add_node("router",    router_node)
workflow.add_node("billing",   billing_node)
workflow.add_node("technical", technical_node)
workflow.add_node("sales",     sales_node)

workflow.set_entry_point("router")
workflow.add_conditional_edges("router", route_specialist_edge, {
    "billing":   "billing",
    "technical": "technical",
    "sales":     "sales"
})
workflow.add_edge("billing",   END)
workflow.add_edge("technical", END)
workflow.add_edge("sales",     END)

app_graph = workflow.compile()
```

---

## 🤖 Agent Breakdown

### 1. 🔀 Router Agent
| Property | Detail |
|---|---|
| **File** | `backend/agents/router.py` |
| **Temperature** | `0.0` (fully deterministic classification) |
| **Output Schema** | `category`, `confidence (float)`, `reasoning` |
| **Routing** | Sets `routing_decision` in shared state → LangGraph conditional edge reads it |
| **Fallback** | On any LLM exception → defaults to `technical` with `confidence: 0.0` |

**Categories & Classification Rules:**
- `billing` → Refunds, invoices, payment failures, subscription cancellations
- `technical` → Server crashes, API errors, login failures, 500/403/504 codes, bugs
- `sales` → Plan upgrades, enterprise demos, pricing inquiries, seat add-ons
- **Mixed query rule:** Classified by the *primary blocker* (e.g., upgrade page crashing → `technical`)

---

### 2. 💳 Billing Specialist Agent
| Property | Detail |
|---|---|
| **File** | `backend/agents/billing.py` |
| **Temperature** | `0.2` (professional, slightly warm tone) |
| **Output Schema** | `reply`, `topic`, `requires_escalation (bool)` |
| **Sub-topics** | `refund`, `subscription`, `invoice`, `pricing`, `payment_failure`, `unrelated` |
| **Escalation** | Flags `requires_escalation=True` for enterprise/complex refund adjustments |

---

### 3. 🖥️ Technical Specialist Agent
| Property | Detail |
|---|---|
| **File** | `backend/agents/technical.py` |
| **Temperature** | `0.1` (high precision for diagnostic steps) |
| **Output Schema** | `reply`, `topic`, `requires_escalation (bool)` |
| **Sub-topics** | `login`, `password`, `bug`, `crash`, `api`, `server`, `deployment`, `performance` |
| **Escalation** | Pages senior ops engineer for system-wide outages or persistent crashes |

---

### 4. 📈 Sales Specialist Agent
| Property | Detail |
|---|---|
| **File** | `backend/agents/sales.py` |
| **Temperature** | `0.4` (persuasive, friendly, conversational) |
| **Output Schema** | `reply`, `topic`, `lead_score (float 0.0–1.0)` |
| **Sub-topics** | `pricing`, `enterprise`, `upgrade`, `purchase`, `discount`, `plans` |
| **Hot Lead** | `lead_score ≥ 0.8` → Frontend banner triggers & CRM ticket registered |

---

## 📊 Shared State Schema

All agents read and write to a single `SupportState` TypedDict — the single source of truth for the entire workflow.

```python
class SupportState(TypedDict):
    messages:           Annotated[List[BaseMessage], add_messages]  # LangGraph message reducer
    customer_info:      Optional[CustomerInfo]      # Name, email, tier (basic/premium/enterprise)
    routing_decision:   Optional[RouterDecision]    # recipient, confidence, reasoning
    specialist_context: Dict[str, Any]              # { "billing": {...}, "technical": {...}, "sales": {...} }
    is_resolved:        bool                        # Resolution flag
    resolution_summary: Optional[str]               # Optional summary
    workflow_logs:      Annotated[List[str], append_logs]  # Custom reducer — appends logs across nodes
```

> **`specialist_context` Registry Pattern:** Instead of bloating the root state with per-agent keys, all agent outputs are stored under a single registry dict keyed by agent name. This makes the schema highly extensible — adding a new agent never requires modifying the core state schema.

---

## 🖥️ Frontend Dashboard Features

The React 19 + Vite dashboard at `http://localhost:5173` provides:

| Feature | Description |
|---|---|
| **Live Chat Thread** | Full conversation history with user/agent message bubbles, timestamps, and agent category tags |
| **Node Orchestrator** | Visual 4-step flow diagram showing real-time status (idle → running → completed / error) |
| **State Transition Logs** | Console-style audit log extracted directly from `workflow_logs` in the graph state |
| **Quick Action Buttons** | Pre-filled example queries for Billing, Technical, and Sales routes |
| **Backend Status Indicator** | Live health check with LLM provider and model name displayed in header |
| **Dynamic Alert Banners** | Auto-triggers for engineering escalations, billing supervisor referrals, and hot-lead CRM notifications |

---

## 📡 API Reference

**Base URL:** `http://localhost:8000`

### `GET /health`
Health check endpoint. Returns backend status and active LLM configuration.

**Response:**
```json
{
  "status": "healthy",
  "provider": "groq",
  "model": "llama-3.3-70b-versatile"
}
```

---

### `POST /api/chat`
Submits a customer query and runs the full multi-agent workflow.

**Request Body:**
```json
{
  "message": "I need a refund for invoice #1042.",
  "session_id": "session_user_demo"
}
```

**Response:**
```json
{
  "response": "Hi John, I've reviewed your Premium account...",
  "category": "billing",
  "session_id": "session_user_demo",
  "workflow_logs": [
    "API: Request received. Initializing support workflow...",
    "Router: Classified as 'billing' (97.0% confidence). Reasoning: ...",
    "Billing Agent: Identified query topic as 'refund'. Escalation required: false.",
    "Billing Agent: Response generated and state finalized.",
    "API: LangGraph execution complete. Emitting HTTP response."
  ],
  "specialist_context": {
    "billing": {
      "topic": "refund",
      "requires_escalation": false,
      "resolved_by": "billing_agent"
    }
  }
}
```

**Interactive API Docs:** [`http://localhost:8000/docs`](http://localhost:8000/docs) (Swagger UI)

---

## 🛠️ Tech Stack

| Layer | Technology | Version |
|---|---|---|
| **Graph Orchestration** | LangGraph | ≥ 0.1.0 |
| **LLM Abstraction** | LangChain Core | ≥ 0.2.0 |
| **LLM Provider (default)** | Groq — `llama-3.3-70b-versatile` | ≥ 0.1.0 |
| **LLM Provider (alt)** | Google Gemini — `gemini-1.5-flash` | ≥ 1.0.0 |
| **API Server** | FastAPI + Uvicorn (ASGI) | ≥ 0.100.0 |
| **Data Validation** | Pydantic v2 + Pydantic Settings | ≥ 2.0 |
| **Frontend Framework** | React 19 (TypeScript) | 19.x |
| **Build Tool** | Vite | ≥ 8.0 |
| **Styling** | Tailwind CSS | v4 |
| **Icons** | Lucide React | ≥ 1.x |

---

## 📁 Project Structure

```
Customer support multi agent system/
│
├── backend/
│   ├── agents/
│   │   ├── __init__.py          # Exports all node functions
│   │   ├── router.py            # Router Agent — classifies & routes queries
│   │   ├── billing.py           # Billing Specialist — refunds, invoices, payments
│   │   ├── technical.py         # Technical Specialist — bugs, servers, APIs
│   │   └── sales.py             # Sales Specialist — upgrades, pricing, leads
│   │
│   ├── prompts/
│   │   ├── router.py            # Triage system prompt with conflict resolution rules
│   │   ├── billing.py           # Billing agent persona & instructions
│   │   ├── technical.py         # Technical agent diagnostic prompt
│   │   └── sales.py             # Sales agent persuasion prompt
│   │
│   ├── llm/
│   │   └── client.py            # Unified LLM factory (Groq / Gemini switcher)
│   │
│   ├── state.py                 # SupportState TypedDict — shared graph memory schema
│   ├── graph.py                 # StateGraph definition, nodes, edges, compilation
│   ├── app.py                   # FastAPI app, CORS, /health, /api/chat endpoints
│   ├── config.py                # Pydantic Settings — reads .env configuration
│   ├── .env.example             # Environment variable template
│   └── requirements.txt         # Python dependencies
│
└── frontend/
    ├── src/
    │   ├── App.tsx              # Dashboard — chat, workflow visualizer, log console
    │   ├── main.tsx             # Vite React entry point
    │   └── index.css            # Global styles
    └── package.json             # Node dependencies
```

---

## 🚀 Getting Started

### Prerequisites

- Python **3.10+**
- Node.js **18+**
- A **Groq API key** (free at [console.groq.com](https://console.groq.com)) or a **Gemini API key**

---

### Step 1 — Clone & Set Up Backend

```bash
# Clone the repository
git clone <your-repo-url>
cd "Customer support multi agent system"

# Create and activate virtual environment
python -m venv .venv

# Windows (PowerShell)
.venv\Scripts\Activate.ps1

# macOS / Linux
source .venv/bin/activate

# Install Python dependencies
pip install -r backend/requirements.txt
```

---

### Step 2 — Configure Environment Variables

```bash
# Copy the example env file
cp backend/.env.example backend/.env
```

Open `backend/.env` and add your credentials:

```ini
# ── LLM Provider ────────────────────────
LLM_PROVIDER=groq               # Options: "groq" | "gemini"

# ── Groq Configuration ──────────────────
GROQ_API_KEY=gsk_your_key_here
GROQ_MODEL=llama-3.3-70b-versatile

# ── Google Gemini (alternative) ─────────
# LLM_PROVIDER=gemini
# GEMINI_API_KEY=your_gemini_key_here
# GEMINI_MODEL=gemini-1.5-flash

# ── Server Configuration ────────────────
HOST=0.0.0.0
PORT=8000
```

---

### Step 3 — Start the Backend Server

```bash
# From the project root directory
cd backend
$env:PYTHONPATH=".."    # Windows PowerShell
# export PYTHONPATH=..  # macOS/Linux

python app.py
```

✅ Backend live at → **`http://localhost:8000`**
📖 Swagger docs at → **`http://localhost:8000/docs`**

---

### Step 4 — Start the Frontend

Open a **new terminal**:

```bash
cd frontend
npm install
npm run dev
```

✅ Frontend live at → **`http://localhost:5173`**

---

### Step 5 — Test It!

Try these example queries in the dashboard:

| Query | Expected Route |
|---|---|
| `"I need a refund for invoice #1042"` | 💳 Billing Agent |
| `"My API keeps returning 504 Gateway Timeout"` | 🖥️ Technical Agent |
| `"I want to upgrade my team to Enterprise"` | 📈 Sales Agent |
| `"My login page keeps crashing on signup"` | 🖥️ Technical Agent (primary blocker rule) |

---

## 🔮 Future Roadmap

| Feature | Description | Priority |
|---|---|---|
| **Persistent Sessions** | LangGraph `SqliteSaver` / PostgreSQL checkpointing for cross-session memory | 🔴 High |
| **RAG Knowledge Base** | ChromaDB / Pinecone vector search for product docs and billing policies | 🔴 High |
| **Human-in-the-Loop (HITL)** | `interrupt_before` pause for human approval on large refunds (>$100) | 🟡 Medium |
| **Streaming Responses** | SSE/WebSocket streaming of agent tokens as they generate | 🟡 Medium |
| **Omnichannel Support** | WhatsApp Business API, Slack, Discord webhook integrations | 🟡 Medium |
| **Admin Analytics Dashboard** | Query volume by category, token costs, trending issues | 🟢 Low |
| **Auth & Multi-Tenancy** | JWT-based session management with real CRM customer lookup | 🟢 Low |
| **Tool-Calling Agents** | Agents executing real actions: Stripe refunds, Jira tickets, HubSpot CRM updates | 🔴 High |

---

## 🧪 How Structured Output Works

Every agent uses LangChain's `.with_structured_output()` to enforce the LLM's response into a typed Pydantic schema. This uses the model's native **function-calling / tool-use** capability:

```python
class RouterOutputSchema(BaseModel):
    category:   Literal["billing", "technical", "sales"]
    confidence: float   # 0.0 – 1.0
    reasoning:  str     # One-sentence rationale

structured_llm = llm.with_structured_output(RouterOutputSchema)
result = (prompt | structured_llm).invoke({"query": user_query})
# result.category → "billing"  ← guaranteed typed, never raw string
```

This means **zero JSON parsing** — the agent always returns valid, type-safe Python objects.

---

## 📄 License

This project is licensed under the **MIT License**.

---

<div align="center">

Built with ❤️ using **LangGraph** · **FastAPI** · **React 19** · **Groq**

*Designed for learning production-grade Agentic AI workflows.*

</div>
