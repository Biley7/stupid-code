# Stupid Code — Code Autopsy for Kiro

Stupid Code is a deterministic codebase comprehension engine that runs inside Kiro. Instead of generic chatbot summaries, it dissects your repository with static analysis: it parses the source into an AST graph, shows which modules are load-bearing, explains each symbol through grounded L1/L2/L3 lenses, and lets you prove your understanding with a timed Exorcism Check. It works out of the box against the hosted Cloud API, with no cloning or local setup required.

## Features

- **Tree-sitter AST graph**: an interactive call and dependency graph built from static parsing of Python, TypeScript, JavaScript, and Java. Analyzed code is never executed.
- **Vital Organs**: ranks the most structurally critical symbols and shows their blast radius, so you know what breaks if they change.
- **L1/L2/L3 lenses**: L1 covers syntax and primitives, L2 covers execution and data flow (including real data-structure and algorithm patterns), and L3 covers folder architecture and counterfactual trade-offs.
- **Exorcism Check**: in Lab Mode (Study Mode on), answer code-grounded Socratic questions to clear the shroud from a module and mark it mastered.
- **Cloud API or Local Ollama**: uses the hosted Cloud API by default. Set `stupidCode.backendUrl` to `http://127.0.0.1:8000` to run against a local backend with Ollama; the extension starts the workspace's `.venv` uvicorn for you.

## Usage

- Click the **Stupid Code** icon in the Activity Bar and choose **Open Code Autopsy Canvas**.
- Right-click a source file in the Explorer or editor and choose **Stupid Code: Autopsy This File**.
- The status bar shows your mastery progress for the current repository.

## Settings

| Setting | Default | Description |
|---|---|---|
| `stupidCode.backendUrl` | `https://stupid-code-api.onrender.com` | Backend base URL. Use `http://127.0.0.1:8000` for a local Ollama backend. |

## Links

- Web portal: [https://stupid-code.vercel.app](https://stupid-code.vercel.app)
- Source: [https://github.com/Biley7/stupid-code](https://github.com/Biley7/stupid-code)
