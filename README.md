# Blog Agent — Autonomous Blog Generator with Gemini API

An autonomous agent powered by Google's free Gemini 2.5 Flash API that generates complete, production-ready blog posts with hero images, metadata, and styling.

## Quick Start

### 1. Get Gemini API Key
Visit [ai.google.dev](https://ai.google.dev/) and create a free API key.

### 2. Setup Environment
```bash
cp .env.example .env.local
# Edit .env.local and set GOOGLE_API_KEY (server-side only — never NEXT_PUBLIC_*)
```

### 3. Install & Run
```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Architecture

### Component Layer (`app/components/`)
- **BlogAgent.jsx** — Main orchestrator component managing state and UI flow
- **Pipeline.jsx** — Real-time pipeline visualization showing node execution status
- **PostView.jsx** — Display post with hero SVG, metadata, and export options

### Agent Layer (`app/lib/agent/`)
- **orchestrator.js** — A real LangGraph `StateGraph`: declares the shared state schema, every node, and the edges between them (including a conditional edge and a fan-out branch — see below). Runs server-side only.
- **state.js** — React-side reducers for UI state (`agentReducer`, `pipelineReducer`) — separate from the LangGraph state inside orchestrator.js.
- **useAgent.js** — React hook that calls the per-node API routes and drives the Pipeline UI.

### Backend (`app/api/agent/`)
- **nodes/[node]/route.js** — the only API route the frontend calls. Receives `POST /api/agent/nodes/{plan|write|illustrate|compose}` and calls the matching node function exported from orchestrator.js.

### Utilities (`app/lib/utils/`)
- **hero.js** — Hand-written markdown→HTML renderer and a deterministic, seeded SVG hero-image generator. No model calls — pure JS.
- **markdown.js** — Thin re-export of `hero.js`'s `mdToHtml`/`escapeHtml`.

## Pipeline Nodes

1. **Plan** — Analyzes title; generates outline, tone, tags, section headings (structured JSON output)
2. **Write** — Drafts ~600 word blog post in conversational markdown (plain text output)
3. **Illustrate** — Creates harmonious color palette and eyebrow label (structured JSON output)
4. **Compose** — Assembles final post; no model call

Every node is a function `(state) => partialUpdate`: it reads only the state fields it needs and returns only the fields it changed. The graph — not any node — owns the order, so any node can be swapped (e.g. point Illustrate at a real image model) without touching the others.

### Conditional edge and fan-out

Two extension points beyond the core four nodes are implemented directly in the graph:

- **Rewrite branch** — after Write, if the draft is under 500 words, a conditional edge routes to a `rewrite` node that expands the draft before continuing to Illustrate. A `rewritten` state flag guards against looping more than once.
- **Per-section fan-out** — passing `mode: "fanout"` into the graph dispatches one parallel Gemini call per section heading (`writeSection`) instead of one call for the whole post, then a `mergeSections` node reassembles them in order. Both paths converge on the same `markdown`/`wordCount` shape before the conditional edge runs, so downstream nodes don't need to know which path produced the draft.

## Build & Deploy

```bash
npm run build
npm start
```

For production deployment:
- Set `GOOGLE_API_KEY` (server-side env var, never `NEXT_PUBLIC_*`) in your hosting environment
- Consider rate limiting or caching responses for high traffic
- Monitor Gemini API usage and costs

## Development

Lint code:
```bash
npm run lint
```

The app uses:
- **Next.js 16** with React 19
- **Tailwind CSS 4** for styling
- **React Compiler** for optimized rendering
- **ESLint 9** for code quality
- **LangChain + LangGraph** for the Gemini-backed agent pipeline (see `app/lib/agent/orchestrator.js`)
