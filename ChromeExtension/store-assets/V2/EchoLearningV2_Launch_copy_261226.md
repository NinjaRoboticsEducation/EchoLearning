# EchoLearning V2 — Chrome Web Store Launch Copy & Submission Pack (`v2.0.0`)

**Date:** 2026-12-26  
**Extension Version:** `v2.0.0` (Manifest V3)  
**Supported Store Locales:** `en` (English), `ja` (日本語), `zh_TW` (繁體中文), `zh_CN` (简体中文)  
**Release Package:** `release/echolearning-extension-v2.0.0.zip`  
**Synced Extension Metadata:** `public/extension/_locales/{en,ja,zh_TW,zh_CN}/messages.json`

## Contents
- [English](#english)
- [日本語](#日本語)
- [繁體中文](#繁體中文)
- [简体中文](#简体中文)

---

## Copywriting & Hook Strategy Notes

This V2 launch copy applies the hook and storytelling framework from Kallaway's guide (*"Give me 15 mins, and I'll make your hooks impossible to skip"*, `https://youtu.be/2byPP_9F0-Q`), adapted into natural, native-level copy for each of the four languages (not word-for-word translation).

| Kallaway Principle | Mistake Fixed | How EchoLearning V2 Applies It |
| --- | --- | --- |
| **Speed to Value** | **#1 Delay** | Line 1 states immediately what EchoLearning does for the learner—zero fluff, zero slow intro. |
| **Radical Clarity (~6th-grade reading level)** | **#2 Confusion** | Short sentences, active voice, everyday words. Technical details appear cleanly in Sections 3–5 for reviewers, not as jargon in the marketing hook. |
| **"You / Your" + Pain Point** | **#3 Irrelevance** | Opens directly with the reader's real frustration: *"You understand English or Japanese when you read it, yet freeze when it's time to speak."* |
| **Contrast (`A vs. B`) Curiosity Loop** | **#4 Disinterest** | **Stated & implied contrast:** Passive YouTube subtitle readers and over-correcting speech apps (**A**) *vs.* active speaking, honest local AI voice coaching that never hides mistakes, and clip-matched Interactive Q&A (**B**). |

### Synced Title & Short Description Limits (1:1 with `_locales/*/messages.json`)

| Locale | Title (`extName`, max 75 chars) | Short Description (`extDesc`, max 132 chars) |
| --- | --- | --- |
| `en` | `EchoLearning — AI YouTube Shadowing & Speaking Coach` | `Stop just reading YouTube subtitles. Practice English & Japanese speaking with honest AI voice coaching and live Q&A.` |
| `ja` | `EchoLearning — YouTubeで話すAIシャドーイング＆発音コーチ` | `字幕を読むだけで終わらせない。いつものYouTube動画で英語・日本語を声に出して練習。正直なAI発音採点と対話Q&Aで「話せる」へ。` |
| `zh_TW` | `EchoLearning — YouTube AI 影子跟讀與口說教練` | `別只盯著 YouTube 字幕看！用喜歡的影片開口練英文與日文，搭配不美化發音的 AI 評分與即時互動問答，真的練出流利口說。` |
| `zh_CN` | `EchoLearning — YouTube AI 影子跟读与口语教练` | `别只盯着 YouTube 字幕看了！用爱看的视频开口练英语和日语，不美颜发音的 AI 评分加实时互动问答，真正练出流利口语。` |

> **Submission tip:** Chrome Web Store pulls the localized **Title** and **Short Description** directly from `_locales/*/messages.json` inside the uploaded ZIP. All four strings above match the packaged files 1:1.

---
---

<a id="english"></a>
# English

## 1. Store Listing Copy

- **Title (max 75 chars):**
  `EchoLearning — AI YouTube Shadowing & Speaking Coach`
- **Short Description (max 132 chars):**
  `Stop just reading YouTube subtitles. Practice English & Japanese speaking with honest AI voice coaching and live Q&A.`
- **Category:** `Education`
- **Language:** `English` (app supports English, 日本語, 繁體中文, 简体中文)
- **Visibility:** `Public` for the v2.0.0 launch *(use `Unlisted` only if running a private beta before going live)*

### Full Description

> **Stop just reading YouTube subtitles. Start speaking out loud.**
>
> You can read English or Japanese just fine. You even catch slow, clear textbook audio. Then a real YouTube video plays—and your mind goes blank when it's your turn to talk.
>
> Most YouTube language tools only add dual subtitles, so you stay stuck in silent reading mode. Worse, many voice apps politely auto-correct your speech, hiding the exact mistakes you need to fix. **EchoLearning V2 takes the opposite approach:** it sits right beside any YouTube video, gets you talking out loud, listens honestly without fixing your words, and quizzes you on what you just heard.
>
> **Why learners switch to EchoLearning V2**
>
> - **3 Smart Subtitle Modes (Even With Zero API Quota):**
>   - *Local Offline:* Instant YouTube captions with **zero** API calls, plus built-in offline Japanese Furigana floating cleanly above Kanji.
>   - *Balanced AI:* Uses Gemini 3.5 Flash Lite to clean up punctuation and natural sentence breaks—keeping Japanese text clean with zero reading clutter inline.
>   - *High Accuracy:* Uses Gemini 4 Hydrogen (Medium Thinking) to generate fresh transcripts even when a video has no captions at all.
>   - Plus a one-click **Bilingual Reader toggle** to hide translations when you want to test your real ear.
>
> - **Two Honest Ways to Practice Speaking:**
>   - *Regular Mode:* Live Google Gemini speech recognition beside your video, with an optional strict word check to see what you really said.
>   - *Hard Mode (100% Private & On-Device):* Powered by **SenseVoice-Small** running right inside your browser after a one-time ~230 MB download. Your voice stays on your computer, nothing is auto-corrected, every word accumulates live on screen as you speak, and you even get word-by-word confidence scores. Built for focused drills or **30–40 minute** long sessions.
>
> - **4-Pillar Speaking & Pitch Report:**
>   After every take, see clear scores for *Content Accuracy* (did you say the right words?), *Pronunciation*, *Fluency*, and *Tone & Rhythm* with an easy-to-read pitch curve graph.
>
> - **NEW — Interactive AI Q&A:**
>   Understanding the words isn't the same as answering back in real time. EchoLearning V2 automatically creates **1 to 10 questions** matched strictly to the exact clip you just practiced. Speak your answer with live editable voice transcription, or type it. Need a hint? Click **Listen to the Content** to jump straight to the exact clue in the YouTube video—and it **auto-pauses** right when that line ends. Replay proof clips straight from your Q&A report anytime.
>
> - **Built for Real YouTube Habits:**
>   - Runs in the Chrome Side Panel beside regular videos, Shorts, and even embed-restricted videos.
>   - Auto-pauses during ads and **stops YouTube autoplay** from jumping to the next video while you practice.
>   - Tap any English or Japanese word for a context dictionary (meaning, IPA or pitch accent, examples, and spoken audio).
>   - Save words to your Vocabulary Vault, export to Anki CSV, and jump straight back to any saved video from your History.
>
> **Your simple 10-minute daily routine**
> 1. **Pick a video you enjoy:** Open any YouTube video or Short, then open EchoLearning.
> 2. **Load clean captions:** Choose Local Offline (no quota), Balanced AI, or High Accuracy.
> 3. **Listen & tap words:** Loop tricky lines at 0.75x–1.25x speed and tap any word you want to learn.
> 4. **Shadow out loud:** Try *Listen & Repeat* line by line, or speak right alongside the video with *Simultaneous Shadowing*.
> 5. **Prove you got it:** Answer the quick Interactive Q&A by voice, then save new words to review later.
>
> **Try it in 10 seconds — no setup needed**
> Open the extension and tap the built-in English or Japanese **Demo Lesson**. Explore transcripts, Furigana, the dictionary, local scoring, and Q&A right away—no API key required.
>
> **Free to use. No subscriptions. Your data stays yours.**
> EchoLearning has no monthly paywall and no EchoLearning cloud servers. For live YouTube AI transcripts, Balanced/High Accuracy modes, and Regular Mode Gemini coaching, just paste your own Google Gemini API key from Google AI Studio. Your key stays locked in your browser's isolated storage and talks straight to Google. Your recordings, words, transcripts, and backups live locally on your computer.
>
> **Good to know**
> - Pronunciation scores are friendly self-study guides, not a replacement for a live teacher.
> - Designed for desktop Chromium browsers (Chrome 116+, Edge, Brave, Arc). Not available on iOS or Android.
> - Interface available in English, 日本語, 繁體中文, and 简体中文.

---

## 2. Single Purpose Statement

> EchoLearning has a single purpose: helping language learners practice English and Japanese speaking alongside YouTube videos in the Chrome Side Panel using interactive transcripts, context dictionary lookup, pronunciation coaching, and clip-matched Interactive Q&A.

---

## 3. Permission Justifications (Paste into CWS Justification Fields)

- **`sidePanel`:** Displays the synced transcript reader, context dictionary sheet, shadowing studio, and Interactive Q&A alongside the learner's active YouTube tab.
- **`storage`:** Stores user preferences (UI language, mode selection, model overrides) and keeps the learner's own Gemini API key strictly isolated inside `TRUSTED_CONTEXTS` (`chrome.storage.local.setAccessLevel`).
- **`unlimitedStorage`:** Prevents Chrome from evicting IndexedDB audio recordings (`audio_recordings`), cached pronunciation TTS WAVs, transcripts, Q&A history, and learner progress.
- **Host permission `https://www.youtube.com/*`:** Injects the lightweight HTML5 `<video>` bridge (`content/youtubeBridge.js`) for timestamp sync, segment-bounded auto-pausing loops, autoplay suppression, and ad detection, plus a minimal same-origin caption helper (`content/youtubeMainBridge.js`, `world: "MAIN"`, no extra permission) so YouTube captions load reliably; also reads the active YouTube tab URL/title without requesting broad `"tabs"` access and fetches public YouTube oEmbed metadata.
- **Host permission `https://generativelanguage.googleapis.com/*`:** Sends user-triggered requests directly from Chrome to the Google Gemini API using the learner's own BYOK API key (bypasses extension CORS limits; no EchoLearning backend server exists).
- **Optional host permissions `https://huggingface.co/*`, `https://*.hf.co/*`:** Requested only if the learner clicks **Download & Activate** for Hard Mode (on-device **SenseVoice-Small INT8**), to download `DennisHuang648/SenseVoiceSmall-onnx` (`model_quant.onnx`, `am.mvn`, `tokens.json`) once and cache it in Chrome Cache Storage.

*(Intentionally omitted: `"tabs"`, `"activeTab"`, `"cookies"`, `"webRequest"`, and `"<all_urls>"`.)*

---

## 4. CWS Reviewer Instructions (No-Key Testing)

Paste into the **Reviewer Notes** field:

> You can test the full interface, interactive Japanese Furigana and English transcripts, context dictionary popup, microphone recording, local 4-pillar acoustic scoring, and Interactive Q&A UI **without** a Gemini API key:
> 1. Click the EchoLearning toolbar icon to open the Side Panel.
> 2. On the welcome card, click **Try Demo Lesson (No Key Needed)** (or **English Demo**).
> 3. Click any word in the transcript to open the offline context dictionary sheet.
> 4. Open the **AI Shadowing Practice** drawer to test **Listen & Repeat** or **Record Yourself** (Regular Mode or Hard Mode on-device SenseVoice-Small) and verify the local Web Worker acoustic score and pitch contour report.
> 5. To test live YouTube caption extraction, Balanced/High Accuracy AI transcripts, Gemini Live speech recognition, or live Interactive Q&A generation, enter a Google AI Studio key in Settings (`Verify & Save`) and open any `youtube.com/watch?v=...` tab.

---

## 5. Privacy Practices Tab Checklist

- **Public Privacy Policy URL:** Host `doc/PRIVACY_POLICY.md` (e.g., via GitHub Pages or your website) and paste the live public HTTPS URL.
- **Data Usage Disclosures:**
  - Check **Website Content** (YouTube video URL and title of the video the learner chooses to load).
  - Check **Audio / Voice** (microphone recordings sent directly to Google Gemini only during Regular Mode or optional BYOK coaching; Hard Mode **SenseVoice-Small** transcribes 100% locally in the browser).
  - Leave Personal Information / Financial / Health / Location / Browsing History **unchecked**.
- **Limited Use Declarations:** Check all 3 boxes:
  1. I do not sell or transfer user data to third parties outside approved use cases.
  2. I do not use or transfer user data for purposes unrelated to the item's single purpose.
  3. I do not use or transfer user data to determine creditworthiness or for lending purposes.

---

## 6. EU DSA Trader Status

- **v2.0.0 (Free, BYOK, no checkout):** Select **Non-Trader** in the CWS Developer Dashboard.
- *(If introducing a paid Pro plan later, verify contact details and switch to **Trader** before enabling external checkout.)*

---

## 7. Pre-Submission Asset Verification Checklist

- [x] `release/echolearning-extension-v2.0.0.zip` built via `npm run package:extension` (hygiene scan passed, 0 dev files, 0 source maps)
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG centered inside the `96x96` safe zone
- [x] Four localized metadata bundles verified in ZIP (`_locales/en`, `_locales/ja`, `_locales/zh_TW`, `_locales/zh_CN`)
- [ ] Refresh V2 promotional images & `1280x800` RGB PNG screenshots in `store-assets/V2/` (currently `store-assets/V1/` holds V1 screenshots & `440x280` promo tile; recommend adding V2 screenshots showcasing 3-tier subtitles, Hard Mode live accumulating SenseVoice transcript, and Interactive Q&A)
- [ ] Public HTTPS URL published for `doc/PRIVACY_POLICY.md`
- [ ] Final manual E2E pass in `chrome://extensions` (`Load unpacked` from `dist-extension/`):
  - No-key Demo Lesson (JA & EN)
  - BYOK invalid key vs. valid key flow
  - Local Offline, Balanced AI (`gemini-3.5-flash-lite`), and High Accuracy (`gemini-4-hydrogen` Medium Thinking) subtitle modes
  - Hard Mode SenseVoice-Small live accumulating transcription (verify no overwrite + long-session stability)
  - Interactive Q&A dynamic question count (`1–10`), live editable voice answer transcription, and **Listen to the Content** / Q&A report segment auto-pause
  - YouTube SPA video switching, ad auto-pause, and autoplay stop at end
  - Saved History one-click video jump + JSON backup/restore + Anki CSV export

---
---

<a id="日本語"></a>
# 日本語

## 1. ストア掲載文案

- **タイトル（75文字以内）:**
  `EchoLearning — YouTubeで話すAIシャドーイング＆発音コーチ`
- **簡潔な説明（132文字以内）:**
  `字幕を読むだけで終わらせない。いつものYouTube動画で英語・日本語を声に出して練習。正直なAI発音採点と対話Q&Aで「話せる」へ。`
- **カテゴリ:** `教育`
- **言語:** `日本語`（アプリUIは English / 日本語 / 繁體中文 / 简体中文 に対応）
- **公開範囲:** v2.0.0 正式公開時は `公開`（事前テスト中のみ `限定公開`）

### 詳細な説明

> **字幕を読むだけで終わらせない。いつものYouTubeで「声に出して話せる」自分へ。**
>
> 英語や日本語の記事なら読める。ゆっくりした教材の音声も聞き取れる。なのに、リアルなYouTube動画になった瞬間、言いたいことが口から出てこない——そんな壁にぶつかっていませんか？
>
> よくある字幕拡張機能は、結局「目で読むだけ」で終わりがちです。それに、多くの音声アプリは発音を勝手にきれいに直してしまうため、自分の弱点に気づけません。**EchoLearning V2は逆の発想で作りました。** YouTubeのすぐ横で、あなたに実際に声を出してもらい、言葉を勝手に直さずにそのまま聞き取り、内容が本当にわかったかまで対話でチェックします。
>
> **EchoLearning V2が選ばれる理由**
>
> - **選べる3つの字幕モード（API消費ゼロでも使える）:**
>   - **ローカル・オフライン:** Gemini APIを**0回**しか使わず、YouTube字幕をすぐに表示。日本語の漢字には内蔵オフライン辞書のふりがなが自動で乗ります。
>   - **バランスAI:** Gemini 3.5 Flash Liteで句読点や文の区切りを自然に整理。日本語テキストの中に余計な読み仮名が混ざらない、すっきり見やすい字幕です。
>   - **高精度AI:** 字幕がない動画でも、Gemini 4 Hydrogen（Medium Thinking）で自然な文字起こしを作成します。
>   - ワンクリックで翻訳を隠せる**バイリンガル表示切り替え**も搭載。耳だけで試したいときに便利です。
>
> - **「正直」に聞いてくれる2つの発音練習モード:**
>   - **レギュラーモード:** Google Geminiのリアルタイム音声認識で即座にチェック。本当に言った単語を確認する厳密チェックにも対応しています。
>   - **ハードモード（完全ローカル・プライバシー重視）:** 初回に約230MBを一度ダウンロードするだけで、**SenseVoice-Small** がブラウザの中だけで動きます。音声はパソコンの外に送信されず、勝手な自動補正もゼロ。話した言葉が画面にどんどんたまって表示され、単語ごとの自信度（スコア）も確認できます。**30〜40分**の長い練習にも対応しました。
>
> - **4つの視点でわかる発音＆イントネーションレポート:**
>   録音のたびに、*内容の正確さ*・*発音*・*流暢さ*・*声の抑揚とリズム（ピッチグラフ）* がひと目でわかります。
>
> - **新機能 — 対話型AI Q&A:**
>   「聞けたつもり」で終わらせないための理解度チェックです。あなたが実際に練習した範囲だけをもとに、**1〜10問**の質問を自動で作ります。声で答えればリアルタイムで文字になり、そのまま編集して提出することも、キーボードで入力することもできます。迷ったら **「内容を聞く」** をクリック。答えのヒントがある場所へ自動でジャンプし、その文が終わると**ピタッと自動停止**します。結果レポートからも、根拠の場面だけを何度でも聞き直せます。
>
> - **YouTube学習にぴったりの細かい気配り:**
>   - Chromeのサイドパネルで、通常動画・Shorts・埋め込み制限つきの動画でもそのまま練習。
>   - 広告の自動一時停止や、練習中に次の動画へ勝手に飛ばないようにする**自動再生ストップ**機能を搭載。
>   - 単語をタップするだけで、文脈に合った意味・発音記号（IPA / ピッチアクセント）・例文・音声をすぐ確認。
>   - 単語帳への保存、Anki用CSV書き出し、履歴からのワンクリック動画ジャンプにも対応。
>
> **毎日10分のシンプルな練習ステップ**
> 1. **好きな動画を開く:** いつものYouTube動画やShortsを開き、EchoLearningを起動。
> 2. **字幕を整える:** ローカル（API消費ゼロ）、バランスAI、高精度AIから選択。
> 3. **聞いて調べる:** 苦手な一文を0.75倍〜1.25倍で繰り返し再生し、気になる単語をタップ。
> 4. **声に出して真似る:** 1文ずつの「聞いてリピート」や、音声と合わせる「同時シャドーイング」で練習。
> 5. **Q&Aで仕上げる:** 声で質問に答えて定着を確認し、新しい単語を単語帳に保存。
>
> **APIキー不要。10秒でデモをお試しください**
> 英語と日本語の**デモレッスン**を内蔵しています。設定ゼロで、字幕・ふりがな・辞書・発音採点・Q&Aの流れをそのまま体験できます。
>
> **無料・サブスクなし・データはあなたのもの**
> EchoLearningに月額課金も専用クラウドサーバーもありません。YouTube動画からのAI字幕生成やレギュラーモードのGeminiコーチを使うときだけ、Google AI Studioで取得したご自身のGemini APIキーを入力してください。キーはブラウザ内の保護された領域にだけ保存され、Googleと直接通信します。録音・単語帳・履歴・バックアップもすべてパソコン内に保存されます。
>
> **ご利用前に知っておいてほしいこと**
> - 発音スコアは自主学習の目安です。先生や実際の会話の代わりになるものではありません。
> - パソコンのChromium系ブラウザ（Chrome 116以上、Edge、Brave、Arc）専用です。iOS / Androidには対応していません。
> - 画面表示は English / 日本語 / 繁體中文 / 简体中文 に対応しています。

---

## 2. 単一目的（Single Purpose）

> EchoLearningの目的はひとつです。ChromeのサイドパネルでYouTube動画を見ながら、対話型字幕・文脈辞書・発音コーチ・練習範囲に連動した対話Q&Aを使って、英語と日本語のシャドーイング練習ができるようにすることです。

---

## 3. 権限の説明（CWS審査提出時は英語テキストを使用）

- **`sidePanel`:** 開いているYouTubeタブの横に、動画と連動する字幕リーダー、文脈辞書、シャドーイング練習パネル、対話Q&Aを表示します。
- **`storage`:** 言語設定やモード選択などの環境設定を保存し、学習者のGemini APIキーを `TRUSTED_CONTEXTS`（`chrome.storage.local.setAccessLevel`）に厳格に隔離して保管します。
- **`unlimitedStorage`:** IndexedDB内の録音データ（`audio_recordings`）、キャッシュされた発音TTS音声、字幕、Q&A履歴、学習記録がChromeによって自動削除されないようにします。
- **ホスト権限 `https://www.youtube.com/*`:** HTML5 `<video>` の再生ブリッジ（`content/youtubeBridge.js`）で時刻同期・区間自動停止ループ・自動再生ストップ・広告検知を行い、同一オリジンの軽量字幕ヘルパー（`content/youtubeMainBridge.js`、`world: "MAIN"`、追加権限なし）でYouTube字幕を安定取得します。また広範囲な `"tabs"` 権限を使わずに現在のYouTubeタブのURL/タイトルと公開oEmbed情報を取得します。
- **ホスト権限 `https://generativelanguage.googleapis.com/*`:** 学習者の操作をきっかけに、ご自身のBYOK APIキーを使ってChromeからGoogle Gemini APIへ直接通信します（拡張機能のCORS制約回避のため。EchoLearningの中継サーバーは存在しません）。
- **オプションのホスト権限 `https://huggingface.co/*`、`https://*.hf.co/*`:** ハードモード（ローカル **SenseVoice-Small INT8**）で **Download & Activate** を押したときだけ要求し、`DennisHuang648/SenseVoiceSmall-onnx`（`model_quant.onnx`, `am.mvn`, `tokens.json`）を1回だけダウンロードしてChrome Cache Storageに保存します。

*(意図的に除外している権限: `"tabs"`、`"activeTab"`、`"cookies"`、`"webRequest"`、`"<all_urls>"`)*

---

## 4. CWS審査担当者への説明（APIキーなしでのテスト手順 ※提出時は英語を使用）

> Gemini APIキーがなくても、画面全体・日本語ふりがな／英語字幕・文脈辞書ポップアップ・マイク録音・ローカル4指標発音採点・対話Q&A UIをテストできます。
> 1. ツールバーのEchoLearningアイコンをクリックしてサイドパネルを開きます。
> 2. ウェルカムカードの **Try Demo Lesson (No Key Needed)**（または **English Demo**）をクリックします。
> 3. 字幕内の単語をクリックしてオフライン辞書シートを確認します。
> 4. **AI Shadowing Practice** を開き、**Listen & Repeat** または **Record Yourself**（レギュラー／ハードのローカルSenseVoice-Small）でローカルWeb Workerの採点とピッチ曲線を確認します。
> 5. 実際のYouTube字幕取得、AI字幕生成、Gemini Live音声認識、対話Q&A生成を試す場合は、設定にGoogle AI Studioのキーを入力して `Verify & Save` を押し、`youtube.com/watch?v=...` のタブを開いてください。

---

## 5. プライバシー慣行タブ確認リスト

- **公開プライバシーポリシーURL:** `doc/PRIVACY_POLICY.md` を公開HTTPS URL（GitHub Pagesなど）でホストし、そのURLを入力します。
- **データ使用の開示:**
  - **ウェブサイトコンテンツ** にチェック（学習者が読み込みを選んだYouTube動画のURLとタイトル）。
  - **音声 / ボイス** にチェック（レギュラーモードまたはBYOKコーチ機能使用時にGoogle Geminiへ直接送信。ハードモードの **SenseVoice-Small** は100%ブラウザ内処理）。
  - 個人情報・金融・健康・位置情報・閲覧履歴は **チェックなし**。
- **限定的使用（Limited Use）の誓約:** 3項目すべてにチェック。

---

## 6. EUデジタルサービス法（DSA）トレーダー区分

- **v2.0.0（無料・BYOK・課金なし）:** **非トレーダー** を選択。

---

## 7. 申請前アセット確認チェックリスト

- [x] `release/echolearning-extension-v2.0.0.zip` を `npm run package:extension` でビルド済み（不要ファイル0件）
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG（`96x96` セーフエリア内）
- [x] ZIP内4言語ロケール検証済み（`en`, `ja`, `zh_TW`, `zh_CN`）
- [ ] `store-assets/V2/` にV2用のプロモーション画像と `1280x800` RGB PNGスクリーンショットを追加（3段階字幕・ハードモードの累積ライブ文字起こし・対話Q&Aを掲載推奨）
- [ ] `doc/PRIVACY_POLICY.md` の公開HTTPS URLを準備
- [ ] `chrome://extensions` で `dist-extension/` の手動E2E最終確認

---
---

<a id="繁體中文"></a>
# 繁體中文

## 1. 商店刊登文案

- **標題（75 字元以內）:**
  `EchoLearning — YouTube AI 影子跟讀與口說教練`
- **簡短說明（132 字元以內）:**
  `別只盯著 YouTube 字幕看！用喜歡的影片開口練英文與日文，搭配不美化發音的 AI 評分與即時互動問答，真的練出流利口說。`
- **類別:** `教育`
- **語言:** `繁體中文`（應用程式支援 English、日本語、繁體中文、简体中文）
- **瀏覽權限:** v2.0.0 正式推出時選 `公開`（私人測試階段再選 `不公開`）

### 完整說明

> **別只盯著 YouTube 字幕看。現在就開口，把看影片變成真的口說力。**
>
> 英文、日文的文章你大多看得懂，教材慢慢唸也聽得明白；可是只要點開真實的 YouTube 影片，輪到你開口時腦袋卻一片空白。你是不是也卡在這裡很久了？
>
> 一般的 YouTube 學語言工具，多半只是幫你多加一行翻譯字幕，結果你還是在「默默閱讀」。更麻煩的是，許多語音工具會偷偷幫你修正發音，把原本該練的地方全部蓋掉。**EchoLearning V2 刻意反過來做：**它就開在 YouTube 旁邊，帶你真的開口跟著說、不美化你的聲音，還會直接考你剛剛聽懂了沒。
>
> **為什麼 EchoLearning V2 不一樣？**
>
> - **三種聰明字幕模式（額度歸零也能用）:**
>   - **本機離線模式：** **0 次** Gemini API 呼叫，直接載入 YouTube 字幕；日文漢字還會自動加上內建離線辭典的假名注音，漂漂亮亮排在漢字上方。
>   - **平衡 AI 模式：** 透過 Gemini 3.5 Flash Lite 整理標點與自然斷句，保留乾淨的日文原文，不會把注音亂塞進句子裡。
>   - **高準確度模式：** 遇到沒有字幕的影片，就用 Gemini 4 Hydrogen（Medium Thinking）幫你重新產生逐字稿。
>   - 另外還有**雙語閱讀器開關**，想挑戰純聽力時，按一下就能把翻譯藏起來。
>
> - **兩種「說實話」的口說練習模式:**
>   - **一般模式：** 使用 Google Gemini 即時語音辨識，邊說邊看結果，還能開啟嚴格檢查確認你到底唸了哪些字。
>   - **困難模式（100% 離線隱私）：** 只需一次性下載約 230 MB，**SenseVoice-Small** 就會直接跑在你的瀏覽器裡。錄音完全不離開電腦，不會自動美化或偷改你的字，辨識文字會即時累積在畫面上，還會標出每個字的信心度，連 **30–40 分鐘** 的長時間跟讀也穩穩撐住。
>
> - **四大面向口說與語調報告:**
>   每次錄完立刻看到 *內容正確度*、*發音*、*流暢度* 與 *語調節奏（視覺化音高曲線）*，哪一句卡住一目瞭然。
>
> - **全新推出 — 互動式 AI 問答:**
>   「聽起來好像懂了」不等於「真的答得出來」。系統會依照你**實際選取練習的片段**，自動出 **1 到 10 題** 問答。你可以直接用講的，看著 AI 即時把回答轉成可編輯的文字再送出，也可以用打字的。想聽提示嗎？按一下 **「聆聽內容」**，影片就會跳到線索所在的句子，播完**自動暫停**！考完還能從問答報告一鍵重聽每一題的佐證片段。
>
> - **專為 YouTube 學習打造的小貼心:**
>   - Chrome 側邊面板直接並排顯示，一般影片、Shorts 甚至禁止嵌入的影片都能練。
>   - 遇到廣告會自動暫停，還會擋住 YouTube 自動播放，不怕練到一半跳去別支影片。
>   - 點一下任何英文或日文字詞，就能看到符合上下文的意思、發音（IPA / 日文聲調）、例句和朗讀音訊。
>   - 支援單字庫收藏、Anki CSV 匯出，點開歷史紀錄就能一鍵跳回原本那支影片繼續練。
>
> **每天 10 分鐘，輕鬆養成開口習慣**
> 1. **挑支喜歡的影片：** 打開任意 YouTube 影片或 Shorts，再開啟 EchoLearning。
> 2. **載入字幕：** 依需求選本機離線、平衡 AI 或高準確度模式。
> 3. **聽懂重點：** 用 0.75 倍到 1.25 倍重複聽難句，不懂的字點一下馬上查。
> 4. **大聲跟讀：** 先用「聽後複述」逐句練，再挑戰「同步跟讀」。
> 5. **問答驗收：** 開口回答互動問答確認真的聽懂，順手把新單字存起來。
>
> **免設定、免金鑰，10 秒立刻試用**
> 內建英文與日文 **示範課程**，不用輸入 API 金鑰，馬上就能體驗逐字稿、假名注音、字典、本機評分和互動問答。
>
> **完全免費、無訂閱制、資料留在你手上**
> EchoLearning 不收月費，也沒有任何 EchoLearning 雲端伺服器。若要使用 YouTube AI 逐字稿與一般模式教練，只需填入你自己在 Google AI Studio 申請的 Gemini API 金鑰。金鑰只保存在瀏覽器的隔離空間裡，直接與 Google 連線；你的錄音、單字庫、紀錄和備份，全都安心留在自己的電腦中。
>
> **使用前的小提醒**
> - 發音分數適合當作自主練習參考，不能取代老師指導或真人對話。
> - 專為桌面版 Chromium 瀏覽器設計（Chrome 116 以上、Edge、Brave、Arc），暫不支援 iOS 與 Android。
> - 介面支援 English、日本語、繁體中文與 简体中文。

---

## 2. 單一用途說明（Single Purpose）

> EchoLearning 只有一個用途：讓語言學習者在 Chrome 側邊面板中，一邊看 YouTube 影片，一邊透過互動逐字稿、上下文辭典、發音教練與對應練習片段的互動式問答，練習英文與日文的影子跟讀。

---

## 3. 權限說明（貼到 CWS 說明欄位 ※送審時請貼英文版）

- **`sidePanel`:** 在學習者目前的 YouTube 分頁旁顯示同步逐字稿閱讀器、上下文辭典、跟讀練習區與互動式問答。
- **`storage`:** 儲存介面語言、模式選擇等偏好設定，並將使用者的 Gemini API 金鑰嚴格隔離在 `TRUSTED_CONTEXTS`（`chrome.storage.local.setAccessLevel`）。
- **`unlimitedStorage`:** 避免 Chrome 清除 IndexedDB 中的錄音（`audio_recordings`）、快取 TTS 音訊、逐字稿、問答紀錄與學習進度。
- **主機權限 `https://www.youtube.com/*`:** 注入輕量的 HTML5 `<video>` 橋接程式（`content/youtubeBridge.js`），支援時間軸同步、區段自動暫停循環、阻擋自動播放跳片與廣告偵測；並透過同源字幕輔助腳本（`content/youtubeMainBridge.js`、`world: "MAIN"`、不新增權限）穩定取得 YouTube 字幕，且不要求廣泛的 `"tabs"` 權限即可讀取目前 YouTube 分頁網址、標題與公開 oEmbed 資訊。
- **主機權限 `https://generativelanguage.googleapis.com/*`:** 僅在使用者主動操作時，透過其個人 BYOK 金鑰直接由 Chrome 連線 Google Gemini API（沒有任何 EchoLearning 中介伺服器）。
- **選用主機權限 `https://huggingface.co/*`、`https://*.hf.co/*`:** 僅在學習者於困難模式（本機 **SenseVoice-Small INT8**）按下 **Download & Activate** 時請求，一次性下載 `DennisHuang648/SenseVoiceSmall-onnx`（`model_quant.onnx`, `am.mvn`, `tokens.json`）並快取在 Chrome Cache Storage 中。

*(刻意不申請：`"tabs"`、`"activeTab"`、`"cookies"`、`"webRequest"`、`"<all_urls>"`。)*

---

## 4. CWS 審查人員說明（無 API 金鑰測試步驟 ※送審時請貼英文版）

> 不必輸入 Gemini API 金鑰，也能完整測試介面、日文假名注音與英文逐字稿、辭典彈出視窗、麥克風錄音、本機四大面向聲學評分與互動式問答畫面：
> 1. 點擊工具列 EchoLearning 圖示開啟側邊面板。
> 2. 在歡迎卡片點擊 **Try Demo Lesson (No Key Needed)**（或 **English Demo**）。
> 3. 點擊逐字稿中的任一單字，開啟離線上下文辭典。
> 4. 展開 **AI Shadowing Practice** 測試 **Listen & Repeat** 或 **Record Yourself**（一般模式或困難模式本機 SenseVoice-Small），驗證本機 Web Worker 評分與音高曲線。
> 5. 若需測試即時 YouTube 字幕擷取、AI 逐字稿、Gemini Live 辨識或即時問答出題，請於設定輸入 Google AI Studio 金鑰並按 `Verify & Save`，再開啟任一 `youtube.com/watch?v=...` 分頁。

---

## 5. 隱私權設計分頁檢查清單

- **公開隱私權政策網址:** 將 `doc/PRIVACY_POLICY.md` 託管成公開 HTTPS 網址（例如 GitHub Pages）後貼上。
- **資料使用揭露:**
  - 勾選 **網站內容**（使用者選擇載入的 YouTube 影片網址與標題）。
  - 勾選 **音訊／語音**（僅在一般模式或選用的 BYOK 教練功能中直接傳送給 Google Gemini；困難模式 **SenseVoice-Small** 為 100% 瀏覽器本機處理）。
  - 個人資訊／財務／健康／位置／瀏覽紀錄請維持 **不勾選**。
- **有限使用聲明:** 三項全部勾選。

---

## 6. 歐盟數位服務法（DSA）交易者身分

- **v2.0.0（免費、BYOK、無付費）:** 選擇 **非交易者**。

---

## 7. 送審前素材確認清單

- [x] 已透過 `npm run package:extension` 建置 `release/echolearning-extension-v2.0.0.zip`（衛生掃描通過）
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG，置中於 `96x96` 安全區
- [x] ZIP 內四語系 `_locales` 均已驗證（`en`, `ja`, `zh_TW`, `zh_CN`）
- [ ] 在 `store-assets/V2/` 補上 V2 宣傳圖與 `1280x800` RGB PNG 截圖（建議呈現三種字幕模式、困難模式即時累積逐字稿與互動式問答）
- [ ] 發布 `doc/PRIVACY_POLICY.md` 的公開 HTTPS 網址
- [ ] 在 `chrome://extensions` 完成 `dist-extension/` 手動端對端驗證

---
---

<a id="简体中文"></a>
# 简体中文

## 1. 商店展示文案

- **标题（75 字符以内）:**
  `EchoLearning — YouTube AI 影子跟读与口语教练`
- **简短说明（132 字符以内）:**
  `别只盯着 YouTube 字幕看了！用爱看的视频开口练英语和日语，不美颜发音的 AI 评分加实时互动问答，真正练出流利口语。`
- **类别:** `教育`
- **语言:** `简体中文`（应用支持 English、日本語、繁體中文、简体中文）
- **可见性:** v2.0.0 正式发布选 `公开`（内测阶段再选 `不公开`）

### 完整说明

> **别只盯着 YouTube 字幕看了。现在就开口，把刷视频变成真口语。**
>
> 英语、日语文章你大多能看懂，教材放慢速也听得明白；可一打开真实的 YouTube 视频，轮到你开口时却卡壳半天。是不是觉得学了很多年，还是停留在“哑巴外语”？
>
> 常见的 YouTube 语言工具，大多只是多加一行双语字幕，结果你还是在“默默阅读”。更尴尬的是，不少语音工具会自动美化你的发音，把你读错的地方悄悄改对。**EchoLearning V2 偏偏反着来：**它就开在 YouTube 旁边，逼你真的开口跟着说、不美颜你的发音，还要当场考考你到底听懂没有。
>
> **EchoLearning V2 到底强在哪里？**
>
> - **三种聪明字幕模式（额度用完照样能学）:**
>   - **本地离线模式：** **0 次** Gemini API 调用，秒开 YouTube 字幕；日语汉字还会自动挂上内置离线词典的假名注音，干干净净排在汉字上方。
>   - **平衡 AI 模式：** 用 Gemini 3.5 Flash Lite 整理标点和自然断句，保持日语正文纯净，不会把假名乱塞进句子里。
>   - **高准确度模式：** 遇到没有字幕的视频，也能用 Gemini 4 Hydrogen（Medium Thinking）帮你重新生成逐字稿。
>   - 还带**双语阅读器开关**，想考验纯听力时，点一下就能隐藏翻译。
>
> - **两种“说真话”的口语练习模式:**
>   - **常规模式：** 用 Google Gemini 实时语音识别，边说边看反馈，还能开启严格检查，看看你到底说出了哪些词。
>   - **困难模式（100% 本地隐私）：** 只需一次性下载约 230 MB，**SenseVoice-Small** 就能直接跑在你的浏览器里。录音绝不上传离开电脑，绝不偷偷帮你改错字，识别出的文字会实时往后累加显示，还给出每个词的置信度，**30–40 分钟** 长跟读也能稳稳跑完。
>
> - **四大维度口语与语调报告:**
>   每次录完立刻看到 *内容准确度*、*发音*、*流利度* 和 *语调节奏（可视化音高曲线）*，哪里读不顺一眼就懂。
>
> - **全新上线 — 互动式 AI 问答:**
>   “听起来好像懂了”不等于“真的答得出来”。EchoLearning V2 会严格根据你**刚练完的片段**，自动生成 **1 到 10 道** 问题。你可以直接开口说，看着 AI 实时转成可编辑的文字再提交，也可以打字作答。没听清？点一下 **“听这段内容”**，视频直接跳到线索那一句，播完**自动暂停**！报告里也能随时回放每一题的原声依据。
>
> - **顺手又省心的 YouTube 学习体验:**
>   - Chrome 侧边栏并排显示，普通视频、Shorts 甚至禁止嵌入的视频都能直接练。
>   - 遇到广告自动暂停，还会拦住 YouTube 自动播放，不怕练到一半突然跳到下一个视频。
>   - 点一下任意英语或日语单词，立刻看懂语境释义、音标/声调、例句和真人感发音。
>   - 支持单词本收藏、Anki CSV 导出，点开历史记录一键跳回原视频继续练。
>
> **每天 10 分钟，轻松养成开口习惯**
> 1. **选个爱看的视频：** 打开任意 YouTube 视频或 Shorts，再启动 EchoLearning。
> 2. **加载字幕：** 按需选本地离线、平衡 AI 或高准确度模式。
> 3. **听懂细节：** 用 0.75 倍到 1.25 倍循环难句，生词一点就查。
> 4. **大声跟读：** 先用“听后复述”逐句练，再挑战“同步跟读”。
> 5. **问答过关：** 开口回答互动问答检验理解，顺手收藏新词复习。
>
> **零设置、免密钥，10 秒直接试**
> 内置英语和日语 **示范课程**，不用填 API 密钥，立刻体验逐字稿、假名注音、词典、本地评分和互动问答。
>
> **完全免费、没有订阅、数据只归你**
> EchoLearning 不收月费，也没有任何 EchoLearning 云端服务器。需要使用 YouTube AI 逐字稿和常规模式教练时，填入你自己在 Google AI Studio 申请的 Gemini API 密钥即可。密钥只保存在浏览器的隔离空间中，直接连接 Google；你的录音、单词本、记录和备份，全部安全地留在自己电脑里。
>
> **使用前的小提示**
> - 发音评分适合自主练习参考，不能替代老师指导或真实对话。
> - 专为桌面版 Chromium 浏览器打造（Chrome 116 及以上、Edge、Brave、Arc），暂不支持 iOS 和 Android。
> - 界面支持 English、日本語、繁體中文 与 简体中文。

---

## 2. 单一用途说明（Single Purpose）

> EchoLearning 只有一个用途：让语言学习者在 Chrome 侧边栏里，边看 YouTube 视频，边借助互动逐字稿、语境词典、发音教练和对应练习片段的互动问答，练习英语和日语的影子跟读。

---

## 3. 权限说明（粘贴到 CWS 说明栏 ※提交时请使用英文版）

- **`sidePanel`:** 在学习者当前的 YouTube 标签页旁显示同步逐字稿阅读器、语境词典、跟读练习区和互动问答。
- **`storage`:** 保存界面语言、模式选择等偏好设置，并将用户的 Gemini API 密钥严格隔离在 `TRUSTED_CONTEXTS`（`chrome.storage.local.setAccessLevel`）。
- **`unlimitedStorage`:** 防止 Chrome 清除 IndexedDB 中的录音（`audio_recordings`）、缓存 TTS 音频、逐字稿、问答记录和学习进度。
- **主机权限 `https://www.youtube.com/*`:** 注入轻量的 HTML5 `<video>` 桥接脚本（`content/youtubeBridge.js`），用于时间同步、区间自动暂停循环、拦阻自动播放跳转和广告检测；并通过同源字幕辅助脚本（`content/youtubeMainBridge.js`、`world: "MAIN"`、无新增权限）稳定提取 YouTube 字幕，同时在无需广泛 `"tabs"` 权限的情况下读取当前 YouTube 标签页网址、标题与公开 oEmbed 信息。
- **主机权限 `https://generativelanguage.googleapis.com/*`:** 仅在用户主动操作时，使用个人 BYOK 密钥直接由 Chrome 连接 Google Gemini API（没有任何 EchoLearning 中转服务器）。
- **可选主机权限 `https://huggingface.co/*`、`https://*.hf.co/*`:** 仅在用户于困难模式（本地 **SenseVoice-Small INT8**）点击 **Download & Activate** 时请求，用于一次性下载 `DennisHuang648/SenseVoiceSmall-onnx`（`model_quant.onnx`, `am.mvn`, `tokens.json`）并缓存在 Chrome Cache Storage 中。

*(有意不申请：`"tabs"`、`"activeTab"`、`"cookies"`、`"webRequest"`、`"<all_urls>"`。)*

---

## 4. CWS 审核人员说明（无 API 密钥测试步骤 ※提交时请使用英文版）

> 无需 Gemini API 密钥，也能完整测试界面、日语假名注音与英语逐字稿、词典弹窗、麦克风录音、本地四大维度声学评分和互动问答界面：
> 1. 点击工具栏 EchoLearning 图标打开侧边栏。
> 2. 在欢迎卡片点击 **Try Demo Lesson (No Key Needed)**（或 **English Demo**）。
> 3. 点击逐字稿中的任意单词，打开离线语境词典。
> 4. 展开 **AI Shadowing Practice** 测试 **Listen & Repeat** 或 **Record Yourself**（常规模式或困难模式本地 SenseVoice-Small），验证本地 Web Worker 评分与音高曲线。
> 5. 若需测试实时 YouTube 字幕提取、AI 逐字稿、Gemini Live 识别或实时问答出题，请在设置输入 Google AI Studio 密钥并点击 `Verify & Save`，再打开任意 `youtube.com/watch?v=...` 标签页。

---

## 5. 隐私权规范标签页检查清单

- **公开隐私政策网址:** 将 `doc/PRIVACY_POLICY.md` 托管成公开 HTTPS 网址（例如 GitHub Pages）后粘贴。
- **数据使用披露:**
  - 勾选 **网站内容**（用户选择加载的 YouTube 视频网址与标题）。
  - 勾选 **音频／语音**（仅在常规模式或可选 BYOK 教练功能中直接发送给 Google Gemini；困难模式 **SenseVoice-Small** 为 100% 浏览器本地处理）。
  - 个人信息／财务／健康／位置／浏览记录请保持 **不勾选**。
- **有限使用声明:** 三项全部勾选。

---

## 6. 欧盟《数字服务法》（DSA）交易者身份

- **v2.0.0（免费、BYOK、无付费）:** 选择 **非交易者**。

---

## 7. 提交前素材核对清单

- [x] 已通过 `npm run package:extension` 构建 `release/echolearning-extension-v2.0.0.zip`（卫生扫描通过）
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG，居中于 `96x96` 安全区
- [x] ZIP 内四语系 `_locales` 均已验证（`en`, `ja`, `zh_TW`, `zh_CN`）
- [ ] 在 `store-assets/V2/` 补充 V2 宣传图与 `1280x800` RGB PNG 截图（建议展示三种字幕模式、困难模式实时累加逐字稿与互动问答）
- [ ] 发布 `doc/PRIVACY_POLICY.md` 的公开 HTTPS 网址
- [ ] 在 `chrome://extensions` 完成 `dist-extension/` 手动端到端验证
