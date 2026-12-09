# EchoLearning Design System (`DESIGN.md`)

**Application:** EchoLearning — Dual-Mode AI Language Shadowing Coach (English & Japanese)  
**Theme Polarity:** Dark-first (**Young & Energetic** — Deep Obsidian & Electric Cyan, `color-scheme: dark`)  
**Aesthetic Direction:** High-energy, focused dark-mode audio-visual study studio combining Deep Obsidian tonal elevation (`#0c0e17` / `#11131c` / `#191b25` / `#090b12`) with Electric Cyan (`#00e5ff`), Electric Lime (`#a3e635`), Amber-Gold (`#fbbf24`), and Coral-Magenta (`#fb7185`) accents, expressive geometric typography, pill-shaped interactive controls, multi-tone acoustic telemetry, and generous vertical rhythm for Japanese Furigana (`<ruby>`) and inline diff corrections.  
**UI Localization:** 4 full UI locales (`en`, `ja`, `zh-Hant`, `zh-Hans`) synchronized dynamically to `<html lang>` and reflected across navigation, controls, `DictionaryPopover`, `GeminiApiKeyModal`, and `PerformanceReport` coaching regeneration.

---

## 1. Color Palette & Surface Roles

### Core Brand, Neutral & Browser UI Tokens
| Token / Role | Value | Usage |
| :--- | :--- | :--- |
| `--echo-page` | `#0c0e17` | Outer Deep Obsidian application canvas background |
| `--echo-panel` | `#11131c` | Primary elevated card, header, and modal `<dialog>` surface |
| `--echo-panel-elevated` | `#191b25` | Secondary cards, transcript segments, and report sub-panels |
| `--echo-field` | `#090b12` | Recessed inputs, selects, waveform & pitch-contour wells, `<pre>` code blocks, scrollbar track, and dark-on-accent ink |
| `--echo-hover` / `--echo-hover-active` | `#232634` / `#282933` | Interactive row hover, secondary button hover, and active hover surface |
| `--echo-selected` | `#0f2936` | Cyan-tinted dark slate highlight for active transcript segments and selected containers |
| `--echo-accent` | `#00e5ff` | Primary brand accent (Electric Cyan) for primary CTAs, active nav pills, focus rings, scrollbar thumb, and `accent-color` |
| `--echo-accent-hover` | `#38ecff` | Hover state for primary Electric Cyan buttons (paired with `#090b12` ink) |
| Live Waveform (`ShadowingStudio.tsx`) | `#00e5ff` / `#a3e635` / `#fb7185` | Multi-tone 16 kHz PCM live microphone bars on `#090b12` well (Electric Cyan baseline, Electric Lime active energy, Coral-Magenta peaks) |
| F0 Pitch Contour (`PerformanceReport.tsx`) | `#00e5ff` / `#a3e635` | 48-bar pitch intonation contour on `#090b12` well (Electric Cyan baseline with Electric Lime peak highlights) |
| `--echo-text` | `#f1f5f9` | Primary high-contrast body and heading text |
| `--echo-muted` | `#94a3b8` | Secondary labels, timestamps, Furigana readings, and metadata |
| `--echo-border` / `--echo-divider` | `#2d3142` / `#1e2230` | Primary control borders/dialog outlines (`#2d3142`) and subtle card dividers (`#1e2230`) |
| `accent-color` | `var(--echo-accent)` | Root browser-generated control tint (checkboxes, audio controls) |
| `::selection` | `rgba(0, 229, 255, 0.28)` / `#ffffff` | Accessible text selection highlight & foreground ink |
| `--scrollbar-thumb` | `var(--echo-accent)` | Scrollable transcript thumb color (`scrollbar-color` + legacy `@supports not (scrollbar-color: auto)` WebKit fallback) |
| `--scrollbar-track` | `var(--echo-field)` | Scrollable transcript track color (paired with `scrollbar-width: auto`) |
| `--target-size` | `24px` (`44px` on `pointer: coarse`) | Minimum `min-block-size` & `min-inline-size` for interactive controls |

