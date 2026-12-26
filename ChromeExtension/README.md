# EchoLearning — YouTube Shadowing & Pronunciation Coach (`v2.0.0`)

**Master spoken English and Japanese directly beside any YouTube video inside Chrome's Side Panel — 100% free, local-first, and powered by your own Google Gemini API key.**

[![Version 2.0.0](https://img.shields.io/badge/Version-2.0.0-00E5FF?style=flat-square)](public/extension/manifest.json)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest_V3_(116%2B)-4285F4?style=flat-square&logo=googlechrome)](public/extension/manifest.json)
[![BYOK Privacy](https://img.shields.io/badge/Privacy-BYOK_Local--First-10B981?style=flat-square)](doc/PRIVACY_POLICY.md)
[![Google Gemini](https://img.shields.io/badge/AI-Google_AI_Studio_Gemini-1A73E8?style=flat-square&logo=google)](https://aistudio.google.com/apikey)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg?style=flat-square)](#license)

EchoLearning turns real YouTube videos into interactive **speech shadowing** and **active comprehension** lessons. Listen to native speakers, repeat along in real time to build rhythm and clarity, toggle offline Japanese Furigana and translations on demand, and wrap up with a quick voice or text **Interactive Q&A** check to confirm you truly understood the video.

Whether you are a language learner practicing every day or a developer building and packaging the Chrome Extension, this guide walks you through everything step by step.

---

## Table of Contents

- [What's New in v2.0.0](#whats-new-in-v200)
- [Overview & Key Features](#overview--key-features)
- [How EchoLearning Works](#how-echolearning-works)
  - [Extension Architecture Beside YouTube](#extension-architecture-beside-youtube)
  - [3-Tier Subtitle Pipeline & Auto-Downgrade](#3-tier-subtitle-pipeline--auto-downgrade)
  - [First-Time Learner Journey](#first-time-learner-journey)
- [Step-by-Step User's Guide](#step-by-step-users-guide)
  - [1. Installing the Chrome Extension](#1-installing-the-chrome-extension)
  - [2. Try the Built-In Demo Lesson (No API Key Needed)](#2-try-the-built-in-demo-lesson-no-api-key-needed)
  - [3. Getting & Entering Your Free Gemini API Key (BYOK)](#3-getting--entering-your-free-gemini-api-key-byok)
  - [4. Enabling Microphone Access](#4-enabling-microphone-access)
  - [5. Practicing Beside YouTube](#5-practicing-beside-youtube)
  - [6. Running an Interactive Q&A Session](#6-running-an-interactive-qa-session)
  - [7. Managing Local Storage, Vocabulary & Backups](#7-managing-local-storage-vocabulary--backups)
- [Privacy & Security Explained Simply](#privacy--security-explained-simply)
- [Developer & Chrome Web Store Packaging Guide](#developer--chrome-web-store-packaging-guide)
  - [Storage Schema & Backup Compatibility](#storage-schema--backup-compatibility)
  - [Verified Offline Commands](#verified-offline-commands)
  - [Opt-In Subtitle Model Benchmark Script](#opt-in-subtitle-model-benchmark-script)
  - [Gemini Model Routing](#gemini-model-routing)
  - [Local SenseVoice-Small (INT8) Specification](#local-sensevoice-small-int8-specification)
  - [Chrome Web Store Assets (`store-assets/`)](#chrome-web-store-assets-store-assets)
  - [Manual Browser Checks Pending](#manual-browser-checks-pending)
- [Troubleshooting FAQ](#troubleshooting-faq)
- [License](#license)

---

## What's New in v2.0.0

Version `2.0.0` (`release/echolearning-extension-v2.0.0.zip`, `30,100.9 KB` / `~29.4 MB`) is a zero-new-permission upgrade focused on **saving free-tier API quota**, **bulletproof YouTube caption extraction**, **faster and more honest accumulating local speech recognition**, **long 30–40 minute sessions**, and **active comprehension Q&A**.

1. **3-Tier Subtitle Generation, MV3 `MAIN`-World Caption Bridge & Bilingual Reader**
   - **`Local` (Zero Gemini Quota):** Extracts YouTube captions with **0 Gemini calls**, generates instant 100% offline Japanese **Furigana** using bundled `lindera-wasm-web-ipadic`, and optionally leverages Chrome's built-in **`Translator`** API and **Gemini Nano** (`LanguageModel`) when available on your device.
   - **`Balanced` *(Default)*:** Uses `gemini-3.5-flash-lite` in **1-pass paragraph-window JSON** batches (`10–15` cues + `1–2` overlap cues) with automatic `HTTP 404` fallback to `gemini-3.1-flash-lite` and **`4×` `HTTP 503` retry stepping down `Balanced → Local`** (without blaming `gemini-4-hydrogen`). For Japanese, `gemini-3.5-flash-lite` focuses **exclusively** on subtitle correction and translation—never inserting inline furigana into `text` (defensively enforced by `stripInlineFuriganaFromText`)—while above-Kanji ruby readings are generated deterministically by bundled **Lindera IPADIC WASM**.
   - **`High Accuracy`:** Runs a multimodal audio scan with `gemini-4-hydrogen` (**`medium` thinking only**—the high-thinking selector has been removed for cleaner UX and predictable latency; recommended when a video has no usable YouTube captions—EchoLearning automatically checks captions via `YT_CMD_CHECK_CAPTIONS` and shows a hint).
   - **MV3 `world: "MAIN"` YouTube Caption Bridge (`content/youtubeMainBridge.js`):** Runs natively in YouTube's page origin (`run_at: "document_start"`, Chrome 116+, zero new permissions) so InnerTube `ANDROID → IOS` (`credentials: 'omit'`) requests avoid `Origin: chrome-extension://` `HTTP 403` errors and bypass YouTube's `&exp=xpe` Web POT gate (`0`-byte responses). Also detects orphaned content scripts after extension reloads (`isReceivingEndMissing`) and auto-reloads stale YouTube tabs once (`reloadIfStale`).
   - **Clean Model-Name Source Tags:** Lesson titles display concise source tags such as `gemini-3.5-flash-lite (JA)`, `YouTube Subtitle (EN)`, or `gemini-4-hydrogen medium thinking (JA)` instead of noisy fallback banners. A dismissible pill appears only on live `429`/`503` downgrade or when prompting to download the offline Translator pack.
   - **Automatic Step-Down:** If you hit a free-tier rate limit (`429`), EchoLearning smoothly steps down **`High Accuracy → Balanced → Local`** (and **`Balanced → Local`** on `4×` `503` unavailability) with a dismissible status pill instead of failing.
   - **Independent Bilingual Reader Toggles:** Turn **Furigana** (Japanese) and **Translation** ON or OFF independently. Translations render in a crisp, readable **`15px`** muted line positioned cleanly between **`11px` Furigana** and **`17px–18px` transcript text**. Toggling **Translation ON** or switching your interface language translates missing lines on demand and caches them in IndexedDB (`materials.translations`) so reloading costs **0 network calls**.

2. **Upgraded Local Shadowing (`SenseVoice-Small INT8`), Live Accumulation & 30–40 Minute Sessions**
   - Replaces `whisper-base (q8)` with **`SenseVoice-Small (INT8)`** (`DennisHuang648/SenseVoiceSmall-onnx`, ~230 MB cached in `echo-sensevoice-cache` on first opt-in download) running directly on `onnxruntime-web` (`dist-extension/ort/`).
   - **Accumulating Live Transcript (`LocalAsrLiveAccumulator`):** Commits finalized speech slices at low-energy silence boundaries (`5.0–8.5 s`), deduplicates small boundary overlaps, and preserves all earlier recognized sentences in real time across scrollable live preview panels (both compact player bar and full preview card) instead of overwriting a 6-second window.
   - **Serialized single-flight worker queue** (eliminating `"Session already started"` races), cached model **pre-warming**, and **smart worker recycling** (`> 120 s` sessions or component unmount).
   - **Strict language locking (`en` / `ja`)** and **`woitn` (without inverse text normalization)** literal decoding so mispronunciations aren't quietly auto-corrected.
   - Returns **raw CTC peak softmax word confidences** to highlight shaky words.
   - Reliable mic capture using **`echo-pcm-capture`** AudioWorklet (with **`ScriptProcessorNode` fallback** and permission-specific **Open Mic Setup** shortcut on denial).
   - Built for long videos: **streaming IndexedDB `pcm_chunks`**, energy/silence **VAD chunking (`<= 25 s`)**, strict tensor disposal, **`MAX_SESSION_ROLLOVERS = 40`** for Cloud Live Simultaneous mode, and automatic **telemetry-based coaching** (with low-confidence flags) whenever recordings exceed **`300 s`** or **`10 MiB`**.

3. **Interactive Q&A Session (`Shadowing Report` | `Q&A Report` Tabs + Studio Header Trigger)**
   - Launch a **2-call comprehension interview** either after shadowing inside the **Evaluation Report** or straight from the **Studio header**.
   - **Scoped strictly to your selected/shadowed segments** with **dynamic question count** (`1` question per `2` minutes, **`1–10` max**—no manual `5 / 8 / 10` picker).
   - **Live Answer Transcription (Editable Review):** In Voice mode, EchoLearning streams real-time accumulating speech (**Gemini Live** in Regular Mode, or **`LocalAsrLiveAccumulator` SenseVoice** when Hard Mode weights are cached) directly into an **editable `<textarea>`** with elapsed timer so you can review or refine your answer before submitting while keeping voice fluency telemetry intact.
   - **Voice playback** reuses your local `tts_cache` (0 API calls on replay) with automatic **Web Speech `speechSynthesis`** fallback when offline or rate-limited.
   - **Segment-Bounded Playback (`Listen to the content` & Q&A Report):** Both **`Listen to the content`** (replacing `"Peek at transcript"`) and each Q&A Report card's **`MM:SS – MM:SS`** button jump YouTube directly to the exact cited `sourceSegmentIds` and **auto-pause at the end of the answer segment**—protected by seek-settle range guarding (`rangeGuardUtils.ts`) and multi-tab `videoId` relay routing.
   - Answer in your **locked target language by voice** (or switch to **Type Answer**) and get scored on a **4-pillar rubric**:
     - **Voice answers:** `30%` Comprehension & Recall · `30%` Accuracy & Completeness · `20%` Expression · `20%` Confidence & Fluency
     - **Text-only answers:** Auto-renormalized to `37.5%` · `37.5%` · `25%` · `N/A`

---

## Overview & Key Features

- **YouTube Side Panel Companion:** Stays open right beside `youtube.com/watch`, `/shorts/`, and `/live/` videos. Auto-pauses during pre-roll ads, redirects your YouTube tab when opening a saved lesson, and pauses autoplay at the end of a video so recommended clips don't interrupt practice.
- **4-Language Interface (`en`, `ja`, `zh_TW`, `zh_CN`):** Switch the Studio, navigation, dictionary, reports, settings, `_locales` store metadata, and microphone setup page between English, Japanese, Traditional Chinese, and Simplified Chinese.
- **Single-Column Obsidian Studio & Foldable Practice Drawer:** Flows cleanly top to bottom (**Video Title → Interactive Video Player → Transcript Reader → Evaluation Report**). The **AI Shadowing Practice** drawer auto-folds when you record so the transcript stays clear while a live waveform visualizer, timer, live preview, and **Stop** button stay pinned in the sticky player.
- **Interactive Transcripts & Bilingual Controls:** Click any line to jump, loop tricky phrases, adjust speed (`0.75x`, `0.85x`, `1.0x`, `1.25x`), and independently toggle **Furigana** and **Translation**.
- **Contextual Dictionary & Cached Pronunciation (TTS):** Click any English or Japanese word for IPA or pitch accent, contextual meaning, usage examples, and locally cached spoken audio.
- **2-Level Shadowing Modes (`Regular` / `Hard`):**
  - **Regular Mode (`Live AI · Supportive`):** Real-time **Google Gemini Live** ASR with optional **Strict Literal Recognition** pass (`temperature: 0`, enabled by default).
  - **Hard Mode (`Local SenseVoice · Honest`):** Runs **`SenseVoice-Small (INT8)`** 100% locally via `onnxruntime-web` (WebGPU with WASM fallback) after a one-time opt-in download, returning literal `woitn` transcripts and raw CTC word confidences.
- **4-Pillar Local Acoustic Scoring + Pitch Contour:** A background Web Worker analyzes **Content Accuracy**, **Pronunciation Clarity**, **Fluency & Pacing**, and **Prosody & Intonation** (48-bar pitch contour graph) with validation gates for silent or short takes.
- **Interactive Comprehension Q&A:** Test recall across your selected/shadowed scope with dynamic question counts (**`1–10`**, ~1 per 2 minutes), real-time live voice transcription inside an editable answer field (or **Type Answer**), segment-bounded **`MM:SS – MM:SS`** auto-pausing audio playback, and collapsible feedback cards saved to history.
- **Vocabulary Vault, Anki CSV & JSON Backups:** Save words, export Anki CSV flashcards, and back up or restore your study library as a `schemaVersion: 2` JSON file.
- **Built-In Offline Demo Lesson:** Try Japanese and English shadowing, Furigana, offline dictionary lookups, and local acoustic scoring immediately—no API key required.

---

## How EchoLearning Works

### Extension Architecture Beside YouTube

EchoLearning uses Chrome's **MV3 (Manifest V3)** architecture with zero backend servers. All scripts, fonts, ONNX Runtime WebAssembly, and Japanese morphological dictionary files are bundled locally inside the extension.

```mermaid
flowchart TD
    YT["YouTube Tab (youtube.com)"] <-->|"Playback sync, seek-settle range guard & ad detection"| Bridge["Isolated YouTube Bridge (content/youtubeBridge.js)"]
    YT <-->|"Page-origin InnerTube ANDROID/IOS (exp=xpe safe)"| MainBridge["MAIN-World Caption Bridge (content/youtubeMainBridge.js)"]
    Bridge <-->|"postMessage protocol (mainBridgeProtocol.ts)"| MainBridge
    Bridge <-->|"Relay messages (videoId-targeted)"| BG["Background Service Worker (background.js)"]
    BG <-->|"Video state, seek, reloadIfStale & captions"| SP["EchoLearning Side Panel (sidepanel.html)"]

    SP -->|"4-pillar DSP scoring"| Acoustics["Acoustics Worker (acoustics.worker.js)"]
    SP -->|"Offline Japanese Furigana"| Furigana["Furigana Worker (furigana.worker.js + lindera-wasm)"]
    SP -->|"Hard Mode SenseVoice INT8 + LocalAsrLiveAccumulator"| AsrWorker["Local ASR Worker (localAsr.worker.js + ort/)"]
    SP -->|"Translator, Nano & Web Speech"| LocalAI["Local AI Wrapper (localAiService.ts)"]

    AsrWorker -.->|"Optional 1-time opt-in fetch"| HF["Hugging Face (optional_host_permissions)"]
    AsrWorker -->|"Weights cached offline"| SenseCache["Cache Storage (echo-sensevoice-cache)"]
    SP <-->|"Lessons, Vault, History & pcm_chunks"| IDB["IndexedDB (echolearning_ext_v1 v2)"]
    SP <-->|"Direct HTTPS / WSS (BYOK)"| Gemini["Google Gemini API"]
```

### 3-Tier Subtitle Pipeline & Auto-Downgrade

```mermaid
flowchart TD
    Start["Click Generate Lesson"] --> Check["Probe YouTube Captions (YT_CMD_CHECK_CAPTIONS)"]
    Check --> CapBridge["MAIN-World Bridge (Origin: youtube.com, POT-gated ANDROID->IOS, reloadIfStale)"]
    CapBridge --> Tier{"Selected Quality Tier"}

    Tier -->|"High Accuracy"| High["gemini-4-hydrogen Multimodal Audio Scan (medium thinking)"]
    High -->|"HTTP 429 Quota"| StepBal["Status Pill: High -> Balanced"]
    High -->|"HTTP 503 Unavailable (4 retries)"| FallbackCap["Caption Fallback Notice"]
    StepBal --> Balanced

    Tier -->|"Balanced (Default)"| Balanced["YouTube Captions + 1-Pass JSON (10-15 cues + overlap)"]
    Balanced --> Model["gemini-3.5-flash-lite (404 -> gemini-3.1-flash-lite, no inline furigana)"]
    Model -->|"JA Ruby"| LinderaBal["stripInlineFuriganaFromText + Bundled Lindera IPADIC"]
    Model -->|"HTTP 429 Quota / 4x HTTP 503"| StepLoc["Status Pill: Fallback to Local YouTube Subtitle"]
    StepLoc --> Local

    Tier -->|"Local (0 Gemini Calls)"| Local["YouTube Captions Only"]
    Local --> Nano["Optional Gemini Nano Cleanup (6-8 cues)"]
    Nano --> Lindera["Bundled Lindera IPADIC -> Offline Furigana"]
    Lindera --> Trans["Chrome Translator API (if available)"]

    High --> Save["Save Material + Cached Translations in IndexedDB"]
    LinderaBal --> Save
    FallbackCap --> Save
    Trans --> Save
```

### First-Time Learner Journey

```mermaid
flowchart TD
    Install["Install EchoLearning v2.0.0"] --> Open["Click Toolbar Icon to Open Side Panel"]
    Open --> Choice{"Have a Gemini API Key?"}
    Choice -->|"Try first without a key"| Demo["Click 'Try Demo Lesson (No Key Needed)'"]
    Demo --> DemoExplore["Explore Furigana, Offline Dictionary & Local Scoring"]
    Choice -->|"Ready for any YouTube video"| Key["Get Free Key at Google AI Studio (BYOK)"]
    Key --> Verify["Paste Key in Setup -> Click 'Verify & Save'"]
    Verify --> Mic["Allow Microphone Access (mic-setup.html)"]
    Mic --> Watch["Pick Local / Balanced / High Accuracy & Generate"]
    Watch --> Practice["Shadow, Toggle Bilingual Reader & Run Interactive Q&A"]
```

---

## Step-by-Step User's Guide

### 1. Installing the Chrome Extension

EchoLearning runs on **desktop Chromium browsers** (Google Chrome 116+, Microsoft Edge, Brave, or Arc). Mobile browsers do not support Chrome Side Panel extensions.

#### Option A: Chrome Web Store *(Recommended for Learners)*
1. Visit the EchoLearning listing on the Chrome Web Store and click **Add to Chrome**.
2. Click the **puzzle-piece Extensions icon** in Chrome's toolbar and **pin EchoLearning**.

#### Option B: Load Unpacked Locally *(For Testers & Developers)*
1. Build the extension locally (see [Verified Offline Commands](#verified-offline-commands)) to generate `dist-extension/`.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `dist-extension/` folder.

---

### 2. Try the Built-In Demo Lesson (No API Key Needed)

1. Click the **EchoLearning** icon in your Chrome toolbar to open the Side Panel.
2. On the welcome card, click **Try Demo Lesson (No Key Needed)** (or **English Demo**).
3. Click any highlighted word (such as `毎朝`) to open the offline **Contextual Dictionary**.
4. Tap the **AI Shadowing Practice** tab on the right edge, choose **Regular** or **Hard**, and record a sentence to see the 4-pillar score, pitch contour, and **1-1-1 Phrase-Build Retry Drill**.

---

### 3. Getting & Entering Your Free Gemini API Key (BYOK)

To unlock cloud tiers and coaching for any YouTube video, EchoLearning uses **BYOK (Bring Your Own Key)**—no subscriptions, accounts, or middleman servers.

1. Open [Google AI Studio](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Click **Create API key** (the free tier requires no credit card).
3. Copy your key (`AIzaSy...`).
4. Paste it into **Gemini API Key** in the Side Panel (welcome card or **Settings**) and click **Verify & Save**.
5. *(Optional)* Expand **Advanced Model Selector** to customize any model slot, including the new **`subtitleLite`** slot (default: `gemini-3.5-flash-lite`).

---

### 4. Enabling Microphone Access

Chrome's Side Panel cannot always display the browser's microphone permission prompt directly, so EchoLearning opens a one-time helper page (`mic-setup.html`):

1. Start your first recording—if mic permission isn't granted yet, **Microphone Setup** opens in a new tab.
2. Click **Allow Microphone** and choose **Allow** in Chrome's prompt.
3. The tab closes automatically and recording works seamlessly in the Side Panel.

---

### 5. Practicing Beside YouTube

1. *(Optional)* Select your interface language (**English**, **日本語**, **繁體中文**, or **简体中文**) in the top bar.
2. Open any English or Japanese video on `youtube.com` (`watch`, `shorts`, or `live`).
3. Choose your **Subtitle Quality Tier** (`Local` · `Balanced` · `High Accuracy`) on the active video banner.
   - If the video has **no usable YouTube captions**, EchoLearning shows a gentle hint recommending **`High Accuracy`**.
4. Click **Generate** to open the single-column **Studio**.
5. In the **Transcript Reader** header, toggle **Furigana** (Japanese only) and **Translation** ON or OFF independently. When Translation is turned ON (or when you switch interface language), missing translations are generated on demand and cached in IndexedDB.
6. Open the foldable **AI Shadowing Practice** drawer, pick **Regular** (*Live AI · Supportive*) or **Hard** (*Local SenseVoice · Honest*):
   - First time using **Hard Mode**: click **Download & Activate** and approve the one-time Hugging Face permission to cache `SenseVoice-Small (INT8)` (~230 MB) in `echo-sensevoice-cache`. Afterward, it runs **100% offline**.
   - **Listen and repeat:** Play one sentence, auto-pause, click **Record Yourself** (or **Record Immediately**), and review your 4-pillar score, word-level confidences, and coaching.
   - **Simultaneous:** Shadow continuously alongside the video (wear headphones). In Cloud Live mode, EchoLearning supports up to **40 automatic session rollovers** (~30–40 min sessions).
   - For recordings longer than **`300 s`** or **`10 MiB`**, EchoLearning automatically switches to **telemetry coaching** using your transcript, SenseVoice low-confidence flags, and aggregated DSP metrics instead of sending a giant raw audio file.

---

### 6. Running an Interactive Q&A Session

1. After finishing a shadowing take, open the **Evaluation Report** and switch to the **`Q&A Report`** tab—or click the **Interactive Q&A** button directly in the **Studio header**.
2. Click **Start Interactive Q&A**—EchoLearning automatically sizes the session to your **selected/shadowed segments** (`1` question per `2` minutes, **`1–10` max**).
3. All questions are generated in **one call** (Cloud `subtitleLite`, or local Gemini Nano when offline/rate-limited) with zero AI wait between turns.
4. Listen to each question (replayed from `tts_cache` or **Web Speech `speechSynthesis`** fallback), click **`Listen to the content`** anytime to jump YouTube to the exact cited answer segment (`sourceSegmentIds`, auto-pausing at the end), then answer in the video's language using your **microphone** (live accumulating **Gemini Live** or cached **SenseVoice** transcript inside an editable answer field before submitting) or the **Type Answer** toggle.
5. At the end, EchoLearning evaluates all answers in **one call**, displays your **4-pillar rubric score** (marking Confidence & Fluency as `N/A` and re-normalizing weights to `37.5% / 37.5% / 25%` if you typed all answers), and gives collapsible `Q1–QN` feedback cards with segment-bounded **`MM:SS – MM:SS`** auto-pausing YouTube playback buttons.

---

### 7. Managing Local Storage, Vocabulary & Backups

Open **Vocabulary**, **History**, or **Settings** in the Side Panel to manage your local data:

- **Storage Meter (`StorageMeterCard`):** Tracks IndexedDB usage and cached local AI model weights.
- **Clear TTS & Dictionary Cache:** Reclaims space from cached audio and definitions while keeping lessons, vocabulary, and history safe.
- **Clear Local AI Models:** Removes cached `SenseVoice-Small (INT8)` weights (`echo-sensevoice-cache`) and any leftover legacy Whisper cache without touching your study records.
- **Anki CSV Export:** Export your Vocabulary Vault directly for Anki flashcards.
- **JSON Backup & Restore:** Download or restore a `schemaVersion: 2` JSON backup. Older v1/v2 backups remain compatible, and completed `qaReport` / `translations` data are preserved. Temporary `pcm_chunks` are never included in backups.

---

## Privacy & Security Explained Simply

| Protection | What It Means in Plain English |
| :--- | :--- |
| **`TRUSTED_CONTEXTS` Key Isolation** | Your Gemini API key is stored in `chrome.storage.local` with `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`. Webpage scripts (including YouTube) can never read it. |
| **Zero EchoLearning Servers** | There is no EchoLearning backend, account login, or analytics tracker. Requests go directly from Chrome to `https://generativelanguage.googleapis.com/*`. |
| **100% Local IndexedDB Storage** | Lessons, translations, vocabulary, Q&A reports, and voice recordings stay inside `echolearning_ext_v1` (protected by `unlimitedStorage`). |
| **Zero New Chrome Permissions** | v2.0.0 keeps the exact same minimal permissions (`sidePanel`, `storage`, `unlimitedStorage`) and CSP (`script-src 'self' 'wasm-unsafe-eval'; object-src 'self';`). Never requests `tabs`, `activeTab`, `cookies`, `webRequest`, or `<all_urls>`. |
| **Opt-In Local Model Downloads** | `https://huggingface.co/*` and `https://*.hf.co/*` stay under `optional_host_permissions`. Chrome asks only when you opt in to download `SenseVoice-Small (INT8)`. Offline Japanese Furigana (`lindera-wasm-web-ipadic`) is bundled inside the extension and makes zero network requests. |

For full details, see [doc/PRIVACY_POLICY.md](doc/PRIVACY_POLICY.md) and [store-assets/privacy-policy.html](store-assets/privacy-policy.html).

---

## Developer & Chrome Web Store Packaging Guide

### Storage Schema & Backup Compatibility

IndexedDB `echolearning_ext_v1` was upgraded additively from version **`1` → `2`** in [src/services/extensionDb.ts](src/services/extensionDb.ts) (7 object stores total):

| Object Store | Key Path | Purpose |
| :--- | :--- | :--- |
| `materials` | `videoId` | Saved lessons, segments, and cached per-locale `translations` map |
| `vocabulary` | `id` | Saved Vocabulary Vault items (indexed by `videoId`, `language`, `createdAt`) |
| `history_reports` | `id` | Shadowing assessments, optional `qaReport`, and optional `sessionKind` (`'shadowing'` \| `'qa_only'`) |
| `dictionary_cache` | `cacheKey` | Cached contextual word definitions |
| `tts_cache` | `cacheKey` | Cached pronunciation & Q&A question TTS audio blobs |
| `audio_recordings` | `recordingId` | Saved learner recording blobs |
| `pcm_chunks` *(New in v2)* | `chunkKey` (`${sessionId}:${seq}`) | Streaming 16 kHz PCM chunks for 30–40 min sessions (indexed by `sessionId`; cleaned on session finish and purged after 24 h) |

Backup exports retain `format: 'echolearning-study'`, `schemaVersion: 2`, and the `10 MiB` import guard. `pcm_chunks` are excluded from exports.

### Verified Offline Commands

Run all commands from `EchoLearning/ChromeExtension/`:

```bash
# 1. Install dependencies
npm install

# 2. Type-check the entire TypeScript codebase (0 errors)
npm run lint

# 3. Run the offline unit, parity, i18n, subtitle-tier, Furigana, Q&A, MAIN-bridge & SenseVoice suite (63/63 passing across 11 files)
npm run test:extension

# 4. Build unpacked MV3 extension -> dist-extension/
npm run build:extension

# 5. Validate manifest, _locales & static hygiene, then package release/echolearning-extension-v2.0.0.zip (30,100.9 KB / ~29.4 MB)
npm run package:extension
```

### Opt-In Subtitle Model Benchmark Script

Compare `gemini-3.5-flash-lite` vs. `gemini-3.1-flash-lite` on local sample captions (requires your own key and uses API quota only when you run it):

```bash
GEMINI_API_KEY=... node scripts/benchmark-subtitle-models.mjs
```

### Gemini Model Routing

Default models in `DEFAULT_EXT_MODELS` ([src/services/extensionDb.ts](src/services/extensionDb.ts)), customizable under **Settings → Advanced Model Selector**:

| Task | Config Key | Default Model | Notes |
| :--- | :--- | :--- | :--- |
| **High Accuracy Subtitles** | `youtube` | `gemini-4-hydrogen` | Multimodal audio scan (4 retries on `503`, fast `429` step-down) |
| **Balanced Subtitles & Q&A** | `subtitleLite` | `gemini-3.5-flash-lite` | 1-pass paragraph-window JSON & 2-call Q&A (`404` fallback → `dictionary`) |
| **Real-Time Shadowing ASR** | `liveAsr` | `gemini-3.5-transcribe-live` | 16 kHz Int16 PCM WebSocket (`MAX_SESSION_ROLLOVERS = 40`) |
| **Post-Recording ASR Fallback** | `transcribe` | `gemini-3.5-transcribe` | Used if live WebSocket disconnects |
| **Contextual Dictionary** | `dictionary` | `gemini-3.1-flash-lite` | Word definitions, IPA/pitch accent, and `404` fallback target |
| **Pronunciation & Q&A TTS** | `tts` | `gemini-3.8-flash-lite-tts` | Cached in `tts_cache` (Web Speech fallback) |
| **Coaching** | `coaching` | `gemini-4-hydrogen` | Native audio (`<= 300 s` / `<= 10 MiB`) or telemetry + low-confidence coaching |

### Local SenseVoice-Small (INT8) Specification

Pinned in [src/services/senseVoiceFrontend.ts](src/services/senseVoiceFrontend.ts):

- **Hugging Face Repo:** `DennisHuang648/SenseVoiceSmall-onnx` (Apache-2.0)
- **Pinned Revision SHA:** `0e0d0a81fe03a27c0d56329ff6fc2dcc3fe01f7e`
- **Cache Storage:** `echo-sensevoice-cache` (legacy `transformers-cache` purged cleanly on clear/switch)
- **Files:** `model_quant.onnx` (`241,216,270` bytes), `am.mvn` (`11,203` bytes), `tokens.json` (`352,064` bytes, 25,055 SentencePiece tokens)
- **Runtime:** Direct `onnxruntime-web` (`1.31.0-dev.20260914-8d85527a0`) in `dist-extension/ort/` (`webgpu` with `wasm` fallback)
- **Inputs / Controls:** `speech` `float32 [1, T_lfr, 560]`, `speech_lengths` `int32 [1]`, `language` `int32 [1]` (`en=4`, `ja=11`, strict lock), `textnorm` `int32 [1]` (`woitn=15` literal decoding)
- **Outputs:** `ctc_logits` `float32 [1, T_lfr + 4, 25055]`, `encoder_out_lens` `int32 [1]` (CTC blank ID `0`; raw frame peak softmax word confidences)

### Chrome Web Store Assets (`store-assets/`)

- [store-assets/CWS_LISTING_COPY_revised.md](store-assets/CWS_LISTING_COPY_revised.md) — Updated v2.0.0 store listing copy
- [store-assets/CWS_LISTING_COPY.md](store-assets/CWS_LISTING_COPY.md) — Baseline store listing copy & permission justifications
- [store-assets/privacy-policy.html](store-assets/privacy-policy.html) — Hosted-ready HTML privacy policy
- `store-assets/small-promo-440x280.png`, `marquee-promo-1400x560.png`, and `screenshot-*.png` (`1280×800`)
- Extension icons in [public/extension/icons/](public/extension/icons/) (`16px`, `32px`, `48px`, `128px`)

### Manual Browser Checks Pending

Offline checks (`npm run lint`, `63/63` unit/stress tests across 11 files, build, and zip hygiene scan) plus live Chromium verification of compiled `content/youtubeMainBridge.js` on `stp5ht7GHac` (`175` manual EN cues) and `5PRNGE_txQ4` (`174` ASR JA cues cross-video) are complete. The following **live browser checks** remain for manual validation before Chrome Web Store submission:

- Live Chrome **`360px` visual audit** (Japanese `<ruby>` Furigana + Translation toggled ON, 3-tier selector, Q&A tabs, and single-card loop).
- Live **`furigana.worker.js`** WASM load inside unpacked Chrome MV3 extension.
- Opt-in live BYOK run of `scripts/benchmark-subtitle-models.mjs`.
- Live **`SenseVoice-Small (INT8)`** download (`echo-sensevoice-cache`) and **CPU-only WASM latency** verification (target: 15 s chunk `< 3 s`, `RTF < 0.2`).
- Live **30–40 minute recording** memory/stability test in Chrome DevTools.
- Final **Chrome Web Store** submission review.

---

## Troubleshooting FAQ

- **Microphone permission is blocked or recording won't start:**
  Open `chrome-extension://<YOUR_EXTENSION_ID>/mic-setup.html` or check `chrome://settings/content/microphone`.
- **EchoLearning doesn't detect my YouTube video:**
  Verify you are on `https://www.youtube.com/watch?v=...`, `/shorts/...`, or `/live/...`. If the extension was reloaded while YouTube was open, refresh the tab once.
- **No captions found warning appears:**
  Some YouTube videos disable captions. Switch the tier selector to **`High Accuracy`** so `gemini-4-hydrogen` scans the video audio directly.
- **I hit a `429` rate limit during subtitle generation:**
  EchoLearning automatically steps down **`High Accuracy → Balanced → Local`**, showing a non-blocking status pill. Cached lessons, offline Lindera Furigana, dictionary entries, and the Demo Lesson continue working with zero quota.
- **How do I free up disk space without losing saved lessons or words?**
  Go to **Settings → Local Browser Storage & Backup** and click **Clear TTS & Dictionary Cache** or **Clear Local AI Models**.
- **Does EchoLearning work on mobile Chrome (iOS/Android)?**
  No. Chrome's Side Panel extension API requires desktop Chromium browsers (Chrome 116+, Edge, Brave, or Arc).

---

## License

EchoLearning is open-source software licensed under the **Apache License 2.0**.
