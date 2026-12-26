# EchoLearning — Chrome Web Store (CWS) Listing & Submission Pack

Use this pack when submitting `release/echolearning-extension-v2.0.0.zip` in the Chrome Web Store Developer Dashboard.

**Jump to:** [English](#english) · [日本語](#日本語) · [繁體中文](#繁體中文) · [简体中文](#简体中文)

**Notes for the submitter**
- Sections 1 (Store Listing) are the learner-facing copy. Paste each language into the matching language tab of the CWS listing.
- Sections 2–7 are written for CWS reviewers and for your own checklist. CWS reviewers read English, so always paste the **English** versions of Sections 2–5 into the dashboard. The other languages are provided for your team's reference.
- Limits: Title ≤ 75 characters, Short Description ≤ 132 characters. All versions below are within these limits.

---

<a id="english"></a>
# English

## 1. Store Listing Copy

- **Title (≤ 75 chars):**
  `EchoLearning — YouTube Shadowing & Pronunciation Coach`
- **Short Description (≤ 132 chars):**
  `Turn YouTube into speaking practice. Shadow English & Japanese with transcripts, Furigana and pronunciation feedback.`
- **Category:** `Education`
- **Language:** `English` (the app is available in English, 日本語, 繁體中文 and 简体中文)
- **Visibility for Initial Beta:** `Unlisted` (CWS Partial Rollout requires at least 10,000 7-day active users, so use Unlisted for the private beta, then switch to `Public` for the v2.0.0 launch).

### Full Description

> **You understand more than you can say. EchoLearning helps you close that gap.**
>
> If you can read English or Japanese and follow slow, clear audio, but real conversations and fast YouTube videos still feel out of reach, you're in good company. Many intermediate learners get stuck here: they understand the words on the page, but native speakers sound too fast, their own pronunciation doesn't sound natural, and there are very few chances to practice speaking out loud.
>
> EchoLearning turns the YouTube videos you already enjoy into speaking practice. It opens right beside your video in Chrome's Side Panel, so you can listen, repeat, and get feedback without leaving the page.
>
> **What is shadowing?**
> Shadowing means listening to a native speaker and repeating what they say, right after them or at the same time. You copy their rhythm, intonation, and sounds. Language teachers love it because it trains your ears and your mouth together, and it helps you speak in natural phrases instead of translating word by word in your head.
>
> **How a practice session works**
> 1. **Open a video.** Go to any YouTube video (regular videos and Shorts both work) and open EchoLearning.
> 2. **Get your transcript.** Choose between **Local** (0 Gemini calls with YouTube captions and bundled offline Japanese Furigana), **Balanced** (default paragraph-window cleanup via `gemini-3.5-flash-lite`), or **High Accuracy** (full-video multimodal scan via `gemini-4-hydrogen`), with independent **Furigana** and **Translation** toggles.
> 3. **Listen closely.** Click any line to jump to it, loop a tricky sentence, or slow the video down (0.75x, 0.85x, 1.0x, or 1.25x). It works even on videos that block embedding, and it pauses automatically around ads.
> 4. **Look up words as you go.** Click any English or Japanese word to see its meaning in context, how to pronounce it (IPA or pitch accent), example sentences, and audio.
> 5. **Speak.** Use **Listen & Repeat** to say a line after the speaker, or **Simultaneous Shadowing** to speak along with them. You'll get feedback on four things: *Content Accuracy* (did you say the right words?), *Pronunciation*, *Fluency* (is your pace smooth?), and *Prosody* (your rhythm and intonation, shown as a pitch-contour graph).
> 6. **Review and remember.** Save words to your Vocabulary Vault, export them to Anki, and look back at your Practice History to see how far you've come.
>
> **Two ways to practice speaking + Interactive Q&A**
> - **Regular Mode** uses Google's Gemini for real-time speech recognition (supporting 30–40 minute continuous sessions), with an optional strict pass that checks exactly what you said.
> - **Hard Mode** runs speech recognition entirely inside your browser using a local **SenseVoice-Small (INT8)** model (one-time ~230 MB download, literal `woitn` decoding, raw CTC word confidence, no audio leaves your computer for recognition).
> - **Interactive Q&A** launches from either the Evaluation Report or Studio header with dynamic clip-scoped comprehension questions (1–10 max, scaled to your selected/shadowed sentences), real-time live answer transcription in an editable field (or text typing), segment-bounded auto-pausing audio playback, and a 4-pillar rubric.
>
> **What you can build with regular practice**
> - **Listening:** train your ear to catch natural speed, linking, and casual speech.
> - **Pronunciation:** notice and fix the sounds, stress, and pitch patterns that make speech sound natural.
> - **Fluency:** get used to speaking in whole phrases without long pauses.
> - **Vocabulary:** learn words in real context, not in isolated lists.
> - **Confidence:** a safe place to speak out loud, as often as you like, with no one watching.
>
> **Fitting it into your routine**
> You don't need a new study plan. Try this on top of what you already do: pick a 1–2 minute clip from a channel you actually enjoy, listen once for meaning, loop the three hardest lines, then shadow the whole clip. Finish by saving a few new words. Ten to fifteen minutes a few times a week is plenty to start building the habit. It also pairs well with lessons, textbooks, or a language exchange partner. EchoLearning gives you the speaking practice in between.
>
> **Try it without any setup**
> A built-in Demo Lesson (English and Japanese) lets you try transcripts, Furigana, the dictionary, and pronunciation scoring right away. No API key is needed.
>
> **Free, and your data stays with you**
> EchoLearning is free to use. For live YouTube transcripts and Regular Mode, you add your own Google Gemini API key (you can get one from Google AI Studio). Your key is stored only on your device and talks directly to Google, never through an EchoLearning server. Your vocabulary, recordings, practice history, and backups stay on your computer.
>
> **Good to know**
> - Pronunciation scores are a helpful guide for self-practice, not a replacement for a teacher or real conversation.
> - Designed for desktop Chromium browsers (Chrome 116 or later, Edge, Brave, Arc). Not supported on iOS or Android.
> - Available in English, 日本語, 繁體中文, and 简体中文.

---

## 2. Single Purpose Statement

> EchoLearning has a single purpose: helping language learners practice English and Japanese speech shadowing beside YouTube videos inside Chrome's Side Panel, using interactive transcripts, contextual dictionary lookups, and pronunciation scoring.

---

## 3. Permission Justifications (paste into the CWS justification boxes)

- **`sidePanel`:** Displays EchoLearning's synchronized transcript reader, contextual dictionary bottom sheet, and shadowing studio beside the learner's active YouTube tab.
- **`storage`:** Stores user preferences (UI language, model overrides) and isolates the learner's BYOK Google Gemini API key strictly inside `TRUSTED_CONTEXTS` (`chrome.storage.local.setAccessLevel`).
- **`unlimitedStorage`:** Prevents Chrome from evicting saved IndexedDB voice recordings (`audio_recordings`), cached pronunciation TTS WAV blobs, transcripts, and study history.
- **Host Permission `https://www.youtube.com/*`:** Injects the lightweight HTML5 `<video>` playback bridge (`content/youtubeBridge.js`) to sync timestamps, loop sentences, and detect pre-roll ads, plus the page-origin caption helper (`content/youtubeMainBridge.js`, `world: "MAIN"`, zero new permissions) to extract YouTube subtitles reliably without `chrome-extension://` CORS blocks; reads the active YouTube tab URL/title (avoiding the broad `"tabs"` permission); and fetches public YouTube oEmbed titles and authors.
- **Host Permission `https://generativelanguage.googleapis.com/*`:** Sends user-initiated requests directly from Chrome to Google's Gemini API using the learner's own BYOK API key (bypassing extension CORS limits, with no intermediary EchoLearning server).
- **Optional Host Permissions `https://huggingface.co/*`, `https://*.hf.co/*`:** Requested only if the learner clicks **Download & Activate** for Hard Mode (Local SenseVoice-Small INT8). Allows a one-time download and local caching of `DennisHuang648/SenseVoiceSmall-onnx` (`model_quant.onnx`, `am.mvn`, `tokens.json`) weights in Chrome Cache Storage.

*(Note: `"tabs"`, `"activeTab"`, `"cookies"`, `"webRequest"`, and `"<all_urls>"` are intentionally NOT requested.)*

---

## 4. CWS Reviewer Instructions (Testing Without an API Key)

Paste into the **Reviewer Notes** field:

> You can test the full UI, interactive Japanese Furigana and English transcripts, the contextual dictionary popover, microphone recording, and local 4-pillar acoustic scoring **without a Gemini API key**:
> 1. Click the EchoLearning toolbar icon to open the Side Panel.
> 2. On the welcome card, click **"Try Demo Lesson (No Key Needed)"** (or **"English Demo"**).
> 3. Click any word in the transcript to open the offline dictionary popover, or click **Listen & Repeat** / **Record Yourself** under **AI Shadowing Practice** (Regular Mode or Hard Mode Local SenseVoice-Small INT8) to verify local Web Worker acoustic scoring and pitch-contour visualization.
> 4. To test live YouTube transcript generation or live Gemini speech recognition, enter a Google AI Studio key in Settings → Verify & Save, then open any `youtube.com/watch?v=...` tab.

---

## 5. Privacy Practices Tab Checklist

- **Public Privacy Policy URL:** Host `store-assets/privacy-policy.html` (or `doc/PRIVACY_POLICY.md` via GitHub Pages or your own site) and paste the live HTTPS URL.
- **Data Usage Disclosures:**
  - Check **Website content** (user-selected YouTube video URLs/titles when the learner clicks Generate).
  - Check **Audio / Voice** (microphone recordings sent directly to Google Gemini in Regular Mode, or for optional Gemini coaching when recording with a BYOK key; Hard Mode Local SenseVoice-Small INT8 transcribes audio 100% locally in the browser).
  - Leave Personal / Financial / Health / Location / Browsing History unchecked.
- **Limited Use Certifications:** Check all three:
  1. I do not sell or transfer user data to third parties (outside approved use cases).
  2. I do not use or transfer user data for purposes unrelated to the item's single purpose.
  3. I do not use or transfer user data to determine creditworthiness or for lending purposes.

---

## 6. EU Digital Services Act (DSA) Trader Status

- **v2.0.0 (free, BYOK, no payments):** Select **Non-Trader** in the CWS Developer Dashboard.
- *(Future v2.0 paid Pro release: update to **Trader** with verified contact details before enabling external merchant-of-record checkout.)*

---

## 7. Pre-Submission Asset Verification Checklist

- [x] `release/echolearning-extension-v2.0.0.zip` built via `npm run package:extension` (hygiene scan passed)
- [x] `dist-extension/icons/icon-128.png`: `128x128` PNG centered in a `96x96` safe area
- [x] `store-assets/small-promo-440x280.png`: `440x280` RGB PNG (zero alpha)
- [x] `store-assets/marquee-promo-1400x560.png`: `1400x560` RGB PNG (zero alpha)
- [x] `store-assets/screenshot-1-sidepanel-youtube.png`: `1280x800` RGB PNG (zero alpha)
- [x] `store-assets/screenshot-2-furigana-dictionary.png`: `1280x800` RGB PNG (zero alpha)
- [x] `store-assets/screenshot-3-acoustic-score.png`: `1280x800` RGB PNG (zero alpha)
- [ ] Manual E2E pass in `chrome://extensions` (Load Unpacked `dist-extension/`):
  - Demo Lesson without API key
  - BYOK invalid + valid key flow
  - YouTube SPA video navigation and `.ad-showing` pause/resume
  - Listen & Repeat + Simultaneous Live ASR
  - Mic setup helper tab (`mic-setup.html`)
  - JSON Backup/Restore + Anki CSV export

---
---

<a id="日本語"></a>
# 日本語

## 1. ストア掲載文

- **タイトル(75文字以内):**
  `EchoLearning — YouTubeシャドーイング&発音コーチ`
- **短い説明(132文字以内):**
  `YouTube動画が英語・日本語のスピーキング練習に。字幕、ふりがな、発音フィードバックで、聞くだけの学習から話せる学習へ。`
- **カテゴリ:** `教育`
- **言語:** `日本語`(アプリは English、日本語、繁體中文、简体中文に対応)
- **初期ベータの公開設定:** `限定公開`(CWSの段階的公開には、直近7日間のアクティブユーザーが1万人以上必要です。非公開ベータでは限定公開を使い、v2.0.0の正式リリース時に `公開` へ切り替えます)

### 詳細説明

> **「わかる」のに「話せない」。そのギャップを埋めるお手伝いをします。**
>
> 文章は読めるし、ゆっくりはっきりした音声なら聞き取れる。でも、実際の会話や、ネイティブ向けのYouTube動画になると、とたんについていけなくなる。そんな経験はありませんか? 中級レベルの学習者の多くが、同じところで立ち止まっています。単語や文法はわかるのに、ネイティブの話すスピードが速く感じられる、自分の発音が不自然に聞こえる、そもそも声に出して練習する機会が少ない、といった悩みです。
>
> EchoLearningは、いつも見ているYouTube動画を、そのままスピーキング練習の教材に変えます。ChromeのサイドパネルとしてYouTube動画のすぐ横に開くので、ページを離れずに、聞く・まねる・フィードバックをもらうまでを続けて行えます。
>
> **シャドーイングとは?**
> ネイティブスピーカーの音声を聞きながら、すぐ後に、または同時に、そっくりまねして声に出す練習法です。リズムやイントネーション、音のつながりまで一緒にまねるので、耳と口を同時に鍛えられます。頭の中で一語ずつ訳しながら話すのではなく、自然なまとまりで言葉が出てくるようになるため、語学の先生にもよくすすめられています。
>
> **練習の流れ**
> 1. **動画を開く:** YouTubeの動画(通常動画・ショート動画どちらもOK)を開き、EchoLearningを起動します。
> 2. **字幕を作る:** 時間つきの字幕と翻訳が表示されます。日本語の漢字には、ふりがなも付きます。
> 3. **じっくり聞く:** 文をクリックするとその場面へ移動。むずかしい文はくり返し再生でき、再生速度も0.75倍・0.85倍・1.0倍・1.25倍から選べます。埋め込みが制限されている動画でも使え、広告の前後では自動で一時停止します。
> 4. **気になる単語をすぐ調べる:** 英語・日本語の単語をクリックすると、文脈に合った意味、発音(IPA・アクセント)、例文、音声が確認できます。
> 5. **声に出して話す:** **リッスン&リピート**では、聞いた後に自分で言ってみます。**同時シャドーイング**では、話し手と同時に声を出します。フィードバックは4つの観点で届きます。*内容の正確さ*(正しい言葉で言えたか)、*発音*、*流暢さ*(テンポはなめらかか)、*プロソディ*(リズムと抑揚。ピッチの曲線グラフで確認できます)。
> 6. **復習して定着させる:** 気になった単語は単語帳に保存でき、Anki用に書き出すこともできます。練習履歴を見返せば、自分の成長も実感できます。
>
> **2つの練習モード**
> - **通常モード:** GoogleのGeminiによるリアルタイム音声認識を使います。発言内容をより厳密に確認する、オプションのチェックも選べます。
> - **ハードモード:** ブラウザ内で動くローカルの **SenseVoice-Small (INT8)** モデルで音声認識を行います(初回のみ約230MBダウンロードが必要で、認識のための音声がパソコンの外に出ることはありません)。woitn 原文デコード・CTC 語句信頼度・30〜40分の連続セッションに対応します。
> - **3段階字幕と対話型 Q&A:** ローカル(Gemini 0回・内蔵振り仮名)・バランス・高精度の3段階と、翻訳トグル付き2言語リーダー、選択範囲に応じた自動出題数の対話型 Q&A(1〜10問、リアルタイム音声文字起こし・編集可能な回答欄、区間自動停止再生)に対応。
>
> **続けるほど身につく力**
> - **リスニング力:** 自然なスピード、音のつながり、くだけた話し方に耳が慣れます。
> - **発音:** 音、強勢、抑揚など、自然に聞こえるためのポイントに気づき、直せるようになります。
> - **流暢さ:** 長く止まらず、まとまったフレーズで話すことに慣れていきます。
> - **語彙:** 単語リストではなく、実際の場面の中で言葉を覚えられます。
> - **自信:** 誰にも見られず、何度でも声に出せる安心な練習の場になります。
>
> **今の学習に組み込むには**
> 新しい学習計画は必要ありません。今の勉強に、こんなふうに足してみてください。好きなチャンネルから1〜2分の短いクリップを選ぶ → まず意味をつかむつもりで1回聞く → いちばんむずかしい3文をくり返し聞く → 全体をシャドーイングする → 新しい単語をいくつか保存する。1回10〜15分、週に数回からで十分です。レッスンや教科書、言語交換パートナーとの会話とも相性がよく、その合間の「話す練習」を補えます。
>
> **設定なしですぐ体験**
> 英語と日本語のデモレッスンを内蔵しています。字幕、ふりがな、辞書、発音スコアを、APIキーなしですぐに試せます。
>
> **無料で、データは手元に**
> EchoLearningは無料で使えます。YouTube動画からの字幕生成と通常モードでは、ご自身のGoogle Gemini APIキー(Google AI Studioで取得できます)を設定します。キーはお使いの端末にだけ保存され、EchoLearningのサーバーを通さず、Googleと直接やり取りします。単語帳、録音、練習履歴、バックアップもすべてお使いのパソコンに保存されます。
>
> **ご利用にあたって**
> - 発音スコアは、ひとりで練習するときの目安です。先生の指導や実際の会話に代わるものではありません。
> - デスクトップ版のChromium系ブラウザ(Chrome 116以降、Edge、Brave、Arc)向けです。iOS・Androidには対応していません。
> - 表示言語は English、日本語、繁體中文、简体中文に対応しています。

---

## 2. 単一の目的(Single Purpose)の説明

> EchoLearningの目的は1つです。Chromeのサイドパネルで、インタラクティブな字幕、文脈に合った辞書、発音スコアを使い、YouTube動画を見ながら英語・日本語のシャドーイングを練習できるようにすることです。

---

## 3. 権限の正当性の説明(CWSの入力欄用 ※提出は英語版を使用)

- **`sidePanel`:** 学習者が開いているYouTubeタブの横に、同期字幕リーダー、文脈辞書のボトムシート、シャドーイング画面を表示します。
- **`storage`:** ユーザー設定(表示言語、モデルの上書き設定)を保存し、学習者自身のGemini APIキーを `TRUSTED_CONTEXTS`(`chrome.storage.local.setAccessLevel`)内に限定して保管します。
- **`unlimitedStorage`:** IndexedDBに保存した録音(`audio_recordings`)、キャッシュした発音TTSのWAVデータ、字幕、学習履歴がChromeによって削除されないようにします。
- **ホスト権限 `https://www.youtube.com/*`:** 軽量なHTML5 `<video>` 再生ブリッジ(`content/youtubeBridge.js`)を挿入して再生位置の同期、文のループ、動画前広告の検出を行い、さらにページオリジンで動作する字幕取得ヘルパー(`content/youtubeMainBridge.js`、`world: "MAIN"`、追加権限なし)で YouTube 字幕を安定取得します。また、広範な `"tabs"` 権限を避けつつ現在のYouTubeタブのURLとタイトルを読み取り、公開YouTube oEmbedのタイトルと投稿者名を取得します。
- **ホスト権限 `https://generativelanguage.googleapis.com/*`:** 学習者自身のAPIキーを使い、ユーザーの操作をきっかけにChromeからGoogleのGemini APIへ直接リクエストを送ります(拡張機能のCORS制限を回避するためで、EchoLearningの中継サーバーはありません)。
- **オプションのホスト権限 `https://huggingface.co/*`、`https://*.hf.co/*`:** 学習者がハードモード(ローカル SenseVoice-Small INT8)で **Download & Activate** をクリックしたときだけ要求します。`DennisHuang648/SenseVoiceSmall-onnx` (`model_quant.onnx`, `am.mvn`, `tokens.json`) を1回ダウンロードし、ChromeのCache Storageに保存するために使用します。

*(注:`"tabs"`、`"activeTab"`、`"cookies"`、`"webRequest"`、`"<all_urls>"` は意図的に要求していません。)*

---

## 4. CWS審査員向けの案内(APIキーなしでのテスト方法 ※提出は英語版を使用)

**審査員向けメモ**欄に貼り付けます。

> Gemini APIキーがなくても、UI全体、インタラクティブな日本語ふりがな付き字幕と英語字幕、文脈辞書のポップオーバー、マイク録音、ローカルの4指標音響スコアをテストできます。
> 1. ツールバーのEchoLearningアイコンをクリックして、サイドパネルを開きます。
> 2. ウェルカムカードで **「Try Demo Lesson (No Key Needed)」**(または **「English Demo」**)をクリックします。
> 3. 字幕内の任意の単語をクリックするとオフライン辞書が開きます。また、**AI Shadowing Practice** の **Listen & Repeat** / **Record Yourself**(通常モードまたはハードモードのローカル SenseVoice-Small)をクリックすると、ローカルWeb Workerによる音響スコアとピッチ曲線の表示を確認できます。
> 4. YouTube字幕のライブ生成やGeminiのライブ音声認識をテストする場合は、設定でGoogle AI Studioのキーを入力して Verify & Save を押し、`youtube.com/watch?v=...` のタブを開いてください。

---

## 5. プライバシーへの取り組みタブのチェックリスト

- **公開プライバシーポリシーのURL:** `store-assets/privacy-policy.html`(または `doc/PRIVACY_POLICY.md` をGitHub Pagesや自社サイトで公開)をホストし、公開中のHTTPS URLを貼り付けます。
- **データ使用の開示:**
  - **ウェブサイトのコンテンツ** にチェック(学習者が「生成」をクリックしたときの、YouTube動画のURLとタイトル)。
  - **音声** にチェック(通常モードでの録音、またはBYOKキー使用時のオプションのGeminiコーチングで、マイク音声をGoogle Geminiへ直接送信。ハードモードのローカル SenseVoice-Small は、音声をブラウザ内だけで100%文字起こしします)。
  - 個人情報 / 金融情報 / 健康情報 / 位置情報 / 閲覧履歴 はチェックしません。
- **限定的な使用に関する証明:** 3つすべてにチェックします。
  1. 承認された用途を除き、ユーザーデータを第三者に販売・譲渡しません。
  2. ユーザーデータを、このアイテムの単一の目的と無関係な目的で使用・譲渡しません。
  3. ユーザーデータを、信用力の判断や融資の目的で使用・譲渡しません。

---

## 6. EUデジタルサービス法(DSA)のトレーダー区分

- **v2.0.0(無料・BYOK・課金なし):** CWSデベロッパーダッシュボードで **非トレーダー** を選択します。
- *(将来のv2.0有料Pro版:外部の販売代行業者(MoR)決済を有効にする前に、確認済みの連絡先を登録し、**トレーダー** に変更してください。)*

---

## 7. 申請前アセット確認チェックリスト

- [x] `release/echolearning-extension-v2.0.0.zip` を `npm run package:extension` でビルド済み(ハイジーンスキャン合格)
- [x] `dist-extension/icons/icon-128.png`:`128x128` のPNG。`96x96` のセーフエリアの中央に配置
- [x] `store-assets/small-promo-440x280.png`:`440x280` のRGB PNG(アルファなし)
- [x] `store-assets/marquee-promo-1400x560.png`:`1400x560` のRGB PNG(アルファなし)
- [x] `store-assets/screenshot-1-sidepanel-youtube.png`:`1280x800` のRGB PNG(アルファなし)
- [x] `store-assets/screenshot-2-furigana-dictionary.png`:`1280x800` のRGB PNG(アルファなし)
- [x] `store-assets/screenshot-3-acoustic-score.png`:`1280x800` のRGB PNG(アルファなし)
- [ ] `chrome://extensions` での手動E2Eテスト(`dist-extension/` を「パッケージ化されていない拡張機能を読み込む」):
  - APIキーなしでのデモレッスン
  - 無効なBYOKキー+有効なキーの流れ
  - YouTubeのSPA内動画遷移と `.ad-showing` による一時停止/再開
  - Listen & Repeat+同時ライブASR
  - マイク設定ヘルパータブ(`mic-setup.html`)
  - JSONバックアップ/復元+Anki CSVエクスポート

---
---

<a id="繁體中文"></a>
# 繁體中文

## 1. 商店刊登文案

- **標題(75 字元以內):**
  `EchoLearning — YouTube 影子跟讀與發音教練`
- **簡短說明(132 字元以內):**
  `把 YouTube 變成開口練習的好幫手。搭配逐字稿、假名注音與發音回饋,輕鬆跟讀英文與日文,從「聽得懂」進步到「說得出口」。`
- **類別:** `教育`
- **語言:** `繁體中文`(應用程式支援 English、日本語、繁體中文、简体中文)
- **初期 Beta 的瀏覽權限:** `不公開`(CWS 的分階段發布需要至少 10,000 名 7 天活躍使用者,因此私人 Beta 階段請使用「不公開」,v2.0.0 正式推出時再切換為「公開」)

### 完整說明

> **聽得懂,卻說不出口?EchoLearning 陪你跨過這道坎。**
>
> 如果你看得懂英文或日文,慢速、清楚的音檔也聽得下去,但一遇到真實對話或母語人士的 YouTube 影片就跟不上,別擔心,這是許多中階學習者都會遇到的瓶頸。單字、文法都學過了,卻覺得對方說得太快、自己的發音聽起來不自然,而且很少有機會真正開口練習。
>
> EchoLearning 讓你把平常就愛看的 YouTube 影片,變成開口練習的教材。它會以 Chrome 側邊面板的形式,出現在影片旁邊,不必離開頁面,就能聆聽、跟著說,並立即得到回饋。
>
> **什麼是影子跟讀(Shadowing)?**
> 影子跟讀就是一邊聽母語人士說話,一邊緊跟在後面(或同步)複述,連節奏、語調和發音都一起模仿。這個方法讓耳朵和嘴巴同時受訓練,也能幫你習慣用自然的語塊說話,而不是在腦中逐字翻譯,因此很受語言老師推薦。
>
> **一次練習怎麼進行**
> 1. **打開影片:** 開啟任何 YouTube 影片(一般影片和 Shorts 都可以),再開啟 EchoLearning。
> 2. **產生逐字稿:** 取得附有時間點的逐字稿與翻譯;日文漢字還會附上假名注音(振假名)。
> 3. **專心聆聽:** 點一下任何一句就能跳到該處,也可以重複播放難句,或調整播放速度(0.75 倍、0.85 倍、1.0 倍、1.25 倍)。即使影片限制嵌入也能使用,遇到廣告時還會自動暫停。
> 4. **邊練邊查單字:** 點選任何英文或日文單字,就能看到符合上下文的意思、發音(IPA 或日文聲調)、例句,還能聽發音。
> 5. **開口說說看:** 用「**聽後複述**」在聽完一句之後自己說一次,或用「**同步跟讀**」和說話者同時開口。你會得到四個面向的回饋:*內容正確度*(有沒有說對字詞)、*發音*、*流暢度*(語速是否順暢)、*語調節奏*(以音高曲線圖呈現)。
> 6. **複習並記住:** 把單字存進「單字庫」,也能匯出到 Anki;翻翻練習紀錄,就能看見自己的進步。
>
> **兩種開口練習模式**
> - **一般模式:** 使用 Google Gemini 進行即時語音辨識,也可以加開嚴格檢查,確認你到底說了哪些字。
> - **困難模式:** 完全在瀏覽器內以本機 **SenseVoice-Small (INT8)** 模型辨識語音(只需下載一次約 230 MB,辨識時不會把你的錄音傳出電腦),採 `woitn` 逐字解碼並提供 CTC 信心度,支援 30–40 分鐘連續練習。
> - **三段式字幕與互動問答:** 支援本機離線(0 次 Gemini 呼叫、內建離線假名)、平衡、高準確度三段字幕,以及雙語閱讀器開關與依選取範圍自動調整題數的互動問答(1–10 題、即時語音轉錄可編輯回答欄位、區段自動暫停播放)。
>
> **持續練習,你可以慢慢養成**
> - **聽力:** 讓耳朵習慣自然語速、連音和口語說法。
> - **發音:** 察覺並修正讓語音聽起來自然的音、重音與語調。
> - **流暢度:** 習慣用完整的語句說話,不再卡卡的。
> - **單字量:** 在真實情境中學單字,而不是死背單字表。
> - **自信心:** 一個沒有人看著、想說幾次都可以的安心練習空間。
>
> **融入你現有的學習節奏**
> 你不需要另訂新計畫,只要在原本的學習上加一點:挑一段自己愛看頻道的 1–2 分鐘片段 → 先聽一遍抓大意 → 把最難的三句重複聽幾次 → 整段影子跟讀 → 最後存幾個新單字。每次 10 到 15 分鐘,每週幾次,就足以開始養成習慣。它也很適合搭配課程、教材或語言交換夥伴,補上課堂之外的開口練習。
>
> **免設定,立刻試用**
> 內建英文與日文示範課程,不需要 API 金鑰,就能立刻體驗逐字稿、假名注音、字典與發音評分。
>
> **免費使用,資料留在你手上**
> EchoLearning 可免費使用。若要即時產生 YouTube 逐字稿與使用一般模式,請輸入你自己的 Google Gemini API 金鑰(可在 Google AI Studio 取得)。金鑰只儲存在你的裝置上,並直接與 Google 連線,不會經過任何 EchoLearning 伺服器。你的單字庫、錄音、練習紀錄與備份,全都保存在你的電腦裡。
>
> **使用前請留意**
> - 發音分數是自主練習時的參考,不能取代老師的指導或真實的對話。
> - 專為桌面版 Chromium 瀏覽器設計(Chrome 116 以上、Edge、Brave、Arc),不支援 iOS 與 Android。
> - 介面支援 English、日本語、繁體中文與 简体中文。

---

## 2. 單一用途說明(Single Purpose)

> EchoLearning 只有一個用途:讓語言學習者在 Chrome 側邊面板中,一邊看 YouTube 影片,一邊透過互動式逐字稿、依上下文查詢字典與發音評分,練習英文與日文的影子跟讀。

---

## 3. 權限說明(貼到 CWS 說明欄位 ※提交時請使用英文版)

- **`sidePanel`:** 在學習者目前的 YouTube 分頁旁,顯示同步逐字稿閱讀器、依上下文查詢的字典底部面板,以及跟讀練習區。
- **`storage`:** 儲存使用者偏好設定(介面語言、模型覆寫),並將學習者自己的 Gemini API 金鑰嚴格隔離在 `TRUSTED_CONTEXTS`(`chrome.storage.local.setAccessLevel`)中。
- **`unlimitedStorage`:** 避免 Chrome 清除 IndexedDB 中的錄音(`audio_recordings`)、快取的發音 TTS WAV 資料、逐字稿與學習紀錄。
- **主機權限 `https://www.youtube.com/*`:** 注入輕量的 HTML5 `<video>` 播放橋接程式(`content/youtubeBridge.js`)以同步時間點、循環播放句子與偵測片頭廣告,並透過頁面來源的字幕輔助腳本(`content/youtubeMainBridge.js`、`world: "MAIN"`、無新增權限)穩定擷取 YouTube 字幕;同時在不使用廣泛 `"tabs"` 權限的前提下讀取目前 YouTube 分頁的網址與標題,並取得公開 YouTube oEmbed 標題與作者。
- **主機權限 `https://generativelanguage.googleapis.com/*`:** 由使用者操作觸發後,使用學習者自己的 API 金鑰,直接從 Chrome 向 Google Gemini API 送出請求(用於繞過擴充功能的 CORS 限制,沒有任何 EchoLearning 中介伺服器)。
- **選用主機權限 `https://huggingface.co/*`、`https://*.hf.co/*`:** 僅在學習者於困難模式(本機 SenseVoice-Small INT8)點擊 **Download & Activate** 時才會請求,用於一次性下載 `DennisHuang648/SenseVoiceSmall-onnx` (`model_quant.onnx`, `am.mvn`, `tokens.json`) 模型,並快取在 Chrome Cache Storage 中。

*(附註:刻意不要求 `"tabs"`、`"activeTab"`、`"cookies"`、`"webRequest"` 與 `"<all_urls>"`。)*

---

## 4. CWS 審查人員說明(無 API 金鑰的測試方式 ※提交時請使用英文版)

貼到**審查人員備註**欄位:

> 不需要 Gemini API 金鑰,也能測試完整介面、互動式日文假名注音與英文逐字稿、依上下文的字典彈出視窗、麥克風錄音,以及本機四大面向聲學評分:
> 1. 點擊工具列的 EchoLearning 圖示,開啟側邊面板。
> 2. 在歡迎卡片上點擊 **「Try Demo Lesson (No Key Needed)」**(或 **「English Demo」**)。
> 3. 點擊逐字稿中的任何單字,即可開啟離線字典彈出視窗;或在 **AI Shadowing Practice** 中點擊 **Listen & Repeat** / **Record Yourself**(一般模式或困難模式的本機 SenseVoice-Small),驗證本機 Web Worker 聲學評分與音高曲線顯示。
> 4. 若要測試即時產生 YouTube 逐字稿或 Gemini 即時語音辨識,請在設定中輸入 Google AI Studio 金鑰並按 Verify & Save,然後開啟任一 `youtube.com/watch?v=...` 分頁。

---

## 5. 隱私權設計分頁檢查清單

- **公開隱私權政策網址:** 請託管 `store-assets/privacy-policy.html`(或透過 GitHub Pages 或自家網站發布 `doc/PRIVACY_POLICY.md`),並貼上可正常開啟的 HTTPS 網址。
- **資料使用揭露:**
  - 勾選**網站內容**(學習者點擊「產生」時所選的 YouTube 影片網址與標題)。
  - 勾選**音訊 / 語音**(一般模式下,或使用 BYOK 金鑰錄音時選用的 Gemini 教練功能,麥克風錄音會直接傳送給 Google Gemini;困難模式的本機 SenseVoice-Small 則 100% 在瀏覽器內完成語音轉文字)。
  - 個人資訊 / 財務資訊 / 健康資訊 / 位置 / 瀏覽記錄 請保持不勾選。
- **有限使用聲明:** 三項全部勾選:
  1. 除經核准的使用情境外,我不會出售或轉讓使用者資料給第三方。
  2. 我不會將使用者資料用於與本項目單一用途無關的目的。
  3. 我不會將使用者資料用於判斷信用狀況或放貸目的。

---

## 6. 歐盟數位服務法(DSA)交易者身分

- **v2.0.0(免費、BYOK、無付費):** 在 CWS 開發人員資訊主頁選擇**非交易者**。
- *(未來 v2.0 付費 Pro 版:啟用外部 Merchant of Record 結帳之前,請先填寫並驗證聯絡資料,改為**交易者**。)*

---

## 7. 送審前素材確認清單

- [x] 已透過 `npm run package:extension` 建置 `release/echolearning-extension-v2.0.0.zip`(衛生掃描通過)
- [x] `dist-extension/icons/icon-128.png`:`128x128` PNG,內容置中於 `96x96` 安全區內
- [x] `store-assets/small-promo-440x280.png`:`440x280` RGB PNG(無 alpha)
- [x] `store-assets/marquee-promo-1400x560.png`:`1400x560` RGB PNG(無 alpha)
- [x] `store-assets/screenshot-1-sidepanel-youtube.png`:`1280x800` RGB PNG(無 alpha)
- [x] `store-assets/screenshot-2-furigana-dictionary.png`:`1280x800` RGB PNG(無 alpha)
- [x] `store-assets/screenshot-3-acoustic-score.png`:`1280x800` RGB PNG(無 alpha)
- [ ] 在 `chrome://extensions` 進行手動端對端測試(載入未封裝項目 `dist-extension/`):
  - 不使用 API 金鑰的示範課程
  - BYOK 無效金鑰與有效金鑰流程
  - YouTube SPA 影片切換與 `.ad-showing` 暫停/恢復
  - Listen & Repeat + 同步即時 ASR
  - 麥克風設定輔助分頁(`mic-setup.html`)
  - JSON 備份/還原 + Anki CSV 匯出

---
---

<a id="简体中文"></a>
# 简体中文

## 1. 商店展示文案

- **标题(75 字符以内):**
  `EchoLearning — YouTube 影子跟读与发音教练`
- **简短说明(132 字符以内):**
  `把 YouTube 变成开口练习的好帮手。搭配逐字稿、假名注音和发音反馈,轻松跟读英语与日语,从“听得懂”进步到“说得出”。`
- **类别:** `教育`
- **语言:** `简体中文`(应用支持 English、日本語、繁體中文、简体中文)
- **初期 Beta 的可见性:** `不公开`(CWS 分阶段发布要求至少 10,000 名 7 天活跃用户,所以私下 Beta 阶段请使用“不公开”,v2.0.0 正式上线时再切换为“公开”)

### 完整说明

> **听得懂,却说不出口?EchoLearning 陪你跨过这道坎。**
>
> 如果你能读懂英语或日语,语速慢、吐字清楚的音频也能听明白,但一遇到真实对话或母语者的 YouTube 视频就跟不上,别着急,这是很多中级学习者都会遇到的瓶颈。单词、语法都学过了,却觉得对方说得太快、自己的发音听起来不自然,而且很少有机会真正开口练习。
>
> EchoLearning 帮你把平时就爱看的 YouTube 视频,变成开口练习的素材。它以 Chrome 侧边栏的形式出现在视频旁边,不用离开页面,就能听、跟着说,并马上得到反馈。
>
> **什么是影子跟读(Shadowing)?**
> 影子跟读就是一边听母语者说话,一边紧跟在后面(或同步)复述,连节奏、语调和发音一起模仿。这种方法能同时训练耳朵和嘴巴,也能帮你习惯用自然的语块表达,而不是在脑子里逐字翻译,所以很受语言老师推荐。
>
> **一次练习是怎么进行的**
> 1. **打开视频:** 打开任意 YouTube 视频(普通视频和 Shorts 都可以),再启动 EchoLearning。
> 2. **生成逐字稿:** 获得带时间点的逐字稿和翻译;日语汉字还会标注假名读音(振假名)。
> 3. **专心听:** 点一下任意一句就能跳到对应位置,也可以循环播放难句,或调整播放速度(0.75 倍、0.85 倍、1.0 倍、1.25 倍)。即使视频限制嵌入也能使用,遇到广告时还会自动暂停。
> 4. **边练边查单词:** 点击任意英语或日语单词,就能看到符合语境的释义、发音(IPA 或日语声调)、例句,还能听发音。
> 5. **开口说一说:** 用“**听后复述**”在听完一句后自己说一遍,或用“**同步跟读**”和说话者同时开口。你会得到四个方面的反馈:*内容准确度*(有没有说对词)、*发音*、*流利度*(语速是否顺畅)、*语调节奏*(用音高曲线图展示)。
> 6. **复习并记牢:** 把单词存进“单词库”,还能导出到 Anki;翻看练习记录,就能看到自己的进步。
>
> **两种开口练习模式**
> - **常规模式:** 使用 Google Gemini 进行实时语音识别,也可以开启严格检查,确认你到底说了哪些词。
> - **困难模式:** 完全在浏览器内用本地 **SenseVoice-Small (INT8)** 模型识别语音(只需下载一次约 230 MB,识别时你的录音不会离开电脑),采用 `woitn` 逐字解码并提供 CTC 置信度,支持 30–40 分钟连续练习。
> - **三档字幕与互动问答:** 支持本地离线(0 次 Gemini 调用、内置离线假名)、平衡、高准确度三档字幕,以及双语阅读器开关与按选取范围动态题数的互动问答(1–10 题、实时语音转录可编辑回答框、区间自动暂停播放)。
>
> **坚持练习,你可以慢慢养成**
> - **听力:** 让耳朵适应自然语速、连读和口语表达。
> - **发音:** 发现并纠正让语音听起来自然的发音、重音和语调。
> - **流利度:** 习惯用完整的语句表达,不再说得磕磕绊绊。
> - **词汇量:** 在真实语境中学词,而不是死记单词表。
> - **自信心:** 一个没人围观、想说几遍都可以的安心练习空间。
>
> **融入你现有的学习节奏**
> 不需要另外制订新计划,只要在现有学习上加一点:挑一段自己爱看的频道里 1–2 分钟的片段 → 先听一遍抓大意 → 把最难的三句多听几遍 → 整段影子跟读 → 最后存几个新单词。每次 10 到 15 分钟,每周几次,就足够开始养成习惯。它也很适合搭配课程、教材或语言交换伙伴,补上课堂之外的开口练习。
>
> **免设置,马上试用**
> 内置英语和日语示范课程,不需要 API 密钥,就能马上体验逐字稿、假名注音、词典和发音评分。
>
> **免费使用,数据留在你手里**
> EchoLearning 可免费使用。若要实时生成 YouTube 逐字稿和使用常规模式,请填入你自己的 Google Gemini API 密钥(可在 Google AI Studio 获取)。密钥只保存在你的设备上,并直接与 Google 连接,不会经过任何 EchoLearning 服务器。你的单词库、录音、练习记录和备份,全都保存在你的电脑里。
>
> **使用前请注意**
> - 发音分数是自主练习时的参考,不能代替老师的指导或真实对话。
> - 专为桌面版 Chromium 浏览器设计(Chrome 116 及以上、Edge、Brave、Arc),不支持 iOS 和 Android。
> - 界面支持 English、日本語、繁體中文和 简体中文。

---

## 2. 单一用途说明(Single Purpose)

> EchoLearning 只有一个用途:让语言学习者在 Chrome 侧边栏中,一边看 YouTube 视频,一边借助互动式逐字稿、结合语境的词典查询和发音评分,练习英语和日语的影子跟读。

---

## 3. 权限说明(粘贴到 CWS 说明栏 ※提交时请使用英文版)

- **`sidePanel`:** 在学习者当前的 YouTube 标签页旁,显示同步逐字稿阅读器、结合语境的词典底部面板,以及跟读练习区。
- **`storage`:** 保存用户偏好设置(界面语言、模型覆盖),并将学习者自己的 Gemini API 密钥严格隔离在 `TRUSTED_CONTEXTS`(`chrome.storage.local.setAccessLevel`)中。
- **`unlimitedStorage`:** 防止 Chrome 清除 IndexedDB 中的录音(`audio_recordings`)、缓存的发音 TTS WAV 数据、逐字稿和学习记录。
- **主机权限 `https://www.youtube.com/*`:** 注入轻量的 HTML5 `<video>` 播放桥接脚本(`content/youtubeBridge.js`)以同步时间点、循环播放句子和检测片头广告,并通过页面源字幕辅助脚本(`content/youtubeMainBridge.js`、`world: "MAIN"`、无新增权限)稳定提取 YouTube 字幕;同时在不使用宽泛 `"tabs"` 权限的前提下读取当前 YouTube 标签页的网址和标题,并获取公开 YouTube oEmbed 标题和作者。
- **主机权限 `https://generativelanguage.googleapis.com/*`:** 由用户操作触发后,使用学习者自己的 API 密钥,直接从 Chrome 向 Google Gemini API 发送请求(用于绕过扩展程序的 CORS 限制,没有任何 EchoLearning 中转服务器)。
- **可选主机权限 `https://huggingface.co/*`、`https://*.hf.co/*`:** 仅在学习者于困难模式(本地 SenseVoice-Small INT8)点击 **Download & Activate** 时才会请求,用于一次性下载 `DennisHuang648/SenseVoiceSmall-onnx` (`model_quant.onnx`, `am.mvn`, `tokens.json`) 模型,并缓存在 Chrome Cache Storage 中。

*(附注:有意不申请 `"tabs"`、`"activeTab"`、`"cookies"`、`"webRequest"` 和 `"<all_urls>"`。)*

---

## 4. CWS 审核人员说明(无 API 密钥的测试方法 ※提交时请使用英文版)

粘贴到**审核人员备注**栏:

> 不需要 Gemini API 密钥,也能测试完整界面、互动式日语假名注音和英语逐字稿、结合语境的词典弹窗、麦克风录音,以及本地四大维度声学评分:
> 1. 点击工具栏中的 EchoLearning 图标,打开侧边栏。
> 2. 在欢迎卡片上点击 **“Try Demo Lesson (No Key Needed)”**(或 **“English Demo”**)。
> 3. 点击逐字稿中的任意单词,即可打开离线词典弹窗;或在 **AI Shadowing Practice** 中点击 **Listen & Repeat** / **Record Yourself**(常规模式或困难模式的本地 SenseVoice-Small),验证本地 Web Worker 声学评分和音高曲线显示。
> 4. 若要测试实时生成 YouTube 逐字稿或 Gemini 实时语音识别,请在设置中输入 Google AI Studio 密钥并点击 Verify & Save,然后打开任意 `youtube.com/watch?v=...` 标签页。

---

## 5. 隐私权规范标签页检查清单

- **公开隐私政策网址:** 请托管 `store-assets/privacy-policy.html`(或通过 GitHub Pages 或自己的网站发布 `doc/PRIVACY_POLICY.md`),并粘贴可正常访问的 HTTPS 网址。
- **数据使用披露:**
  - 勾选**网站内容**(学习者点击“生成”时所选的 YouTube 视频网址和标题)。
  - 勾选**音频 / 语音**(常规模式下,或使用 BYOK 密钥录音时可选的 Gemini 教练功能,麦克风录音会直接发送给 Google Gemini;困难模式的本地 SenseVoice-Small 则 100% 在浏览器内完成语音转文字)。
  - 个人信息 / 财务信息 / 健康信息 / 位置 / 浏览记录 请保持不勾选。
- **有限使用声明:** 三项全部勾选:
  1. 除经批准的使用场景外,我不会出售或转让用户数据给第三方。
  2. 我不会将用户数据用于与本项目单一用途无关的目的。
  3. 我不会将用户数据用于判断信用状况或放贷目的。

---

## 6. 欧盟《数字服务法》(DSA)交易者身份

- **v2.0.0(免费、BYOK、无付费):** 在 CWS 开发者信息中心选择**非交易者**。
- *(未来 v2.0 付费 Pro 版:启用外部 Merchant of Record 结账之前,请先填写并验证联系信息,改为**交易者**。)*

---

## 7. 提交前素材核对清单

- [x] 已通过 `npm run package:extension` 构建 `release/echolearning-extension-v2.0.0.zip`(卫生扫描通过)
- [x] `dist-extension/icons/icon-128.png`:`128x128` PNG,内容居中于 `96x96` 安全区内
- [x] `store-assets/small-promo-440x280.png`:`440x280` RGB PNG(无 alpha)
- [x] `store-assets/marquee-promo-1400x560.png`:`1400x560` RGB PNG(无 alpha)
- [x] `store-assets/screenshot-1-sidepanel-youtube.png`:`1280x800` RGB PNG(无 alpha)
- [x] `store-assets/screenshot-2-furigana-dictionary.png`:`1280x800` RGB PNG(无 alpha)
- [x] `store-assets/screenshot-3-acoustic-score.png`:`1280x800` RGB PNG(无 alpha)
- [ ] 在 `chrome://extensions` 进行手动端到端测试(加载已解压的扩展程序 `dist-extension/`):
  - 不使用 API 密钥的示范课程
  - BYOK 无效密钥与有效密钥流程
  - YouTube SPA 视频切换与 `.ad-showing` 暂停/恢复
  - Listen & Repeat + 同步实时 ASR
  - 麦克风设置辅助标签页(`mic-setup.html`)
  - JSON 备份/恢复 + Anki CSV 导出
