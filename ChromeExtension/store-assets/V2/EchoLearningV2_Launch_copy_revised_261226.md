# EchoLearning — Chrome Web Store Launch Copy & Submission Pack

**Date:** 2026-12-26  
**Package Version:** `2.0.1` (Manifest V3)  
**Supported Store Locales:** `en` (English), `ja` (日本語), `zh_TW` (繁體中文), `zh_CN` (简体中文)  
**Release Package:** `release/echolearning-extension-v2.0.1.zip`  
**Synced Extension Metadata:** `public/extension/_locales/{en,ja,zh_TW,zh_CN}/messages.json`

## Contents
- [English](#english)
- [日本語](#日本語)
- [繁體中文](#繁體中文)
- [简体中文](#简体中文)

---

## Copywriting & Accuracy Notes (Internal — Do Not Paste Into Store)

- **Product Naming:** All user-facing store copy refers to the product simply as **EchoLearning** (no version tags or "V2" branding).
- **Hook & Readability Strategy:** Opens immediately with the real frustration English and Japanese learners face (understanding subtitles silently yet freezing when speaking), contrasts passive subtitle readers and auto-correcting voice apps against EchoLearning's active speaking + honest listening + clip-matched Q&A, and stays at an easy ~6th-grade reading level across all four languages. Necessary abbreviations (`AI`, `API`, `Q&A`, `IPA`, `CSV`, `MB`) are briefly explained in plain language.
- **Accuracy Verification Against Code:**
  - Localized button and mode labels match `src/i18n/translations.ts` and `src/components/ByokSetupView.tsx` 1:1.
  - Clarified no-key Demo Lesson scope (transcripts, offline Japanese Furigana, offline context dictionary, microphone recording, and local 4-part voice scoring work with zero key; Interactive Q&A generation/grading uses your Google Gemini API key or Chrome's optional built-in on-device AI when available).
  - Removed raw AI model codenames and developer jargon from user-facing descriptions while keeping exact technical details in Sections 3–7 for Chrome Web Store reviewers.

### Synced Title & Short Description Limits (1:1 with `_locales/*/messages.json`)

| Locale | Title (`extName`, max 75 chars) | Short Description (`extDesc`, max 132 chars) |
| --- | --- | --- |
| `en` | `EchoLearning — AI YouTube Shadowing & Speaking Coach` (52) | `Stop just reading YouTube subtitles. Turn videos into English & Japanese speaking practice: shadow, record, get feedback, and quiz.` (131) |
| `ja` | `EchoLearning — YouTubeで話すAIシャドーイング＆発音コーチ` (40) | `字幕を読むだけで終わらせない。好きなYouTube動画で英語・日本語の会話練習。まねして話して、録音、採点、クイズまで。` (60) |
| `zh_TW` | `EchoLearning — YouTube AI 影子跟讀與口說教練` (35) | `別再只盯著 YouTube 字幕看！把喜歡的 YouTube 影片變成英語、日語口說練習：跟讀、錄音、看回饋，再來個小測驗。` (62) |
| `zh_CN` | `EchoLearning — YouTube AI 影子跟读与口语教练` (35) | `别只盯着 YouTube 字幕看了！把喜欢的 YouTube 视频变成英语、日语口语练习：跟读、录音、看反馈，再来个小测验。` (62) |

> **Submission tip:** Chrome Web Store pulls the localized **Title** and **Short Description** directly from `_locales/*/messages.json` inside the uploaded ZIP. All four strings above match the packaged files 1:1 and contain no version tags.

---
---

<a id="english"></a>
# English

## 1. Store Listing Copy

- **Title (max 75 chars):**
  `EchoLearning — AI YouTube Shadowing & Speaking Coach`
- **Short Description (max 132 chars):**
  `Stop just reading YouTube subtitles. Turn videos into English & Japanese speaking practice: shadow, record, get feedback, and quiz.`
- **Category:** `Education`
- **Language:** `English` (app supports English, 日本語, 繁體中文, 简体中文)
- **Visibility:** `Public` *(use `Unlisted` only if running a private test before going live)*

### Full Description

**Turn favorite YouTube videos into English & Japanese speaking practice.**

## Your favorite YouTube video is now your speaking lesson.
 
No boring textbook recordings. Pick something you actually want to watch, open EchoLearning in Chrome's Side Panel (a space next to the web page), and spend 10 minutes listening, shadowing (speaking along), and speaking. Then take a quick quiz to see what stuck.
 
### Your easy 10-minute routine
 
1. **Pick a video.** Open a YouTube video or Short, then click EchoLearning.
2. **Get subtitles.** Choose Local, Balanced, or High Accuracy.
3. **Listen and tap words.** Replay hard lines at 0.75x, 0.85x, 1.0x, or 1.25x speed.
4. **Speak out loud.** Use *Listen and repeat* (hear a line, then say it) or *Simultaneous shadowing* (speak along with the speaker).
5. **Check what stuck.** Answer questions, then save useful words.
 
### Three kinds of subtitles
 
- **Local:** Gets YouTube's own captions without using cloud AI (AI that runs over the internet). It also adds furigana, the small reading hints above Japanese kanji.
- **Balanced:** Uses Google's Gemini AI to fix missing punctuation and split long lines into natural sentences.
- **High Accuracy:** Uses deeper Gemini AI to write new subtitles from the video's sound, even if the video has none.
 
If you reach a free daily AI limit, EchoLearning steps down to the next mode so you can keep studying. You can also turn furigana or translation on and off to test your listening.
 
### Two ways to practice speaking
 
- **Regular Mode:** Gemini turns your speech into text beside the video. Turn on the strict word check to see what you really said, without auto-correction.
- **Hard Mode (private and offline speech-to-text):** A speech tool called SenseVoice runs inside your browser after a one-time download of about 230 MB (megabytes, a measure of file size). Your voice never leaves your computer, and your words are not auto-corrected. Watch your words appear as you talk, with a confidence score for each word (how sure the tool is). Use it for 1-minute drills or 30–40 minute sessions.
 
### A clear 4-part voice report
 
After each recording, see scores for:
 
- **Content Accuracy:** Did you say the right words?
- **Pronunciation:** How clear were your sounds?
- **Fluency:** How smoothly did you speak?
- **Tone and Rhythm:** A simple graph shows how your voice goes up and down.
 
### Questions about your clip
 
EchoLearning makes 1 to 10 questions from the exact clip you practiced. Speak your answer and edit the text on screen, or type it. Stuck? Click **Listen to the content** to jump to the clue. The video pauses when that line ends. You can also replay proof clips from your question report.
 
### Made for real YouTube watching
 
- Works beside regular videos, Shorts, live replays, and videos that can't be played on other sites or apps.
- Pauses when an ad starts, and stops autoplay when the video ends.
- Click an English or Japanese word to see its meaning in that sentence, examples, and audio. It also shows IPA (symbols for pronunciation) or Japanese pitch accent (where your voice goes high or low).
- Save words to your **Vocabulary Vault**. Export them as a CSV (simple table) file for Anki, a flashcard app.
- Back up your library on your computer, and return to saved videos from **History**.
 
### Try it in 10 seconds
 
Open EchoLearning and click **Try Demo Lesson (No Key Needed)** or **English Demo**. Try subtitles, offline Japanese furigana, the offline word dictionary, voice recording, and the on-device 4-part voice report. No sign-up needed.
 
### Free to use, with no subscription
 
There are no monthly fees, EchoLearning accounts, or EchoLearning cloud servers. For cloud AI subtitles, Regular Mode coaching, and questions on your own videos, add your free Google Gemini API key (a personal code from Google AI Studio). Google's usage limits apply. The questions can also use Chrome's built-in AI if your browser has it.
 
Your key is kept in Chrome's private extension storage. Your recordings, words, subtitles, and backups are saved on your computer. When you use Google's cloud AI, the audio or text it needs is sent to Google.
 
### Good to know
 
- Voice scores are friendly study guides. They don't replace a teacher or real conversation.
- Works on computers with Chrome 116 or newer and similar browsers (Edge, Brave, Arc). It does not work on phones or tablets.
- Menus are available in English, Japanese, Traditional Chinese, and Simplified Chinese.

---

## 2. Single Purpose Statement

> EchoLearning has a single purpose: helping language learners practice English and Japanese speaking alongside YouTube videos in the Chrome Side Panel using interactive transcripts, context dictionary lookup, pronunciation coaching, and clip-matched Interactive Q&A.

---

## 3. Permission Justifications (Paste into CWS Justification Fields)

- **`sidePanel`:** Displays the synced transcript reader, context dictionary sheet, shadowing studio, and Interactive Q&A alongside the learner's active YouTube tab.
- **`storage`:** Stores user preferences (UI language, mode selection, model overrides) and keeps the learner's own Gemini API key strictly isolated inside `TRUSTED_CONTEXTS` (`chrome.storage.local.setAccessLevel`).
- **`unlimitedStorage`:** Prevents Chrome from evicting IndexedDB audio recordings (`audio_recordings`), streaming session audio chunks (`pcm_chunks`), cached pronunciation TTS WAVs, transcripts, Q&A history, and learner progress.
- **Host permission `https://www.youtube.com/*`:** Injects the lightweight HTML5 `<video>` bridge (`content/youtubeBridge.js`) for timestamp sync, segment-bounded auto-pausing loops, autoplay suppression, and ad detection, plus a minimal same-origin caption helper (`content/youtubeMainBridge.js`, `world: "MAIN"`, no extra permission) so YouTube captions load reliably; also reads the active YouTube tab URL/title without requesting broad `"tabs"` access and fetches public YouTube oEmbed metadata.
- **Host permission `https://generativelanguage.googleapis.com/*`:** Sends user-triggered requests directly from Chrome to the Google Gemini API using the learner's own BYOK (Bring Your Own Key) API key (bypasses extension CORS limits; no EchoLearning backend server exists).
- **Optional host permissions `https://huggingface.co/*`, `https://*.hf.co/*`:** Requested only if the learner clicks **Download & Activate** for Hard Mode (on-device **SenseVoice-Small INT8**), to download `DennisHuang648/SenseVoiceSmall-onnx` (`model_quant.onnx`, `am.mvn`, `tokens.json`) once and cache it in Chrome Cache Storage.

*(Intentionally omitted: `"tabs"`, `"activeTab"`, `"cookies"`, `"webRequest"`, and `"<all_urls>"`.)*

---

## 4. CWS Reviewer Instructions (No-Key Testing)

Paste into the **Reviewer Notes** field:

> You can test the interface, interactive Japanese Furigana and English transcripts, offline context dictionary popup, microphone recording, and local 4-pillar acoustic scoring **without** a Gemini API key:
> 1. Click the EchoLearning toolbar icon to open the Side Panel.
> 2. On the welcome card, click **Try Demo Lesson (No Key Needed)** (or **English Demo**).
> 3. Click any word in the transcript to open the offline context dictionary sheet.
> 4. Open the **AI Shadowing Practice** drawer to test **Listen and repeat** or **Record Yourself** (Hard Mode on-device SenseVoice-Small after optional one-time download, or local audio capture) and verify the local Web Worker 4-pillar acoustic score and pitch contour report.
> 5. To test live YouTube caption extraction (`Local` tier uses 0 Gemini calls; `Balanced` and `High Accuracy` use Gemini), Regular Mode Gemini Live speech recognition, or Interactive Q&A question generation & grading (which uses your Gemini API key or Chrome's optional on-device `LanguageModel` if available), enter a Google AI Studio key in Settings (`Verify & Save`) and open any `youtube.com/watch?v=...` tab.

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

- **Free, BYOK, no checkout:** Select **Non-Trader** in the CWS Developer Dashboard.
- *(If introducing a paid plan later, verify contact details and switch to **Trader** before enabling external checkout.)*

---

## 7. Pre-Submission Asset Verification Checklist

- [x] `release/echolearning-extension-v2.0.1.zip` built via `npm run package:extension` (hygiene scan passed, 0 dev files, 0 source maps)
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG centered inside the `96x96` safe zone
- [x] Four localized metadata bundles verified in ZIP (`_locales/en`, `_locales/ja`, `_locales/zh_TW`, `_locales/zh_CN`)
- [ ] Add updated promotional images & `1280x800` RGB PNG screenshots in `store-assets/V2/` (currently `store-assets/V1/` holds earlier screenshots & `440x280` promo tile; recommend showcasing 3-tier subtitles, Hard Mode live accumulating SenseVoice transcript, and Interactive Q&A)
- [ ] Public HTTPS URL published for `doc/PRIVACY_POLICY.md`
- [ ] Final manual E2E pass in `chrome://extensions` (`Load unpacked` from `dist-extension/`):
  - No-key Demo Lesson (JA & EN)
  - BYOK invalid key vs. valid key flow
  - Local, Balanced (`gemini-3.5-flash-lite`), and High Accuracy (`gemini-4-hydrogen` Medium Thinking) subtitle modes
  - Hard Mode SenseVoice-Small live accumulating transcription (verify no overwrite + long-session stability)
  - Interactive Q&A dynamic question count (`1–10`), live editable voice answer transcription, and **Listen to the content** / Q&A report segment auto-pause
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
  `字幕を読むだけで終わらせない。好きなYouTube動画で英語・日本語の会話練習。まねして話して、録音、採点、クイズまで。`
- **カテゴリ:** `教育`
- **言語:** `日本語`（アプリ画面は English / 日本語 / 繁體中文 / 简体中文 に対応）
- **公開範囲:** 正式公開時は `公開`（事前テスト中のみ `限定公開`）

### 詳細な説明

**字幕を目で追うだけで終わっていませんか？好きなYouTube動画で英語・日本語の会話練習。まねして話して、録音、採点、クイズまで。**

## お気に入りのYouTube動画が、今日から会話レッスンに。
 
退屈な教材の音声はもういりません。見たい動画を選んで、Chromeのサイドパネル(ページの横に出る画面)でEchoLearningを開きましょう。10分間、聞いて、まねして、話します。最後にクイズで、覚えたことを確かめます。
 
### かんたん10分の練習
 
1. **動画を選ぶ。** YouTubeの動画かショートを開いて、EchoLearningをクリックします。
2. **字幕を用意する。** 「Local」「Balanced」「High Accuracy」から選びます。
3. **聞いて、単語を調べる。** むずかしい文は0.75倍、0.85倍、1.0倍、1.25倍でくり返し聞けます。
4. **声に出す。** 「Listen and repeat」(聞いてから言う)か、「Simultaneous shadowing」(話し手と一緒に言う)で練習します。
5. **確かめる。** 質問に答えて、役立つ単語を保存します。
 
### 選べる3つの字幕
 
- **Local(かんたん):** クラウドAI(インターネットの先で動くAI)を使わずに、YouTubeの字幕を読み込みます。漢字のふりがなも付きます。
- **Balanced(バランス):** GoogleのAI「Gemini」が、抜けた句読点を直し、長い字幕を自然な文に分けます。
- **High Accuracy(高精度):** Geminiがより深く分析し、動画の音声から字幕を作り直します。字幕がない動画でも使えます。
 
無料のAIが1日の上限に達しても、次のモードに切り替わるので、勉強を続けられます。ふりがなや翻訳を消して、聞き取りの力を試すこともできます。
 
### 話す練習は2通り
 
- **Regular Mode(通常モード):** Geminiが、話した言葉を動画の横で文字にします。きびしい単語チェックをオンにすると、自動で直さず、実際に言った言葉が分かります。
- **Hard Mode(ハードモード):** 音声の文字化が、自分のパソコンの中だけで行われます。最初に一度だけ、約230MB(メガバイト。データの大きさの単位)の音声認識ツール「SenseVoice」をダウンロードすれば、ネットなしで文字化できます。声は外に送られず、言葉も勝手に直されません。話すとすぐ文字が出て、単語ごとの信頼度(ツールの自信の度合い)も見られます。1分の練習にも、30〜40分の練習にも使えます。
 
### 4つの項目で分かる声のレポート
 
録音のたびに、次の点数が出ます。
 
- **内容の正しさ:** 正しい言葉を言えたか
- **発音:** 音がはっきりしていたか
- **なめらかさ:** つまらずに話せたか
- **声の調子とリズム:** 声の高さの変化がグラフで見えます
 
### 練習した場面から質問
 
練習した部分だけをもとに、1〜10問の質問が作られます。声で答えて画面の文字を直すことも、キーボードで入力することもできます。分からないときは「**Listen to the content**」をクリック。ヒントの場面に移り、その文が終わると自動で止まります。結果の画面から、答えの根拠となる場面を聞き直すこともできます。
 
### YouTubeをそのまま楽しめる
 
- 通常の動画、ショート、ライブ配信の録画、ほかのサイトやアプリでは再生できない動画の横でも使えます。
- 広告が始まると一時停止し、動画の終わりでは次の動画の自動再生を止めます。
- 英語や日本語の単語をクリックすると、その文での意味、例文、音声が分かります。IPA(発音記号)や日本語のアクセント(声の高低)も表示されます。
- 単語は「**Vocabulary Vault**(単語帳)」に保存。CSV(かんたんな表のファイル)にして、暗記カードアプリのAnkiで使えます。
- 学習データはパソコンにバックアップでき、「**History**(履歴)」から保存した動画に戻れます。
 
### 10秒でお試し
 
EchoLearningを開いて、「**Try Demo Lesson (No Key Needed)**」か「**English Demo**」をクリック。字幕、ネット不要のふりがなと辞書、録音、パソコン内で作る声のレポートを試せます。登録は不要です。
 
### 無料で使えて、定期購入なし
 
月額料金も、会員登録も、EchoLearning独自のサーバーもありません。自分の動画でクラウドAI字幕、通常モードの指導、質問機能を使うには、無料のGoogle Gemini APIキー(Google AI Studioで作る自分専用の合言葉)を入力します。Googleの利用上限があります。ブラウザにChromeの内蔵AIがあれば、質問機能に使うこともできます。
 
キーはChromeの拡張機能専用の場所に保存されます。録音、単語、字幕、バックアップは自分のパソコンに保存されます。GoogleのクラウドAIを使うときは、必要な音声や文章がGoogleに送られます。
 
### 知っておきたいこと
 
- 点数は自習の目安です。先生や実際の会話の代わりではありません。
- パソコンのChrome 116以上や、似たブラウザ(Edge、Brave、Arc)で使えます。スマートフォンやタブレットでは使えません。
- 画面の言語は、英語、日本語、繁体字中国語、簡体字中国語から選べます。

---

## 2. 単一目的（Single Purpose）

> EchoLearningの目的はひとつです。ChromeのサイドパネルでYouTube動画を見ながら、対話型字幕・文脈辞書・発音コーチ・練習範囲に連動した理解度 Q&A を使って、英語と日本語のシャドーイング練習ができるようにすることです。

---

## 3. 権限の説明（CWS審査提出時は英語テキストを使用）

- **`sidePanel`:** 開いているYouTubeタブの横に、動画と連動する字幕リーダー、文脈辞書、シャドーイング練習パネル、理解度 Q&A を表示します。
- **`storage`:** 言語設定やモード選択などの環境設定を保存し、学習者のGemini APIキーを `TRUSTED_CONTEXTS`（`chrome.storage.local.setAccessLevel`）に厳格に隔離して保管します。
- **`unlimitedStorage`:** IndexedDB内の録音データ（`audio_recordings`）、長時間セッション用音声チャンク（`pcm_chunks`）、キャッシュされた発音TTS音声、字幕、Q&A履歴、学習記録がChromeによって自動削除されないようにします。
- **ホスト権限 `https://www.youtube.com/*`:** HTML5 `<video>` の再生ブリッジ（`content/youtubeBridge.js`）で時刻同期・区間自動停止ループ・自動再生ストップ・広告検知を行い、同一オリジンの軽量字幕ヘルパー（`content/youtubeMainBridge.js`、`world: "MAIN"`、追加権限なし）でYouTube字幕を安定取得します。また広範囲な `"tabs"` 権限を使わずに現在のYouTubeタブのURL/タイトルと公開oEmbed情報を取得します。
- **ホスト権限 `https://generativelanguage.googleapis.com/*`:** 学習者の操作をきっかけに、ご自身のBYOK（Bring Your Own Key：自分のキー持ち込み）APIキーを使ってChromeからGoogle Gemini APIへ直接通信します（拡張機能のCORS制約回避のため。EchoLearningの中継サーバーは存在しません）。
- **オプションのホスト権限 `https://huggingface.co/*`、`https://*.hf.co/*`:** ハードモード（ローカル **SenseVoice-Small INT8**）で **ダウンロードして有効化**（`Download & Activate`）を押したときだけ要求し、`DennisHuang648/SenseVoiceSmall-onnx`（`model_quant.onnx`, `am.mvn`, `tokens.json`）を1回だけダウンロードしてChrome Cache Storageに保存します。

*(意図的に除外している権限: `"tabs"`、`"activeTab"`、`"cookies"`、`"webRequest"`、`"<all_urls>"`)*

---

## 4. CWS審査担当者への説明（APIキーなしでのテスト手順 ※提出時は英語を使用）

> Gemini APIキーがなくても、画面全体・日本語振り仮名／英語字幕・オフライン文脈辞書ポップアップ・マイク録音・ローカル4指標発音採点を確認できます。
> 1. ツールバーのEchoLearningアイコンをクリックしてサイドパネルを開きます。
> 2. ウェルカムカードの **Try Demo Lesson (No Key Needed)**（日本語UI：**デモ教材を試す（キー不要）**）または **English Demo**（**英語デモ**）をクリックします。
> 3. 字幕内の単語をクリックしてオフライン辞書シートを確認します。
> 4. **AI Shadowing Practice** を開き、**Listen and repeat** または **Record Yourself**（オプションの初回ダウンロード後にハードモードのローカルSenseVoice-Smallを含む）でローカルWeb Workerの4指標採点とピッチ曲線を確認します。
> 5. 実際のYouTube字幕取得（`Local` はGemini呼び出し0回、`Balanced` / `High Accuracy` はGemini使用）、レギュラーモードのGemini Live音声認識、または理解度 Q&A の質問生成・採点（Gemini APIキー、または対応環境での端末内 `LanguageModel` が必要）をテストする場合は、設定にGoogle AI Studioのキーを入力して `Verify & Save` を押し、`youtube.com/watch?v=...` のタブを開いてください。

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

- **無料・BYOK・課金なし:** **非トレーダー** を選択。

---

## 7. 申請前アセット確認チェックリスト

- [x] `release/echolearning-extension-v2.0.1.zip` を `npm run package:extension` でビルド済み（不要ファイル0件）
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG（`96x96` セーフエリア内）
- [x] ZIP内4言語ロケール検証済み（`en`, `ja`, `zh_TW`, `zh_CN`）
- [ ] `store-assets/V2/` に最新のプロモーション画像と `1280x800` RGB PNGスクリーンショットを追加（3段階字幕・ハードモードの累積ライブ文字起こし・理解度 Q&A の掲載を推奨）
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
  `別再只盯著 YouTube 字幕看！把喜歡的 YouTube 影片變成英語、日語口說練習：跟讀、錄音、看回饋，再來個小測驗。`
- **類別:** `教育`
- **語言:** `繁體中文`（介面支援 English、日本語、繁體中文、简体中文）
- **瀏覽權限:** 正式推出時選 `公開`（私人測試階段再選 `不公開`）

### 完整說明

**別再只盯著 YouTube 字幕看！把喜歡的 YouTube 影片變成英語、日語口說練習：跟讀、錄音、看回饋，再來個小測驗。**

## 你最愛的 YouTube 影片,現在就是你的口說課。
 
不用再聽無聊的課本錄音。挑一部你真的想看的影片,在 Chrome 側邊欄(網頁旁邊的小視窗)打開 EchoLearning,花 10 分鐘聽一聽、跟著說、開口練。最後做個小測驗,看看自己記住了多少。
 
### 簡單的 10 分鐘練習
 
1. **選影片:** 打開 YouTube 影片或 Shorts 短影片,點一下 EchoLearning。
2. **載入字幕:** 選擇 Local、Balanced 或 High Accuracy。
3. **邊聽邊查:** 難的句子可以用 0.75、0.85、1.0 或 1.25 倍速重複聽。
4. **開口說:** 用「Listen and repeat」(聽完再說)或「Simultaneous shadowing」(跟著影片同步說)。
5. **檢查成果:** 回答問題,把有用的單字存起來。
 
### 三種字幕模式
 
- **Local(本機):** 直接抓 YouTube 的字幕,不使用雲端 AI(透過網路運作的 AI),還會在日文漢字上方加上假名讀音。
- **Balanced(均衡):** 用 Google 的 Gemini AI 補上漏掉的標點,把長字幕分成自然的句子。
- **High Accuracy(高準確度):** 用分析更深入的 Gemini AI,根據影片聲音重新做字幕。沒有字幕的影片也可以用。
 
如果免費的每日 AI 額度用完,EchoLearning 會自動換到下一種模式,讓你繼續學。假名和翻譯可以分開開關,方便測試聽力。
 
### 兩種口說練習
 
- **Regular Mode(一般模式):** Gemini 在影片旁邊把你說的話變成文字。打開嚴格單字檢查,就能看到你實際說了什麼,不會自動幫你改。
- **Hard Mode(進階模式):** 語音轉文字只在你的電腦裡進行。第一次下載約 230 MB(百萬位元組,檔案大小的單位)的語音工具 SenseVoice 後,離線也能用。聲音不會傳出去,說錯的字也不會自動改正。邊說邊看到文字,還有每個字的信心分數(工具有多確定)。適合 1 分鐘小練習,也適合 30 到 40 分鐘的長時間練習。
 
### 四項聲音報告
 
每次錄音後,你會看到:
 
- **內容正確度:** 該說的字有沒有說對?
- **發音:** 聲音清不清楚?
- **流暢度:** 說得順不順?
- **語調和節奏:** 用簡單的曲線圖看聲音的高低起伏。
 
### 針對你練的片段出題
 
EchoLearning 會根據你剛練過的片段,出 1 到 10 個問題。你可以開口回答,再修改畫面上的文字,也可以直接打字。答不出來?點「**Listen to the content**」跳到有線索的地方,那句播完會自動暫停。也能從問答報告重播答案依據的片段。
 
### 為真實的 YouTube 觀看而設計
 
- 一般影片、Shorts、直播重播,以及不能在其他網站或 App 裡播放的影片,都能在旁邊使用。
- 廣告開始時自動暫停,影片結束時阻止自動播放下一部。
- 點一下英文或日文單字,就能看到它在句子裡的意思、例句和發音,還有 IPA(國際音標)或日語重音(聲音的高低)。
- 把單字存進「**Vocabulary Vault**(單字庫)」,匯出成 CSV(簡單的表格檔),放進單字卡 App「Anki」使用。
- 學習資料可以備份在電腦裡,也能從「**History**(紀錄)」回到存過的影片。
 
### 10 秒開始體驗
 
打開 EchoLearning,點「**Try Demo Lesson (No Key Needed)**」或「**English Demo**」,就能試用字幕、離線日文假名、離線字典、錄音,以及在電腦裡產生的四項聲音報告。不用註冊。
 
### 免費使用,不用訂閱
 
沒有月費,不用開 EchoLearning 帳號,也沒有 EchoLearning 雲端伺服器。想替自己選的影片使用雲端 AI 字幕、一般模式指導和問答,請貼上免費的 Google Gemini API 金鑰(從 Google AI Studio 取得的個人通行碼)。使用量受 Google 限制。如果你的瀏覽器有 Chrome 內建 AI,問答也可以用它。
 
金鑰存在 Chrome 的擴充功能專用空間。錄音、單字、字幕和備份會存在你的電腦裡。使用 Google 雲端 AI 時,需要處理的聲音或文字會傳給 Google。
 
### 使用前須知
 
- 分數是自學參考,不能取代老師或真人對話。
- 適用於電腦版 Chrome 116 以上及類似瀏覽器(Edge、Brave、Arc),不支援手機和平板。
- 介面有英文、日文、繁體中文和簡體中文。

---

## 2. 單一用途說明（Single Purpose）

> EchoLearning 只有一個用途：讓語言學習者在 Chrome 側邊面板中，一邊看 YouTube 影片，一邊透過互動逐字稿、上下文辭典、發音教練與對應練習片段的互動問答，練習英文與日文的影子跟讀。

---

## 3. 權限說明（貼到 CWS 說明欄位 ※送審時請貼英文版）

- **`sidePanel`:** 在學習者目前的 YouTube 分頁旁顯示同步逐字稿閱讀器、上下文辭典、跟讀練習區與互動問答。
- **`storage`:** 儲存介面語言、模式選擇等偏好設定，並將使用者的 Gemini API 金鑰嚴格隔離在 `TRUSTED_CONTEXTS`（`chrome.storage.local.setAccessLevel`）。
- **`unlimitedStorage`:** 避免 Chrome 清除 IndexedDB 中的錄音（`audio_recordings`）、長時間練習語音片段（`pcm_chunks`）、快取 TTS 音訊、逐字稿、問答紀錄與學習進度。
- **主機權限 `https://www.youtube.com/*`:** 注入輕量的 HTML5 `<video>` 橋接程式（`content/youtubeBridge.js`），支援時間軸同步、區段自動暫停循環、阻擋自動播放跳片與廣告偵測；並透過同源字幕輔助腳本（`content/youtubeMainBridge.js`、`world: "MAIN"`、不新增權限）穩定取得 YouTube 字幕，且不要求廣泛的 `"tabs"` 權限即可讀取目前 YouTube 分頁網址、標題與公開 oEmbed 資訊。
- **主機權限 `https://generativelanguage.googleapis.com/*`:** 僅在使用者主動操作時，透過其個人 BYOK（自備金鑰）直接由 Chrome 連線 Google Gemini API（沒有任何 EchoLearning 中介伺服器）。
- **選用主機權限 `https://huggingface.co/*`、`https://*.hf.co/*`:** 僅在學習者於困難模式（本機 **SenseVoice-Small INT8**）按下 **Download & Activate** 時請求，一次性下載 `DennisHuang648/SenseVoiceSmall-onnx`（`model_quant.onnx`, `am.mvn`, `tokens.json`）並快取在 Chrome Cache Storage 中。

*(刻意不申請：`"tabs"`、`"activeTab"`、`"cookies"`、`"webRequest"`、`"<all_urls>"`。)*

---

## 4. CWS 審查人員說明（無 API 金鑰測試步驟 ※送審時請貼英文版）

> 不必輸入 Gemini API 金鑰，也能完整測試介面、日文假名注音與英文逐字稿、離線辭典彈出視窗、麥克風錄音與本機四大面向聲學評分：
> 1. 點擊工具列 EchoLearning 圖示開啟側邊面板。
> 2. 在歡迎卡片點擊 **Try Demo Lesson (No Key Needed)**（繁中介面：**試用內建示範課程（免金鑰）**）或 **English Demo**（**英文示範**）。
> 3. 點擊逐字稿中的任一單字，開啟離線上下文辭典。
> 4. 展開 **AI Shadowing Practice** 測試 **Listen and repeat** 或 **Record Yourself**（完成一次性下載後可測困難模式本機 SenseVoice-Small），驗證本機 Web Worker 四大面向評分與音高曲線。
> 5. 若需測試即時 YouTube 字幕擷取（`本機離線` 為 0 次 Gemini 呼叫；`平衡`／`高準確度` 使用 Gemini）、一般模式 Gemini Live 辨識，或互動問答出題與評分（需使用 Gemini API 金鑰或裝置支援的瀏覽器內建 `LanguageModel`），請於設定輸入 Google AI Studio 金鑰並按 `Verify & Save`，再開啟任一 `youtube.com/watch?v=...` 分頁。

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

- **免費、BYOK、無付費:** 選擇 **非交易者**。

---

## 7. 送審前素材確認清單

- [x] 已透過 `npm run package:extension` 建置 `release/echolearning-extension-v2.0.1.zip`（衛生掃描通過）
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG，置中於 `96x96` 安全區
- [x] ZIP 內四語系 `_locales` 均已驗證（`en`, `ja`, `zh_TW`, `zh_CN`）
- [ ] 在 `store-assets/V2/` 補上最新宣傳圖與 `1280x800` RGB PNG 截圖（建議呈現三種字幕模式、困難模式即時累積逐字稿與互動問答）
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
  `别只盯着 YouTube 字幕看了！把喜欢的 YouTube 视频变成英语、日语口语练习：跟读、录音、看反馈，再来个小测验。`
- **类别:** `教育`
- **语言:** `简体中文`（界面支持 English、日本語、繁體中文、简体中文）
- **可见性:** 正式发布选 `公开`（内测阶段再选 `不公开`）

### 完整说明

**别只盯着 YouTube 字幕看了！把喜欢的 YouTube 视频变成英语、日语口语练习：跟读、录音、看反馈，再来个小测验。**

## 你最爱的 YouTube 视频,现在就是你的口语课。
 
不用再听无聊的课本录音。挑一个你真正想看的视频,在 Chrome 侧边栏(网页旁边的小窗口)打开 EchoLearning,花 10 分钟听一听、跟着说、开口练。最后做个小测验,看看自己记住了多少。
 
### 简单的 10 分钟练习
 
1. **选视频:** 打开 YouTube 视频或 Shorts 短视频,点一下 EchoLearning。
2. **加载字幕:** 选择 Local、Balanced 或 High Accuracy。
3. **边听边查:** 难的句子可以用 0.75、0.85、1.0 或 1.25 倍速反复听。
4. **开口说:** 用“Listen and repeat”(听完再说)或“Simultaneous shadowing”(跟着视频同步说)。
5. **检查成果:** 回答问题,把有用的单词存起来。
 
### 三种字幕模式
 
- **Local(本地):** 直接获取 YouTube 的字幕,不使用云端 AI(通过网络运行的 AI),还会在日文汉字上方加上假名读音。
- **Balanced(均衡):** 用 Google 的 Gemini AI 补上漏掉的标点,把长字幕分成自然的句子。
- **High Accuracy(高准确度):** 用分析更深入的 Gemini AI,根据视频声音重新制作字幕。没有字幕的视频也能用。
 
如果免费的每日 AI 额度用完,EchoLearning 会自动换到下一种模式,让你继续学。假名和翻译可以分别开关,方便测试听力。
 
### 两种口语练习
 
- **Regular Mode(普通模式):** Gemini 在视频旁边把你说的话变成文字。打开严格单词检查,就能看到你实际说了什么,不会自动帮你改。
- **Hard Mode(进阶模式):** 语音转文字只在你的电脑里进行。第一次下载约 230 MB(兆字节,文件大小的单位)的语音工具 SenseVoice 后,离线也能用。声音不会传出去,说错的词也不会自动改正。边说边看到文字,还有每个词的置信度分数(工具有多确定)。适合 1 分钟小练习,也适合 30 到 40 分钟的长时间练习。
 
### 四项语音报告
 
每次录音后,你会看到:
 
- **内容准确度:** 该说的词有没有说对?
- **发音:** 声音清不清楚?
- **流利度:** 说得顺不顺?
- **语调和节奏:** 用简单的曲线图看声音的高低起伏。
 
### 针对你练的片段出题
 
EchoLearning 会根据你刚练过的片段,出 1 到 10 个问题。你可以开口回答,再修改屏幕上的文字,也可以直接打字。答不出来?点“**Listen to the content**”跳到有线索的地方,那句话播完会自动暂停。也能从问答报告里重播答案依据的片段。
 
### 专为真实的 YouTube 观看设计
 
- 普通视频、Shorts、直播回放,以及不能在其他网站或应用里播放的视频,都能在旁边使用。
- 广告开始时自动暂停,视频结束时阻止自动播放下一个。
- 点一下英语或日语单词,就能看到它在句子里的意思、例句和读音,还有 IPA(国际音标)或日语声调(声音的高低)。
- 把单词存进“**Vocabulary Vault**(生词库)”,导出成 CSV(简单的表格文件),放进记忆卡片应用 Anki 使用。
- 学习资料可以备份在电脑里,也能从“**History**(历史记录)”回到保存过的视频。
 
### 10 秒开始体验
 
打开 EchoLearning,点“**Try Demo Lesson (No Key Needed)**”或“**English Demo**”,就能试用字幕、离线日语假名、离线词典、录音,以及在电脑里生成的四项语音报告。不用注册。
 
### 免费使用,不用订阅
 
没有月费,不用开 EchoLearning 账号,也没有 EchoLearning 云服务器。想为自己选的视频使用云端 AI 字幕、普通模式指导和问答,请粘贴免费的 Google Gemini API 密钥(从 Google AI Studio 获取的个人通行码)。使用量受 Google 限制。如果你的浏览器带有 Chrome 内置 AI,问答也可以用它。
 
密钥存在 Chrome 的扩展程序专用空间。录音、单词、字幕和备份会保存在你的电脑里。使用 Google 云端 AI 时,需要处理的声音或文字会发送给 Google。
 
### 使用须知
 
- 分数是自学参考,不能代替老师或真人对话。
- 适用于电脑版 Chrome 116 及以上版本和类似浏览器(Edge、Brave、Arc),不支持手机和平板。
- 界面有英语、日语、繁体中文和简体中文。

---

## 2. 单一用途说明（Single Purpose）

> EchoLearning 只有一个用途：让语言学习者在 Chrome 侧边栏里，边看 YouTube 视频，边借助互动逐字稿、语境词典、发音教练和对应练习片段的互动问答，练习英语和日语的影子跟读。

---

## 3. 权限说明（粘贴到 CWS 说明栏 ※提交时请使用英文版）

- **`sidePanel`:** 在学习者当前的 YouTube 标签页旁显示同步逐字稿阅读器、语境词典、跟读练习区和互动问答。
- **`storage`:** 保存界面语言、模式选择等偏好设置，并将用户的 Gemini API 密钥严格隔离在 `TRUSTED_CONTEXTS`（`chrome.storage.local.setAccessLevel`）。
- **`unlimitedStorage`:** 防止 Chrome 清除 IndexedDB 中的录音（`audio_recordings`）、长会话语音片段（`pcm_chunks`）、缓存 TTS 音频、逐字稿、问答记录和学习进度。
- **主机权限 `https://www.youtube.com/*`:** 注入轻量的 HTML5 `<video>` 桥接脚本（`content/youtubeBridge.js`），用于时间同步、区间自动暂停循环、拦阻自动播放跳转和广告检测；并通过同源字幕辅助脚本（`content/youtubeMainBridge.js`、`world: "MAIN"`、无新增权限）稳定提取 YouTube 字幕，同时在无需广泛 `"tabs"` 权限的情况下读取当前 YouTube 标签页网址、标题与公开 oEmbed 信息。
- **主机权限 `https://generativelanguage.googleapis.com/*`:** 仅在用户主动操作时，使用个人 BYOK（自备密钥）直接由 Chrome 连接 Google Gemini API（没有任何 EchoLearning 中转服务器）。
- **可选主机权限 `https://huggingface.co/*`、`https://*.hf.co/*`:** 仅在用户于困难模式（本地 **SenseVoice-Small INT8**）点击 **Download & Activate** 时请求，用于一次性下载 `DennisHuang648/SenseVoiceSmall-onnx`（`model_quant.onnx`, `am.mvn`, `tokens.json`）并缓存在 Chrome Cache Storage 中。

*(有意不申请：`"tabs"`、`"activeTab"`、`"cookies"`、`"webRequest"`、`"<all_urls>"`。)*

---

## 4. CWS 审核人员说明（无 API 密钥测试步骤 ※提交时请使用英文版）

> 无需 Gemini API 密钥，也能完整测试界面、日语假名注音与英语逐字稿、离线词典弹窗、麦克风录音与本地四大维度声学评分：
> 1. 点击工具栏 EchoLearning 图标打开侧边栏。
> 2. 在欢迎卡片点击 **Try Demo Lesson (No Key Needed)**（简中界面：**试用内置演示课程（无需密钥）**）或 **English Demo**（**英文演示**）。
> 3. 点击逐字稿中的任意单词，打开离线语境词典。
> 4. 展开 **AI Shadowing Practice** 测试 **Listen and repeat** 或 **Record Yourself**（完成一次性下载后可测困难模式本地 SenseVoice-Small），验证本地 Web Worker 四大维度评分与音高曲线。
> 5. 若需测试实时 YouTube 字幕提取（`本地离线` 为 0 次 Gemini 调用；`平衡`／`高准确度` 使用 Gemini）、普通模式 Gemini Live 识别，或互动问答出题与评分（需使用 Gemini API 密钥或设备支持的浏览器内置 `LanguageModel`），请在设置输入 Google AI Studio 密钥并点击 `Verify & Save`，再打开任意 `youtube.com/watch?v=...` 标签页。

---

## 5. 隐私权规范标签页检查清单

- **公开隐私政策网址:** 将 `doc/PRIVACY_POLICY.md` 托管成公开 HTTPS 网址（例如 GitHub Pages）后粘贴。
- **数据使用披露:**
  - 勾选 **网站内容**（用户选择加载的 YouTube 视频网址与标题）。
  - 勾选 **音频／语音**（仅在普通模式或可选 BYOK 教练功能中直接发送给 Google Gemini；困难模式 **SenseVoice-Small** 为 100% 浏览器本地处理）。
  - 个人信息／财务／健康／位置／浏览记录请保持 **不勾选**。
- **有限使用声明:** 三项全部勾选。

---

## 6. 欧盟《数字服务法》（DSA）交易者身份

- **免费、BYOK、无付费:** 选择 **非交易者**。

---

## 7. 提交前素材核对清单

- [x] 已通过 `npm run package:extension` 构建 `release/echolearning-extension-v2.0.1.zip`（卫生扫描通过）
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG，居中于 `96x96` 安全区
- [x] ZIP 内四语系 `_locales` 均已验证（`en`, `ja`, `zh_TW`, `zh_CN`）
- [ ] 在 `store-assets/V2/` 补充最新宣传图与 `1280x800` RGB PNG 截图（建议展示三种字幕模式、困难模式实时累加逐字稿与互动问答）
- [ ] 发布 `doc/PRIVACY_POLICY.md` 的公开 HTTPS 网址
- [ ] 在 `chrome://extensions` 完成 `dist-extension/` 手动端到端验证
