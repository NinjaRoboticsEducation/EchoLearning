# EchoLearning — Gamified Shadowing Difficulty Levels (Easy / Medium / Hard) Implementation Plan

**Document Date:** 2026-12-10  
**Target Codebase:** `EchoLearning_ChromeExtension` (Manifest V3 Chrome Extension + Dual-Build Web App)  
**Status:** Proposed Plan for User Review

---

## 1. Feasibility Assessment: **100% Feasible & Zero-Backend Compatible**

Gamifying the voice recognition engine into **Easy / Medium / Hard** shadowing difficulty levels is **highly feasible** inside a Manifest V3 (MV3) Chrome Extension with **$0/month server cost**.

EchoLearning already captures **16 kHz mono `Float32Array` PCM** audio (`src/utils/audio.ts` + `pcm-capture.worklet.ts`) — the exact input format required by both **Whisper** and **Wav2Vec2-Phoneme** — and already runs acoustic scoring inside a dedicated background Web Worker.

### How the 3 Difficulty Levels Work

| Difficulty | Learner-Facing Label | Underlying ASR / Scoring Engine | Runs Where? | Auto-Correction Level | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Easy** *(Default)* | **Easy — Supportive** | **Gemini Live (`gemini-3.5-transcribe-live` / `gemini-4-live`)** | Google Gemini Cloud (BYOK) | **High** (smooths minor slips & accents) | Beginners building speaking fluency & confidence with instant live captions. |
| **Medium** | **Medium — Honest** | **Local Whisper (`onnx-community/whisper-base`, `q8`)** via `@huggingface/transformers` (WebGPU → WASM) | **100% Local in Chrome Web Worker** ($0, offline) | **Low–Medium** (exposes per-word confidence scores; flags uncertain words) | Intermediate learners wanting honest word-level feedback without LLM rewriting. |
| **Hard** | **Hard — Strict Phonetic** | **Local CTC Phoneme Scorer (`wav2vec2-phoneme` ONNX)** via `@huggingface/transformers` (WebGPU → WASM) | **100% Local in Chrome Web Worker** ($0, offline) | **Zero** (predicts raw IPA phonemes frame-by-frame; never "fixes" mispronunciations) | Advanced learners drilling exact pronunciation, minimal pairs (*think/sink*), and Japanese mora length/pitch. |

---

## 2. Target Architecture (MV3-Compliant Local AI Worker)

To keep the UI smooth and obey Chrome's strict **MV3 No Remotely Hosted Code (RHC)** policy:

1. **Local ONNX Runtime Bundling (No CDN Scripts):** Bundle `onnxruntime-web`'s `.wasm` and `.mjs` files inside `dist-extension/ort/` and point Transformers.js to `chrome.runtime.getURL('ort/')`.
2. **On-Demand Model Weight Caching (Small `.zip` Size):** Never pack 100+ MB model weights into the Chrome Web Store `.zip`. When a user selects **Medium** or **Hard** for the first time, download the quantized ONNX weights (~75 MB for Whisper-base `q8`; ~95 MB for Wav2Vec2-Phoneme `q8`) directly from Hugging Face and cache them permanently in Chrome's **Cache Storage** (protected by our existing `"unlimitedStorage"` permission).
3. **WebGPU First, WASM Fallback:** Automatically detect `navigator.gpu` inside the Web Worker — use **WebGPU** for near-instant inference on modern Macs/PCs, falling back seamlessly to **WASM** when WebGPU is unavailable.

```mermaid
flowchart TD
    UI["AI Shadowing Practice Drawer\n(Easy / Medium / Hard Selector)"] --> Mode{"Selected Difficulty?"}

    Mode -->|"Easy (Supportive)"| Easy["liveAsrClient.ts\n(Direct WSS -> Gemini Live API)"]
    Mode -->|"Medium (Honest)"| Med["localAsrClient.ts -> localAsr.worker.js\n(Whisper-base q8 via WebGPU/WASM)"]
    Mode -->|"Hard (Strict Phonetic)"| Hard["localAsrClient.ts -> localAsr.worker.js\n(Wav2Vec2-Phoneme CTC via WebGPU/WASM)"]

    subgraph Worker["MV3 Static Web Worker (workers/localAsr.worker.js)"]
        ORT["Bundled ONNX Runtime (dist-extension/ort/)"]
        Cache["Browser Cache Storage\n(On-demand ONNX Weights)"]
        ORT <--> Cache
    end

    Med --> Worker
    Hard --> Worker

    Easy --> Eval["Acoustics Web Worker + PerformanceReport\n(4-Pillar Score + Word/Phoneme Diff)"]
    Med -->|"Transcript + Word Confidence"| Eval
    Hard -->|"Raw Spoken IPA + Phoneme Error Rate (PER)"| Eval
```

---

