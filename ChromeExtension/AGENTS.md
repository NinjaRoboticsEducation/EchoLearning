# EchoLearning Chrome Extension — Agent Instructions

Inherit [../AGENTS.md](../AGENTS.md) and [../../AGENTS.md](../../AGENTS.md). Open `ADKApplications/` as workspace root for full shared skill and `wikimanager` MCP discovery; this adapter preserves strict sub-project isolation when `EchoLearning/ChromeExtension/` is opened standalone.

## Developer-Docs Wiki & Tooling

- **Registered `wiki_id`:** `echolearning_extension_adk` (`../../ADKWiki_Librarian/wikis/EchoLearning_ChromeExtension_wiki/`)
- **Never mix wikis:** Do **not** read from or write to the Local App wiki (`echolearning_adk`) for Chrome Extension work unless explicitly asked to compare variants.
- **Query CLI fallback:** `python3 -B ../../ADKWiki_Librarian/manager.py {list,status,query,read} echolearning_extension_adk ...` (prefer `wiki_*` MCP tools when connected).
- **Code navigation:** Parent `EchoLearning/.serena/` manages Serena indexing; do not create a nested `.serena/` directory inside `ChromeExtension/`.

## Verified Stack & MV3 Boundaries

- **Zero-Backend Manifest V3 (`public/extension/manifest.json`):** `minimum_chrome_version: "116"`, required permissions strictly `sidePanel`, `storage`, `unlimitedStorage` (never `tabs`, `activeTab`, `cookies`, `webRequest`, or `<all_urls>`), `host_permissions` (`https://www.youtube.com/*`, `https://generativelanguage.googleapis.com/*`), and opt-in `optional_host_permissions` (`https://huggingface.co/*`, `https://*.hf.co/*`). CSP is `script-src 'self' 'wasm-unsafe-eval'; object-src 'self';`.
- **BYOK & Local Persistence:** Gemini API keys live strictly in `chrome.storage.local` with `TRUSTED_CONTEXTS` access-level isolation (`src/background/background.ts` / `src/services/extensionDb.ts`). Lessons, vocabulary, history, cached TTS/dictionary entries, and recordings persist locally in IndexedDB (`echolearning_ext_v1`, 6 stores).
- **On-Device DSP & Whisper ASR:** Acoustic scoring runs in `src/workers/acoustics.worker.ts`; Hard Mode local Whisper (`onnx-community/whisper-base`, `q8`) runs via `@huggingface/transformers` (WebGPU with WASM fallback) in `src/workers/localAsr.worker.ts` using Emval-patched `dist-extension/ort/` runtime files copied from `node_modules/onnxruntime-web/dist/`.
- **Frontend UI Guidance:** React 19, Vite 8, Tailwind CSS 4, TypeScript 7, and local `@fontsource` fonts (`package.json`). Follow `modern-web-guidance` (or offline `../../.agents/skills/modern-web-guidance/guides/`) for all HTML/CSS/client JS work. Do not modify `package.json` or `package-lock.json` without explicit plan approval.

## Offline Verification Commands

Run from `EchoLearning/ChromeExtension/` (no live Chrome browser or network required):
- **Typecheck:** `npm run lint` (`tsc --noEmit`)
- **Extension unit/parity/i18n tests (20 tests):** `npm run test:extension` (`tsx --test tests/test_extension_*.mjs`)
- **Build unpacked MV3 bundle (`dist-extension/`):** `npm run build:extension` (`node scripts/build-extension.mjs`)
- **Package & hygiene-check CWS ZIP (`release/echolearning-extension-v1.0.0.zip`):** `npm run package:extension` (`node scripts/package-extension.mjs`)
- **Clean build/release artifacts:** `npm run clean` (`rm -rf dist-extension release`)

## Parent Repo & Safety Boundaries

- **Strictly Standalone Scope:** Never edit parent Local App code (`../adk_backend/`, `../server/`, `../src/`, `../data/`, `../tsconfig.json`, `../package.json`), never introduce `/api/*` server fetches or `../server/` imports, and never assume Local App ports (`3000`, `5173`, `8080`, `8081`) exist.
- **Deletion Hazard:** **NEVER** run `../scripts/uninstall.sh --remove-app-dir` (or `--all --remove-app-dir`) from the parent repo — it executes `rm -rf` on the entire `EchoLearning/` directory, which destroys `EchoLearning/ChromeExtension/` and any local `release/*.zip` packages.
- **Gitignore Hygiene:** Keep `node_modules/`, `dist-extension/`, `release/`, and `*.zip` gitignored; never stage release archives or `.DS_Store` files into Git.
