# EchoLearning Chrome Extension — Privacy Policy

**Effective Date:** December 26, 2026  
**Product:** EchoLearning — AI YouTube Shadowing & Speaking Coach (Chrome Extension, Manifest V3, `v2.0.0`)

## 1. Overview & Zero-Backend Architecture

EchoLearning is designed as a **local-first, privacy-respecting Chrome Extension** using a Bring-Your-Own-Key (BYOK) model. EchoLearning operates **no developer-hosted backend servers**, collects **zero analytics or telemetry**, uses **no third-party advertising or tracking SDKs**, and **never receives, transmits, or logs your Google Gemini API key**.

## 2. Data Stored 100% Locally on Your Device

All personal study data remains strictly inside your Chrome browser profile on your device:

- **Google Gemini API Key (`chrome.storage.local`):** Stored exclusively inside Chrome's `TRUSTED_CONTEXTS` extension storage so webpage scripts (including YouTube) cannot access it.
- **Learning Library, Transcripts & Q&A (`IndexedDB: echolearning_ext_v1` v2):** Generated or extracted YouTube transcripts, Furigana annotations (generated locally via bundled Lindera IPADIC WASM), Interactive Q&A sessions, and timestamps.
- **Vocabulary Vault & Practice History (`IndexedDB`):** Saved words, definitions, and 4-pillar shadowing assessment reports.
- **Microphone Audio Recordings, PCM Chunks, Local SenseVoice Model & Caches (`IndexedDB` / `Cache Storage`):** Your practice WAV audio blobs, session PCM chunks (`pcm_chunks`, enabling long 30–40 minute sessions), cached pronunciation TTS audio, cached dictionary lookups, and optional Hard Mode Local **SenseVoice-Small (INT8)** (`DennisHuang648/SenseVoiceSmall-onnx`) model weights (`echo-sensevoice-cache`) stay on your device.

You can export a JSON backup (`schemaVersion: 2`), clear TTS/dictionary caches, clear local AI models, or delete your Gemini API key and individual records at any time from **Settings**, **Vocabulary**, or **History**. Uninstalling the extension removes all extension storage.

## 3. Data Sent Directly to Google Gemini (User-Initiated Only)

EchoLearning only makes external network calls to Google's official Gemini API (`https://generativelanguage.googleapis.com`) and YouTube oEmbed (`https://www.youtube.com/oembed`) when you explicitly initiate an action using your own API key:

1. **YouTube Transcript Generation (3-Tier Pipeline):** In **Local Offline** mode, captions are extracted directly from the active YouTube page via a same-origin helper (`content/youtubeMainBridge.js`, `world: "MAIN"`) with **zero** Gemini API calls and offline Japanese Furigana generation (bundled Lindera WASM). In **Balanced AI** (`gemini-3.5-flash-lite`) and **High Accuracy** (`gemini-4-hydrogen` Medium Thinking) modes, only the extracted captions or public YouTube video URL/ID you selected are sent to Google Gemini, plus public video title/author metadata via YouTube oEmbed.
2. **Interactive Q&A (Scoped to Practiced Clips):** Sends only the transcript lines you practiced and your typed or voice-transcribed answers directly to Google Gemini to generate and grade clip-matched questions (with optional on-device Chrome `LanguageModel` / `Translator` fallback when supported by your browser and quota is reached).
3. **Contextual Dictionary & TTS:** Sends the word/sentence you clicked to Google Gemini to generate definitions, pitch/IPA hints, or pronunciation audio (unless served from your local IndexedDB cache or Built-In Demo Lesson).
4. **Speech Recognition & Pronunciation Coaching:** In **Regular Mode (Gemini Live)** with an API key configured, your microphone audio is sent directly from Chrome to Google Gemini (`wss://generativelanguage.googleapis.com` or HTTPS) for real-time transcription and phonetic coaching. In **Hard Mode (Local SenseVoice-Small INT8)**, speech recognition runs 100% locally inside Chrome via WebGPU/WASM using cached `DennisHuang648/SenseVoiceSmall-onnx` weights (`model_quant.onnx`, `am.mvn`, `tokens.json` — ~230 MB, fetched once from Hugging Face only when you explicitly click **Download & Activate** and approve optional host permissions for `https://huggingface.co/*` and `https://*.hf.co/*`). If you use the **Built-In Demo Lesson** without an API key, 4-pillar acoustic scoring runs 100% locally in a browser Web Worker with zero external network calls.

Data sent to Google Gemini is governed by your Google AI Studio / Google API Terms of Service and Google Privacy Policy. EchoLearning never intercepts or stores copies of those requests.

## 4. Chrome Web Store Limited Use & Data Commitments

- EchoLearning **never sells** user data to third parties.
- EchoLearning **never transfers** user data for advertising, creditworthiness, or unrelated purposes.
- EchoLearning **never tracks** your general browsing history; its content scripts (`content/youtubeBridge.js` and `content/youtubeMainBridge.js`) run exclusively on `https://www.youtube.com/*` solely to read captions, synchronize video playback, enforce segment-bounded auto-pausing, prevent unintended autoplay jumps, and detect ads for your Side Panel lesson.

## 5. Contact

For privacy questions or support regarding the EchoLearning Chrome Extension, please open an issue on the project repository or contact the publisher listed on the Chrome Web Store item page.
