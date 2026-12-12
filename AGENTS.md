# EchoLearning — Agent Instructions

Inherit [../AGENTS.md](../AGENTS.md). Open `ADKApplications/` as workspace root for shared skills and MCP discovery; this adapter preserves core guardrails when `EchoLearning/` is opened standalone.

## Developer-Docs Wiki & Tooling

- **Registered `wiki_id`:** `echolearning_adk` (`../ADKWiki_Librarian/wikis/EchoLearning_wiki/`)
- **Query CLI fallback:** `python3 -B ../ADKWiki_Librarian/manager.py {list,status,query,read} echolearning_adk ...` (prefer `wiki_*` MCP tools when connected).
- **Code navigation:** `.serena/` index is present; prefer Serena symbol tools over whole-file reads.

## Verified Stack & ADK Profile

- **Backend:** `google-adk 2.14.1` installed (`adk_backend/requirements.txt` uses unpinned ranges `google-adk>=2.0.0`, no Python lockfile). Uses `LlmAgent`, `Runner`, `InMemorySessionService`, `LiteLlm`, `ToolContext`, FastAPI, and MCP (`adk_backend/mcp_server.py`).
- **Frontend:** React 19, Vite 8, Tailwind CSS 4, TypeScript 7 (`package.json`). Follow `modern-web-guidance` (or local `../.agents/skills/modern-web-guidance/guides/` offline) for frontend UI tasks. Both `bun.lock` and `package-lock.json` exist; do not modify dependencies or lockfiles without explicit approval.

## Offline Verification Commands

Run from `EchoLearning/` (no model servers or installs required):
- **Frontend typecheck / build:** `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`)
- **Backend tests:** `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=. ./adk_backend/.venv/bin/pytest -q adk_backend/tests tests`
- **Backend lint:** `./adk_backend/.venv/bin/ruff check --config adk_backend/pyproject.toml adk_backend tests`

## Product Variant Boundary

`EchoLearning/` (this root) is the **EchoLearning Local Application** (FastAPI/ADK backend + Express/Vite web app + SQLite), bound strictly to wiki `echolearning_adk`.

- **`EchoLearning/ChromeExtension/` is an independent product variant:** It is a self-contained, zero-backend Manifest V3 Chrome Extension with its own [ChromeExtension/AGENTS.md](ChromeExtension/AGENTS.md), `ChromeExtension/package.json`, `ChromeExtension/tsconfig.json`, test suite, and dedicated wiki (`echolearning_extension_adk` at `../ADKWiki_Librarian/wikis/EchoLearning_ChromeExtension_wiki/`).
- **Never cross-contaminate:** Do not import `ChromeExtension/` code into Local App files (or vice versa), do not run `ChromeExtension/` `npm` scripts from root, and never route Chrome Extension architecture or writebacks into `echolearning_adk`.
- **Destructive Uninstall Warning:** Running `scripts/uninstall.sh --all --remove-app-dir` deletes the **entire** `EchoLearning/` directory, including `EchoLearning/ChromeExtension/` and any local Chrome Web Store packages under `ChromeExtension/release/*.zip`. Always back up `ChromeExtension/release/` before using `--remove-app-dir`.

## Loopback Ports & Safety Boundaries

- **Ports:** FastAPI (`3000`), Vite (`5173`), llama.cpp (`8080`), whisper (`8081`).
- **Coexistence hazard:** `scripts/start.sh` terminates `llama-server`/`whisper-server` processes listening on `8080`/`8081`. Do not run concurrently with `PersonalInterviewSimulator` (`8081`) or `RumianpanV2` (`8080`) without port overrides.
- **Repo & data boundaries:** Independent Git repo (`public_v2`); never mutate `data/`, `models/`, `.env`, or run `start.sh`/installs unless authorized.