## 3. UI/UX Design (Gamified Selector & Model Download UX)

### 3.1 Difficulty Selector Inside the AI Shadowing Practice Drawer
Add a clean, segmented 3-pill selector (`Easy` | `Medium` | `Hard`) directly inside `ShadowingStudio.tsx` right next to the Listen & Repeat / Simultaneous mode selector, using EchoLearning's Obsidian Studio palette:

- **Easy** (Electric Cyan `#00e5ff`) — *"Live AI · Forgiving"*
- **Medium** (Neon Lime `#c2ff77`) — *"Local Whisper · Honest"*
- **Hard** (Coral Rose `#ffb1c4`) — *"Phoneme CTC · Strict"*

All labels, tooltips, download states, and descriptions will be fully localized in all **4 languages** (`en`, `ja`, `zh-Hant`, `zh-Hans`) via `src/i18n/translations.ts`.

### 3.2 First-Time Model Download Experience (Medium & Hard Modes)
- If the user picks **Medium** or **Hard** and the ONNX model isn't cached yet:
  - Display a compact inline card inside the drawer: *"One-time local AI download (~75 MB) — runs 100% privately in Chrome, works offline."* with a **Download & Activate** button and a live progress bar (`0% → 100%`).
  - Once cached, subsequent sessions load in ~1–2 seconds with a **"Ready Offline"** badge.
- In **Settings → Local Browser Storage & Backup (`StorageMeterCard.tsx`)**, show cached local AI model size and add a **"Clear Local AI Models"** button so users can reclaim disk space anytime.

### 3.3 Near-Live Visualization Across All 3 Modes
- **Easy Mode:** Real-time streaming text from Gemini Live inside the sticky Interactive Video Player visualizer.
- **Medium Mode:** Every ~2.0 seconds of active speech, sends the rolling 16 kHz PCM window to `localAsr.worker.js` for near-live captions in the Interactive Video Player, then runs a full clean pass on Stop with token-level confidence scores.
- **Hard Mode:** Shows live voice waveform + chunked IPA phoneme preview while speaking, then runs full-clip `wav2vec2-phoneme` CTC decoding on Stop and displays a **Spoken IPA vs. Target IPA** comparison badge in `PerformanceReport.tsx`!

---

## 4. Technical Design & Codebase Changes

