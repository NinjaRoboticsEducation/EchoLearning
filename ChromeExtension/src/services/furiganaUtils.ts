import type { WordToken } from '../types';

export interface LinderaRawToken {
  surface: string;
  reading?: string;
  pronunciation?: string;
  baseForm?: string;
  partOfSpeech?: string;
  partOfSpeechSubcategory1?: string;
}

export interface FuriganaResult {
  text: string;
  furigana: string;
  rubyHtml: string;
  tokens: WordToken[];
}

const KANJI_RE = /[\u4e00-\u9faf\u3400-\u4dbf々]/;

/**
 * Strips inline furigana readings and ruby HTML tags from Japanese subtitle text,
 * leaving pure spoken text while preserving legitimate parenthetical notes such
 * as `(2026)`, `(AI)`, or `（例：東京）`.
 */
export function stripInlineFuriganaFromText(text: string): string {
  if (!text) return '';
  let out = String(text);
  // Strip <ruby>BASE<rp>...</rp><rt>...</rt><rp>...</rp></ruby> -> BASE
  out = out.replace(/<rp[^>]*>[\s\S]*?<\/rp>/gi, '');
  out = out.replace(/<rt[^>]*>[\s\S]*?<\/rt>/gi, '');
  out = out.replace(/<\/?ruby[^>]*>/gi, '');
  // Strip inline pure-kana reading annotations immediately following Kanji: 今日(きょう), 日本語（にほんご）, 漢字[かんじ]
  out = out.replace(
    /([\u4e00-\u9faf\u3400-\u4dbf々]+)\s*[([（]([ぁ-んァ-ヶー・]+)[)\]）]/g,
    '$1'
  );
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

/**
 * Converts Katakana characters (U+30A1–U+30F6) to Hiragana (U+3041–U+3096).
 * Leaves prolonged sound mark (ー), punctuation, ASCII, and Hiragana untouched.
 */
export function katakanaToHiragana(input: string): string {
  if (!input) return '';
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 0x30a1 && code <= 0x30f6) {
      out += String.fromCharCode(code - 0x60);
    } else {
      out += input[i];
    }
  }
  return out;
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export interface OkuriganaParts {
  prefix: string;
  stem: string;
  stemReading: string;
  suffix: string;
}

/**
 * Splits leading/trailing shared kana (okurigana) from a Kanji surface form so
 * ruby annotations sit strictly above the Kanji stem:
 *   splitOkurigana("美味しい", "おいしい") -> { prefix: "", stem: "美味", stemReading: "おい", suffix: "しい" }
 *   splitOkurigana("お弁当", "おべんとう") -> { prefix: "お", stem: "弁当", stemReading: "べんとう", suffix: "" }
 */
export function splitOkurigana(surface: string, hiraganaReading: string): OkuriganaParts {
  const normSurface = katakanaToHiragana(surface);
  const reading = katakanaToHiragana(hiraganaReading);

  let start = 0;
  while (
    start < normSurface.length &&
    start < reading.length &&
    !KANJI_RE.test(surface[start]) &&
    normSurface[start] === reading[start]
  ) {
    start += 1;
  }

  let endOffset = 0;
  while (
    endOffset < normSurface.length - start &&
    endOffset < reading.length - start &&
    !KANJI_RE.test(surface[surface.length - 1 - endOffset]) &&
    normSurface[normSurface.length - 1 - endOffset] === reading[reading.length - 1 - endOffset]
  ) {
    endOffset += 1;
  }

  const stemEnd = surface.length - endOffset;
  const readingEnd = reading.length - endOffset;
  const stem = surface.slice(start, stemEnd);
  const stemReading = reading.slice(start, readingEnd);

  if (!stem || !stemReading) {
    return { prefix: '', stem: surface, stemReading: reading, suffix: '' };
  }
  return {
    prefix: surface.slice(0, start),
    stem,
    stemReading,
    suffix: surface.slice(stemEnd),
  };
}

/**
 * Converts Lindera IPADIC morpheme tokens into deterministic EchoLearning
 * `WordToken[]`, inline `漢字(かんじ)` furigana notation, and escaped `<ruby>` markup.
 */
export function formatLinderaTokens(
  originalText: string,
  rawTokens: LinderaRawToken[]
): FuriganaResult {
  const tokens: WordToken[] = [];
  let furigana = '';
  let rubyHtml = '';

  for (const raw of rawTokens) {
    const surface = typeof raw?.surface === 'string' ? raw.surface : '';
    if (!surface) continue;

    const isKanji = KANJI_RE.test(surface);
    const rawReading =
      typeof raw.reading === 'string' && raw.reading !== '*' ? raw.reading.trim() : '';
    const hiragana = rawReading ? katakanaToHiragana(rawReading) : '';
    const lemma =
      typeof raw.baseForm === 'string' && raw.baseForm !== '*' && raw.baseForm.trim()
        ? raw.baseForm.trim()
        : surface;
    const pos =
      typeof raw.partOfSpeech === 'string' && raw.partOfSpeech !== '*'
        ? raw.partOfSpeech.trim()
        : undefined;

    if (isKanji && hiragana && hiragana !== katakanaToHiragana(surface)) {
      const parts = splitOkurigana(surface, hiragana);
      furigana += `${parts.prefix}${parts.stem}(${parts.stemReading})${parts.suffix}`;
      rubyHtml +=
        `${escapeHtml(parts.prefix)}` +
        `<ruby>${escapeHtml(parts.stem)}<rt>${escapeHtml(parts.stemReading)}</rt></ruby>` +
        `${escapeHtml(parts.suffix)}`;
      tokens.push({
        surface,
        reading: hiragana,
        lemma,
        pos,
        isKanji: true,
      });
    } else {
      furigana += surface;
      rubyHtml += escapeHtml(surface);
      tokens.push({
        surface,
        reading: hiragana && /[\u3040-\u309f]/.test(surface) ? surface : undefined,
        lemma,
        pos,
        isKanji,
      });
    }
  }

  return {
    text: originalText,
    furigana: furigana || originalText,
    rubyHtml: rubyHtml || escapeHtml(originalText),
    tokens,
  };
}