### Semantic Status Colors (Neon-on-Dark High-Contrast Surfaces)
| Semantic Role | Surface | Border | Foreground Text | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Matched / Success (Electric Lime)** | `#142912` | `#365314` | `#a3e635` / `#bef264` | High mastery tier (`>= 88`), matched transcript indicators, saved Gemini API key badge, cached dictionary badge, expected-word ruby corrections |
| **Substituted / Warning (Amber-Gold)** | `#2b1f0e` | `#713f12` | `#fbbf24` / `#fde047` | Substituted words (wavy amber underline), microphone clipping advisory, trailing duration latency notice, unconfigured API key notice |
| **Omitted / Error (Coral-Magenta)** | `#2d121b` | `#881337` | `#fb7185` / `#fda4af` | Omitted words (`⌄` + floating expected word), active recording pulse & `Finish Recording` CTA, form/API validation errors |
| **Self-Repair / Info (Electric Cyan)** | `#0c2430` | `#155e75` | `#22d3ee` / `#67e8f9` | Unpenalized immediate self-corrections in Transcript Comparison, informational studio banners |

*(Note: Child components and Tailwind utility surfaces are mapped cleanly into the Deep Obsidian + Electric Cyan dark palette via `.echo-app` CSS variable overrides and semantic surface rules in `src/index.css`.)*

---

## 2. Typography & Text Wrapping

### Font Families
Loaded via Google Fonts in `index.html` (`preconnect` + `display=swap`) with local CJK & system fallbacks in `src/index.css` so offline and Japanese/Chinese rendering remain crisp:
- **Display (`--font-display`):** `"Space Grotesk", "Hiragino Sans", "Noto Sans JP", "PingFang TC", "PingFang SC", -apple-system, BlinkMacSystemFont, sans-serif` (`text-wrap: balance` on `h1–h4, .font-display`; `-0.02em` tracking on `h1` / `.echo-page-title` and `-0.01em` on `h2–h4`).
- **UI & Reading Sans (`--font-sans`):** `"Inter", "Hiragino Sans", "Noto Sans JP", "PingFang TC", "PingFang SC", -apple-system, BlinkMacSystemFont, sans-serif`.
- **Tabular Monospace (`--font-mono`):** `"JetBrains Mono", ui-monospace, "SF Mono", "Menlo", "Monaco", monospace` with `font-variant-numeric: tabular-nums` (`.font-mono-tabular`) for timestamps (`00:00.0`), scores (`88/100`), speech rates (`WPM` / `Moras/min`), API key masks, and acoustic telemetry (`Hz`, `ST`, `dBFS`).

### Type Scale & Rhythm
| Role | Size | Weight | Line Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Page Title (`h1` / `.echo-page-title`)** | `clamp(1.5rem, 1.1rem + 2vw, 2rem)` (`24px–32px`) | `700` | `1.25` | WCAG 1.4.4 zoom-safe `rem` + `vw` `clamp()`, `letter-spacing: -0.02em`, `text-wrap: balance` |
| **Video Title (`.echo-video-title`)** | `1.3125rem` (`21px`) | `700` | `1.3` | Practice Studio metadata header |
| **Brand Wordmark (`.echo-brand`)** | `1.1875rem` (`19px`) | `700` | `1.2` | Top bar wordmark (`letter-spacing: -0.02em`) with 28×28px logo |
| **Section Heading (`h2`)** | `1.125rem` (`18px`) | `600–700` | `1.35` | Panel headers & Settings cards |
| **Transcript Reading Text** | `1.0625rem–1.125rem` (`17px–18px`) | `500` | `2.15` (Furigana `<ruby>`) / `2.8` (Ruby Diff) | Prevents `<rt>` collision across wrapped lines |
| **UI Body / Nav / Controls** | `0.875rem` (`14px`) | `500–600` | `1.5` | Buttons, nav links, form labels; `p, li { text-wrap: pretty; }` |
| **Secondary Meta / Badges** | `0.75rem–0.8125rem` (`12px–13px`) | `500–600` | `1.4` | Timestamps, telemetry strip, helper notes |
| **Ruby / Furigana (`<rt>`)** | `0.62em` (`~11px`) | `500` | `1.1` | Centered above base Kanji or erroneous tokens (`user-select: none` on `<rt>`) |

### Overflow & Wrapping Guards
- `body { overflow-wrap: break-word; }` prevents long unspaced text from forcing horizontal page overflow.
- `:where(a, code) { overflow-wrap: anywhere; }` allows long YouTube URLs, Tailscale IPs, and MCP commands to wrap cleanly inside flex/grid items without breaking ordinary prose words.

---

## 3. Border Radii & Elevation

