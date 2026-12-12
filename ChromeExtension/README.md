# EchoLearning — YouTube Shadowing & Pronunciation Coach

**Master spoken English and Japanese directly beside any YouTube video inside Chrome's Side Panel — 100% free, local-first, and powered by your own Google Gemini API key.**

[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest_V3_(116%2B)-4285F4?style=flat-square&logo=googlechrome)](public/extension/manifest.json)
[![BYOK Privacy](https://img.shields.io/badge/Privacy-BYOK_Local--First-10B981?style=flat-square)](doc/PRIVACY_POLICY.md)
[![Google Gemini](https://img.shields.io/badge/AI-Google_AI_Studio_Gemini-1A73E8?style=flat-square&logo=google)](https://aistudio.google.com/apikey)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg?style=flat-square)](#license)

EchoLearning turns real YouTube videos into interactive **speech shadowing** lessons—a proven language-learning technique where you listen to native speakers and repeat along with them in real time to build natural rhythm, pronunciation, and speaking confidence.

Whether you are a language learner looking to practice every day or a developer building and packaging the Chrome Extension, this guide walks you through everything step by step.

---

## Table of Contents

- [Overview & Key Features](#overview--key-features)
- [How EchoLearning Works](#how-echolearning-works)
- [Step-by-Step User's Guide](#step-by-step-users-guide)
  - [1. Installing the Chrome Extension](#1-installing-the-chrome-extension)
  - [2. Try the Built-In Demo Lesson (No API Key Needed)](#2-try-the-built-in-demo-lesson-no-api-key-needed)
  - [3. Getting & Entering Your Free Gemini API Key (BYOK)](#3-getting--entering-your-free-gemini-api-key-byok)
  - [4. Enabling Microphone Access](#4-enabling-microphone-access)
  - [5. Practicing Beside YouTube](#5-practicing-beside-youtube)
  - [6. Managing Local Storage, Vocabulary & Backups](#6-managing-local-storage-vocabulary--backups)
- [Privacy & Security Explained Simply](#privacy--security-explained-simply)
- [Developer & Chrome Web Store Packaging Guide](#developer--chrome-web-store-packaging-guide)
  - [Standalone MV3 Extension Architecture](#standalone-mv3-extension-architecture)
  - [Verified Commands](#verified-commands)
  - [Gemini Model Routing](#gemini-model-routing)
  - [Chrome Web Store Assets (`store-assets/`)](#chrome-web-store-assets-store-assets)
- [Troubleshooting FAQ](#troubleshooting-faq)
- [License](#license)

---

## Overview & Key Features

- **YouTube Side Panel Companion:** Opens right beside your YouTube video in Chrome's **Side Panel** (a built-in browser pane that stays open alongside your tab). Automatically detects `youtube.com/watch`, `/shorts/`, and `/live/` URLs—even when a video disables third-party embedding—pauses automatically during pre-roll ads, redirects your left-side YouTube tab when you open a saved lesson or history item, and pauses YouTube autoplay at the end of a video so recommended videos don't interrupt your practice.
- **4-Language Interface (`English`, `日本語`, `繁體中文`, `简体中文`):** Switch the entire Studio, navigation, dictionary, reports, settings, and microphone setup page between English, Japanese, Traditional Chinese, and Simplified Chinese from the language selector in the top navigation bar.
- **Streamlined Single-Column Studio & Foldable Practice Drawer:** Inside the Side Panel Studio, everything flows cleanly from top to bottom (**Video Title → Interactive Video Player → Transcript Reader → Evaluation Report**). The **AI Shadowing Practice** controls live in a foldable drawer docked on the right edge—when you start recording, the drawer auto-folds out of the way so you can read the transcript unobstructed while a live voice waveform visualizer, elapsed timer, live transcript preview, and quick **Stop** button stay pinned inside the sticky video player.
- **Interactive Transcripts & Japanese Furigana:** Generates verbatim, timestamped shadowing sentences with translations and **Furigana** (small phonetic reading guides placed above Japanese `漢字` characters). Click any line to jump to that moment, loop difficult phrases, or adjust playback speed (`0.75x`, `0.85x`, `1.0x`, `1.25x`).
- **Contextual Dictionary & Reference Pronunciation (TTS):** Click any English or Japanese word in the transcript to open a dictionary card with its **IPA** (International Phonetic Alphabet) or Japanese pitch accent, contextual meaning, usage examples, and spoken **TTS** (Text-to-Speech) audio cached locally on your device.
- **2-Level Shadowing Modes (Regular / Hard):** Inside the foldable **AI Shadowing Practice** drawer, choose the feedback style that fits your goal:
  - **Regular Mode (`Live AI · Supportive`):** Uses **Google Gemini Live** for real-time speech recognition and smooths minor slips for fluency—paired with an optional **Strict Literal Recognition** pass (`temperature: 0`, enabled by default in **Settings**) that keeps live streaming active while you speak and preserves mispronunciations or `[unclear]` mumbles for honest scoring.
  - **Hard Mode (`Local Whisper · Honest`):** Runs `whisper-base` 100% locally in Chrome via **Transformers.js** (**WebGPU** with **WASM** fallback) after a one-time ~77 MB offline download, returning word-level confidence scores with zero cloud auto-correction.
- **Listen & Repeat + Simultaneous Shadowing:** Practice sentence by sentence (**Listen and repeat**) or speak along in real time (**Simultaneous**) with live **ASR** (Automatic Speech Recognition — converting your spoken voice into text as you speak).
- **4-Pillar Local Acoustic Scoring + Pitch Contour:** Your voice is analyzed locally in your browser using a background **Web Worker** (a separate background thread that keeps the interface smooth) across four pillars:
  1. **Content Accuracy** (word-level match against the target sentence)
  2. **Pronunciation Clarity** (articulation and clarity)
  3. **Fluency & Pacing** (speaking speed and pause control)
  4. **Prosody & Intonation** (melody and rhythm, shown with a 48-bar pitch contour graph)
  - Built-in validation gates catch silent, too-short, or corrupted recordings so you never get misleading scores.
- **Gemini Coaching & Retry Drills:** When connected with your Gemini key, EchoLearning sends your recorded audio and local acoustic telemetry to Gemini for tailored coaching feedback and a **1-1-1 Phrase-Build Retry Drill** to help you nail tricky words.
- **Vocabulary Vault, Anki CSV & JSON Backups:** Save useful words to your personal **Vocabulary Vault**, export flashcards as an **Anki CSV** file, and back up or restore your entire study history as a `schemaVersion: 2` JSON file.
- **Built-In Offline Demo Lesson:** Test Japanese and English shadowing, Furigana, offline dictionary lookups, and local acoustic scoring immediately—with zero API key or internet setup required.

---

## How EchoLearning Works

### Extension Architecture Beside YouTube

EchoLearning uses Chrome's **MV3** (**Manifest V3**, Google's modern, security-focused extension standard) architecture. A lightweight script on YouTube (`youtubeBridge.ts`) syncs video playback and can extract YouTube subtitles as an automatic fallback if `gemini-4-hydrogen` is temporarily unavailable (`503 UNAVAILABLE`) after 4 retry attempts, while the Side Panel handles transcripts, audio recording, local scoring, and direct communication with Google Gemini.

```mermaid
flowchart LR
    YT["YouTube Tab (youtube.com)"] <-->|"Playback sync, ad detection & subtitle fallback"| Bridge["YouTube Bridge (content/youtubeBridge.js)"]
    Bridge <-->|"Relay messages"| BG["Background Service Worker (background.js)"]
    BG <-->|"Video state & seek commands"| SP["EchoLearning Side Panel (sidepanel.html)"]
    SP -->|"Local DSP scoring"| Worker["Acoustics Web Worker (acoustics.worker.js)"]
    SP -->|"Local Whisper (Hard Mode, WebGPU/WASM)"| AsrWorker["Local ASR Web Worker (localAsr.worker.js + ort/)"]
    AsrWorker -.->|"Optional 1-time weight download"| HF["Hugging Face (optional_host_permissions)"]
    SP -->|"Lessons, Vault & Audio"| IDB["Local Browser Storage (IndexedDB)"]
    SP <-->|"Direct HTTPS / WSS (BYOK)"| Gemini["Google Gemini API"]
```

### First-Time Learner Journey

```mermaid
flowchart TD
    Start["Install EchoLearning Extension"] --> Open["Click Toolbar Icon to Open Side Panel"]
    Open --> Choice{"Have a Gemini API Key?"}
    Choice -->|"Try first without a key"| Demo["Click 'Try Demo Lesson (No Key Needed)'"]
    Demo --> DemoPractice["Explore Furigana, Offline Dictionary & Local Scoring"]
    Choice -->|"Ready for any YouTube video"| Key["Get Free Key at Google AI Studio (BYOK)"]
    Key --> Verify["Paste Key in Setup -> Click 'Verify & Save'"]
    Verify --> Mic["Allow Microphone Access (mic-setup.html)"]
    Mic --> Watch["Open Any YouTube Video & Click Generate"]
    Watch --> Practice["Shadow Sentences, Review 4-Pillar Score & Save Vocabulary"]
```

---

## Step-by-Step User's Guide

### 1. Installing the Chrome Extension

EchoLearning runs on **desktop Chromium browsers** (Google Chrome 116+, Microsoft Edge, Brave, or Arc). Mobile browsers (iOS/Android) do not support Chrome Side Panel extensions.

#### Option A: Chrome Web Store *(Recommended for Learners)*
1. Visit the EchoLearning listing on the Chrome Web Store and click **Add to Chrome**.
2. Click the **puzzle-piece Extensions icon** in Chrome's toolbar and **pin EchoLearning** so it is always one click away.

#### Option B: Load Unpacked Locally *(For Testers & Developers)*
1. Build the extension locally (see [Verified Commands](#verified-commands) below) to generate the `dist-extension/` folder.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `dist-extension/` folder inside this repository.

---

### 2. Try the Built-In Demo Lesson (No API Key Needed)

Want to see how EchoLearning feels before creating an API key?

1. Click the **EchoLearning** icon in your Chrome toolbar to open the Side Panel.
2. On the welcome card, click **Try Demo Lesson (No Key Needed)** (or **English Demo**).
3. Click any highlighted word (such as `毎朝`) to open the offline **Contextual Dictionary**.
4. Tap the **AI Shadowing Practice** tab on the right edge to open the practice drawer, choose your difficulty (**Regular** or **Hard**), and click **Record Yourself** (or **Record Immediately** when in **Listen and repeat** mode) to record your voice and see the 4-pillar local acoustic score, pitch contour, and **1-1-1 Phrase-Build Retry Drill** in action.

---

### 3. Getting & Entering Your Free Gemini API Key (BYOK)

To generate transcripts and live coaching for *any* YouTube video, EchoLearning uses a **BYOK** (**Bring Your Own Key**) model. You connect your own free Google Gemini API key so there are no EchoLearning subscriptions, middleman servers, or usage markups.

1. Open [Google AI Studio](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Click **Create API key** (Google AI Studio includes a generous free tier; no credit card is required to start).
3. Copy your key (it starts with `AIzaSy...`).
4. In the EchoLearning Side Panel (on the welcome card or under **Settings**), paste your key into the **Gemini API Key** field and click **Verify & Save**.
   - Use the eye icon to show or hide your key while typing.
   - *(Optional)* Expand **Advanced Model Selector** if you want to customize which Gemini models are used for YouTube analysis, live speech recognition, coaching, dictionary lookups, or TTS.

---

### 4. Enabling Microphone Access

Chrome's Side Panel cannot always show the browser's microphone permission popup directly. EchoLearning solves this with a dedicated one-time helper page (`mic-setup.html`):

1. When you start your first voice recording, if microphone permission hasn't been granted yet, EchoLearning opens the **Microphone Setup** tab (`mic-setup.html`).
2. Click **Allow Microphone** and choose **Allow** in Chrome's prompt.
3. Once confirmed, the tab closes automatically and you can record seamlessly inside the Side Panel.

---

### 5. Practicing Beside YouTube

1. *(Optional)* Choose your preferred interface language (**English**, **日本語**, **繁體中文**, or **简体中文**) from the language selector in the top navigation bar.
2. Open any English or Japanese video on `youtube.com` (`watch`, `shorts`, or `live`).
3. Open the EchoLearning Side Panel—the banner on the Home view automatically detects your active YouTube video.
4. Click **Generate** to transcribe the video into interactive, timestamped lines and open the single-column **Studio** (**Video Title → Interactive Video Player → Transcript Reader → Evaluation Report**).
   - *Tip:* For fast or dense Japanese videos, you can switch the **Thinking Level** to `high` for deeper transcription accuracy.
5. Open the foldable **AI Shadowing Practice** drawer on the right edge, pick your **Difficulty** (**Regular** or **Hard**), and choose how you want to practice:
   - **Difficulty Modes:** **Regular Mode** (*Live AI · Supportive*) uses Google Gemini Live; **Hard Mode** (*Local Whisper · Honest*, ~77 MB) runs `whisper-base` 100% locally in your browser via Transformers.js WebGPU/WASM with word-level confidence scores. The first time you pick **Hard**, click **Download & Activate** and approve the one-time Hugging Face download permission—once cached, the badge switches to **Ready Offline**.
   - **Listen and repeat:** Play one sentence at a time, auto-pause, click **Record Yourself** (or **Record Immediately** to skip playback), and review your 4-pillar score, word-level confidence feedback (Hard mode), and Gemini coaching.
   - **Simultaneous:** Speak right along with the video while live ASR tracks your words in real time (wear headphones so your microphone captures only your voice).
   - When recording starts, the drawer auto-folds so your transcript stays clear, while the sticky **Interactive Video Player** displays a live voice waveform visualizer, elapsed timer, live speech preview, and a quick **Stop** button.
   - **Seamless YouTube Sync:** Clicking any item in **Saved Shadowing Materials** or **History** automatically redirects your left-side YouTube tab to that video, and YouTube's autoplay jump to recommended videos is paused automatically when a video finishes during practice.
6. *(Optional)* In **Settings**, keep **Strict Literal Recognition** on (**Literal Pass Active**, default) for honest, zero-autocorrection scoring in Regular mode, or toggle it off (**Live Stream Only**) if you only want the live streaming transcript.
7. Tap any word you want to learn, listen to its reference TTS pronunciation, and click **Save to Vocabulary** to add it to your Vocabulary Vault.

---

### 6. Managing Local Storage, Vocabulary & Backups

All your study data lives on your own computer. Open the **Vocabulary**, **History**, or **Settings** tabs in the Side Panel to manage it:

- **Storage Meter (`StorageMeterCard`):** View how much local browser storage EchoLearning is using, including cached local AI models.
- **Clear TTS & Dictionary Cache:** Frees up space used by cached audio clips and word definitions while **keeping all your saved lessons, vocabulary, and practice history safe**.
- **Clear Local AI Models:** Removes downloaded offline Whisper weights (`transformers-cache`) to reclaim disk space without affecting your saved lessons, vocabulary, or practice history.
- **Anki CSV Export:** Export your Vocabulary Vault as a CSV file ready to import into Anki flashcards.
- **JSON Backup & Restore:** Click **Generate backup** to download a `schemaVersion: 2` JSON file of your lessons, vocabulary, and history. You can restore or merge that file anytime using **Restore backup**.

---

## Privacy & Security Explained Simply

EchoLearning was built from the ground up so your voice, study habits, and API key belong **only to you**:

| Protection | What It Means in Plain English |
| :--- | :--- |
| **`TRUSTED_CONTEXTS` Key Isolation** | Your Gemini API key is stored in Chrome's `chrome.storage.local` with `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`. Webpage scripts (including YouTube) can never read or access your key. |
| **Zero EchoLearning Servers** | There is no EchoLearning cloud backend, account login, or analytics tracker. Requests go directly from your Chrome browser to Google's Gemini API (`https://generativelanguage.googleapis.com/*`). |
| **100% Local IndexedDB Storage** | Lessons, vocabulary, practice history, and voice recordings stay inside **IndexedDB** (a private database built into your browser, named `echolearning_ext_v1`) protected by Chrome's `unlimitedStorage` permission so your history isn't accidentally evicted. |
| **Strict CSP & Minimal Permissions** | **CSP** (**Content Security Policy**) blocks external scripts, remote fonts, `eval()`, and inline code execution (`script-src 'self' 'wasm-unsafe-eval'; object-src 'self';`), allowing only local **ONNX Runtime WebAssembly** (`'wasm-unsafe-eval'`) for Hard Mode offline scoring. Required permissions are strictly `sidePanel`, `storage`, and `unlimitedStorage`—never `"tabs"`, `"activeTab"`, `"cookies"`, `"webRequest"`, or `"<all_urls>"`. |
| **Opt-In Local Model Downloads** | Hugging Face domains (`https://huggingface.co/*`, `https://*.hf.co/*`) are declared under `optional_host_permissions`, **not** required `host_permissions`. Chrome only asks for access if you click **Download & Activate** for Hard Mode's local Whisper model, and all audio stays 100% on-device afterward. |

For full details, see [doc/PRIVACY_POLICY.md](doc/PRIVACY_POLICY.md) and [store-assets/privacy-policy.html](store-assets/privacy-policy.html).

---

## Developer & Chrome Web Store Packaging Guide

### Standalone MV3 Extension Architecture

`EchoLearning/ChromeExtension/` is a **self-contained, zero-backend Manifest V3 (MV3) Chrome Extension** sub-project built on React 19, Vite 8, Tailwind CSS 4, TypeScript 7, IndexedDB (`echolearning_ext_v1`), and direct browser BYOK / local WebGPU+WASM ASR:

```mermaid
flowchart TD
    UI["Side Panel UI & Mic Setup (src/App.tsx, src/components/, extension-pages/)"] --> Platform["Extension Platform (src/platform/extensionPlatform.ts)"]
    Platform --> ExtOut["dist-extension/ (MV3 Side Panel + Background SW + Content Bridge + Workers + AudioWorklet + IndexedDB)"]
```

- **Chrome Extension Build (`dist-extension/`):** Built with [vite.config.extension.ts](vite.config.extension.ts) and [scripts/build-extension.mjs](scripts/build-extension.mjs). Bundles self-contained local `@fontsource` fonts, `background.js`, `content/youtubeBridge.js`, `workers/acoustics.worker.js`, `workers/localAsr.worker.js`, local ONNX Runtime WebAssembly (`ort/`), and `worklets/pcm-capture.worklet.js`.

### Verified Commands

Run all commands from the `EchoLearning/ChromeExtension/` directory:

```bash
# 1. Install dependencies
npm install

# 2. Type-check the entire TypeScript codebase
npm run lint

# 3. Build, test & package the Chrome Extension
npm run build:extension      # Outputs unpacked MV3 extension to dist-extension/
npm run test:extension       # Runs 20 extension unit, i18n, literal ASR, difficulty modes, caption fallback & acoustics tests (tsx --test)
npm run package:extension    # Validates manifest & hygiene, outputs release/echolearning-extension-v1.0.0.zip
```

### Gemini Model Routing

Default models configured in [src/services/extensionDb.ts](src/services/extensionDb.ts) (customizable in the Side Panel under **Settings → Advanced Model Selector**):

| Task | Default Model | Purpose |
| :--- | :--- | :--- |
| **YouTube → Shadowing Material** | `gemini-4-hydrogen` | Transcribes video audio into timestamped shadowing lines & translations |
| **Real-Time Shadowing ASR** | `gemini-3.5-transcribe-live` | Streams 16 kHz Int16 PCM microphone audio over `v1beta` Live WebSocket |
| **Post-Recording ASR Fallback** | `gemini-3.5-transcribe` | Transcribes recorded audio if the live WebSocket disconnects |
| **Contextual Dictionary & Furigana** | `gemini-3.1-flash-lite` | Fast bilingual word definitions, pitch accent/IPA, and Japanese Furigana |
| **Pronunciation Audio (TTS)** | `gemini-3.8-flash-lite-tts` | Generates reference pronunciation audio cached locally in IndexedDB |
| **Native Audio Coaching** | `gemini-4-hydrogen` | Evaluates recorded take + 4-pillar telemetry for actionable coaching |

### Chrome Web Store Assets (`store-assets/`)

All submission materials and verified non-alpha RGB PNG assets live in `store-assets/` (generated via [scripts/generate-store-assets.py](scripts/generate-store-assets.py)):

- [store-assets/CWS_LISTING_COPY.md](store-assets/CWS_LISTING_COPY.md) — Store title, 132-char short description, full description, permission justifications, and reviewer test notes
- [store-assets/privacy-policy.html](store-assets/privacy-policy.html) — Hosted-ready HTML privacy policy
- `store-assets/small-promo-440x280.png` (`440×280`) & `store-assets/marquee-promo-1400x560.png` (`1400×560`)
- `store-assets/screenshot-1-sidepanel-youtube.png`, `screenshot-2-furigana-dictionary.png`, `screenshot-3-acoustic-score.png` (`1280×800`)
- Extension icons in [public/extension/icons/](public/extension/icons/) (`16px`, `32px`, `48px`, `128px`)

---

## Troubleshooting FAQ

- **Microphone permission is blocked or recording won't start:**
  Open the Microphone Setup helper by clicking the mic prompt in the Side Panel (or navigate to `chrome-extension://<YOUR_EXTENSION_ID>/mic-setup.html`), or check `chrome://settings/content/microphone` to make sure Chrome is allowed to use your microphone.
- **EchoLearning doesn't detect my YouTube video:**
  Make sure you are on a `https://www.youtube.com/watch?v=...`, `/shorts/...`, or `/live/...` tab. If you installed or reloaded the extension while YouTube was already open, refresh the YouTube tab once so the playback bridge attaches.
- **Playback pauses or won't seek during a YouTube ad:**
  This is intentional! EchoLearning watches for YouTube's ad player state (`.ad-showing`) and pauses segment syncing until the pre-roll ad finishes or is skipped.
- **What happens if `gemini-4-hydrogen` is busy or returns `503 UNAVAILABLE`?**
  EchoLearning automatically retries `gemini-4-hydrogen` up to **4 attempts** while showing live retry progress. If the model remains unavailable due to high demand, EchoLearning automatically switches to **script-generated YouTube subtitles** extracted via `youtubeBridge.ts` (preferring manual captions over auto-generated ones) and displays a clear notice banner on both the dashboard and Studio.
- **My Gemini API key shows an error or rate-limit (`429`) message:**
  Double-check that you copied the full key from [Google AI Studio](https://aistudio.google.com/apikey) with no extra spaces. If you hit Google's free-tier rate limit, wait a minute and retry—cached lessons, dictionary entries, and the Demo Lesson continue working offline without using any quota.
- **How do I free up disk space without losing my saved words?**
  Go to **Settings → Local Browser Storage & Backup** and click **Clear TTS & Dictionary Cache** (to remove cached audio/word lookups) or **Clear Local AI Models** (to remove the downloaded Hard Mode local Whisper model). Both preserve all your saved lessons, Vocabulary Vault items, and practice history.
- **Does EchoLearning work on Chrome for iOS or Android?**
  No. Chrome's Side Panel extension API requires desktop Chromium browsers (Chrome 116+, Edge, Brave, or Arc).

---

## License

EchoLearning is open-source software licensed under the **Apache License 2.0**.
