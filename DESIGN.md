# EchoLearning Design System (`DESIGN.md`)

**Application:** EchoLearning — Local AI Language Shadowing Coach (English & Japanese)  
**Theme Polarity:** Dark-first (Deep Slate & Soft Lavender)  
**Aesthetic Direction:** Focused, low-fatigue study studio with calm dark slate elevation, soft lavender primary actions, crisp tabular acoustic telemetry, and generous vertical rhythm for Japanese Furigana (`<ruby>`) and inline diff corrections.

---

## 1. Color Palette & Surface Roles

### Core Brand & Neutral Surfaces
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--echo-page` | `#394258` | Outer application canvas background |
| `--echo-panel` | `#1e2331` | Primary elevated card, header, and dialog surface |
| `--echo-field` | `#151925` | Recessed inputs, selects, inner sub-panels, waveform well, and dark-on-accent ink |
| Surface Hover | `#262d40` | Interactive row hover & secondary button surface (active hover `#323b52`) |
| `--echo-selected` | `#332b57` | Active transcript segment highlight, active nav item, and progress container |
| `--echo-accent` | `#c3bbff` | Primary brand accent (Soft Lavender) for primary CTAs, active toggles, focus rings, and links |
| Accent Hover | `#d4ceff` | Hover state for primary lavender buttons (paired with `#151925` ink) |
| Waveform Active | `#8b7cf6` | Live audio bar fill (peak highlight `#c5bbff`) |
| `--echo-text` | `#eef1fa` | Primary high-contrast body and heading text |
| `--echo-muted` | `#b8c1d4` | Secondary labels, timestamps, Furigana readings, and metadata (`#9da8c0` tertiary) |
| `--echo-border` | `#525a6d` | Primary control borders and dialog outlines (`#3d465c` subtle card dividers) |

### Semantic Status Colors (Dark High-Contrast Surfaces)
| Semantic Role | Surface | Border | Foreground Text | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Matched / Success (Emerald)** | `#133328` | `#235c47` | `#6ee7b7` / `#a7f3d0` | High mastery tier (`>= 88`), matched transcript indicators, expected-word ruby corrections |
| **Substituted / Warning (Amber)** | `#2f2312` | `#6b4c20` | `#fcd34d` / `#fde68a` | Substituted words, microphone clipping advisory, trailing duration latency notice |
| **Omitted / Error (Rose/Red)** | `#351620` | `#78273c` | `#fda4af` / `#fecdd3` | Omitted words (`⌄` + floating expected word), active recording pulse, inline validation (`#ffc1cb`) |
| **Self-Repair (Indigo)** | `#1e223d` | `#4338ca` | `#a5b4fc` | Unpenalized immediate self-corrections in Transcript Comparison |

---

## 2. Typography

### Font Families
- **Display (`--font-display`):** `-apple-system, BlinkMacSystemFont, "SF Pro Display", "Hiragino Sans", "Noto Sans JP", "PingFang TC", "PingFang SC", sans-serif` (`text-wrap: balance`)
- **UI & Reading Sans (`--font-sans`):** `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Hiragino Sans", "Noto Sans JP", "PingFang TC", "PingFang SC", sans-serif`
- **Tabular Monospace (`--font-mono`):** `ui-monospace, "SF Mono", "Menlo", "Monaco", monospace` with `font-variant-numeric: tabular-nums` for timestamps (`00:00.0`), scores (`88/100`), speech rates (`WPM` / `Moras/min`), and acoustic telemetry (`Hz`, `ST`, `dBFS`).

### Type Scale & Rhythm
| Role | Size | Weight | Line Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Page Title (`h1`)** | `clamp(1.5rem, 1.1rem + 2vw, 2rem)` (`24px–32px`) | `750` | `1.25` | `text-wrap: balance` |
| **Video Title** | `1.3125rem` (`21px`) | `750` | `1.3` | Practice Studio header |
| **Brand Wordmark** | `1.1875rem` (`19px`) | `750` | `1.2` | Top bar |
| **Section Heading (`h2`)** | `1.125rem` (`18px`) | `700` | `1.35` | Panel headers & Settings cards |
| **Transcript Reading Text** | `0.9375rem–1rem` (`15px–16px`) | `500` | `2.15` (with Furigana) / `2.8` (Ruby Diff) | Prevents `<rt>` collision across wrapped lines |
| **UI Body / Nav / Controls** | `0.875rem` (`14px`) | `500–650` | `1.5` | Buttons, nav links, form labels |
| **Secondary Meta / Badges** | `0.75rem–0.8125rem` (`12px–13px`) | `500–600` | `1.4` | Timestamps, telemetry strip, helper notes |
| **Ruby / Furigana (`<rt>`)** | `0.62em` (`~11px`) | `500–600` | `1.1` | Centered above base Kanji or erroneous tokens |

---

## 3. Border Radii & Elevation

| Element | Radius | Border / Depth |
| :--- | :--- | :--- |
| **Primary Panels & Modals** | `14px` (`rounded-xl`) | `1px solid #3d465c` (or `#525a6d` on modals) |
| **Nested Cards & Sub-panels** | `8px–10px` (`rounded-lg`) | `1px solid #3d465c` over `#151925` recessed fill |
| **Buttons, Inputs, Nav Pills** | `8px` (`rounded-lg`) | `1px solid #525a6d` on secondary controls; flat `#c3bbff` on primary CTA |
| **Compact Chips & Skip Link** | `6px` (`rounded-md`) | Subtle border or tinted status background |
| **Progress Bars & Scrollbar Thumbs** | `9999px` (`rounded-full`) | Soft lavender `#c3bbff` fill |

---

## 4. Spacing, Layout & Responsive Structure

- **Container Max Width:** `1240px` centered (`.echo-main`), padding `28px 16px` desktop (`20px 12px` mobile `< 600px`).
- **Header:** `64px` minimum height, `8px 16px` padding, 3-zone grid (`Brand | Navigation | Locale & Shutdown Actions`).
- **Practice Studio Grid:**
  - **Desktop (`>= 900px`):** Two-column studio workspace (`16px` gap) pairing the **Interactive Transcript Reader** (left, scrollable with Furigana, multi-sentence checkboxes, and inline actions) with the **YouTube Video Player + AI Shadowing Practice** stack (right), followed below by the full-width **AI Shadowing Evaluation Performance Report** (overall score, 4 skill pillar cards, acoustic pitch contour, and Furigana-style inline **Transcript Comparison**).
  - **Mobile / Tablet (`< 900px`):** Single-column media-first stack (Video Player + Shadowing Controls on top, Transcript Reader below, Performance Report underneath); Dictionary Popover docks as a bottom sheet (`max-height: 65dvh`).
- **Spacing Scale:** `4px` (`0.25rem`), `8px` (`0.5rem`), `12px` (`0.75rem`), `16px` (`1rem`), `18px–20px` (panel padding), `24px–28px` (section rhythm).

---

## 5. Interaction & Accessibility Standards

- **Focus Ring:** `2px solid #c3bbff` with `2px` `outline-offset` on `:focus-visible`.
- **Touch Targets:** Minimum `24×24px` interactive controls (`>= 40px` height on primary actions and coarse-pointer touch targets).
- **Motion:** Respect `@media (prefers-reduced-motion: reduce)` with instant transitions and non-smooth scroll behavior.
- **Audio & Feedback:** Clear visual hierarchy prioritizing active recording state, live Whisper recognition stream, clickable Furigana-style ruby corrections (TTS + contextual video clip replay), and Top 2–3 priority pronunciation coaching cards.