### 4.1 Manifest V3 & Build Changes
1. **`public/extension/manifest.json`:**
   - Add MV3-compliant WASM CSP (allows local `.wasm` compilation without enabling JS `eval`):
     ```json
     "content_security_policy": {
       "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"
     }
     ```
   - Add Hugging Face weight-download origins to `optional_host_permissions` (or `host_permissions` if requested upfront — see Section 6 Decision #1):
     - `https://huggingface.co/*`
     - `https://cdn-lfs.hf.co/*`
     - `https://cdn-lfs-us-1.hf.co/*`
     - `https://cas-bridge.xethub.hf.co/*`
2. **`package.json` & `scripts/build-extension.mjs`:**
   - Install `@huggingface/transformers` (v3).
   - Add a build step copying `node_modules/onnxruntime-web/dist/ort-wasm*.{wasm,mjs}` into `dist-extension/ort/`.
   - Emit `src/workers/localAsr.worker.ts` as a standalone static file at `dist-extension/workers/localAsr.worker.js` (zero `blob:` URLs).
   - Update `scripts/package-extension.mjs` hygiene checks to allow local `ort/*.wasm` while still banning remote CDNs (`jsdelivr`, `unpkg`, `fonts.googleapis.com`, `iframe_api`).

### 4.2 New & Modified Source Modules

| File | Action | Responsibility |
| :--- | :--- | :--- |
| `src/types.ts` | Modify | Add `ShadowingDifficulty = 'easy' \| 'medium' \| 'hard'`, `PhonemeComparisonResult` (`targetIpa`, `spokenIpa`, `phonemeAccuracy`), and optional `difficulty` field on `ShadowingAssessmentReport`. |
| `src/workers/localAsr.worker.ts` | **New** | Dedicated MV3 Web Worker hosting `@huggingface/transformers` pipelines: `onnx-community/whisper-base` (`dtype: 'q8'`, WebGPU→WASM) for Medium, and `onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX` (or `qnighy/wav2vec2-xlsr-53-espeak-cv-ft-ONNX` multilingual IPA) for Hard. Configures `env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('ort/')` and emits download progress events. |
| `src/workers/localAsrClient.ts` | **New** | Typed Promise + streaming controller wrapping `localAsr.worker.js` (model cache status check, download progress callbacks, 2s rolling chunk transcription, full-clip final pass, cancel/unload). |
| `src/utils/phonetics.ts` | **New** | Pure-TypeScript phoneme alignment engine: converts Japanese Hiragana/Katakana readings (`token.reading`) deterministically to IPA moras, normalizes English `token.ipa` (with lightweight fallback phonemizer), and computes **Phoneme Error Rate (PER)** via Levenshtein distance over IPA symbols. |
| `src/services/acousticsBrowser.ts` | Modify | Accept optional `wordConfidences` (from Medium Mode Whisper) and `phonemeComparison` (from Hard Mode CTC) so low-confidence words are marked `stt_uncertain` and Hard Mode's **Pronunciation** pillar directly reflects true Phoneme Accuracy (0–100). |
| `src/services/extensionDb.ts` | Modify | Persist `shadowingDifficulty: 'easy' \| 'medium' \| 'hard'` (default `'easy'`) in `chrome.storage.local`, and add cache-inspection / clear-models helpers for Cache Storage (`transformers-cache`). |
| `src/components/ShadowingStudio.tsx` | Modify | Add the gamified **Easy / Medium / Hard** toggle UI, inline first-time model download progress bar, and route recording/evaluation to `liveAsrClient` (Easy), `localAsrClient('whisper')` (Medium), or `localAsrClient('phoneme')` (Hard). |
| `src/components/PerformanceReport.tsx` | Modify | Show difficulty badge (`Easy` / `Medium` / `Hard`) on the report header; in Hard Mode, render the **Spoken IPA vs. Target IPA** phoneme diff strip so learners see *exact* sound mismatches. |
| `src/components/StorageMeterCard.tsx` | Modify | Display cached Local AI Model size and add a **"Clear Local AI Models"** button. |
| `src/i18n/translations.ts` | Modify | Add all 4-language (`en`, `ja`, `zh-Hant`, `zh-Hans`) strings for Easy/Medium/Hard mode names, descriptions, download progress, and IPA phoneme report labels. |

---

## 5. Phased Implementation Roadmap

| Phase | Scope | Verification Criteria | Est. Effort |
| :--- | :--- | :--- | :---: |
| **Phase A: MV3 ONNX/WASM Runtime & Worker Scaffold** | Add `@huggingface/transformers`, update `manifest.json` (`'wasm-unsafe-eval'` + HF permissions), copy local `ort/` files in `build-extension.mjs`, build `localAsr.worker.ts` + `localAsrClient.ts`. | `npm run build:extension` & `package:extension` pass; Worker initializes ONNX runtime in real Chrome with 0 CSP/RHC errors. | 1–2 days |
| **Phase B: Medium Mode (Local Whisper-base `q8`)** | Implement chunked near-live Whisper + full-clip final pass with token confidence extraction; wire into `acousticsBrowser.ts` word-diff. | Real 16 kHz EN & JA WAV fixtures transcribe locally in Chrome with WebGPU/WASM fallback and flag low-confidence words. | 2–3 days |
| **Phase C: Hard Mode (Local CTC Phoneme Scorer)** | Implement `wav2vec2-phoneme` pipeline in `localAsr.worker.ts` + `src/utils/phonetics.ts` (EN IPA + JA Kana→IPA + PER Levenshtein scorer). | Unit tests verify Kana→IPA and PER scoring; Hard Mode detects deliberate mispronunciations (*think→sink*, short vs. long JA vowels) without auto-correcting. | 2–3 days |
| **Phase D: Gamified UI, 4-Language i18n & Storage Controls** | Build Easy/Medium/Hard toggle in `ShadowingStudio.tsx`, download progress bar, Spoken vs. Target IPA strip in `PerformanceReport.tsx`, model cache cleanup in `StorageMeterCard.tsx`, and 4-language translations. | Live Chrome test across all 4 locales at `380px` width; 0px overflow; 0 console/CSP errors; `README.md` updated. | 1–2 days |

---

## 6. Key Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| **WASM bundle increases `.zip` size** | Copy only the required `ort-wasm-simd-threaded.jsep.{wasm,mjs}` files (~10–12 MB compressed), keeping the extension `.zip` well under Chrome Web Store's 2 GB limit while downloading model weights on demand. |
| **Slow inference on older laptops without WebGPU** | Default to `q8` quantized weights, automatically detect WebGPU with WASM fallback, and offer a lightweight `whisper-tiny` fallback option if a device lacks WebGPU. |
| **Japanese IPA mapping nuances in Hard Mode** | Use deterministic Hiragana/Katakana → IPA mora mapping from `token.reading` (which Gemini already generates for every Japanese segment!) and normalize allophones (e.g., `ɾ`/`r`, `ɸ`/`h`) so legitimate native variation isn't unfairly penalized. |
| **Chrome Web Store Permission Warning on Update** | Use `optional_host_permissions` for Hugging Face model weight domains, requesting permission only when the user first clicks **"Download Local AI Model"** for Medium or Hard Mode — so existing Easy Mode users see zero permission prompts. |
