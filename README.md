<div align="center">

<img src="./docs/assets/logo.png" alt="Stupid Code logo: a scalpel crossing a three-node call graph, one node marked crimson" width="96" />

# STUPID CODE — CODE AUTOPSY

*Forensic codebase dissection & Socratic code-ownership engine for AI-generated repositories.*

[![Live Portal](https://img.shields.io/badge/Live_Portal-Vercel-09090B?style=flat-square&logo=vercel&logoColor=F4F4F5)](https://stupid-code.vercel.app)
[![Open VSX](https://img.shields.io/badge/Open_VSX-biley7.stupid--code--kiro-DC2626?style=flat-square&logo=eclipseide&logoColor=F4F4F5)](https://open-vsx.org/extension/biley7/stupid-code-kiro)
[![Live API](https://img.shields.io/badge/Live_API-Render-111113?style=flat-square&logo=render&logoColor=F4F4F5)](https://stupid-code-api.onrender.com/health)
[![Backend Tests](https://img.shields.io/badge/backend_tests-798_passed-10B981?style=flat-square&logo=pytest&logoColor=F4F4F5)](#verification--testing)
[![Frontend Tests](https://img.shields.io/badge/frontend_tests-18_suites-10B981?style=flat-square&logo=vitest&logoColor=F4F4F5)](#verification--testing)
[![License: MIT](https://img.shields.io/badge/license-MIT-A1A1AA?style=flat-square)](./LICENSE)
[![Built with Kiro](https://img.shields.io/badge/built_with-Kiro-DC2626?style=flat-square)](#how-kiro-was-used)

[**Live Demo**](https://stupid-code.vercel.app) · [**Install in Kiro**](#option-b--1-click-install-inside-kiro-ide) · [**Watch Video**](https://youtu.be/sWDgr1pej0Q?si=TER07Bg5MDxUX0bZ) · [**Architecture**](#system-architecture) · [**Local Setup**](#option-c--run-locally-cloud-gemini-or-air-gapped-ollama) · [**Kiro Integration**](#how-kiro-was-used)

</div>

| | |
|---|---|
| **Live Web Portal** | https://stupid-code.vercel.app |
| **Kiro IDE Extension** | https://open-vsx.org/extension/biley7/stupid-code-kiro (`biley7.stupid-code-kiro`) |
| **Live API Health** | https://stupid-code-api.onrender.com/health |
| **Demo Video** | https://youtu.be/sWDgr1pej0Q?si=TER07Bg5MDxUX0bZ|
| **Repository** | https://github.com/Biley7/stupid-code |
| **License** | MIT ([`LICENSE`](./LICENSE)) |
| **Author** | Binayak Roy ([@Biley7](https://github.com/Biley7)) |
| **Event** | Kiroween 2026 submission |

---

## The Problem

AI coding agents make shipping thousands of lines effortless and understanding them optional. The repository grows faster than anyone's mental model of it, and the usual remedy is another chat box that summarizes code it never parsed.

Stupid Code puts the repository on a forensic operating table instead. It parses every supported file with Tree-sitter, builds a real call and import graph, ranks the structurally critical symbols, and computes blast radius before any language model is involved. The LLM is only allowed to explain what the deterministic core has already found, through Pydantic-validated schemas whose claims are checked against the exact source lines. In Study Mode, you then have to prove you understand a module before it turns emerald.

---

## Visual Showcase

Every surface below is live at [stupid-code.vercel.app](https://stupid-code.vercel.app) and inside Kiro through the extension.

| Surface | What it shows | Where it lives |
|---|---|---|
| **AST Autopsy & Arterial Blast Radius** | React Flow canvas of files or symbols; selecting a node lights its upstream callers and downstream callees in crimson | `ui/src/components/canvas/` |
| **3-Lens Dissection & Symbol Filter** | Autopsy Slab with `L1 Syntax`, `L2 Flow + DSA`, `L3 Architecture` tabs, `ast_hash` metadata, and a filterable symbol list | `ui/src/components/slab/` |
| **Study Mode & Exorcism Check** | 60-second Socratic check modal, mastery dots, vitals meter with ECG trace | `ui/src/components/exorcism/`, `ui/src/components/shell/VitalsMeter.tsx` |
| **Cloud Gemini / Local Ollama Engine Switcher** | Engine pill and modal that repoint the portal at the Cloud API or a local backend | `ui/src/components/shell/EngineModal.tsx`, `EnginePill.tsx` |
| **Native Kiro IDE Extension** | Activity Bar panel, editor-tab webview, status-bar mastery telemetry, `Stupid Code: Autopsy This File` context menu | `extension/` |

---

## Core Capabilities

### 0-Token Deterministic Core

Everything that can be derived from source is computed without an LLM call.

- **Parsing.** `tree-sitter` + `tree-sitter-language-pack` parse Python, TypeScript, TSX, JavaScript, and Java (`backend/engines/ast_parser.py`, `Language` enum in `backend/domain/models.py`). Symbols are extracted as `function`, `method`, `class`, `interface`, and `component`.
- **Normalized AST hashing.** `compute_normalized_ast_hash` walks the syntax tree and emits a SHA-256 digest, so formatting-only edits do not change a symbol's identity.
- **Dependency graph.** `backend/engines/graph_engine.py` builds a NetworkX `DiGraph` with `imports` and `calls` edges, detects cycles, and resolves imports across modules.
- **Vital Organs.** PageRank (`alpha=0.85`, tolerance `1e-10`, max 500 iterations) ranks the symbols the rest of the system leans on hardest. `compute_vital_organs` returns the top 10.
- **DSA-in-the-Wild.** `backend/engines/dsa_scanner.py` emits `DSASignal` records only when structural evidence exists. Code with no meaningful pattern gets no DSA card.
- **Topology.** `backend/engines/topology.py` profiles folder layout and layering into a `TopologyProfile`.
- **Spec drift.** `backend/engines/spec_grounder.py` compares `.kiro/specs` documents against the parsed code and reports `SpecDriftItem`s.

### Arterial Blast Radius & Multi-View Graph

`trace_blast_radius(graph, target_id, max_depth=3)` isolates upstream callers and downstream callees for any symbol (depth `0`–`20` via MCP). The canvas renders the same snapshot in three views:

- **Files**: module-level import structure.
- **Symbols**: function, method, and class call structure.
- **Topology**: architectural layers and folder roles.

### 3 Forensic Dissection Lenses

Each lens has its own Pydantic contract (`L1SyntaxExplanation`, `L2FlowExplanation`, `L3ArchitectureExplanation`) wrapped in an `ExplanationEnvelope` that carries the target's `ast_hash`.

| Lens | Enum | Output | Grounding rule |
|---|---|---|---|
| **L1 Syntax** | `L1_SYNTAX` | Line-anchored construct annotations | Every `construct` must occur by exact substring match in the cited source lines, or the reply is rejected (`backend/engines/pedagogy.py`) |
| **L2 Execution Flow + DSA** | `L2_FLOW` | Ordered `FlowStep`s, side effects, `DSACard`s | Flow is seeded from graph callees; DSA cards must quote evidence from a real `DSASignal` |
| **L3 Architecture** | `L3_ARCHITECTURE` | System role, coupling, `AlternativeArchitecture` counterfactuals | Structural evidence must come from the `TopologyProfile` |

**AST-hash cache.** Explanations are stored in SQLite (WAL mode) under a unique key of `(repo_id, ast_hash, target_id, lens)` in `backend/engines/cache_store.py`. Unchanged code is never re-explained, so it never burns duplicate tokens.

### Study Mode & 60-Second Socratic Exorcism Checks

Study Mode is a per-repository toggle (`POST /api/repos/{repo_id}/study-mode`), surfaced in the UI as **Autopsy** (off) and **Lab** (on).

- With Study Mode on, opening an explanation moves a module from `UNAUDITED` to `DISSECTED`.
- An **Exorcism Check** (`EXORCISM_SECONDS = 60` in `ui/src/core/exorcism.ts`) asks code-grounded questions. The LLM returns a structured `SocraticGrade`; `backend/engines/mastery.py` alone decides the state. A pass moves the module to `MASTERED` (emerald).
- Allowed transitions are enforced: `None → UNAUDITED`, `UNAUDITED → DISSECTED`, `X → MASTERED`, `MASTERED → STALE` (when the `ast_hash` changes), and `DISSECTED → UNAUDITED`.
- `ComprehensionVitals` aggregate repo-wide mastery for the vitals meter and its animated ECG trace.
- Study Mode off never blocks: no mandatory quizzes, no interruptions.

### Forensic-Spooky Costume UX

Every visual effect maps to a real engineering state.

- **Palette.** Obsidian `#09090B`, bone `#F4F4F5`, hairline `#27272A`, diagnostic crimson `#DC2626` for unaudited and at-risk code, emerald `#10B981` for verified and mastered code.
- **Spotlight walkthrough.** `FirstTimeTour.tsx` is a skippable 6-step tour, with each card arrow-anchored to the real control it describes: Ingest, Specimen Rail & Vital Organs, AST Graph & Blast Radius, L1/L2/L3 Lenses, Study Mode & Exorcism Check, Engine switcher. Replay it from the `?` button.
- **Atmosphere.** `ForensicAtmosphere.tsx` adds a slow crimson scanline over the canvas and a Study Mode vignette. It is disabled inside the Kiro webview and under `prefers-reduced-motion`.
- **Adaptive haunted soundtrack.** `ui/src/core/spookyAudio.ts` synthesizes everything with the Web Audio API, with no audio files. Autopsy Mode plays a detuned D-minor pad and a music-box arpeggio. Exorcism Mode plays a diminished tritone drone, a ~52 BPM heartbeat, and low bells. Toggling Study Mode crossfades between them. Audio starts muted and only starts after a user gesture.

### Hybrid Cloud + Air-Gapped Local Engine

`backend/engines/llm_router.py` routes every structured call to one provider, selected by `LLM_PROVIDER`:

| Provider | Client | Model | Reliability |
|---|---|---|---|
| `gemini` | `google-genai` | Set by `GEMINI_MODEL`. The hosted deployment runs `gemini-3.5-flash-lite` | 60 s timeout; HTTP 429/500/503 retried with bounded backoff (3 attempts, 1 s then 2 s); JSON schema sanitized to Gemini's supported keyword set before sending, reply still validated against the full Pydantic model |
| `ollama` | OpenAI-compatible (`openai`) at `OLLAMA_BASE_URL` | `gemma4:e4b` (Engine Modal launch command) or `qwen3.5` (code default) | One retry on parse or validation failure |
| `mock` | Deterministic | n/a | Default; used by the entire test suite |

The **Engine Modal** in the web portal switches between the Cloud API and a local backend (`http://127.0.0.1:8000`, stored in `localStorage`) and copies the exact Ollama launch command to the clipboard.

---

## System Architecture

Strict hexagonal layering: delivery layers (`api`, `mcp_server`) call `engines`, which use `domain`. `domain` imports nothing from the project. The web portal, the Kiro extension, the Kiro Power, and the Crew app all share one backend. No surface carries its own copy of the analysis logic.

```mermaid
flowchart LR
  subgraph Clients
    WEB["Web Portal<br/>React + Vite on Vercel"]
    EXT["Kiro IDE Extension<br/>Open VSX: biley7.stupid-code-kiro"]
    PWR["Kiro Power / Kiro agent<br/>power/mcp.json"]
    CREW["Kiro Crew App<br/>crew/app.json"]
  end

  WEB -- "same-origin /api and /health<br/>rewrites in ui/vercel.json" --> API
  EXT -- "stupidCode.backendUrl<br/>Render default or localhost" --> API
  CREW -- "HMAC X-Kiro-Signature" --> API
  PWR -- "stdio" --> MCP

  subgraph Backend["FastAPI backend (Render or localhost)"]
    API["backend/api<br/>routes, error envelope, rate limit"]
    MCP["backend/mcp_server<br/>5 MCP tools"]
    PIPE["analysis_pipeline + ingestion<br/>shallow clone, size limits"]
    AST["ast_parser<br/>Tree-sitter + normalized AST hash"]
    GRAPH["graph_engine<br/>NetworkX DiGraph + PageRank"]
    SCAN["dsa_scanner, topology, spec_grounder"]
    PED["pedagogy + dissection<br/>L1 / L2 / L3 lenses"]
    MAS["mastery<br/>state machine + vitals"]
    CACHE[("SQLite cache<br/>repo_id, ast_hash, target_id, lens")]
    LLM["llm_router<br/>schema-validated output"]
  end

  API --> PIPE
  MCP --> PIPE
  PIPE --> AST --> GRAPH --> SCAN
  API --> PED
  MCP --> PED
  API --> MAS
  MCP --> MAS
  PED --> CACHE
  MAS --> CACHE
  PED --> LLM
  MAS --> LLM
  LLM --> GEM["Gemini API"]
  LLM --> OLL["Local Ollama"]
```

### Repository Map

```text
stupid-code/
├── backend/
│   ├── pyproject.toml             # hatchling package; Python >= 3.12
│   ├── domain/models.py           # Pydantic contracts: snapshot, lenses, mastery, SocraticGrade
│   ├── engines/
│   │   ├── ingestion.py           # GitHub shallow clone / local discovery, size and count limits
│   │   ├── analysis_pipeline.py   # ingest → parse → graph → scan → persist
│   │   ├── ast_parser.py          # Tree-sitter parsing, normalized AST hash
│   │   ├── graph_engine.py        # NetworkX graph, PageRank Vital Organs, blast radius, cycles
│   │   ├── dsa_scanner.py         # evidence-backed DSA signals
│   │   ├── topology.py            # folder architecture profile
│   │   ├── spec_grounder.py       # .kiro/specs drift detection
│   │   ├── pedagogy.py            # L1/L2/L3 prompts and grounding validation
│   │   ├── dissection.py          # lens orchestration + blast radius
│   │   ├── mastery.py             # UNAUDITED / DISSECTED / MASTERED / STALE state machine
│   │   ├── cache_store.py         # SQLite (WAL) persistence keyed by ast_hash
│   │   └── llm_router.py          # gemini | ollama | mock structured-output router
│   ├── api/
│   │   ├── main.py                # create_app factory, CORS, /health
│   │   ├── routes/                # repos.py, autopsy.py, mastery.py, crew.py
│   │   ├── errors.py              # stable error envelope, no internal detail leaks
│   │   ├── crew_signature.py      # HMAC-SHA256 verification for Kiro Crew
│   │   ├── rate_limit.py          # per-IP GitHub ingest limiter
│   │   └── settings.py            # env-validated API settings
│   ├── mcp_server/server.py       # stdio MCP server over the same engines
│   └── tests/                     # unit/ + properties/ (Hypothesis)
├── ui/                            # React 18 + TypeScript + Tailwind + React Flow (@xyflow/react) + dagre
│   ├── src/{api,components,core,data,state,styles}/
│   ├── tests/{ui,unit}/           # Vitest + Testing Library + fast-check
│   └── vercel.json                # /api and /health rewrites to Render
├── extension/                     # Kiro / VS Code extension (biley7.stupid-code-kiro)
│   ├── extension.js               # webview panel, sidebar, status bar, commands
│   ├── package.json               # contributes stupidCode.backendUrl, commands, menus
│   └── media/                     # bundled build of ui/
├── power/                         # Kiro Power: plugin.json, mcp.json, skills/code-autopsy/SKILL.md
├── crew/                          # Kiro Crew App: app.json, agents/, skills/, ui/
├── .kiro/
│   ├── steering/                  # architecture, product, design-system, testing-rules
│   ├── specs/                     # 01-ast-graph-engine … 04-autopsy-ui
│   ├── hooks/                     # anti-vibe-coding.json, verify-engines.json
│   └── settings/mcp.json          # workspace MCP registration
├── scripts/check_study_mode_parity.py
├── docs/assets/logo.png
├── .env.example
└── pytest.ini
```

### Static-Analysis Safety

Analyzed repositories are treated as untrusted input.

- Repository code is never imported, executed, or installed. Analysis is static parsing only.
- Remote ingest runs `git clone --depth 30 --single-branch --no-recurse-submodules` with git hooks disabled (`core.hooksPath=/dev/null`) and a 60 s timeout.
- Default limits: 500 files, 20 MiB total, 512 KiB per file. Binary files are detected with a NUL-byte probe.
- GitHub ingests are rate-limited per client IP (`STUPID_CODE_GITHUB_RATE_LIMIT` per `STUPID_CODE_GITHUB_RATE_WINDOW_SECONDS`). Local-path ingest can be disabled with `ALLOW_LOCAL_INGEST=false`.
- Every non-2xx response is `{"error": {"code", "message"}}` with fixed messages. Paths, SQL, provider text, and credentials never leak.

---

## How Kiro Was Used

### Spec-driven development (`.kiro/specs/`)

The backend and UI were built through four Kiro specs, each with `requirements.md`, `design.md`, and `tasks.md`:

| Spec | Scope |
|---|---|
| `01-ast-graph-engine` | Tree-sitter parsing, normalized AST hashing, NetworkX graph, PageRank, blast radius |
| `02-spec-topology-pedagogy` | Spec drift, topology profiling, DSA scanning, L1/L2/L3 lens contracts and grounding |
| `03-mastery-and-kiro-native` | Mastery state machine, Socratic checks, FastAPI surface, MCP server, Power, Crew (with `baseline.md`, `verification.md`, `implementation-report.md`) |
| `04-autopsy-ui` | The forensic React UI, its reducers, and the property-tested core |

Code docstrings cite requirement numbers from these specs (for example `settings.py` cites Requirements 9.4–9.7). `spec_grounder.py` turns the same specs into a runtime feature: Stupid Code reports drift between any repository's `.kiro/specs` and its code, including its own.

### Steering (`.kiro/steering/`)

- `architecture.md`: hexagonal layering, static-analysis safety, structured LLM outputs.
- `product.md`: mission, the L1/L2/L3 definitions, Study Mode behavior.
- `design-system.md`: the Clinical X-Ray palette and the rule that every spooky visual must map to a real state.
- `testing-rules.md`: pytest + Hypothesis layout and the offline rule (no live LLM calls in tests, `LLM_PROVIDER=mock`).

### Hooks (`.kiro/hooks/`)

- **`anti-vibe-coding.json`** (`PostToolUse` on file writes). When Study Mode is on, the hook makes the Kiro agent call `get_comprehension_vitals`, flag any file it wrote that is longer than 25 lines, and run `dissect_symbol` on one of that file's symbols before accepting it. With Study Mode off, it takes no action.
- **`verify-engines.json`** (`PostFileSave` on `backend/engines/*.py`). Runs `.venv/bin/python -m pytest -q` on every engine save.

### Native Kiro IDE extension (`extension/`)

Published on Open VSX as [`biley7.stupid-code-kiro`](https://open-vsx.org/extension/biley7/stupid-code-kiro).

- **Activity Bar panel.** A `Stupid Code` view container with a `Code Autopsy` view.
- **Editor-tab webview.** The full autopsy UI, opened with `Stupid Code: Open Code Autopsy`.
- **Context menu.** `Stupid Code: Autopsy This File` in the Explorer and editor context menus.
- **Status-bar telemetry.** Shows `Autopsy: <pct>% (<mastered>/<total>)`, updated live from the webview's vitals.
- **Live theme sync.** The UI reads Kiro's `vscode-dark`, `vscode-light`, and `vscode-high-contrast` body classes and follows the active editor theme. The standalone obsidian styling applies only outside Kiro.
- **Backend selection.** `stupidCode.backendUrl` defaults to `https://stupid-code-api.onrender.com` and sends a background `/health` warm-up. When it is set to `localhost` or `127.0.0.1`, the extension starts the workspace's `.venv/bin/uvicorn` on port 8000 if it is not already running.

### Kiro Power + MCP server

`power/plugin.json` and `power/mcp.json` package a stdio MCP server (`backend/mcp_server/server.py`, built on the official `mcp` Python SDK). The same server is registered for this workspace in `.kiro/settings/mcp.json`. `power/skills/code-autopsy/SKILL.md` tells the agent to report only what the tools return.

| MCP tool | Arguments | Returns |
|---|---|---|
| `dissect_symbol` | `repo_path`, `target_id`, `lens` (default `L2_FLOW`) | `envelope`, `blast_radius` |
| `trace_blast_radius` | `repo_path`, `target_id`, `max_depth` (0–20, default 3) | `blast_radius` |
| `analyze_folder_architecture` | `repo_path` | `topology` |
| `check_spec_drift` | `repo_path` | `has_kiro_specs`, `drift_items` |
| `get_comprehension_vitals` | `repo_path` | `vitals` |

Target ids use the form `<relative/path.py>::<qualname>`, for example `backend/engines/graph_engine.py::build_graph`.

### Kiro Crew App (`crew/`)

`crew/app.json` declares two agents (`autopsy-surgeon`, `socratic-examiner`), the `code-autopsy` skill, an **Autopsy File** action for `py`/`ts`/`tsx`/`js`/`java` files, an **Explain Folder Architecture** folder action, and a **Study Mode** session control. All of them call `POST /api/apps/stupid-code/crew`, which verifies `X-Kiro-Signature` (HMAC-SHA256 over timestamp, method, path, and body hash) whenever `KIRO_CREW_SECRET` is set.

---

## Quick Start

### Option A — Zero-Setup Web Portal

1. Open **https://stupid-code.vercel.app**.
2. Click **Ingest** and paste any public GitHub URL, for example `https://github.com/Biley7/stupid-code`.
3. Select a Vital Organ or a graph node, then read it under L1, L2, or L3. Turn on Study Mode to start an Exorcism Check.

The Render free tier can cold-start. If the first request is slow, open https://stupid-code-api.onrender.com/health once and retry.

### Option B — 1-Click Install Inside Kiro IDE

1. Open Extensions (`Cmd+Shift+X`).
2. Search **Stupid Code** (`biley7.stupid-code-kiro`) and click **Install**.
3. Click the Stupid Code icon in the Activity Bar, or right-click any file and choose **Stupid Code: Autopsy This File**.

The extension uses the live Render API by default. To run against a local backend (for example with Ollama), set **Settings → Stupid Code → Backend Url** (`stupidCode.backendUrl`) to `http://127.0.0.1:8000`.

### Option C — Run Locally (Cloud Gemini or Air-Gapped Ollama)

Requires Python ≥ 3.12, Node.js with npm, and git.

```bash
git clone https://github.com/Biley7/stupid-code.git
cd stupid-code

# Backend. Keep .venv at the repo root: the MCP config and the extension expect .venv/bin/.
python3 -m venv .venv
source .venv/bin/activate
pip install -e "./backend[dev]"      # use plain ./backend if you don't need the test tools

# Configuration. Set LLM_PROVIDER=gemini and GEMINI_API_KEY=... in .env
cp .env.example .env
uvicorn backend.api.main:create_app --factory --port 8000 --env-file .env
```

The backend does not read `.env` by itself (`LLMSettings` uses `env_file=None`). Pass `--env-file .env` to uvicorn as shown, or export the variables in your shell.

In a second terminal, start the frontend. The Vite dev server proxies `/api` and `/health` to `127.0.0.1:8000`.

```bash
npm --prefix ui install && npm --prefix ui run dev
```

**Air-gapped Ollama.** With Ollama running and the model pulled (`ollama pull gemma4:e4b`), start the backend from the repo root with:

```bash
LLM_PROVIDER=ollama OLLAMA_MODEL=gemma4:e4b uvicorn backend.api.main:create_app --factory --port 8000
```

No API key is needed. Source code and prompts never leave the machine.

**MCP in Kiro.** With `.venv` installed at the repo root, Kiro picks up `.kiro/settings/mcp.json` and connects the `stupid-code` server with its five tools.

---

## API Surface

Routes are defined in `backend/api/main.py` and `backend/api/routes/`.

| Method | Path | Body | Purpose |
|---|---|---|---|
| `GET` | `/health` | | `{"status": "ok", "service": "stupid-code"}` |
| `POST` | `/api/repos/ingest` | `{"url"}` or `{"path"}`, optional `max_files`, `max_total_bytes` | Clone or read, parse, graph, and persist. Returns summary, provenance, topology, and warnings |
| `GET` | `/api/repos` | | Stored repositories with file and symbol counts and Study Mode state |
| `GET` | `/api/repos/{repo_id}/snapshot` | | Full graph snapshot (symbols, edges, Vital Organs, DSA signals) + provenance + topology |
| `POST` | `/api/repos/{repo_id}/explain` | `{"target_id", "lens"}` | One `ExplanationEnvelope` for `L1_SYNTAX`, `L2_FLOW`, or `L3_ARCHITECTURE`, plus blast radius |
| `GET` | `/api/repos/{repo_id}/vitals` | | `ComprehensionVitals` |
| `POST` | `/api/repos/{repo_id}/study-mode` | `{"enabled": bool}` | Toggle Study Mode |
| `POST` | `/api/repos/{repo_id}/socratic/start` | `{"target_id"}` | Issue an Exorcism Check (`SocraticCheck`) |
| `POST` | `/api/repos/{repo_id}/socratic/submit` | `{"target_id", "answers": [{"question_id", "answer"}]}` | Grade answers and return a `SocraticVerdict` with the resulting mastery state |
| `POST` | `/api/apps/stupid-code/crew` | `autopsy_file` / `explain_folder_architecture` action | Kiro Crew proxy endpoint (HMAC-verified when configured) |

The graph and topology come back in the `snapshot` and `ingest` responses. There is no separate graph endpoint.

```bash
curl -s https://stupid-code-api.onrender.com/health
curl -s -X POST http://127.0.0.1:8000/api/repos/ingest \
  -H 'Content-Type: application/json' \
  -d '{"url": "https://github.com/Biley7/stupid-code"}'
```

## Verification & Testing

The whole suite runs offline. Tests use the deterministic `mock` provider and never call Gemini or Ollama.

```bash
# Backend: 798 tests, including Hypothesis property-based tests in backend/tests/properties/
pytest backend/tests

# Frontend: 18 Vitest suites (7 UI integration in ui/tests/ui, 11 fast-check property suites in ui/tests/unit)
npm --prefix ui test -- --run
```

Property tests cover invariants rather than repeated examples: AST hash stability and idempotency, graph integrity, blast-radius consistency, valid mastery transitions, deterministic output for equivalent inputs, and on the UI side, reducer, layout, deep-link, and API-error invariants.

---

## Environment Variables

All settings come from the environment. Values are validated at startup, and an invalid value stops `create_app` with an error that names the variable but never prints its value.

| Variable | `.env.example` | Default when unset | Purpose |
|---|---|---|---|
| `LLM_PROVIDER` | `mock` | `mock` | `gemini`, `ollama`, or `mock` |
| `GEMINI_API_KEY` | *(empty)* | *(empty)* | Required when `LLM_PROVIDER=gemini` |
| `GEMINI_MODEL` | `gemini-3.8-flash` | `gemini-2.5-flash` | Gemini model id (the hosted deployment uses `gemini-3.5-flash-lite`) |
| `OLLAMA_BASE_URL` | `http://localhost:11434/v1` | `http://localhost:11434/v1` | Ollama OpenAI-compatible endpoint |
| `OLLAMA_MODEL` | `qwen3.5` | `qwen3.5` | Local model, for example `gemma4:e4b` |
| `STUPID_CODE_DB_PATH` | `./data/stupid_code.db` | `./data/stupid_code.db` | SQLite cache and mastery store |
| `KIRO_CREW_SECRET` | *(empty)* | unset | HMAC secret for the Crew endpoint. Signature checks run only when it is set |
| `STUPID_CODE_CORS_ORIGINS` | *(empty)* | `localhost` / `127.0.0.1` on ports `5173` and `3000` | Comma-separated allowed origins. `*` is rejected |
| `STUPID_CODE_GITHUB_RATE_LIMIT` | `5` | `5` | GitHub ingests per window per client IP (1–1000) |
| `STUPID_CODE_GITHUB_RATE_WINDOW_SECONDS` | `60` | `60` | Rate-limit window in seconds (1–3600) |
| `ALLOW_LOCAL_INGEST` | `true` | `true` | Allows `{"path": ...}` ingest. Set `false` on public deployments |

Frontend build-time: `VITE_API_BASE_URL` sets the default backend base URL. When it is unset the UI uses relative URLs, which go through the Vite proxy locally and the `ui/vercel.json` rewrites in production.

---

<div align="center">

**MIT License** © 2026 Binayak Roy · see [`LICENSE`](./LICENSE)

Built by [Binayak Roy (@Biley7)](https://github.com/Biley7) with [Kiro](https://kiro.dev) for Kiroween 2026.

</div>