| Element | Radius | Border / Depth |
| :--- | :--- | :--- |
| **Primary Panels & Modals** | `16px` (`rounded-2xl`) | `1px solid #2d3142` over `#11131c` (`--echo-panel`) |
| **Mobile Bottom Sheet** | `16px` top (`rounded-t-2xl`) | `1px solid #2d3142` top border, `shadow-2xl`, `overscroll-behavior: contain` |
| **Nested Cards, Inputs, Selects & Sub-panels** | `12px` (`rounded-xl`) | `1px solid #2d3142` over `#090b12` (`--echo-field`) or `#191b25` (`--echo-panel-elevated`) |
| **Buttons, Nav Pills, Mode Toggles & Status Chips** | `9999px` (`rounded-full`) | Primary Electric Cyan `#00e5ff` (`#090b12` ink) with subtle cyan glow (`0 0 18px rgba(0, 229, 255, 0.25)` on active nav, `0 0 18px rgba(0, 229, 255, 0.22)` on primary CTA, disabled under `prefers-reduced-motion`); `1px solid #2d3142` on secondary controls |
| **Compact Inline Badges & Skip Link** | `6px–8px` (`rounded-md` / `rounded-lg`) | Subtle `#2d3142` border or neon-on-dark semantic fill |
| **Progress Bars & Scrollbar Thumbs** | `9999px` (`rounded-full`) | Electric Cyan `#00e5ff` fill |

---

## 4. Dual-Mode AI Architecture & Model Selection Boundaries

EchoLearning supports **Local AI (`Qwen3.5 GGUF + Whisper Large-v3-Turbo`)** and **Gemini Cloud (`gemini-4-hydrogen`, `gemini-3.5-transcribe-live`, `gemini-3.5-transcribe`, `gemini-3.1-flash-lite`)** under strict UI separation:
1. **Entry Page (`#home`) — Unified Model Selection:**
   - **Model Selection dropdown (`#home-provider-select`):** Switches between `Local AI Models (Qwen3.5 + Whisper)` and `Gemini Cloud Models`. Selecting `Gemini Cloud Models` opens `GeminiApiKeyModal` to confirm a saved/env key or enter a new key.
   - **Secondary Context Selector:**
     - When `local` is active: **Local LLM dropdown (`#model-select`)** showing installed/active Qwen3.5 GGUF profiles (`GiB` size + `[Active]` / `[Installed]` / `[Not Installed]`).
     - When `gemini_cloud` is active: **Analysis Depth (`#home-thinking-select`)** (`Standard (gemini-4-hydrogen · Medium)` vs `Deep Japanese / Complex Audio (High)`) plus an inline **API Key** management trigger button.
2. **Practice Studio (`#studio`) — Zero Model Switcher Distraction:**
   - Practice Studio intentionally **omits Model Selection and provider dropdowns** from both its video metadata header and shadowing deck, keeping the active workspace focused exclusively on listening, reading, and speaking. Provider/model changes are performed on the Home entry page or in Settings.
3. **`GeminiApiKeyModal` (`GeminiApiKeyModal.tsx`):**
   - Native modal `<dialog closedby="any">` featuring a **Saved API Key Ready** card (masked key `AIza...`, `Stored locally (0600)` vs `Loaded from environment (.env)` badge, primary `Use Saved API Key` button, `Enter / Replace API Key` toggle, and localhost-only `Clear Saved Key` button), password-revealable input form, active Gemini Cloud routing grid, and localhost-only security note.

---

## 5. Application Views & Core Flows

### View 1: Home / Entry Page (`#home`)
- **Top Header (`.echo-header`):** 3-zone grid (`Brand Logo + Wordmark | 4 Nav Tabs: Practice Studio, Vocabulary, History, Settings | 4-Locale Select + Shut Down Button`).
- **YouTube Import Panel (`.echo-home` / `.echo-import`):** URL/ID input, `日本語コンテンツ` / `English Content` toggle pills (`aria-pressed`), Entry-Page Model Selection dropdown, Local LLM or Analysis Depth selector, live NDJSON streaming progress bar (`role="status"`), and `Generate Learning Transcript` primary CTA.
- **Saved Shadowing Materials Library:** 2-column grid (`grid-cols-1 sm:grid-cols-2`) of saved materials (`EN` / `JA 日本語` badge, line count, 2-line title, channel, and accessible delete action).

