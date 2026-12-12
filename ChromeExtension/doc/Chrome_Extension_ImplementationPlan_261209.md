# EchoLearning Chrome Extension — Technical Implementation Plan

**Document Date:** 2026-12-09  
**Target Deliverable:** `EchoLearning_ChromeExtension/doc/Chrome_Extension_ImplementationPlan_261209.md`  
**Source Codebase:** `EchoLearning_ChromeExtension` (React 19.0.1 + TypeScript 7.0.2 + Tailwind CSS v4.3.3 + Vite 8.3.0 + `@google/genai` 3.7.0)  
**Target Product:** **EchoLearning Chrome Extension (Manifest V3)** — Free **BYOK** (*Bring Your Own Key*, where each learner uses their own Google Gemini API key) release on the Chrome Web Store, architected for seamless future Pro subscriptions.  
**Confirmed Repository Strategy:** Dual-build repository (standalone Web App intact + dedicated `build:extension` native Vite 8 multi-entry pipeline outputting to `dist-extension/`).

---

## Table of Contents

1. [Executive Summary & Key Corrections vs. Launch Plan](#1-executive-summary--key-corrections-vs-launch-plan)
2. [Target Chrome Extension Architecture & Dual-Build Technical Approach](#2-target-chrome-extension-architecture--dual-build-technical-approach)
3. [Codebase-Specific Migration Matrix & Required Code Changes](#3-codebase-specific-migration-matrix--required-code-changes)
4. [Gemini API Key (BYOK) Integration & Secure Storage Architecture](#4-gemini-api-key-byok-integration--secure-storage-architecture)
5. [Feature Compatibility & Side Panel UI/UX Adaptation](#5-feature-compatibility--side-panel-uiux-adaptation)
6. [Chrome Permissions, Security, MV3 Constraints & Privacy Compliance](#6-chrome-permissions-security-mv3-constraints--privacy-compliance)
7. [Build, Testing, Packaging & CI/CD Deployment Pipeline](#7-build-testing-packaging--cicd-deployment-pipeline)
8. [Chrome Web Store Submission & Launch Preparation](#8-chrome-web-store-submission--launch-preparation)
9. [Future Monetization & Premium Feature Integration](#9-future-monetization--premium-feature-integration)
10. [Phased Implementation Roadmap (Phases 0–5)](#10-phased-implementation-roadmap-phases-05)
11. [Technical Risks, Limitations & Mitigation Strategies](#11-technical-risks-limitations--mitigation-strategies)
12. [Verified Official Reference Links](#12-verified-official-reference-links)

---

## 1. Executive Summary & Key Corrections vs. Launch Plan

EchoLearning is unusually well-suited to become a **Manifest V3 (MV3)** (*Google Chrome's current extension platform standard, designed for stronger security, privacy, and performance*) browser extension. Because the existing application already relies on Google Gemini's native YouTube URL understanding rather than server-side tools like `yt-dlp` or `ffmpeg`, and because its entire acoustic pronunciation scoring engine (`server/acoustics.ts`) is written in pure TypeScript, we can move 100% of the v1.0 functionality directly into Chrome with **zero backend servers and $0/month operating cost**.

Instead of asking learners to copy YouTube links into a separate localhost web app, EchoLearning will live inside Chrome's docked **Side Panel** (*a built-in browser sidebar that stays open next to any active webpage*) right alongside YouTube.

### Confirmed Architectural Decisions (Approved)

1. **Dual-Build Repository Strategy:** Keep the existing standalone web app (`server.ts`, `server/`, `adk_backend/`) completely intact. Introduce a clean runtime abstraction layer under `src/platform/` so shared React UI components run in both **Web** (`npm run build`) and **Chrome Extension** (`npm run build:extension`) modes, outputting the MV3 package into `dist-extension/`.
2. **Native Vite 8 Multi-Entry Bundler:** Standardize on a native Vite 8 configuration (`vite.config.extension.ts` plus static asset copying) instead of third-party extension plugins (like CRXJS or WXT). This avoids plugin lock-in, guarantees compatibility with `vite@^8.3.0`, `react@^19.0.1`, `@tailwindcss/vite@^4.3.3`, and `typescript@^7.0.2`, and ensures strict MV3 **CSP** (*Content Security Policy*, the browser security rulebook that controls which scripts and connections a page can execute) compliance for standalone static `.js` workers.
3. **Zero-Backend v1.0 BYOK:** Every user enters their own Google Gemini API key, stored exclusively inside Chrome's trusted extension storage. All transcripts, vocabulary, practice history, audio recordings, and caches stay locally in the user's browser via **IndexedDB** (*a high-capacity, structured database built directly into modern web browsers*).

### Key Technical Corrections & Updates vs. Existing Launch Plan

During our codebase audit and verification against the latest official Chrome Extension and **CWS** (*Chrome Web Store*) documentation, we identified **9 critical technical corrections** that supersede earlier assumptions in `Chrome_Extension_LaunchPlan_261209.md`:

> [!IMPORTANT]
> Apply all 9 verified rules below during implementation and store submission. Skipping items #1–#4 will cause security vulnerabilities, frightening install warnings, or hard MV3 runtime crashes.

| # | Area | Earlier Assumption / Common Pitfall | Verified Official Rule & Implementation Action |
| :--- | :--- | :--- | :--- |
| **1** | **BYOK Key Isolation (`chrome.storage.local`)** | Assuming `chrome.storage.local` is automatically hidden from webpage scripts. | `chrome.storage.local` defaults to `TRUSTED_AND_UNTRUSTED_CONTEXTS`, meaning a **Content Script** (*JavaScript injected into a webpage like YouTube*) could read it! Our **Service Worker** (*background event script for the extension*) **MUST** execute `await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` on `onInstalled` and startup to isolate the Gemini API key strictly to the Side Panel and Service Worker. |
| **2** | **Minimal Permissions (Drop `"tabs"`)** | Declaring `"tabs"` or `"activeTab"` to read the current YouTube URL. | Declaring `"tabs"` triggers the alarming *"Read your browsing history"* install warning, and `"activeTab"` does not activate from Side Panel clicks. Because `"host_permissions": ["https://www.youtube.com/*"]` is already declared, Chrome automatically populates `tab.url` and `tab.title` on YouTube tabs **without `"tabs"`**. |
| **3** | **WebSocket (`wss://`) Host Permissions** | Adding `wss://generativelanguage.googleapis.com/*` to `host_permissions`. | Chrome `host_permissions` rejects `wss://` match patterns (only `http`, `https`, `*`, `file` are valid). Direct `new WebSocket('wss://generativelanguage.googleapis.com/...')` from `sidepanel.html` works out of the box under default MV3 CSP (`script-src 'self'; object-src 'self'`). If a custom `connect-src` is ever added, include both `https://` and `wss://`. |
| **4** | **Static Worker & AudioWorklet Bundling** | Using inline Vite `?worker` data/blob URLs for background threads. | Default MV3 CSP (`script-src 'self'`) blocks `blob:` and `data:` worker scripts. Vite 8 must emit standalone static `.js` files (e.g., `workers/acoustics.worker.js`, `worklets/pcm-capture.worklet.js`) loaded via `chrome.runtime.getURL(...)`. |
| **5** | **Side Panel Opening & Mic Permission** | Relying on `getUserMedia` directly inside the Side Panel on first launch. | Declare `"action": {}` (with **no** `default_popup`) and call `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`. Because Chrome sometimes suppresses microphone permission prompts inside a Side Panel, provide a 1-click helper (`chrome.tabs.create({ url: chrome.runtime.getURL('mic-setup.html') })`) that grants microphone access reliably in a full extension tab. |
| **6** | **CWS Developer Account Item Limit** | Assuming every new CWS account gets a flat 20-extension quota. | New CWS developer accounts now start at **2 published extensions** (themes are exempt; quota increases can be requested). Modern CWS also uses **Publisher Accounts with Member Roles** (*Viewer, Item Manager, Editor, Admin*) instead of legacy Google Groups. |
| **7** | **Partial Rollout & Deferred Publishing** | Planning to use Partial Rollout for early beta testers. | CWS **Partial Rollout** requires **≥ 10,000 7-day active users**. For early v1.0 beta testing, use **Unlisted** visibility (accessible only via direct link). Also note that **Deferred Publishing** (*approving a release without immediately publishing it*) expires automatically after **30 days**. |
| **8** | **Store Assets, EU DSA & Privacy Practices** | Informal screenshot sizing and omitting EU trader declarations. | Strict asset rules apply: `128x128` icon (with `96x96` centered safe area), `1280x800` or `640x400` screenshots (**no alpha transparency**), `440x280` small promo tile (no alpha), `1400x560` marquee (no alpha). Under the **EU DSA** (*European Union Digital Services Act*), v1.0 Free BYOK registers as **Non-Trader**, transitioning to **Trader** (with public contact details) when v2.0 monetization launches. |
| **9** | **Chrome Web Store API v2 (CI/CD)** | Using deprecated v1.1 upload endpoints. | Optional automated publishing should target the current **Chrome Web Store API v2** (`https://chromewebstore.googleapis.com/v2`) using a Google Cloud Service Account or GitHub Actions **OIDC** (*OpenID Connect*, a secure passwordless token-exchange standard for CI/CD). |

---

## 2. Target Chrome Extension Architecture & Dual-Build Technical Approach

### 2.1 High-Level Extension Architecture

In the standalone web app, the React frontend talks to a local Node.js/Express server (`server.ts`), which calls Gemini, runs acoustic **DSP** (*Digital Signal Processing*, mathematical analysis of audio waveforms for pitch, loudness, and timing), and writes to SQLite.

In the Chrome Extension, the **Side Panel** hosts the entire React 19 application and communicates directly with:
- **YouTube's real `<video>` element** via a lightweight **Content Script** (`youtubeBridge.ts`) — eliminating the banned remote YouTube iframe API.
- **Google Gemini Cloud API** directly over HTTPS and WebSocket (`wss://`) using the learner's own BYOK key — cutting out the local proxy hop and reducing **ASR** (*Automatic Speech Recognition*, real-time speech-to-text transcription) latency.
- **Acoustics Web Worker** (*a background browser thread that runs heavy math without freezing the user interface*) for 4-pillar pronunciation scoring.
- **IndexedDB & `chrome.storage.local`** for offline-first data persistence.

```mermaid
flowchart TD
    subgraph ChromeWindow["Google Chrome Browser Window"]
        subgraph YTTab["Active Tab: youtube.com/watch (Untrusted Web Context)"]
            YTVideo["Native YouTube HTML5 Video Element"]
            Bridge["Content Script: youtubeBridge.ts\n(Reads timestamps, controls play/pause/rate, detects ads & SPA navigation)"]
            YTVideo <--> Bridge
        end

        subgraph ExtTrusted["Extension Trusted Contexts (TRUSTED_CONTEXTS Only)"]
            SW["Background Service Worker: background.ts\n(Sets TRUSTED_CONTEXTS, Side Panel behavior, Tab Message Relay)"]
            subgraph SidePanel["Chrome Side Panel: sidepanel.html (React 19 + Tailwind v4)"]
                UI["Shared React UI\n(TranscriptReader, ShadowingStudio, DictionaryPopover, PerformanceReport)"]
                Platform["Platform Adapter Layer (src/platform/)"]
                GeminiClient["geminiClient.ts\n(HTTPS: Transcripts, Dictionary, TTS, Coaching)"]
                LiveAsr["liveAsrClient.ts\n(Direct WSS: Live Streaming ASR)"]
                AcousticsW["Web Worker: acoustics.worker.js\n(4-Pillar Acoustic DSP & Pitch Contour)"]
                AudioCap["Mic Capture\n(ScriptProcessor -> AudioWorkletNode)"]
                UI --> Platform
                Platform --> GeminiClient
                Platform --> LiveAsr
                Platform --> AcousticsW
                UI --> AudioCap
                AudioCap --> LiveAsr
                AudioCap --> AcousticsW
            end
            MicTab["One-Time Mic Helper Tab: mic-setup.html\n(Grants chrome-extension:// mic permission)"]
        end
    end

    subgraph LocalStorage["Browser Local Storage"]
        IDB["IndexedDB: echolearning_ext_v1\n(materials, vocabulary, history_reports, caches, audio Blobs)"]
        ChromeStore["chrome.storage.local (TRUSTED_CONTEXTS)\n(BYOK Gemini API Key, UI Locale, Model IDs)"]
    end

    subgraph GoogleCloud["Google Gemini Cloud API"]
        GeminiREST["HTTPS: generativelanguage.googleapis.com"]
        GeminiWSS["WebSocket: wss://generativelanguage.googleapis.com"]
    end

    Bridge <-->|"chrome.tabs.sendMessage / runtime.onMessage"| SW
    SW <-->|"Typed Message Protocol"| Platform
    Platform <--> IDB
    Platform <--> ChromeStore
    GeminiClient <-->|"Direct HTTPS + BYOK Key"| GeminiREST
    LiveAsr <-->|"Direct WSS + BYOK Key"| GeminiWSS
```

### 2.2 Dual-Build Strategy (`src/platform/` Runtime Abstraction)

To keep the existing standalone web app (`server.ts`, `server/`, `adk_backend/`) 100% functional while shipping a clean MV3 Chrome Extension from the same repository, we introduce a thin **Platform Adapter** pattern under `src/platform/`:

- **Compile-time flag:** Vite injects `import.meta.env.VITE_RUNTIME_TARGET` (`'web'` vs. `'extension'`).
- **Interface contract (`src/platform/types.ts`):** Defines a unified `EchoPlatform` interface covering:
  - `storage`: CRUD methods for materials, vocabulary, history, settings, audio recordings, and JSON backup/restore.
  - `ai`: Transcript generation, retokenization, dictionary lookup, **TTS** (*Text-to-Speech*, generating spoken pronunciation audio), batch transcription, acoustic scoring, and coaching.
  - `liveAsr`: Session factory for live streaming speech recognition.
  - `player`: YouTube playback control adapter (`web` uses `YouTubePlayer.tsx` iframe; `extension` uses `ExtensionYouTubeController.tsx` + Content Script bridge).
  - `capabilities`: Feature flags (e.g., `hasLocalServer: false`, `hasTailscale: false`, `hasMcp: false`, `requiresByok: true`, `supportsActiveTabDetection: true`).
- **Tree-shaking benefit:** In the extension build, Vite automatically drops web-only server/MCP/Tailscale panels and never imports Node.js modules (`node:sqlite`, `dotenv`, `express`, `ws`).

### 2.3 Proposed Repository Folder Structure

```text
EchoLearning_ChromeExtension/
├── public/
│   └── extension/
│       ├── manifest.json                   # MV3 manifest (copied to dist-extension/)
│       └── icons/                          # 16, 32, 48, 128px PNGs resized from src/assets/logo.png
├── extension-pages/
│   ├── sidepanel.html                      # Extension Side Panel entry HTML (local fonts only)
│   └── mic-setup.html                      # Dedicated 1-click microphone permission tab
├── src/
│   ├── platform/
│   │   ├── types.ts                        # Unified EchoPlatform interface & capability flags
│   │   ├── index.ts                        # Selects webPlatform or extensionPlatform via VITE_RUNTIME_TARGET
│   │   ├── webPlatform.ts                  # Calls existing /api/* Express endpoints
│   │   └── extensionPlatform.ts            # Calls local browser services (Gemini, LiveASR, Worker, IndexedDB)
│   ├── background/
│   │   └── background.ts                   # MV3 Service Worker (TRUSTED_CONTEXTS, Side Panel, Tab Relay)
│   ├── content/
│   │   └── youtubeBridge.ts                # Content Script injected on https://www.youtube.com/*
│   ├── services/
│   │   ├── storage.ts                      # Existing web storage + shared JSON Backup/Restore & Anki CSV helpers
│   │   ├── extensionDb.ts                  # IndexedDB (echolearning_ext_v1) + chrome.storage.local wrapper
│   │   ├── geminiClient.ts                 # Browser-native port of server/gemini.ts (BYOK, zero Node APIs)
│   │   ├── liveAsrClient.ts                # Direct browser Gemini Live WebSocket port of server/liveAsr.ts
│   │   └── demoLesson.ts                   # Built-in EN + JA sample lesson (works without API key)
│   ├── workers/
│   │   ├── acoustics.worker.ts             # Standalone Web Worker running ported server/acoustics.ts DSP
│   │   └── acousticsClient.ts              # Promise-based wrapper around chrome.runtime.getURL('workers/acoustics.worker.js')
│   ├── worklets/
│   │   └── pcm-capture.worklet.ts          # Phase 2 upgrade replacing deprecated ScriptProcessorNode
│   ├── components/
│   │   ├── ExtensionYouTubeController.tsx  # Side Panel transport bar implementing YouTubePlayerHandle
│   │   ├── ByokSetupView.tsx               # Onboarding API Key wizard, model selector & Demo Lesson launcher
│   │   ├── ActiveVideoBanner.tsx           # Detects active YouTube tab URL + 1-click "Generate" / "Sync"
│   │   ├── StorageMeterCard.tsx            # IndexedDB usage indicator, Clear Cache, Backup/Restore
│   │   └── ...                             # Existing reusable components (TranscriptReader, ShadowingStudio, etc.)
│   ├── sidepanel-main.tsx                  # Extension React mount point (imports local @fontsource fonts)
│   └── mic-setup-main.tsx                  # Mic permission helper tab UI
├── vite.config.ts                          # Existing Web App Vite config (unchanged)
├── vite.config.extension.ts                # Native Vite 8 multi-entry MV3 build -> dist-extension/
├── server.ts                               # Existing Express server (kept intact for standalone web mode)
└── server/                                 # Existing Node backend (kept intact for standalone web mode)
```

---

## 3. Codebase-Specific Migration Matrix & Required Code Changes

### 3.1 Module-by-Module Audit (Reuse vs. Modify vs. Rebuild)

| Existing File / Module | Lines | Disposition | Concrete Code Changes Needed for MV3 Extension |
| :--- | :---: | :--- | :--- |
| `src/utils/audio.ts` | 576 | **Reuse (100%)** | Zero changes. Pure browser Web Audio & WAV encoding utilities. |
| `src/utils/segmentSelection.ts` | 153 | **Reuse (100%)** | Zero changes. Pure sentence-range selection math. |
| `src/utils/youtube.ts` | 30 | **Reuse (100%)** | Zero changes. URL parsing and video ID extraction. |
| `src/components/TranscriptReader.tsx` | — | **Reuse (~95%)** | Keep continuous sentence selection, Furigana ruby tags, inline editing, auto-sync, and loop buttons. Tighten horizontal padding slightly for `360px–480px` Side Panel width. |
| `src/components/DictionaryPopover.tsx` | — | **Reuse (~95%)** | Already renders as a compact bottom sheet at `@media (max-width: 599px)` in `src/index.css` — ideal for Side Panel! Route lookup/TTS calls through `platform.ai`. |
| `src/components/PerformanceReport.tsx` | — | **Reuse (~95%)** | Keep overall score, 4 skill pillars, 48-bar pitch contour chart, word diff tokens, and coaching cards. Play audio from IndexedDB `Blob` (`URL.createObjectURL`) and revoke object URLs on unmount to prevent memory leaks. |
| `src/components/VocabularyAndHistoryViews.tsx` | — | **Reuse (~90%)** | Keep search, language filters, Anki CSV export, and session replay. Replace direct `/api/*` fetches with `platform.storage`. |
| `src/components/ShadowingStudio.tsx` | — | **Reuse (~85%)** | Keep 16 kHz mic capture, Stitch waveform canvas, and Listen & Repeat / Simultaneous modes. Swap `/api/shadowing/live` WebSocket for `platform.liveAsr.connect()`. Keep `createScriptProcessor(4096, 1, 1)` working in Phase 1, then swap to `AudioWorkletNode` in Phase 3. |
| `server/acoustics.ts` | 1,255 | **Port (~98% reuse)** | Copy/share pure TypeScript DSP logic into `src/workers/acoustics.worker.ts`. Replace Node `Buffer` reads in `parsePcm16MonoWav` / `analyzeWavAcoustics` with standard `DataView` and `Uint8Array`. Preserve 4-pillar scorer, F0 semitone standard deviation, EN/JA alignment, self-repair non-penalty, and hard gates. |
| `server/gemini.ts` | 1,283 | **Port (~75% reuse)** | Port to `src/services/geminiClient.ts`. Remove `server/config.ts` (`process.env`, `dotenv`, `node:path`). **Critical:** Remove `DEFAULT_HEADERS = { 'User-Agent': 'aistudio-build' }` because browser `fetch()` forbids custom `User-Agent` headers. Replace Node `Buffer` in `withGeminiAudioPart` with `Uint8Array` + `Blob` / base64 helper (`ai.files.upload({ file: blob })` already accepts browser `Blob`). Inject BYOK key and configurable model IDs dynamically. Preserve all schemas, `withGeminiRetry`, `fetchYouTubeOembed`, `tokenizeDeterministic`, `parseInlineFuriganaTokens`, `tokenizeSentence`, `generateYouTubeShadowingMaterial`, `lookupDictionaryWithGemini`, `transcribeAudioWithGemini`, `generateTieredShadowingCoaching` (`NATIVE_AUDIO_COACHING_MAX_SEC = 300`), `synthesizePronunciationWav`, and 4-locale output (`en`, `ja`, `zh-Hant`, `zh-Hans`). |
| `server/liveAsr.ts` | 385 | **Port (~60% reuse)** | Port to `src/services/liveAsrClient.ts`. Remove Node `ws` server proxy; call `@google/genai`'s `liveAi.live.connect()` directly from the Side Panel. Preserve `MAX_SESSION_ROLLOVERS = 8` (60+ min continuous shadowing), `pendingAudioFrames` (`Uint8Array[]` instead of `Buffer[]`), `audioStreamEnd: true` graceful drain, and `cleanAsrRepetitions`. |
| `src/components/YouTubePlayer.tsx` | 797 | **Rebuild Adapter** | **Critical MV3 RHC Fix:** Cannot load `https://www.youtube.com/iframe_api` remotely. Build `src/content/youtubeBridge.ts` + `src/components/ExtensionYouTubeController.tsx` implementing the exact `YouTubePlayerHandle` interface (`seekTo`, `playSegmentRange`, `cancelSegmentRange`, `play`, `pause`, `getCurrentTime`, `getDuration`, `setPlaybackRate`). |
| `server/db.ts` + `src/services/storage.ts` | — | **Rebuild Storage** | Build `src/services/extensionDb.ts` using IndexedDB (`echolearning_ext_v1`) + `chrome.storage.local` (`TRUSTED_CONTEXTS`). Preserve 100% compatibility with existing `schemaVersion: 2` JSON Backup/Restore and Anki CSV export. |
| `src/App.tsx` + `index.html` | — | **Modify** | Hide web-only local-server UI (Tailscale toggles, MCP HTTP/Stdio snippets for Claude/Codex/Antigravity/Bots, SQLite badge, `uninstall.sh`). Add BYOK Setup Wizard, Model Selector, Active YouTube Video Banner, Storage Meter, Mic Setup Helper, and Built-In Demo Lesson. Remove remote Google Fonts `<link>` tags in `sidepanel.html` and import bundled `@fontsource` fonts locally. |

### 3.2 Complete Mapping: Express Routes & WebSocket (`server.ts`) -> 4 Local Extension Services

Every single backend route in `server.ts` maps cleanly to one of **4 local browser services** with zero backend server required:

| Existing `server.ts` Endpoint | Target Local Extension Service | Implementation Notes |
| :--- | :--- | :--- |
| `GET /api/health` | `extensionPlatform.ts` | Instant local health check (returns `{ ok: true, mode: 'extension', keyConfigured }`). |
| `GET /api/system/status` | `extensionDb.ts` + `geminiClient.ts` | Reports BYOK key status, configured model IDs, IndexedDB storage quota (`navigator.storage.estimate()`), and mic permission state. |
| `GET /api/system/settings` | `extensionDb.ts` (`chrome.storage.local`) | Reads `uiLocale`, `youtubeThinkingLevel`, `models`, and `micPermissionGranted` (never exposes raw key to untrusted contexts). |
| `POST /api/system/settings` | `extensionDb.ts` (`chrome.storage.local`) | Persists user settings and validates model overrides. |
| `GET /api/transcript/status/:videoId` | `extensionPlatform.ts` (in-memory job map) | Tracks active client-side Gemini transcript generation progress per `videoId`. |
| `POST /api/transcript/fetch` | `geminiClient.ts` + `extensionDb.ts` | Calls `fetchYouTubeOembed` (enabled by `https://www.youtube.com/*` host permission) + `generateYouTubeShadowingMaterial`, then saves to IndexedDB `materials`. |
| `POST /api/transcript/retokenize` | `geminiClient.ts` | Runs `tokenizeDeterministic` / `tokenizeSentence` locally and updates the segment in IndexedDB. |
| `POST /api/dictionary/lookup` | `extensionDb.ts` + `geminiClient.ts` | Checks IndexedDB `dictionary_cache` first; on cache miss, calls `lookupDictionaryWithGemini` and caches result. |
| `POST /api/tts/pronounce` | `extensionDb.ts` + `geminiClient.ts` | Checks IndexedDB `tts_cache` first; on cache miss, calls `synthesizePronunciationWav`, stores WAV `Blob`, and returns a local `Blob` URL. |
| `POST /api/shadowing/transcribe` | `geminiClient.ts` | Calls `transcribeAudioWithGemini` directly with `Uint8Array` / `Blob`. |
| `POST /api/shadowing/analyze` | `acoustics.worker.ts` + `extensionDb.ts` | Runs Phase 1 acoustic DSP off-main-thread in `acoustics.worker.js`, saves recording `Blob` to `audio_recordings`, and returns instant 4-pillar score + pitch contour. |
| `POST /api/shadowing/coach` | `geminiClient.ts` | Calls `generateTieredShadowingCoaching` (auto-switches to text-only coaching when audio exceeds `NATIVE_AUDIO_COACHING_MAX_SEC = 300` seconds). |
| `POST /api/shadowing/evaluate` | `acoustics.worker.ts` + `geminiClient.ts` | Combined local acoustic analysis + Gemini coaching pipeline. |
| `GET /api/materials` | `extensionDb.ts` (IndexedDB `materials`) | Lists all saved YouTube lessons sorted by `updatedAt`. |
| `GET /api/materials/:videoId` | `extensionDb.ts` (IndexedDB `materials`) | Loads full material + embedded `segments` array. |
| `POST /api/materials` | `extensionDb.ts` (IndexedDB `materials`) | Upserts material and embedded segments. |
| `PUT /api/materials/:videoId/segments/:segmentId` | `extensionDb.ts` + `geminiClient.ts` | Updates user-edited transcript line and re-tokenizes inline Furigana / word tokens. |
| `DELETE /api/materials/:videoId` | `extensionDb.ts` (IndexedDB `materials`) | Deletes lesson and optionally cleans orphaned recordings. |
| `GET /api/vocabulary` | `extensionDb.ts` (IndexedDB `vocabulary`) | Returns saved vocabulary cards. |
| `POST /api/vocabulary` | `extensionDb.ts` (IndexedDB `vocabulary`) | Adds or updates a vocabulary item. |
| `DELETE /api/vocabulary/:id` | `extensionDb.ts` (IndexedDB `vocabulary`) | Deletes one vocabulary item. |
| `DELETE /api/vocabulary` | `extensionDb.ts` (IndexedDB `vocabulary`) | Clears all vocabulary items. |
| `GET /api/history` | `extensionDb.ts` (IndexedDB `history_reports`) | Lists past shadowing reports. |
| `POST /api/history` | `extensionDb.ts` (IndexedDB `history_reports`) | Saves a completed shadowing report. |
| `DELETE /api/history/:id` | `extensionDb.ts` (IndexedDB `history_reports`) | Deletes report and its associated `audio_recordings` Blob. |
| `DELETE /api/history` | `extensionDb.ts` (IndexedDB `history_reports`) | Clears all history reports and associated audio Blobs. |
| `GET /api/audio/:recordingId` | `extensionDb.ts` (IndexedDB `audio_recordings`) | Retrieves raw audio `Blob` and creates a temporary `URL.createObjectURL(blob)` for `<audio>` playback. |
| `POST /api/v1/localStorage-import` | `extensionDb.ts` (`storage.ts` import helper) | Imports `schemaVersion: 2` JSON backups exported from the standalone Web App directly into IndexedDB. |
| **WS `/api/shadowing/live`** | `liveAsrClient.ts` (Direct WSS) | Opens direct `liveAi.live.connect()` WebSocket from the Side Panel to Gemini Live API with automatic rollover (`MAX_SESSION_ROLLOVERS = 8`). |

### 3.3 IndexedDB Schema (`echolearning_ext_v1`)

To match `server/db.ts` while optimizing for browser performance, `src/services/extensionDb.ts` creates a single IndexedDB database (`echolearning_ext_v1`, version 1) with 6 object stores:

| Object Store | Key Path | Indexes | Stored Data |
| :--- | :--- | :--- | :--- |
| `materials` | `videoId` | `by_updatedAt` (`updatedAt`) | Video metadata (`title`, `channel`, `language`, `durationSec`) + embedded `segments[]` array. |
| `vocabulary` | `id` | `by_videoId` (`videoId`), `by_language` (`language`), `by_createdAt` (`createdAt`) | Saved words/phrases, definitions, Furigana readings, example sentences. |
| `history_reports` | `id` | `by_videoId` (`videoId`), `by_createdAt` (`createdAt`) | Shadowing attempt scores, 4-pillar metrics, pitch contour data, coaching feedback, `recordingId`. |
| `dictionary_cache` | `cacheKey` | `by_updatedAt` (`updatedAt`) | Cached Gemini dictionary JSON responses keyed by `${language}:${word}:${uiLocale}`. |
| `tts_cache` | `cacheKey` | `by_updatedAt` (`updatedAt`) | Cached pronunciation WAV `Blob`s keyed by `${language}:${text}:${voice}`. |
| `audio_recordings` | `recordingId` | `by_createdAt` (`createdAt`) | User shadowing recordings stored as native binary `Blob` objects (replaces local disk `/api/audio/:recordingId`). |

---

## 4. Gemini API Key (BYOK) Integration & Secure Storage Architecture

### 4.1 Security Trust Boundary (`TRUSTED_CONTEXTS` Isolation)

Because EchoLearning injects a Content Script into `https://www.youtube.com/*`, we must treat the YouTube tab as an **untrusted context**. If a compromised YouTube webpage or malicious third-party script ever attempted to probe shared storage, the user's Gemini API key must be completely unreachable.

In Chrome MV3, `chrome.storage.local` defaults to `TRUSTED_AND_UNTRUSTED_CONTEXTS`, which **allows content scripts to read it**. We close this gap by enforcing `TRUSTED_CONTEXTS` access in our background Service Worker (`src/background/background.ts`):

```ts
// src/background/background.ts
async function enforceTrustedStorageIsolation() {
  if (chrome.storage?.local?.setAccessLevel) {
    await chrome.storage.local.setAccessLevel({
      accessLevel: 'TRUSTED_CONTEXTS',
    });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void enforceTrustedStorageIsolation();
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

chrome.runtime.onStartup.addListener(() => {
  void enforceTrustedStorageIsolation();
});
```

```mermaid
flowchart LR
    subgraph Untrusted["Untrusted Context (YouTube Webpage)"]
        YTPage["youtube.com DOM & Scripts"]
        CS["Content Script: youtubeBridge.ts\n(ONLY reads/controls HTML5 video)"]
    end

    subgraph Barrier["Chrome MV3 Isolation Boundary (TRUSTED_CONTEXTS)"]
        AccessRule["chrome.storage.local.setAccessLevel('TRUSTED_CONTEXTS')\nBlocks ALL Content Script reads/writes"]
    end

    subgraph Trusted["Trusted Extension Contexts (chrome-extension://)"]
        SW["Service Worker: background.ts"]
        SP["Side Panel: sidepanel.html\n(geminiClient.ts & liveAsrClient.ts)"]
        KeyStore["chrome.storage.local\n(geminiApiKey, models, uiLocale)"]
    end

    subgraph Gemini["Google Cloud"]
        API["generativelanguage.googleapis.com\n(HTTPS + Direct WSS)"]
    end

    YTPage -. "Blocked" .-> AccessRule
    CS -. "Blocked from reading API Key" .-> AccessRule
    CS <-->|"Playback commands & timestamps ONLY"| SW
    SW <--> SP
    SP <-->|"Authorized Read/Write"| KeyStore
    SP -->|"Direct Request with User's Key\n(Never touches any EchoLearning server)"| API
```

### 4.2 BYOK Onboarding, Key Validation & Model Settings

1. **First-Launch Welcome Screen (`ByokSetupView.tsx`):**
   - Explains in plain language: *"EchoLearning is 100% free and private. Your Gemini API key stays strictly inside your Chrome browser and talks directly to Google Gemini—never through our servers."*
   - Provides a **1-click link** to [Google AI Studio API Keys](https://aistudio.google.com/apikey) with a 3-step visual guide.
   - Offers two paths: **Enter Gemini API Key** OR **Try Built-In Demo Lesson (No Key Required)**.
2. **Real-Time Validation ("Verify & Save"):**
   - Trims whitespace and masks the input (`type="password"` with a show/hide eye toggle).
   - Sends a lightweight validation request to Google Gemini (e.g., listing models or a tiny 1-token check) using the candidate key.
   - Displays clear, actionable error states:
     - `400 / 403 Invalid Key`: *"This key wasn't accepted by Google AI Studio. Check that you copied the full key without extra spaces."*
     - `429 Quota / Rate Limit`: *"Key is valid, but Google AI Studio reported a rate limit. Check your free-tier quota or billing settings."*
     - `Network Error`: *"Couldn't reach `generativelanguage.googleapis.com`. Check your internet connection or VPN."*
   - Stores the verified key in `chrome.storage.local` and provides a 1-click **"Delete Key"** button that wipes it immediately.
3. **Configurable Model IDs (Advanced Settings Accordion):**
   - Ships with verified defaults matching `server/gemini.ts`, while letting power users override model IDs if Google releases newer models:
     - **Transcript & Coaching:** `gemini-4-hydrogen`
     - **Live Streaming ASR:** `gemini-3.5-transcribe-live`
     - **Batch Transcription:** `gemini-3.5-transcribe`
     - **Dictionary Lookup:** `gemini-3.1-flash-lite`
     - **Pronunciation TTS:** `gemini-3.8-flash-lite-tts`
4. **Clear Cost & Quota Notice:**
   - Displays a concise, honest notice in Settings explaining that Google AI Studio offers a free tier with rate limits, and paid usage (if enabled on the user's Google Cloud account) is billed directly by Google—never by EchoLearning.

---

## 5. Feature Compatibility & Side Panel UI/UX Adaptation

### 5.1 Side Panel Responsive Layout (`360px–480px` Width)

Chrome's Side Panel defaults to roughly `360px–420px` wide (resizable by the user). Good news from our codebase audit: `src/index.css` **already includes** `@media (max-width: 899px)` single-column stacking and `@media (max-width: 599px)` bottom-sheet styling for `DictionaryPopover`!

Key UI adaptations for Extension mode:
- **Sticky Compact Transport Bar (`ExtensionYouTubeController.tsx`):** Replaces the large embedded YouTube `<iframe>` player with a sleek, ~64px tall obsidian transport bar pinned to the top of the Side Panel showing: Play/Pause, Loop Segment toggle, playback speed (`0.75x`, `0.85x`, `1.0x`, `1.25x`), current timestamp / segment progress bar, and a YouTube tab sync indicator.
- **Active YouTube Video Detector (`ActiveVideoBanner.tsx`):** Automatically detects when the active Chrome tab is on `youtube.com/watch?v=...` (or `/shorts/...`).
  - If the video is **new**, shows a 1-click **"Generate Learning Transcript"** banner.
  - If the video is **already in your library**, automatically switches to it (or offers a 1-click **"Switch to Active Video"** button).
  - If the user opens a saved lesson while on a *different* tab, displays a clear **"Open Video in YouTube"** button that opens or focuses the matching YouTube tab.
- **Clean Removal of Web-Only / Local-Server UI:** Hide Tailscale remote-access toggles, MCP HTTP/Stdio configuration snippets (Claude/Codex/Antigravity/Bots), SQLite database badges, and `uninstall.sh` terminal instructions when `platform.capabilities.hasLocalServer === false`.
- **IndexedDB Storage Meter (`StorageMeterCard.tsx`):** Displays live storage usage via `navigator.storage.estimate()`, plus one-click **"Clear TTS & Dictionary Cache"** and full **JSON Backup / Restore (`schemaVersion: 2`)** so learners can migrate data seamlessly between the Web App and Chrome Extension.

### 5.2 YouTube Content Script Bridge (`youtubeBridge.ts`)

Because MV3 strictly bans **RHC** (*Remotely Hosted Code*, loading external JavaScript like `https://www.youtube.com/iframe_api` at runtime), we control YouTube's real HTML5 `<video>` element directly via `src/content/youtubeBridge.ts`. This actually **improves** EchoLearning: it works even on YouTube videos whose creators disabled third-party embedding!

`ExtensionYouTubeController.tsx` implements the exact existing `YouTubePlayerHandle` interface (`seekTo`, `playSegmentRange`, `cancelSegmentRange`, `play`, `pause`, `getCurrentTime`, `getDuration`, `setPlaybackRate`), translating calls into typed Chrome messages handled by `youtubeBridge.ts`:

- **YouTube SPA Navigation Handling:** YouTube is a **SPA** (*Single-Page Application*, where clicking a new video changes the URL without reloading the webpage). `youtubeBridge.ts` listens for YouTube's native `yt-navigate-finish` event plus a lightweight URL-change observer, immediately notifying the Side Panel whenever the `videoId` changes.
- **YouTube Ad Detection (`.ad-showing`):** If a pre-roll or mid-roll ad starts playing (`.html5-video-player.ad-showing`), the bridge pauses segment-range timers, sends `{ type: 'AD_PLAYING', isAd: true }` to the Side Panel, and displays a calm *"Waiting for YouTube ad to finish..."* badge—preventing false segment cutoffs or corrupted practice timing.
- **Cold-Start Seeking:** If a user clicks "Play Segment" before YouTube's `<video>` metadata has loaded (`readyState < 1`), the bridge queues the `seekTo` command until `loadedmetadata` fires.
- **High-Precision Segment Looping:** Uses a `requestAnimationFrame` / `50ms` interval guard inside the Content Script to stop or loop playback cleanly at `segment.endSec` without cross-process messaging lag.

### 5.3 Listen & Repeat / Live ASR Shadowing Data Flow

```mermaid
sequenceDiagram
    actor Learner
    participant SidePanel as "Side Panel (ShadowingStudio)"
    participant Bridge as "YouTube Content Script (HTML5 Video)"
    participant Mic as "Browser Mic (16 kHz PCM + MediaRecorder)"
    participant LiveASR as "Gemini Live API (Direct WSS)"
    participant Worker as "Acoustics Web Worker (DSP)"
    participant Gemini as "Gemini REST API (Coaching)"
    participant IDB as "IndexedDB (echolearning_ext_v1)"

    Learner->>SidePanel: Selects sentence range & clicks "Listen & Repeat"
    SidePanel->>Bridge: PLAY_SEGMENT_RANGE(startSec, endSec, rate)
    Bridge-->>SidePanel: SEGMENT_PLAYBACK_ENDED
    SidePanel->>Mic: Start 16 kHz PCM stream + WAV recording
    SidePanel->>LiveASR: Direct WSS liveAi.live.connect() (BYOK key)
    loop While Learner Speaks (Auto-rollover up to 8 sessions)
        Mic->>LiveASR: Stream 16 kHz PCM Uint8Array chunks
        LiveASR-->>SidePanel: Real-time live transcript tokens
    end
    Learner->>SidePanel: Clicks "Stop & Analyze"
    SidePanel->>LiveASR: Send audioStreamEnd: true (graceful drain)
    SidePanel->>Worker: postMessage(wavBuffer, referenceText, language)
    Worker-->>SidePanel: Phase 1 Instant Score (4 Pillars + 48-bar Pitch Contour)
    SidePanel->>IDB: Save audio Blob + Phase 1 report
    SidePanel->>Gemini: Phase 2 generateTieredShadowingCoaching() (<=300s native audio)
    Gemini-->>SidePanel: Localized coaching tips (en / ja / zh-Hant / zh-Hans)
    SidePanel->>IDB: Update history_report with Phase 2 coaching
    SidePanel-->>Learner: Render complete PerformanceReport
```

### 5.4 One-Click Microphone Permission Helper (`mic-setup.html`)

In Chrome, calling `navigator.mediaDevices.getUserMedia({ audio: true })` directly inside a Side Panel can occasionally fail silently or get dismissed automatically without showing the browser permission popup.
- **Solution:** Before the first recording, check `navigator.permissions.query({ name: 'microphone' })`.
- If status is `'prompt'` or `'denied'`, display a friendly 1-click **"Enable Microphone"** button that opens `chrome.tabs.create({ url: chrome.runtime.getURL('mic-setup.html') })`.
- `mic-setup.html` runs in the exact same `chrome-extension://<id>` origin as the Side Panel. Clicking "Allow Microphone" there triggers Chrome's standard top-left permission prompt, saves `micPermissionGranted: true`, and closes the tab—permanently unlocking mic access inside the Side Panel.

### 5.5 Built-In Demo Lesson (Zero-Key Onboarding & CWS Review Aid)

We will bundle **1 pre-loaded Demo Lesson** (`src/services/demoLesson.ts`) containing:
- Short, curated English and Japanese sample sentences with pre-tokenized Furigana and pre-cached dictionary entries.
- Full local microphone recording + **Acoustics Web Worker** 4-pillar pronunciation scoring and 48-bar pitch contour visualization—all working **100% offline with zero API key**.
- **Why this matters:** First-time users can experience EchoLearning's voice scoring in 10 seconds before creating a Google AI Studio key, and **Chrome Web Store human reviewers** can verify the entire core UI and acoustic engine immediately without needing their own Gemini API key.

---

## 6. Chrome Permissions, Security, MV3 Constraints & Privacy Compliance

### 6.1 Exact `manifest.json` Blueprint (Minimal-Permission MV3)

```json
{
  "manifest_version": 3,
  "name": "EchoLearning — YouTube Shadowing & Pronunciation Coach",
  "version": "1.0.0",
  "description": "Practice English and Japanese shadowing right beside YouTube with interactive transcripts, Furigana, acoustic scoring, and your own Gemini API key.",
  "minimum_chrome_version": "116",
  "icons": {
    "16": "icons/icon-16.png",
    "32": "icons/icon-32.png",
    "48": "icons/icon-48.png",
    "128": "icons/icon-128.png"
  },
  "action": {
    "default_title": "Open EchoLearning Side Panel",
    "default_icon": {
      "16": "icons/icon-16.png",
      "32": "icons/icon-32.png"
    }
  },
  "side_panel": {
    "default_path": "sidepanel.html"
  },
  "background": {
    "service_worker": "background.js",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["https://www.youtube.com/*"],
      "js": ["content/youtubeBridge.js"],
      "run_at": "document_idle"
    }
  ],
  "permissions": [
    "sidePanel",
    "storage",
    "unlimitedStorage"
  ],
  "host_permissions": [
    "https://www.youtube.com/*",
    "https://generativelanguage.googleapis.com/*"
  ],
  "optional_host_permissions": []
}
```

### 6.2 Permission Justification Table (For Chrome Web Store Review)

| Permission | Why It Is Required (CWS Justification) | User-Facing Install Warning |
| :--- | :--- | :--- |
| `sidePanel` | Displays EchoLearning's transcript, dictionary, and shadowing studio beside YouTube videos. | None |
| `storage` | Stores user preferences, model selections, and the user's BYOK Gemini API key in `TRUSTED_CONTEXTS`. | None |
| `unlimitedStorage` | Prevents Chrome from evicting saved IndexedDB audio recordings, TTS caches, and study history. | None |
| `https://www.youtube.com/*` | Injects the lightweight video playback bridge (`youtubeBridge.ts`), reads active YouTube tab URL/title (avoiding the `"tabs"` permission!), and fetches public YouTube oEmbed metadata. | *"Read and change your data on www.youtube.com"* |
| `https://generativelanguage.googleapis.com/*` | Sends user-initiated requests directly to Google's Gemini API using the user's own BYOK key, bypassing browser **CORS** (*Cross-Origin Resource Sharing*, browser rules restricting cross-domain network calls) limits. | *"Read and change your data on generativelanguage.googleapis.com"* |

> [!TIP]
> Notice what is **intentionally omitted**: No `"tabs"`, no `"<all_urls>"`, no `"cookies"`, no `"webRequest"`. Keeping permissions tightly scoped dramatically speeds up Chrome Web Store review and maximizes user trust.

### 6.3 MV3 CSP & Remotely Hosted Code (RHC) Compliance Checklist

- **No External Fonts:** Bundle `Inter`, `JetBrains Mono`, and `Space Grotesk` locally via `@fontsource/*` (or local `.woff2` files). Remove all `<link href="https://fonts.googleapis.com/...">` tags from `sidepanel.html`.
- **No External Scripts:** Zero `<script src="https://...">` tags (no YouTube iframe API, no analytics CDN, no eval/Function constructors).
- **Static Workers Only:** Both `workers/acoustics.worker.js` and `worklets/pcm-capture.worklet.js` must be emitted as standalone `.js` files inside `dist-extension/` and instantiated via `chrome.runtime.getURL(...)` so they pass MV3's strict `script-src 'self'` CSP.
- **No `User-Agent` Header Override:** Remove `DEFAULT_HEADERS = { 'User-Agent': 'aistudio-build' }` from `geminiClient.ts` so browser `fetch()` never throws a forbidden-header error.

### 6.4 CWS Privacy Practices & Public Privacy Policy Requirements

Because EchoLearning processes microphone audio and sends user-selected YouTube URLs/audio directly to Google Gemini, we must:
1. **Publish a Public Privacy Policy URL** (e.g., hosted on GitHub Pages or `echolearning.app/privacy`) clearly stating:
   - What stays **100% local on the user's device**: Gemini API key (`chrome.storage.local`), saved transcripts, vocabulary, practice history, and voice recordings (IndexedDB).
   - What is sent **directly from the browser to Google's Gemini API** (only when the user initiates an action): YouTube video URLs, clicked dictionary words, and recorded shadowing audio for transcription/coaching.
   - Confirmation that **EchoLearning operates zero analytics trackers, sells zero data, and never receives or logs the user's Gemini API key**.
2. **Complete the CWS Privacy Practices Tab:**
   - Declare **Website content** (YouTube video URLs/titles when user clicks Generate) and **Audio/Voice** (user microphone recordings sent to Gemini for transcription/coaching).
   - Check all three **Limited Use** certifications (no selling data, no unrelated use, no creditworthiness/lending use).

---

## 7. Build, Testing, Packaging & CI/CD Deployment Pipeline

### 7.1 Native Vite 8 Multi-Entry Build (`vite.config.extension.ts`)

Instead of relying on third-party extension wrappers that frequently break on major Vite/React releases, we use a clean **native Vite 8** configuration (`vite.config.extension.ts`) that outputs a ready-to-load MV3 directory at `dist-extension/`:

- **Multi-entry Rollup/Rolldown inputs:**
  - `sidepanel`: `extension-pages/sidepanel.html`
  - `mic-setup`: `extension-pages/mic-setup.html`
  - `background`: `src/background/background.ts` -> `background.js`
  - `content/youtubeBridge`: `src/content/youtubeBridge.ts` -> `content/youtubeBridge.js` (bundled as self-contained ES/IIFE without code-split chunk imports so Chrome loads it reliably as a content script!)
  - `workers/acoustics.worker`: `src/workers/acoustics.worker.ts` -> `workers/acoustics.worker.js`
  - `worklets/pcm-capture.worklet`: `src/worklets/pcm-capture.worklet.ts` -> `worklets/pcm-capture.worklet.js`
- **Important Content Script Bundling Note:** Chrome MV3 content scripts declared in `manifest.json` run as classic scripts by default. To avoid module-import errors in `content/youtubeBridge.js`, build `youtubeBridge.ts` either in a quick second Vite/esbuild pass with `format: 'iife'` (single self-contained file) or inline all its tiny dependencies so it has zero external `import` statements.
- **Static Asset Copy Step:** Copy `public/extension/manifest.json` and `public/extension/icons/*.png` into `dist-extension/`.
- **Package Scripts (`package.json`):**
  - `npm run dev` / `npm run build` -> Existing standalone Web App (unchanged).
  - `npm run build:extension` -> Builds `dist-extension/` with `VITE_RUNTIME_TARGET=extension`.
  - `npm run package:extension` -> Validates `dist-extension/` (no sourcemaps, no `.DS_Store`, valid JSON, no `fonts.googleapis.com` or `iframe_api` strings) and zips it to `release/echolearning-extension-vX.Y.Z.zip`.

### 7.2 Automated & Manual QA Matrix

| Test Layer | Scope & Verification Method | Pass Criteria |
| :--- | :--- | :--- |
| **Unit Tests (Offline)** | Acoustics DSP port (`Uint8Array`/`DataView` parity against existing `server/acoustics.ts` WAV fixtures), `geminiClient.ts` schema/tokenizer tests, `extensionDb.ts` IndexedDB CRUD & JSON Backup/Restore (`schemaVersion: 2`). | 100% parity with existing acoustic scores; zero Node-only imports in `dist-extension/`. |
| **Static Hygiene Check** | Automated post-build grep over `dist-extension/` for `fonts.googleapis.com`, `youtube.com/iframe_api`, `User-Agent`, `eval(`, `process.env`, and `Buffer.from`. | Zero forbidden matches. |
| **Security Verification** | In Chrome DevTools on `youtube.com`, inspect content script context and confirm `chrome.storage.local.get('geminiApiKey')` is rejected/denied due to `TRUSTED_CONTEXTS`. | Content script cannot read API key. |
| **Manual E2E in Chrome (`chrome://extensions` Load Unpacked)** | 1) Demo Lesson without API key; 2) BYOK key invalid + valid flows; 3) YouTube SPA video switch; 4) Pre-roll ad pause/resume; 5) Listen & Repeat + Simultaneous Live ASR (including >10 min rollover test); 6) Dictionary bottom-sheet + TTS cache; 7) Export/Import backup + Anki CSV; 8) Mic permission tab flow. | All 8 flows pass with zero console/CSP errors. |

### 7.3 Optional CI/CD Automation via Chrome Web Store API v2

Once v1.0 is published manually, future releases can be automated from GitHub Actions using the modern **Chrome Web Store API v2** (`https://chromewebstore.googleapis.com/v2`):
- Authenticate passwordlessly using **GitHub Actions OIDC** to impersonate a dedicated Google Cloud Service Account added as an **Item Manager** in the CWS Publisher Account.
- Pipeline steps on tagged release (`v*.*.*`): `bun install --frozen-lockfile` -> `npm run typecheck` -> `npm run test` -> `npm run package:extension` -> Upload ZIP via CWS API v2 -> Submit for review (or upload as draft for manual release).

---

## 8. Chrome Web Store Submission & Launch Preparation

### 8.1 Developer Account, Roles & EU DSA Compliance

1. **CWS Developer Registration:** Register a Chrome Web Store Developer account ($5 USD one-time fee) with 2-Step Verification enabled.
2. **Quota Awareness:** Remember that new accounts start with a **2-extension publishing quota** (plenty for EchoLearning; increases can be requested later). Use **Publisher Accounts with Member Roles** if adding teammates.
3. **EU Digital Services Act (DSA) Trader Status:**
   - **For v1.0 (Free BYOK, zero payments):** Declare **Non-Trader** status (no public business address/phone required on the store listing).
   - **When launching v2.0 (Paid Pro subscriptions):** Update to **Trader** status and verify business/contact details in the CWS Developer Dashboard before enabling paid upgrades in the EU.

### 8.2 Required Store Listing Assets (Exact Verified Dimensions)

| Asset | Exact Dimensions | Format & Alpha Rule | Notes |
| :--- | :--- | :--- | :--- |
| **Store Icon** | `128 × 128 px` | PNG (alpha allowed) | Keep artwork centered inside a **`96 × 96 px` safe area** (16px transparent padding around edges). Resize from `src/assets/logo.png`. |
| **Screenshots (3–5)** | `1280 × 800 px` (recommended) or `640 × 400 px` | JPEG or 24-bit PNG (**NO alpha transparency**) | Show: (1) YouTube + EchoLearning Side Panel together; (2) Interactive Japanese Furigana + Dictionary bottom sheet; (3) Live Shadowing Waveform; (4) 4-Pillar Acoustic Score & Pitch Chart; (5) Vocabulary Vault & Anki Export. |
| **Small Promo Tile** | `440 × 280 px` | JPEG or 24-bit PNG (**NO alpha transparency**) | Required for promotional eligibility. |
| **Marquee Promo Tile** | `1400 × 560 px` | JPEG or 24-bit PNG (**NO alpha transparency**) | Optional, recommended for featured placement. |

### 8.3 Review Rejection Prevention & Rollout Plan

- **Single Purpose Compliance:** Keep the store description focused strictly on YouTube language shadowing, interactive transcripts, and pronunciation coaching.
- **Reviewer Instructions Box:** In the CWS submission notes, explicitly tell the reviewer: *"You can test the full UI, microphone capture, and local 4-pillar acoustic scoring immediately without an API key by clicking 'Try Demo Lesson' on the welcome screen."*
- **Beta -> Public Rollout Strategy:**
  1. **Phase A — Private Beta (Unlisted Visibility):** Publish v1.0.0 as **Unlisted** (remember: Partial Rollout requires ≥ 10,000 7-day active users, so Unlisted is the right mechanism for early testing). Share the direct CWS link with 10–20 testers on macOS, Windows, and ChromeOS.
  2. **Phase B — Public Launch:** Fix any beta edge cases (e.g., YouTube DOM selector quirks), switch visibility to **Public**, and publish. (If using **Deferred Publishing** to coordinate an announcement date, remember that approved deferred releases expire after **30 days**.)

---

## 9. Future Monetization & Premium Feature Integration

Chrome Web Store takes **0% revenue share** on external subscriptions! To make future monetization effortless without disrupting v1.0 users, we design clean seams now.

### 9.1 Product Tiers & Roadmap Evolution

```mermaid
flowchart LR
    V1["v1.0: Free BYOK\n(Local IndexedDB + User Gemini Key\n+ Zero Backend + EU Non-Trader)"]
    V2["v2.0: EchoLearning Pro\n(Cloud Sync across devices + Unlimited History\n+ Hosted No-Key AI Option\n+ Lemon Squeezy / Paddle MoR + EU Trader)"]
    V21["v2.1: AI Shadowing Tutor\n(Personalized Weekly Curriculum\n+ Cross-Video Phoneme Weak-Spot Tracking\n+ Adaptive Drills via ADK Backend)"]

    V1 -->|"Add optional_host_permissions\n+ Sign-in + MoR Checkout"| V2
    V2 -->|"Connect existing adk_backend/\nmulti-agent tutor"| V21
```

### 9.2 Payment Provider, Permissions & Entitlement Architecture

1. **Merchant of Record (MoR):** Use **Lemon Squeezy** or **Paddle** (*Merchant of Record platforms that handle global checkout, VAT/sales tax collection, invoices, and chargebacks on your behalf*). Checkout opens in a standard web tab (`https://echolearning.app/pricing`), keeping the extension 100% compliant with CWS payment policies.
2. **Non-Disruptive Permission Upgrades (`optional_host_permissions`):**
   - In v1.0, `manifest.json` includes `"optional_host_permissions": []`.
   - When v2.0 introduces a cloud backend (e.g., `https://api.echolearning.app/*`), add it to `optional_host_permissions` (not required `host_permissions`) and request it via `chrome.permissions.request(...)` only when a user clicks **"Sign In / Upgrade to Pro"**. This guarantees Chrome **never disables** existing v1.0 Free BYOK users during auto-updates!
3. **Backend Entitlement & No-Key Tier:**
   - **Pro Sync + No-Key Mode:** Authenticated Pro users receive a short-lived JWT (*JSON Web Token*) stored in `chrome.storage.local` (`TRUSTED_CONTEXTS`). A lightweight Cloud Run / Express API proxies Gemini calls (metered per user quota) and syncs IndexedDB records to cloud storage.
   - **v2.1 AI Tutor:** Connects the existing `adk_backend/` workspace to analyze longitudinal shadowing history and generate custom drill playlists.

---

## 10. Phased Implementation Roadmap (Phases 0–5)

Estimated total build effort for **v1.0 Free BYOK**: **3 to 4 weeks** for one developer (or **~1.5 to 2 weeks** with parallel multi-agent execution).

| Phase | Goal & Key Tasks | Dependencies | Priority | Acceptance Criteria | Est. Effort |
| :--- | :--- | :--- | :---: | :--- | :---: |
| **Phase 0: Dual-Build & MV3 Foundation** | Create `vite.config.extension.ts`, `public/extension/manifest.json`, resized PNG icons (`16/32/48/128`), `extension-pages/sidepanel.html`, `src/background/background.ts` (`TRUSTED_CONTEXTS` + `openPanelOnActionClick`), local `@fontsource` fonts, and `src/platform/` abstraction. | Approved Plan | **P0** | `npm run build:extension` outputs `dist-extension/`; loads cleanly in `chrome://extensions`; Side Panel opens; existing `npm run build` (Web App) still passes. | 2–3 days |
| **Phase 1: Local Storage & Acoustic Web Worker** | Build `src/services/extensionDb.ts` (IndexedDB `echolearning_ext_v1` + `chrome.storage.local`), port `server/acoustics.ts` (`Buffer` -> `DataView`/`Uint8Array`) into `src/workers/acoustics.worker.ts`, verify `schemaVersion: 2` JSON Backup/Restore & Anki CSV, add Built-In Demo Lesson. | Phase 0 | **P0** | Acoustics worker produces identical 4-pillar scores & pitch contours to `server/acoustics.ts` on test WAVs; Demo Lesson runs end-to-end with zero API key. | 3–4 days |
| **Phase 2: BYOK Gemini & Direct Live ASR** | Port `server/gemini.ts` -> `src/services/geminiClient.ts` (drop `User-Agent` header & `Buffer`, inject BYOK key + model IDs); port `server/liveAsr.ts` -> `src/services/liveAsrClient.ts` (direct browser WSS + `MAX_SESSION_ROLLOVERS = 8`); build `ByokSetupView.tsx` with live key validation. | Phase 1 | **P0** | Valid key generates YouTube transcripts, dictionary lookups, TTS WAVs, live streaming ASR, and tiered coaching directly from Chrome with zero backend. | 4–5 days |
| **Phase 3: YouTube Content Script Bridge & Mic Setup** | Build `src/content/youtubeBridge.ts` (SPA navigation, `.ad-showing` detection, cold-start seek, precise segment looping), `ExtensionYouTubeController.tsx`, `ActiveVideoBanner.tsx`, `mic-setup.html` 1-click mic helper, and upgrade `ShadowingStudio.tsx` to `AudioWorkletNode` (`worklets/pcm-capture.worklet.js`). | Phase 2 | **P0** | Seamless Listen & Repeat and Simultaneous Shadowing beside real YouTube videos (including embed-blocked videos and pre-roll ads); reliable mic permission grant. | 4–5 days |
| **Phase 4: Side Panel Polish, QA & Packaging** | Hide web-only UI (Tailscale/MCP/SQLite), add `StorageMeterCard.tsx`, refine narrow-width (`360px`) layouts, verify `TRUSTED_CONTEXTS` isolation in DevTools, run automated hygiene & unit test suite, build `npm run package:extension` ZIP. | Phase 3 | **P1** | Zero CSP/console errors; all 8 manual E2E scenarios pass on macOS & Windows Chrome; clean ZIP passes static hygiene scan. | 2–3 days |
| **Phase 5: CWS Assets, Privacy Policy & Launch** | Publish public Privacy Policy, capture non-alpha `1280×800` screenshots & `440×280` promo tile, complete CWS Privacy Practices + Non-Trader EU DSA declaration, ship **Unlisted** beta -> **Public** v1.0.0 launch. | Phase 4 | **P1** | Extension approved on Chrome Web Store, verified via Unlisted beta, and live publicly. | 2–3 days |

---

## 11. Technical Risks, Limitations & Mitigation Strategies

| Risk / Limitation | Impact | Likelihood | Mitigation Strategy |
| :--- | :---: | :---: | :--- |
| **YouTube DOM / CSS Class Changes** (e.g., `.ad-showing` or player container updates) | Medium | Medium | Rely primarily on standard HTML5 `document.querySelector('video.html5-main-video') || document.querySelector('video')` and URL parsing (`new URL(location.href)`), treating `.ad-showing` as a defensive enhancer with safe fallbacks. |
| **BYOK Friction for Non-Technical Users** | High | Medium | Provide a 1-click Google AI Studio link, 3-step visual guide, instant key validation with clear error messages, AND the **Built-In Demo Lesson** so users see value before getting a key. |
| **Google AI Studio Free-Tier Rate Limits (`429`)** | Medium | High | Preserve `withGeminiRetry` exponential backoff, cache all dictionary lookups and TTS WAVs aggressively in IndexedDB, and surface friendly rate-limit messages with model-switching hints. |
| **Microphone Permission Failures Inside Side Panel** | High | Medium | Proactively check `navigator.permissions.query({ name: 'microphone' })` and route first-time setup through `mic-setup.html` in a full tab. |
| **IndexedDB Audio Blob Growth** | Low–Med | Medium | Declare `"unlimitedStorage"`, display live quota in `StorageMeterCard.tsx`, allow 1-click cache clearing, and delete orphaned audio Blobs whenever a history report is deleted. |
| **Desktop-Only Platform Scope** | Low | Certain | Clearly state in the CWS listing that EchoLearning supports desktop Chromium browsers (Chrome, Edge, Brave, Arc, Opera) and not Chrome for iOS/Android. |
| **Chrome Web Store Review Delay / Rejection** | Medium | Low–Med | Enforce minimal permissions (no `"tabs"`), zero RHC, clear Privacy Policy, and include Demo Lesson instructions in the CWS reviewer notes. |

---

## 12. Verified Official Reference Links

All MV3 technical constraints, API behaviors, and Chrome Web Store policies in this plan were verified against official Chrome developer documentation:

- **Chrome Extensions Manifest V3 Overview:** https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3
- **Chrome Side Panel API (`chrome.sidePanel`):** https://developer.chrome.com/docs/extensions/reference/api/sidePanel
- **Service Worker Lifecycle & WebSockets in MV3:** https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle and https://developer.chrome.com/docs/extensions/how-to/web-platform/websockets
- **Storage API & `TRUSTED_CONTEXTS` (`chrome.storage.local.setAccessLevel`):** https://developer.chrome.com/docs/extensions/reference/api/storage
- **Permissions, Warnings & Optional Permissions:** https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions, https://developer.chrome.com/docs/extensions/develop/concepts/permission-warnings, and https://developer.chrome.com/docs/extensions/reference/api/permissions
- **Match Patterns (`http`, `https`, `*`, `file` — no `wss://`):** https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns
- **Content Security Policy (MV3 CSP & Static Workers):** https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy
- **Audio & Screen Capture in Extensions:** https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture
- **Chrome Web Store Registration & EU DSA Trader Disclosure:** https://developer.chrome.com/docs/webstore/register and https://developer.chrome.com/docs/webstore/trader-disclosure
- **Chrome Web Store Publish Guide & Store Assets:** https://developer.chrome.com/docs/webstore/publish and https://developer.chrome.com/docs/webstore/images
- **Chrome Web Store Program Policies, Privacy & Limited Use:** https://developer.chrome.com/docs/webstore/program-policies/policies, https://developer.chrome.com/docs/webstore/program-policies/privacy, and https://developer.chrome.com/docs/webstore/program-policies/limited-use
- **Chrome Web Store API v2 (CI/CD Publishing):** https://developer.chrome.com/docs/webstore/api
- **Updating, Partial Rollout & Deferred Publishing Rules:** https://developer.chrome.com/docs/webstore/update
