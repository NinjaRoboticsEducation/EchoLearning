# EchoLearning Chrome Extension — Privacy Policy

**Effective Date:** December 9, 2026  
**Product:** EchoLearning — YouTube Shadowing & Pronunciation Coach (Chrome Extension, Manifest V3)

## 1. Overview & Zero-Backend Architecture

EchoLearning is designed as a **local-first, privacy-respecting Chrome Extension** using a Bring-Your-Own-Key (BYOK) model. EchoLearning operates **no developer-hosted backend servers**, collects **zero analytics or telemetry**, uses **no third-party advertising or tracking SDKs**, and **never receives, transmits, or logs your Google Gemini API key**.

## 2. Data Stored 100% Locally on Your Device

All personal study data remains strictly inside your Chrome browser profile on your device:

- **Google Gemini API Key (`chrome.storage.local`):** Stored exclusively inside Chrome's `TRUSTED_CONTEXTS` extension storage so webpage scripts (including YouTube) cannot access it.
- **Learning Library & Transcripts (`IndexedDB: echolearning_ext_v1`):** Generated or imported YouTube transcripts, Furigana annotations, and timestamps.
- **Vocabulary Vault & Practice History (`IndexedDB`):** Saved words, definitions, and 4-pillar shadowing assessment reports.
- **Microphone Audio Recordings, Local Whisper Model & Caches (`IndexedDB` / `Cache Storage`):** Your practice WAV audio blobs, cached pronunciation TTS audio, cached dictionary lookups, and optional Hard Mode Local Whisper (`onnx-community/whisper-base`) model weights stay on your device.

You can export a JSON backup (`schemaVersion: 2`), clear TTS/dictionary caches, clear local AI models, or delete your Gemini API key and individual records at any time from **Settings**, **Vocabulary**, or **History**. Uninstalling the extension removes all extension storage.

## 3. Data Sent Directly to Google Gemini (User-Initiated Only)

EchoLearning only makes external network calls to Google's official Gemini API (`https://generativelanguage.googleapis.com`) and YouTube oEmbed (`https://www.youtube.com/oembed`) when you explicitly initiate an action using your own API key:

1. **YouTube Transcript Generation:** Sends the public YouTube video URL/ID you selected to Google Gemini to generate a timestamped shadowing transcript and fetches public video title/author metadata via YouTube oEmbed.
2. **Contextual Dictionary & TTS:** Sends the word/sentence you clicked to Google Gemini to generate definitions, pitch/IPA hints, or pronunciation audio (unless served from your local IndexedDB cache or Built-In Demo Lesson).
3. **Speech Recognition & Pronunciation Coaching:** In **Regular Mode (Gemini Live)** with an API key configured, your microphone audio is sent directly from Chrome to Google Gemini (`wss://generativelanguage.googleapis.com` or HTTPS) for real-time transcription and phonetic coaching. In **Hard Mode (Local Whisper)**, speech recognition runs 100% locally inside Chrome via WebGPU/WASM using cached `onnx-community/whisper-base` weights (fetched once from Hugging Face only when you explicitly click **Download & Activate** and approve optional host permission). If you use the **Built-In Demo Lesson** without an API key, 4-pillar acoustic scoring runs 100% locally in a browser Web Worker with zero external network calls.

Data sent to Google Gemini is governed by your Google AI Studio / Google API Terms of Service and Google Privacy Policy. EchoLearning never intercepts or stores copies of those requests.

## 4. Chrome Web Store Limited Use & Data Commitments

- EchoLearning **never sells** user data to third parties.
- EchoLearning **never transfers** user data for advertising, creditworthiness, or unrelated purposes.
- EchoLearning **never tracks** your general browsing history; the content script runs exclusively on `https://www.youtube.com/*` solely to synchronize video playback with your Side Panel transcript.

## 5. Contact

For privacy questions or support regarding the EchoLearning Chrome Extension, please open an issue on the project repository or contact the publisher listed on the Chrome Web Store item page.