### View 2: Practice Studio (`#studio`)
- **Video Metadata Header:** Title (`.echo-video-title`), channel, language, and CEFR/JLPT level (no model switcher).
- **Two-Column Studio Workspace (`.echo-studio`):**
  - **Left Column — Interactive Transcript Reader (`TranscriptReader.tsx`):** Header with `振り仮名 Furigana` & `Auto-Sync` pills; continuous range sub-bar (`Practice Scope`, `Reset to Active`, `Select All Segments`, Shift+Click hint); scrollable segment list (`.transcript-scroll`) with continuous range checkboxes, timestamp seek, `Edit` (inline text/start/end retokenization), `Loop`, `Shadow` per line, clickable `<ruby>` word tokens (`.echo-inline-token`), translations, and `keyVocab` chips.
  - **Right Column — Media & Practice (`YouTubePlayer.tsx` + `ShadowingStudio.tsx`):** 16:9 YouTube iframe embed with transport deck (Prev, Play/Pause, Next, Replay, Loop, timestamp, playback rate group, Mute) + `AI Shadowing Practice` panel (`Listen and repeat` / `Simultaneous` mode switcher, headphone advisory, Furigana target preview box, live 16 kHz PCM multi-tone waveform `<canvas>`, live Whisper / Gemini Live ASR recognition preview, `Record Yourself` / `Record Immediately` / Coral-Magenta `Finish Recording` / `Pause` / `Start demo take`, and 5-repetition ceiling nudge).
- **Full-Width Post-Recording Preview (`RecognizedSpeechPreview`):** Displays live streaming text or ready WAV telemetry (`durationSec`, `rmsDb`), audio player, `Analyze Shadowing Result`, `Play Recorded Audio`, and `Record Again`.
- **Full-Width Two-Phase Tiered Performance Report (`PerformanceReport.tsx`):**
  - **Phase 1 (Immediate Deterministic Acoustics):** Overall score (`0–100`) + mastery tier badge, `Replay Native Audio` & `Practice Again` CTAs, clipping / duration-latency / hard-gate diagnostics, 4 skill pillar cards (`Content Accuracy`, `Pronunciation`, `Fluency & Pacing`, `Prosody & Rhythm`), Acoustic Pitch (F0) & Energy Telemetry strip + 48-bar Electric Cyan / Electric Lime pitch contour chart, collapsible Assessment Methodology, `<ruby>`-annotated **Transcript Comparison** (Matched, Substituted with wavy amber underline + floating Electric Lime expected word, Omitted `⌄` + floating Coral-Magenta expected word, Inserted strikethrough, Self-Repair Electric Cyan italic, STT Note dotted underline, plus clickable TTS playback per error token), and user recording `<audio controls>` replay.
  - **Phase 2 (Asynchronous AI Coaching):** Non-blocking status banner (`Local ADK Qwen3.5`, `Native Audio Listening gemini-4-hydrogen`, or `Fast Telemetry Coaching gemini-3.1-flash-lite` for >5 min takes), `Retry AI Coaching` on failure, `Regenerate in <Locale>` when UI locale changes, Coach Encouragement card, Rhythm & Intonation Notes, Top 2 Actionable Drills, Pronunciation Coaching cards (`Hear Model` TTS + `Hear in Video Clip`), `1-1-1 Phrase-Build Guided Retry Drill`, and `Apply Feedback & Shadow Again`.
- **Floating Dictionary Popover (`DictionaryPopover.tsx`):** Draggable floating dialog on desktop/tablet (`w-[360px] sm:w-[400px]`, `max-h-[82dvh]`) or docked mobile bottom sheet (`max-h-[65dvh]`), displaying word, Hiragana reading, IPA, Romaji, lemma, part of speech, `Cached` badge, TTS `Listen` & `Save`/`Saved`, contextual meaning, dictionary definitions, bilingual conversation examples, pitch accent / stress pattern, and pronunciation tip.

### View 3: Vocabulary Vault (`#vocabulary`) & Practice History (`#history`)
- **Vocabulary Vault (`VocabularyVaultView`):** Unboxed header, language filter pills (`All`, `English`, `Japanese`), semantic `<search>` landmark input (with visible `:focus-visible` ring), `Export Anki CSV` primary CTA, and 2-column saved word cards (`Listen`, `Remove`, inset phonetic surface, contextual meaning box, source sentence, `Jump to MM:SS.d` deep link).
- **Practice History (`SessionHistoryView`):** Header with total non-demo `Sessions` & `Avg Score`, language filter pills, and session cards displaying timestamp, language, mode, 5 score metrics (`Overall`, `Content`, `Pronunc.`, `Fluency`, `Prosody`), delete button, and `Open Report and Try Again`.

