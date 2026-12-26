# EchoLearning — Chrome Web Store (CWS) Listing & Submission Pack

Use this copy-paste pack when submitting `release/echolearning-extension-v1.0.0.zip` in the Chrome Web Store Developer Dashboard.

---

## 1. Store Listing Copy

- **Title (<= 75 chars):**  
  `EchoLearning — YouTube Shadowing & Pronunciation Coach`
- **Short Description (<= 132 chars):**  
  `Practice English & Japanese shadowing beside YouTube with interactive transcripts, Furigana, acoustic scoring & your own Gemini key.`
- **Category:** `Education`
- **Language:** `English` (UI supports English, 日本語, 繁體中文, 简体中文)
- **Visibility for Initial Beta:** `Unlisted` (remember: CWS Partial Rollout requires >= 10,000 7-day active users; use Unlisted for private beta, then switch to `Public` for v1.0.0 launch).

### Full Description

> Practice English and Japanese speaking fluency directly beside any YouTube video inside Chrome's Side Panel — 100% free with Bring Your Own Key (BYOK) privacy.
>
> **Key Features**
> - **Synchronized Side Panel Transcripts:** Auto-detects your active YouTube video (`youtube.com/watch` and Shorts) and generates verbatim, timestamped shadowing lines with Japanese Furigana (`漢字` readings) and translations.
> - **Native YouTube Playback Bridge:** Click any sentence to jump, loop difficult lines, or adjust playback speed (`0.75x`, `0.85x`, `1.0x`, `1.25x`) directly on YouTube — even on videos with third-party embedding disabled, with smart pre-roll ad detection.
> - **Interactive Contextual Dictionary & TTS:** Click any English or Japanese word for IPA / pitch accent, contextual meaning, usage examples, and spoken pronunciation audio cached locally.
> - **Listen & Repeat + Simultaneous Shadowing (Regular & Hard Modes):** Choose **Regular Mode** (real-time Gemini Live recognition + optional Strict Literal pass) or **Hard Mode** (100% local in-browser `whisper-base` via WebGPU/WASM with word-level confidence scoring), paired with local 4-pillar acoustic scoring (Content Accuracy, Pronunciation, Fluency, Prosody + 48-bar pitch contour) running in a background Web Worker.
> - **Built-In Offline Demo Lesson:** Try Japanese and English shadowing, Furigana, dictionary lookup, and local acoustic scoring immediately with zero API key required.
> - **100% Local-First Privacy (BYOK):** Your Google Gemini API key is isolated strictly inside Chrome's `TRUSTED_CONTEXTS` storage and talks directly to Google Gemini — never through any EchoLearning server. Vocabulary Vault (with Anki CSV export), Practice History, and `schemaVersion: 2` JSON backups stay on your device in IndexedDB.
>
> **Desktop Support:** Designed for desktop Chromium browsers (Chrome 116+, Edge, Brave, Arc). Not supported on mobile iOS/Android.

---

## 2. Single Purpose Statement

> EchoLearning has a single purpose: helping language learners practice English and Japanese speech shadowing beside YouTube videos inside Chrome's Side Panel using interactive transcripts, contextual dictionary lookups, and pronunciation scoring.

---

## 3. Permission Justifications (Copy-Paste into CWS Justification Boxes)

- **`sidePanel`:** Displays EchoLearning's synchronized transcript reader, contextual dictionary bottom sheet, and shadowing studio beside the learner's active YouTube tab.
- **`storage`:** Stores user preferences (UI language, model overrides) and isolates the learner's BYOK Google Gemini API key strictly inside `TRUSTED_CONTEXTS` (`chrome.storage.local.setAccessLevel`).
- **`unlimitedStorage`:** Prevents Chrome from evicting saved IndexedDB voice recordings (`audio_recordings`), cached pronunciation TTS WAV blobs, transcripts, and study history.
- **Host Permission `https://www.youtube.com/*`:** Injects the lightweight HTML5 `<video>` playback bridge (`content/youtubeBridge.js`) to sync timestamps, loop sentences, and detect pre-roll ads; reads active YouTube tab URL/title (avoiding the broad `"tabs"` permission); and fetches public YouTube oEmbed titles/authors.
- **Host Permission `https://generativelanguage.googleapis.com/*`:** Sends user-initiated requests directly from Chrome to Google's Gemini API using the learner's own BYOK API key (bypassing extension CORS limits with zero intermediary EchoLearning servers).
- **Optional Host Permissions `https://huggingface.co/*`, `https://*.hf.co/*`:** Requested only if the learner clicks **Download & Activate** for Hard Mode (Local Whisper), allowing one-time download and local caching of `onnx-community/whisper-base` (`q8`) weights inside Chrome Cache Storage.

*(Note: `"tabs"`, `"activeTab"`, `"cookies"`, `"webRequest"`, and `"<all_urls>"` are intentionally NOT requested.)*

---

## 4. CWS Reviewer Instructions (Testing Without an API Key)

Paste this into the **Reviewer Notes** field on the CWS submission form:

> You can test the full UI, interactive Japanese Furigana + English transcripts, contextual dictionary popover, microphone recording, and local 4-pillar acoustic scoring immediately **without a Gemini API key**:
> 1. Click the EchoLearning toolbar icon to open the Side Panel.
> 2. On the welcome card, click **"Try Demo Lesson (No Key Needed)"** (or **"English Demo"**).
> 3. Click any word in the transcript to open the offline dictionary popover, or click **Listen & Repeat** / **Record Yourself** in **AI Shadowing Practice** (Regular Mode or Hard Mode Local Whisper) to verify local Web Worker acoustic scoring and pitch contour visualization.
> 4. To test live YouTube transcript generation or live Gemini ASR, enter a Google AI Studio key in Settings -> Verify & Save, then open any `youtube.com/watch?v=...` tab.

---

## 5. Privacy Practices Tab Checklist

- **Public Privacy Policy URL:** Host `store-assets/privacy-policy.html` (or `doc/PRIVACY_POLICY.md` via GitHub Pages / your site) and paste the live HTTPS URL.
  - **Data Usage Disclosures:**
  - Check **Website content** (user-selected YouTube video URLs/titles when clicking Generate).
  - Check **Audio / Voice** (user microphone recordings sent directly to Google Gemini in Regular Mode or optional Gemini coaching when recording with a BYOK key; Hard Mode Local Whisper transcribes audio 100% locally in-browser).
  - Leave Personal/Financial/Health/Location/Browsing History unchecked.
- **Limited Use Certifications:** Check all three certifications:
  1. I do not sell or transfer user data to third parties (outside approved use cases).
  2. I do not use or transfer user data for purposes unrelated to the item's single purpose.
  3. I do not use or transfer user data to determine creditworthiness or for lending purposes.

---

## 6. EU Digital Services Act (DSA) Trader Status

- **v1.0.0 (Free BYOK, zero payments):** Select **Non-Trader** status in the CWS Developer Dashboard.
- *(Future v2.0 Paid Pro release: update to **Trader** status with verified contact details before enabling external MoR checkout.)*

---

## 7. Pre-Submission Asset Verification Checklist

- [x] `release/echolearning-extension-v1.0.0.zip` built via `npm run package:extension` (hygiene scan passed)
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG centered in `96x96` safe area
- [x] `store-assets/small-promo-440x280.png`: `440x280` RGB PNG (zero alpha)
- [x] `store-assets/marquee-promo-1400x560.png`: `1400x560` RGB PNG (zero alpha)
- [x] `store-assets/screenshot-1-sidepanel-youtube.png`: `1280x800` RGB PNG (zero alpha)
- [x] `store-assets/screenshot-2-furigana-dictionary.png`: `1280x800` RGB PNG (zero alpha)
- [x] `store-assets/screenshot-3-acoustic-score.png`: `1280x800` RGB PNG (zero alpha)
- [ ] Manual E2E pass in `chrome://extensions` (Load Unpacked `dist-extension/`):
  - Demo Lesson without API key
  - BYOK invalid + valid key flow
  - YouTube SPA video navigation & `.ad-showing` pause/resume
  - Listen & Repeat + Simultaneous Live ASR
  - Mic setup helper tab (`mic-setup.html`)
  - JSON Backup/Restore + Anki CSV export