### View 4: Settings & System Control (`#settings`)
- **AI Providers & Models Card:** Side-by-side `Local AI Models (Qwen3.5 + Whisper)` (GGUF profile switcher + `Switch to Local`) and `Gemini Cloud Models` (key mask status, `Manage/Set Gemini API Key` modal trigger, Analysis Depth selector, active model routing string).
- **2-Column Settings Grid (`.echo-settings`):**
  - **Left — Study Backup:** JSON file picker, `Generate backup`, `Restore backup`, and preview/merge confirmation flow.
  - **Right — Private Connections & MCP:** Service readiness badges (`LLM`, `Whisper`, `SQLite`), `Tailscale access` switch + Tailnet URLs, `MCP agents` switches (`HTTP /mcp` & `Stdio MCP`), client tabs (`Claude Code`, `OpenAI Codex`, `Antigravity`, `Grok / Muse Bots`), and keyboard-scrollable `<pre tabIndex={0} role="region"><code>...</code></pre>` snippet with copy button.
- **Uninstall CLI Commands Card:** 2-column command grid (`Dry Run`, `Interactive`, `Keep Study Data`, `Full Reset`).

---

## 6. Spacing, Layout & Responsive Breakpoints

- **Viewport & Safe Areas:** `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />` paired with `.echo-app { min-height: 100vh; min-height: 100dvh; }`.
- **Container Max Width:** `1240px` centered (`.echo-main`), padding `28px 16px` desktop (`20px 12px` mobile `<= 599px`).
- **Header:** `64px` minimum height, `8px 16px` padding, 3-zone grid on desktop.
- **Breakpoints:**
  - **Desktop (`>= 900px`):** 3-zone single-row header; two-column Practice Studio (`.echo-studio` `16px` gap) with height-matched scrollable Transcript Reader on left (`min-height: 520px`) and YouTube Player + Shadowing Studio on right; full-width S05/S06 underneath; 2-column Settings cards.
  - **Tablet (`600px–899px`):** 2-column header with wrapped nav on row 2; single-column media-first Practice Studio (`echo-media` row 1, `echo-reader` row 2); floating `DictionaryPopover`.
  - **Mobile (`<= 599px`):** `20px 12px` main padding; single-column Settings; compact icon-only Shutdown button (`.shutdown-label` hidden, `22×22px` icon, `aria-label` preserved); `DictionaryPopover` docks as a `max-height: 65dvh` bottom sheet with `padding-bottom: max(0.75rem, env(safe-area-inset-bottom, 0px))` and `overscroll-behavior: contain`.
  - **Coarse Pointer (`@media (pointer: coarse)`):** Elevates `--target-size` from `24px` to `44px` across interactive controls (`button`, `select`, text/file/number `input`, `nav a`), while excluding `.echo-inline-token` word/ruby spans inside transcript prose.

---

## 7. Interaction & Accessibility Standards

- **Focus Visibility:** Global `.echo-app :focus-visible { outline: 2px solid var(--echo-accent); outline-offset: 2px; }` — never suppressed with `outline-none` on form inputs or search fields.
- **Skip Link & Landmarks:** Keyboard `.skip-link` jumps to `#main-content` (`<main tabIndex={-1}>`); `<header>`, `<nav aria-label="Main navigation">`, `<main>`, and `<search>` (in Vocabulary Vault) provide clean landmark navigation.
- **Native Dialogs:** `GeminiApiKeyModal` and Shutdown Confirmation use native `<dialog>` with `showModal()`, `closedby="any"` (light-dismiss disabled during async submit), `Escape` cancel handling, `onClose` state sync, and `getBoundingClientRect()` pointer-outside fallback.
- **Keyboard-Accessible Code Regions & Icons:** Settings MCP `<pre>` blocks use `tabIndex={0}`, `role="region"`, `aria-label`, and nested `<code>`; icon-only buttons carry explicit `aria-label`s with `aria-hidden="true"` on decorative SVG icons.
- **Language & Motion:** `document.documentElement.lang` stays synchronized to active `locale`; `@media (prefers-reduced-motion: reduce)` reduces transitions/animations to `0.01ms` and disables smooth scrolling.
