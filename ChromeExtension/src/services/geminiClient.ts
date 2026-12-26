import {
  GoogleGenAI,
  MediaResolution,
  ThinkingLevel,
  Type,
} from '@google/genai';
import type { Schema } from '@google/genai';
import type {
  AudioCoachingFeedback,
  AudioPhonemeIssue,
  DictionaryLookupResult,
  LanguageCode,
  MaterialTranslationsMap,
  TranscriptSegment,
  UiLocale,
  VideoMaterial,
  WordToken,
} from '../types';
import {
  cleanAsrRepetitions,
  normalizeUiLocale,
} from './acousticsBrowser';
import {
  DEFAULT_EXT_MODELS,
  type ExtModelOverrides,
  getExtensionSettings,
  getGeminiApiKey,
} from './extensionDb';
import { stripInlineFuriganaFromText } from './furiganaUtils';

export type { UiLocale };
export { normalizeUiLocale };

export const NATIVE_AUDIO_COACHING_MAX_SEC = 300;
const INLINE_AUDIO_MAX_BYTES = 10 * 1024 * 1024;

export function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToUint8(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').trim();
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function sha256HexBrowser(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic fallback hash if subtle is unavailable in a non-secure context
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < data.length; i += 1) {
    const ch = data[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function describeOutputLanguage(uiLocale: UiLocale): string {
  switch (uiLocale) {
    case 'zh-Hant':
      return 'Traditional Chinese (繁體中文 / 台灣常用表達). You MUST write ALL explanations, meanings, definitions, translations, part-of-speech labels, pronunciation tips, rhythm/intonation notes, drills, and encouragement strictly in natural Traditional Chinese (繁體中文). NEVER use Simplified Chinese characters.';
    case 'zh-Hans':
      return 'Simplified Chinese (简体中文). You MUST write ALL explanations, meanings, definitions, translations, part-of-speech labels, pronunciation tips, rhythm/intonation notes, drills, and encouragement strictly in natural Simplified Chinese (简体中文).';
    case 'ja':
      return 'Japanese (日本語). You MUST write ALL explanations, meanings, definitions, translations, part-of-speech labels, pronunciation tips, rhythm/intonation notes, drills, and encouragement strictly in natural Japanese (日本語).';
    default:
      return 'English. Write ALL explanations, meanings, definitions, translations, part-of-speech labels, pronunciation tips, rhythm/intonation notes, drills, and encouragement in clear, natural English.';
  }
}

// ---------------------------------------------------------------------------
// Custom Error Hierarchy
// ---------------------------------------------------------------------------

export class GeminiApiError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'GeminiApiError';
    this.statusCode =
      statusCode === 502 || statusCode === 503 || statusCode === 504 ? 500 : statusCode;
  }
}

export class GeminiConfigError extends GeminiApiError {
  constructor(
    message = 'Gemini API key is not configured. Add your Google AI Studio API key in EchoLearning Settings.'
  ) {
    super(message, 400);
    this.name = 'GeminiConfigError';
  }
}

export class GeminiQuotaError extends GeminiApiError {
  constructor(message: string) {
    super(message, 429);
    this.name = 'GeminiQuotaError';
  }
}

export class GeminiYouTubeError extends GeminiApiError {
  constructor(message: string, statusCode = 400) {
    super(message, statusCode);
    this.name = 'GeminiYouTubeError';
  }
}

export class GeminiServiceUnavailableError extends GeminiApiError {
  constructor(
    message = 'Gemini model is temporarily unavailable due to high demand. Please try again shortly.',
    statusCode = 503
  ) {
    super(message, statusCode);
    this.name = 'GeminiServiceUnavailableError';
    this.statusCode = statusCode;
  }
}

// ---------------------------------------------------------------------------
// Browser GoogleGenAI Client Cache (no forbidden custom browser headers)
// ---------------------------------------------------------------------------

let cachedKey = '';
let standardClient: GoogleGenAI | null = null;
let v1BetaLiveClient: GoogleGenAI | null = null;
let v1BetaTtsClient: GoogleGenAI | null = null;

async function requireClientContext(): Promise<{
  apiKey: string;
  models: ExtModelOverrides;
  standard: GoogleGenAI;
  live: GoogleGenAI;
  tts: GoogleGenAI;
}> {
  const [key, settings] = await Promise.all([getGeminiApiKey(), getExtensionSettings()]);
  if (!key) {
    throw new GeminiConfigError();
  }
  if (key !== cachedKey || !standardClient || !v1BetaLiveClient || !v1BetaTtsClient) {
    cachedKey = key;
    standardClient = new GoogleGenAI({ apiKey: key });
    v1BetaLiveClient = new GoogleGenAI({ apiKey: key, apiVersion: 'v1beta' });
    v1BetaTtsClient = new GoogleGenAI({ apiKey: key, apiVersion: 'v1beta' });
  }
  return {
    apiKey: key,
    models: settings.models || DEFAULT_EXT_MODELS,
    standard: standardClient,
    live: v1BetaLiveClient,
    tts: v1BetaTtsClient,
  };
}

export async function getBrowserLiveClient(): Promise<{
  liveAi: GoogleGenAI;
  liveModel: string;
}> {
  const ctx = await requireClientContext();
  return {
    liveAi: ctx.live,
    liveModel: ctx.models.liveAsr,
  };
}

export function clearCachedGeminiClients(): void {
  cachedKey = '';
  standardClient = null;
  v1BetaLiveClient = null;
  v1BetaTtsClient = null;
}

// ---------------------------------------------------------------------------
// Retry & Error Classification Helpers
// ---------------------------------------------------------------------------

export function extractGeminiStatusCode(err: unknown): number {
  if (!err || typeof err !== 'object') return 0;
  const rec = err as Record<string, unknown>;
  const nestedError =
    rec.error && typeof rec.error === 'object' ? (rec.error as Record<string, unknown>) : null;
  for (const candidate of [
    rec.statusCode,
    rec.status,
    rec.code,
    nestedError?.statusCode,
    nestedError?.status,
    nestedError?.code,
  ]) {
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 100) {
      return candidate;
    }
    if (typeof candidate === 'string' && /^\d{3}$/.test(candidate.trim())) {
      return Number(candidate.trim());
    }
  }
  const msg = String(rec.message || nestedError?.message || '');
  if (/\b429\b|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) return 429;
  if (/\b504\b|DEADLINE_EXCEEDED/i.test(msg)) return 504;
  if (/\b503\b|UNAVAILABLE|overloaded|high demand/i.test(msg)) return 503;
  if (/\b400\b|INVALID_ARGUMENT|API key not valid/i.test(msg)) return 400;
  if (/\b401\b|\b403\b|API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) return 403;
  if (/\b404\b|NOT_FOUND/i.test(msg)) return 404;
  return 0;
}

export async function withGeminiRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 800,
  onRetry?: (attempt: number, maxAttempts: number, status: number, waitMs: number) => void,
  options?: { maxQuotaAttempts?: number }
): Promise<T> {
  const maxQuotaAttempts = Math.max(1, options?.maxQuotaAttempts ?? 2);
  let quotaAttempts = 0;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const status = extractGeminiStatusCode(err);
      const rawErrMsg = err instanceof Error ? err.message : String(err || '');
      const retryable =
        status === 429 ||
        status === 503 ||
        status === 504 ||
        /high demand|overloaded|UNAVAILABLE/i.test(rawErrMsg);
      if (!retryable || attempt >= maxAttempts) {
        break;
      }
      if (status === 429) {
        quotaAttempts += 1;
        if (quotaAttempts >= maxQuotaAttempts) {
          break;
        }
        const waitMs = 500 + Math.random() * 700;
        onRetry?.(attempt + 1, maxAttempts, 429, waitMs);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }
      const jitter = Math.random() * 250;
      const waitMs = Math.min(8000, baseDelayMs * 2 ** (attempt - 1) + jitter);
      onRetry?.(attempt + 1, maxAttempts, status || 503, waitMs);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  const status = extractGeminiStatusCode(lastError);
  const rawMsg =
    lastError instanceof Error ? lastError.message : String(lastError || 'Unknown Gemini error');

  // Use console.warn (not console.error) so expected 503 retries/fallbacks do not trigger chrome://extensions error badges.
  console.warn('[EchoLearning Gemini]', { status, rawMsg });

  if (lastError instanceof GeminiApiError) {
    throw lastError;
  }
  if (status === 429) {
    throw new GeminiQuotaError(
      'Google AI Studio free-tier rate limit or daily quota reached. Wait a few seconds and try again.'
    );
  }
  if (
    status === 503 ||
    status === 504 ||
    ((status === 503 || status === 504 || status === 0) &&
      /high demand|overloaded|UNAVAILABLE/i.test(rawMsg))
  ) {
    throw new GeminiServiceUnavailableError(
      `Gemini model is temporarily unavailable (HTTP ${status || 503}): ${rawMsg}`,
      503
    );
  }
  if (
    status === 401 ||
    status === 403 ||
    (status === 400 && /API_KEY|API key not valid/i.test(rawMsg))
  ) {
    throw new GeminiApiError(
      'Gemini API authentication failed. Verify your API key in EchoLearning Settings.',
      status
    );
  }
  if (
    /private video|video is private|unlisted|age[- ]restricted|cannot access.*video|video.*not found|video.*unavailable/i.test(
      rawMsg
    )
  ) {
    throw new GeminiYouTubeError(
      'This YouTube video appears private, unlisted, age-restricted, or unavailable to Gemini. Try a public YouTube video.',
      400
    );
  }
  const safeStatus =
    status >= 400 && status !== 502 && status !== 503 && status !== 504 ? status : 500;
  throw new GeminiApiError(`Gemini request failed: ${rawMsg}`, safeStatus);
}

/**
 * Lightweight validation check for BYOK onboarding ("Verify & Save").
 */
export async function validateGeminiApiKey(
  candidateKey: string
): Promise<{ ok: true } | { ok: false; code?: number; error: string }> {
  const trimmed = candidateKey.trim();
  if (!trimmed) {
    return { ok: false, code: 400, error: 'Please paste your Google AI Studio API key first.' };
  }

  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
      method: 'GET',
      headers: {
        'x-goog-api-key': trimmed,
      },
    });
    if (res.ok) {
      return { ok: true };
    }
    const errText = await res.text().catch(() => '');
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return {
        ok: false,
        code: res.status,
        error:
          "This key wasn't accepted by Google AI Studio. Check that you copied the full key without extra spaces.",
      };
    }
    if (res.status === 429) {
      return {
        ok: false,
        code: 429,
        error:
          'Key is valid, but Google AI Studio reported a rate limit. Check your free-tier quota or billing settings.',
      };
    }
    return {
      ok: false,
      code: res.status,
      error: `Google AI Studio returned HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`,
    };
  } catch {
    return {
      ok: false,
      error:
        "Couldn't reach generativelanguage.googleapis.com. Check your internet connection or VPN.",
    };
  }
}

// ---------------------------------------------------------------------------
// Strict YouTube URL Validation & oEmbed Metadata
// ---------------------------------------------------------------------------

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

export function extractYouTubeIdBrowser(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_PATTERN.test(trimmed)) return trimmed;

  let url: URL;
  try {
    url = new URL(
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`
    );
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) return null;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const seg = url.pathname.split('/').filter(Boolean)[0] || '';
    return YOUTUBE_ID_PATTERN.test(seg) ? seg : null;
  }

  const vParam = url.searchParams.get('v') || '';
  if (YOUTUBE_ID_PATTERN.test(vParam)) return vParam;

  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) {
    return YOUTUBE_ID_PATTERN.test(parts[1]) ? parts[1] : null;
  }
  return null;
}

export function canonicalYouTubeUrl(videoId: string): string {
  if (!YOUTUBE_ID_PATTERN.test(videoId)) {
    throw new GeminiYouTubeError('Invalid YouTube video ID.');
  }
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export async function fetchYouTubeOembed(
  videoId: string
): Promise<{ title: string; channel: string }> {
  const fallback = {
    title: `YouTube Video (${videoId})`,
    channel: 'YouTube Creator',
  };
  if (!YOUTUBE_ID_PATTERN.test(videoId)) return fallback;

  try {
    const watchUrl = canonicalYouTubeUrl(videoId);
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(oembedUrl, {
        signal: controller.signal,
      });
      if (!res.ok) return fallback;
      const data = (await res.json()) as { title?: string; author_name?: string };
      return {
        title: (data.title || '').trim() || fallback.title,
        channel: (data.author_name || '').trim() || fallback.channel,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Deterministic & Gemini Tokenization (EN + JA Furigana)
// ---------------------------------------------------------------------------

const KANJI_RE = /[\u4e00-\u9faf\u3400-\u4dbf]/;
const HIRAGANA_RE = /[\u3040-\u309f]/;

export function tokenizeDeterministic(text: string, language: LanguageCode): WordToken[] {
  const clean = (text || '').trim();
  if (!clean) return [];

  if (language === 'en') {
    const parts = clean.match(/[A-Za-z0-9]+(?:'[A-Za-z]+)?|[^\sA-Za-z0-9]+|\s+/g) || [];
    return parts
      .filter((p) => p.length > 0 && !/^\s+$/.test(p))
      .map((surface) => ({
        surface,
        lemma: surface.toLowerCase(),
        isKanji: false,
      }));
  }

  const parts =
    clean.match(
      /[\u4e00-\u9faf\u3400-\u4dbf々]+|[\u3040-\u309f]+|[\u30a0-\u30ffー]+|[A-Za-z0-9]+|[^\s\u4e00-\u9faf\u3040-\u30ffA-Za-z0-9]+/g
    ) || [];
  return parts.map((surface) => ({
    surface,
    isKanji: KANJI_RE.test(surface),
    reading: HIRAGANA_RE.test(surface) ? surface : undefined,
  }));
}

export function parseInlineFuriganaTokens(
  furiganaLine: string,
  fallbackText: string
): WordToken[] {
  const source = (furiganaLine || '').trim();
  if (!source) return tokenizeDeterministic(fallbackText, 'ja');

  const tokens: WordToken[] = [];
  const regex = /([\u4e00-\u9faf\u3400-\u4dbf々]+)\s*[([（]([ぁ-んァ-ヶー]+)[)\]）]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      const before = source.slice(lastIndex, match.index);
      tokens.push(...tokenizeDeterministic(before, 'ja'));
    }
    const kanjiSurface = match[1];
    const reading = match[2];
    tokens.push({
      surface: kanjiSurface,
      reading,
      isKanji: true,
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < source.length) {
    tokens.push(...tokenizeDeterministic(source.slice(lastIndex), 'ja'));
  }

  return tokens.length > 0 ? tokens : tokenizeDeterministic(fallbackText, 'ja');
}

const TOKENIZE_JA_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    tokens: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          surface: { type: Type.STRING },
          reading: { type: Type.STRING },
          romaji: { type: Type.STRING },
          lemma: { type: Type.STRING },
          pos: { type: Type.STRING },
        },
        required: ['surface'],
      },
    },
  },
  required: ['tokens'],
};

export async function tokenizeSentenceBrowser(
  text: string,
  language: LanguageCode
): Promise<WordToken[]> {
  const clean = (text || '').trim();
  if (!clean) return [];
  const key = await getGeminiApiKey();
  if (language !== 'ja' || !KANJI_RE.test(clean) || !key) {
    return tokenizeDeterministic(clean, language);
  }

  try {
    const ctx = await requireClientContext();
    const res = await withGeminiRetry(
      () =>
        ctx.standard.models.generateContent({
          model: ctx.models.dictionary,
          contents: [
            'Segment this Japanese sentence into natural morpheme/word tokens for language shadowing.',
            'Provide accurate Hiragana `reading` for every token containing Kanji (omit reading if pure kana/punctuation), plus optional Hepburn `romaji`, dictionary `lemma`, and concise `pos`.',
            `Sentence: ${clean}`,
          ].join('\n'),
          config: {
            responseMimeType: 'application/json',
            responseSchema: TOKENIZE_JA_SCHEMA,
          },
        }),
      2,
      500
    );

    const parsed = JSON.parse(res.text || '{}') as { tokens?: WordToken[] };
    if (Array.isArray(parsed.tokens) && parsed.tokens.length > 0) {
      return parsed.tokens
        .filter((t) => t && typeof t.surface === 'string' && t.surface.length > 0)
        .map((t) => {
          const isKanji = KANJI_RE.test(t.surface);
          return {
            surface: t.surface,
            reading: isKanji && t.reading ? t.reading : undefined,
            romaji: t.romaji || undefined,
            lemma: t.lemma || t.surface,
            pos: t.pos || undefined,
            isKanji,
          };
        });
    }
  } catch {
    // Fall back cleanly to deterministic JA tokenizer
  }
  return tokenizeDeterministic(clean, 'ja');
}

// ---------------------------------------------------------------------------
// 1. YouTube Video -> Shadowing Material
// ---------------------------------------------------------------------------

const YOUTUBE_SHADOWING_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    detected_language: { type: Type.STRING, description: 'Either "en" or "ja"' },
    level: {
      type: Type.STRING,
      description: 'CEFR or JLPT difficulty label, e.g. "Intermediate (B1-B2)" or "JLPT N3"',
    },
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          start_ms: { type: Type.INTEGER },
          end_ms: { type: Type.INTEGER },
          original_text: { type: Type.STRING },
          furigana: {
            type: Type.STRING,
            description:
              'For Japanese: inline Kanji(hiragana) ruby format like 今日(きょう)は天気(てんき)がいいです. Empty string for English.',
          },
          translation: {
            type: Type.STRING,
            description: 'Concise English translation for Japanese audio, or natural gloss for English.',
          },
          key_vocab: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                term: { type: Type.STRING },
                reading: { type: Type.STRING },
                meaning: { type: Type.STRING },
              },
              required: ['term', 'meaning'],
            },
          },
        },
        required: ['start_ms', 'end_ms', 'original_text'],
      },
    },
  },
  required: ['detected_language', 'level', 'segments'],
};

interface RawYouTubeSegment {
  start_ms?: number;
  end_ms?: number;
  original_text?: string;
  furigana?: string;
  translation?: string;
  key_vocab?: Array<{ term: string; reading?: string; meaning: string }>;
}

interface RawYouTubeMaterial {
  detected_language?: string;
  level?: string;
  segments?: RawYouTubeSegment[];
}

export function isSameBaseLanguage(
  sourceLanguage: LanguageCode,
  targetLocale: UiLocale
): boolean {
  return sourceLanguage === targetLocale;
}

export async function generateYouTubeShadowingMaterialBrowser(params: {
  videoId: string;
  preferredLanguage: LanguageCode;
  thinkingLevel: 'medium' | 'high';
  uiLocale?: UiLocale;
  title?: string;
  channel?: string;
  maxAttempts?: number;
  onProgress?: (info: {
    attempt: number;
    maxAttempts: number;
    model: string;
    status?: number;
    waitMs?: number;
    message: string;
    progress: number;
  }) => void;
}): Promise<VideoMaterial> {
  const { videoId, preferredLanguage, thinkingLevel } = params;
  const uiLocale = normalizeUiLocale(params.uiLocale);
  const maxAttempts = Math.max(1, params.maxAttempts ?? 4);
  const watchUrl = canonicalYouTubeUrl(videoId);
  const ctx = await requireClientContext();

  const meta =
    params.title && params.channel
      ? { title: params.title, channel: params.channel }
      : await fetchYouTubeOembed(videoId);

  // Always lock YouTube High Accuracy multimodal transcription to Medium thinking
  const resolvedThinking = ThinkingLevel.MEDIUM;

  const sameLang = isSameBaseLanguage(preferredLanguage, uiLocale);
  const prompt = [
    'You are EchoLearning’s verbatim YouTube audio transcriber for language shadowing.',
    'Listen directly to the video’s audio track and produce accurate, verbatim, timestamped shadowing segments.',
    `Preferred target language hint: ${preferredLanguage === 'ja' ? 'Japanese ("ja")' : 'English ("en")'}.`,
    `Learner UI translation locale: ${uiLocale}.`,
    'Rules:',
    '1. Transcribe spoken words verbatim in the spoken language. Do NOT summarize or paraphrase.',
    '2. Split into natural 3–10 second shadowing sentences/clauses with accurate monotonic `start_ms` and `end_ms` timestamps.',
    sameLang
      ? '3. If the spoken language matches the learner UI locale, leave `translation` empty to save tokens.'
      : `3. Provide a concise natural \`translation\` in ${describeOutputLanguage(uiLocale)} (unless spoken audio already matches ${uiLocale}).`,
    '4. For Japanese audio: populate `furigana` using `漢字(かんじ)` inline ruby notation for every Kanji word (e.g., `日本語(にほんご)を勉強(べんきょう)します。`). For English audio: leave `furigana` empty.',
    '5. Include 1–3 useful `key_vocab` entries per segment where helpful.',
    '6. Cover the spoken dialogue cleanly across the video.',
  ].join('\n');

  params.onProgress?.({
    attempt: 1,
    maxAttempts,
    model: ctx.models.youtube,
    message: `Attempt 1/${maxAttempts} — Transcribing “${meta.title}” with ${ctx.models.youtube}...`,
    progress: 35,
  });

  const response = await withGeminiRetry(
    () =>
      ctx.standard.models.generateContent({
        model: ctx.models.youtube,
        contents: [
          {
            role: 'user',
            parts: [
              { fileData: { fileUri: watchUrl } },
              { text: prompt },
            ],
          },
        ],
        config: {
          mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
          thinkingConfig: { thinkingLevel: resolvedThinking },
          responseMimeType: 'application/json',
          responseSchema: YOUTUBE_SHADOWING_SCHEMA,
        },
      }),
    maxAttempts,
    800,
    (nextAttempt, totalAttempts, status, waitMs) => {
      params.onProgress?.({
        attempt: nextAttempt,
        maxAttempts: totalAttempts,
        model: ctx.models.youtube,
        status,
        waitMs,
        message: `Attempt ${nextAttempt}/${totalAttempts} — ${ctx.models.youtube} is busy (HTTP ${status}), retrying...`,
        progress: Math.min(72, 35 + (nextAttempt - 1) * 10),
      });
    }
  );

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new GeminiApiError(
      'Gemini returned an empty transcript for this video. Make sure the video is public and contains audible speech.',
      502
    );
  }

  let parsed: RawYouTubeMaterial;
  try {
    parsed = JSON.parse(rawText) as RawYouTubeMaterial;
  } catch {
    throw new GeminiApiError('Gemini returned malformed transcript JSON. Please retry.', 502);
  }

  const rawSegments = Array.isArray(parsed.segments) ? parsed.segments : [];
  if (rawSegments.length === 0) {
    throw new GeminiYouTubeError(
      'No spoken dialogue segments were detected in this YouTube video.',
      422
    );
  }

  const detectedLang: LanguageCode =
    parsed.detected_language === 'ja' || parsed.detected_language === 'en'
      ? parsed.detected_language
      : preferredLanguage;

  let prevEndSec = 0;
  const segments = rawSegments
    .filter((s) => typeof s?.original_text === 'string' && s.original_text.trim().length > 0)
    .map((s, idx) => {
      const startSecRaw = Math.max(0, Number(s.start_ms || 0) / 1000);
      const startTime = Number(
        Math.max(prevEndSec > startSecRaw + 1 ? startSecRaw : startSecRaw, 0).toFixed(2)
      );
      const endSecRaw = Number(s.end_ms || 0) / 1000;
      const endTime = Number(
        (endSecRaw > startTime + 0.3 ? endSecRaw : startTime + 4.0).toFixed(2)
      );
      prevEndSec = endTime;

      const rawText = s.original_text!.trim();
      const text =
        detectedLang === 'ja' ? stripInlineFuriganaFromText(rawText) || rawText : rawText;
      const furigana =
        detectedLang === 'ja' && typeof s.furigana === 'string' && s.furigana.trim()
          ? s.furigana.trim()
          : undefined;

      const tokens =
        detectedLang === 'ja' && furigana
          ? parseInlineFuriganaTokens(furigana, text)
          : tokenizeDeterministic(text, detectedLang);

      return {
        id: `seg-${videoId}-${idx}`,
        index: idx,
        startTime,
        endTime,
        text,
        furigana,
        translation:
          typeof s.translation === 'string' && s.translation.trim()
            ? s.translation.trim()
            : undefined,
        keyVocab: Array.isArray(s.key_vocab)
          ? s.key_vocab
              .filter((k) => k && k.term && k.meaning)
              .map((k) => ({
                term: String(k.term),
                reading: k.reading ? String(k.reading) : undefined,
                meaning: String(k.meaning),
              }))
          : undefined,
        tokens,
      };
    });

  if (segments.length === 0) {
    throw new GeminiYouTubeError('Transcript segments were empty after normalization.', 422);
  }

  const durationSec = Number(Math.max(10, segments[segments.length - 1].endTime).toFixed(1));
  const translations: MaterialTranslationsMap = {};
  if (!isSameBaseLanguage(detectedLang, uiLocale)) {
    const localeMap: Record<string, string> = {};
    for (const seg of segments) {
      if (seg.translation) {
        localeMap[seg.id] = seg.translation;
      }
    }
    if (Object.keys(localeMap).length > 0) {
      translations[uiLocale] = localeMap;
    }
  } else {
    for (const seg of segments) {
      seg.translation = undefined;
    }
  }

  const detectedLangUpper = detectedLang.toUpperCase();
  return {
    videoId,
    title: meta.title,
    channel: meta.channel,
    language: detectedLang,
    level: `${ctx.models.youtube} medium thinking (${detectedLangUpper})`,
    durationSec,
    captionSource: 'ai_generated',
    captionNote: `Direct YouTube audio transcription via ${ctx.models.youtube} (medium thinking) · Cached locally in IndexedDB.`,
    ...(Object.keys(translations).length > 0 ? { translations } : {}),
    segments,
  };
}

// ---------------------------------------------------------------------------
// 1b. Balanced Tier Paragraph-Window Subtitle Refinement & Batch Translation
// ---------------------------------------------------------------------------

export interface SubtitleChunkWindow {
  beforeContext: Array<{ id: string; text: string }>;
  targetCues: Array<{ id: string; text: string; startTime: number; endTime: number }>;
  afterContext: Array<{ id: string; text: string }>;
}

/**
 * Splits segments into paragraph-window chunks (default 12 cues, within 10–15)
 * with 1–2 overlapping read-only context cues before and after each chunk.
 */
export function chunkSegmentsWithOverlap(
  segments: TranscriptSegment[],
  chunkSize = 12,
  overlap = 2
): SubtitleChunkWindow[] {
  const safeChunkSize = Math.max(1, Math.floor(chunkSize));
  const safeOverlap = Math.max(0, Math.min(2, Math.floor(overlap)));
  const windows: SubtitleChunkWindow[] = [];

  for (let start = 0; start < segments.length; start += safeChunkSize) {
    const end = Math.min(segments.length, start + safeChunkSize);
    const beforeStart = Math.max(0, start - safeOverlap);
    const afterEnd = Math.min(segments.length, end + safeOverlap);
    windows.push({
      beforeContext: segments.slice(beforeStart, start).map((s) => ({
        id: s.id,
        text: s.text,
      })),
      targetCues: segments.slice(start, end).map((s) => ({
        id: s.id,
        text: s.text,
        startTime: s.startTime,
        endTime: s.endTime,
      })),
      afterContext: segments.slice(end, afterEnd).map((s) => ({
        id: s.id,
        text: s.text,
      })),
    });
  }
  return windows;
}

const BALANCED_CHUNK_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          text: { type: Type.STRING },
          translation: { type: Type.STRING },
        },
        required: ['id', 'text'],
      },
    },
  },
  required: ['segments'],
};

const TRANSLATE_BATCH_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          translation: { type: Type.STRING },
        },
        required: ['id', 'translation'],
      },
    },
  },
  required: ['items'],
};

export interface BalancedRefinedCue {
  id: string;
  text: string;
  furigana?: string;
  translation?: string;
}

export async function runWithSubtitleLite404Fallback<T>(params: {
  primaryModel: string;
  fallbackModel: string;
  execute: (model: string) => Promise<T>;
}): Promise<{ result: T; modelUsed: string; used404Fallback: boolean }> {
  try {
    const result = await params.execute(params.primaryModel);
    return { result, modelUsed: params.primaryModel, used404Fallback: false };
  } catch (err) {
    const status = extractGeminiStatusCode(err);
    if (status === 404 && params.fallbackModel && params.fallbackModel !== params.primaryModel) {
      console.warn(
        `[EchoLearning Gemini] Model ${params.primaryModel} returned 404; falling back to ${params.fallbackModel}.`
      );
      const result = await params.execute(params.fallbackModel);
      return { result, modelUsed: params.fallbackModel, used404Fallback: true };
    }
    throw err;
  }
}

export async function generateBalancedSubtitleChunksBrowser(params: {
  segments: TranscriptSegment[];
  language: LanguageCode;
  uiLocale: UiLocale;
  chunkSize?: number;
  overlap?: number;
  maxAttempts?: number;
  onProgress?: (completedChunks: number, totalChunks: number, model: string) => void;
  onRetry?: (attempt: number, maxAttempts: number, model: string, status: number) => void;
  _generateJsonOverride?: (model: string, prompt: string) => Promise<string>;
  _modelsOverride?: { subtitleLite: string; dictionary: string };
}): Promise<{
  refinedById: Map<string, BalancedRefinedCue>;
  modelUsed: string;
  used404Fallback: boolean;
}> {
  const { segments, language, uiLocale } = params;
  const maxAttempts = Math.max(1, params.maxAttempts ?? 4);
  const skipTranslation = isSameBaseLanguage(language, uiLocale);
  const windows = chunkSegmentsWithOverlap(
    segments,
    params.chunkSize ?? 12,
    params.overlap ?? 2
  );

  let primaryModel = params._modelsOverride?.subtitleLite || DEFAULT_EXT_MODELS.subtitleLite;
  let fallbackModel = params._modelsOverride?.dictionary || DEFAULT_EXT_MODELS.dictionary;
  let callModelJson: (model: string, prompt: string) => Promise<string>;

  if (params._generateJsonOverride) {
    callModelJson = params._generateJsonOverride;
  } else {
    const ctx = await requireClientContext();
    primaryModel = ctx.models.subtitleLite || DEFAULT_EXT_MODELS.subtitleLite;
    fallbackModel = ctx.models.dictionary || DEFAULT_EXT_MODELS.dictionary;
    callModelJson = async (model, prompt) => {
      const res = await withGeminiRetry(
        () =>
          ctx.standard.models.generateContent({
            model,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: BALANCED_CHUNK_SCHEMA,
            },
          }),
        maxAttempts,
        800,
        (nextAttempt, totalAttempts, status) => {
          params.onRetry?.(nextAttempt, totalAttempts, model, status);
        },
        { maxQuotaAttempts: 2 }
      );
      return res.text || '{}';
    };
  }

  const refinedById = new Map<string, BalancedRefinedCue>();
  let activeModel = primaryModel;
  let used404Fallback = false;

  for (let i = 0; i < windows.length; i += 1) {
    const win = windows[i];
    const allowedIds = new Set(win.targetCues.map((c) => c.id));
    const prompt = [
      'You are EchoLearning’s subtitle proofreader and translator for language shadowing.',
      `Source audio language: ${language === 'ja' ? 'Japanese ("ja")' : 'English ("en")'}.`,
      `Target learner UI locale: ${uiLocale}.`,
      'Rules:',
      '1. Process ONLY `targetCues`. Use `beforeContext` and `afterContext` as read-only context for homophones and pronouns.',
      '2. Strictly preserve every cue `id`. Do NOT merge, split, drop, or invent IDs. Return exactly one item per target cue.',
      '3. Fix obvious ASR typos, punctuation, capitalization (EN), and context-wrong Kanji homophones (JA). Keep spoken meaning faithful.',
      language === 'ja'
        ? '4. Focus EXCLUSIVELY on correcting the extracted Japanese subtitle text in `text`. NEVER insert furigana, hiragana readings in parentheses `(...)`/`（...）`, brackets `[...]`, or `<ruby>`/`<rt>` HTML tags directly into `text`. The UI renders furigana separately above Kanji characters.'
        : '4. Keep `text` clean with no ruby/HTML markup or pronunciation annotations.',
      skipTranslation
        ? '5. Leave `translation` as an empty string (source matches learner UI language).'
        : `5. Populate \`translation\` with a concise, natural translation in ${describeOutputLanguage(uiLocale)}.`,
      JSON.stringify({
        beforeContext: win.beforeContext,
        targetCues: win.targetCues.map((c) => ({ id: c.id, text: c.text })),
        afterContext: win.afterContext,
      }),
    ].join('\n');

    const { result: rawText, modelUsed, used404Fallback: fellBack } =
      await runWithSubtitleLite404Fallback({
        primaryModel: activeModel,
        fallbackModel,
        execute: (model) => callModelJson(model, prompt),
      });

    if (fellBack) {
      activeModel = modelUsed;
      used404Fallback = true;
    }

    try {
      const parsed = JSON.parse(rawText || '{}') as {
        segments?: Array<{
          id?: string;
          text?: string;
          translation?: string;
        }>;
      };
      if (Array.isArray(parsed.segments)) {
        for (const item of parsed.segments) {
          if (!item || typeof item.id !== 'string' || !allowedIds.has(item.id)) continue;
          const orig = win.targetCues.find((c) => c.id === item.id);
          const candidateText =
            typeof item.text === 'string' && item.text.trim()
              ? item.text.trim()
              : orig?.text || '';
          const text =
            language === 'ja'
              ? stripInlineFuriganaFromText(candidateText) || orig?.text || ''
              : candidateText;
          refinedById.set(item.id, {
            id: item.id,
            text,
            translation:
              !skipTranslation &&
              typeof item.translation === 'string' &&
              item.translation.trim()
                ? item.translation.trim()
                : undefined,
          });
        }
      }
    } catch {
      // Keep original cue text if a single chunk returns malformed JSON
    }

    params.onProgress?.(i + 1, windows.length, activeModel);
  }

  return { refinedById, modelUsed: activeModel, used404Fallback };
}

export async function translateSegmentsBatchBrowser(params: {
  segments: Array<{ id: string; text: string }>;
  sourceLanguage: LanguageCode;
  targetUiLocale: UiLocale;
  batchSize?: number;
  _generateJsonOverride?: (model: string, prompt: string) => Promise<string>;
  _modelsOverride?: { subtitleLite: string; dictionary: string };
}): Promise<{
  translationsById: Record<string, string>;
  modelUsed: string;
  used404Fallback: boolean;
}> {
  const { segments, sourceLanguage, targetUiLocale } = params;
  if (segments.length === 0 || isSameBaseLanguage(sourceLanguage, targetUiLocale)) {
    return {
      translationsById: {},
      modelUsed: params._modelsOverride?.subtitleLite || DEFAULT_EXT_MODELS.subtitleLite,
      used404Fallback: false,
    };
  }

  let primaryModel = params._modelsOverride?.subtitleLite || DEFAULT_EXT_MODELS.subtitleLite;
  let fallbackModel = params._modelsOverride?.dictionary || DEFAULT_EXT_MODELS.dictionary;
  let callModelJson: (model: string, prompt: string) => Promise<string>;

  if (params._generateJsonOverride) {
    callModelJson = params._generateJsonOverride;
  } else {
    const ctx = await requireClientContext();
    primaryModel = ctx.models.subtitleLite || DEFAULT_EXT_MODELS.subtitleLite;
    fallbackModel = ctx.models.dictionary || DEFAULT_EXT_MODELS.dictionary;
    callModelJson = async (model, prompt) => {
      const res = await withGeminiRetry(
        () =>
          ctx.standard.models.generateContent({
            model,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: TRANSLATE_BATCH_SCHEMA,
            },
          }),
        2,
        600,
        undefined,
        { maxQuotaAttempts: 2 }
      );
      return res.text || '{}';
    };
  }

  const batchSize = Math.max(1, params.batchSize ?? 25);
  const translationsById: Record<string, string> = {};
  let activeModel = primaryModel;
  let used404Fallback = false;

  for (let start = 0; start < segments.length; start += batchSize) {
    const batch = segments.slice(start, start + batchSize);
    const allowedIds = new Set(batch.map((s) => s.id));
    const prompt = [
      `Translate each subtitle segment from ${sourceLanguage === 'ja' ? 'Japanese' : 'English'} into ${describeOutputLanguage(targetUiLocale)}.`,
      'Strictly preserve each `id`. Return concise, natural translations matching the spoken tone.',
      JSON.stringify(batch),
    ].join('\n');

    const { result: rawText, modelUsed, used404Fallback: fellBack } =
      await runWithSubtitleLite404Fallback({
        primaryModel: activeModel,
        fallbackModel,
        execute: (model) => callModelJson(model, prompt),
      });

    if (fellBack) {
      activeModel = modelUsed;
      used404Fallback = true;
    }

    const parsed = JSON.parse(rawText || '{}') as {
      items?: Array<{ id?: string; translation?: string }>;
    };
    if (Array.isArray(parsed.items)) {
      for (const item of parsed.items) {
        if (
          item &&
          typeof item.id === 'string' &&
          allowedIds.has(item.id) &&
          typeof item.translation === 'string' &&
          item.translation.trim()
        ) {
          translationsById[item.id] = item.translation.trim();
        }
      }
    }
  }

  return { translationsById, modelUsed: activeModel, used404Fallback };
}

// ---------------------------------------------------------------------------
// 2. Contextual Dictionary Lookup
// ---------------------------------------------------------------------------

const DICTIONARY_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    word: { type: Type.STRING },
    lemma: { type: Type.STRING },
    reading: { type: Type.STRING },
    romaji: { type: Type.STRING },
    ipa: { type: Type.STRING },
    pitchAccent: { type: Type.STRING },
    partOfSpeech: { type: Type.STRING },
    contextualMeaning: { type: Type.STRING },
    dictionaryDefinitions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    usageExample: { type: Type.STRING },
    usageExampleTranslation: { type: Type.STRING },
    pronunciationTip: { type: Type.STRING },
    conversationExamples: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sentence: { type: Type.STRING },
          translation: { type: Type.STRING },
        },
        required: ['sentence', 'translation'],
      },
    },
  },
  required: [
    'word',
    'lemma',
    'reading',
    'partOfSpeech',
    'contextualMeaning',
    'dictionaryDefinitions',
    'usageExample',
    'usageExampleTranslation',
    'pronunciationTip',
  ],
};

export async function lookupDictionaryWithGeminiBrowser(params: {
  word: string;
  sentence: string;
  language: LanguageCode;
  uiLocale?: UiLocale;
}): Promise<DictionaryLookupResult> {
  const { word, sentence, language } = params;
  const uiLocale = normalizeUiLocale(params.uiLocale);
  const ctx = await requireClientContext();

  const prompt = [
    'You are EchoLearning’s contextual bilingual dictionary for English and Japanese language learners.',
    `Target word: ${word}`,
    `Studied target language: ${language === 'ja' ? 'Japanese (ja)' : 'English (en)'}`,
    `Source sentence context: ${sentence || '(no sentence context)'}`,
    `Learner UI / explanation output language: ${describeOutputLanguage(uiLocale)}`,
    'Instructions:',
    `- Keep \`word\`, \`lemma\`, \`reading\`, \`romaji\`, \`ipa\`, \`usageExample\`, and each \`conversationExamples[].sentence\` strictly in the studied target language (${language === 'ja' ? 'Japanese' : 'English'}).`,
    `- Write \`partOfSpeech\`, \`contextualMeaning\`, \`dictionaryDefinitions\`, \`usageExampleTranslation\`, each \`conversationExamples[].translation\`, and \`pronunciationTip\` strictly in the learner's UI language (${uiLocale}).`,
    '- Explain `contextualMeaning` specifically as used in the source sentence.',
    '- Provide 2–3 clear `dictionaryDefinitions`.',
    '- For Japanese target words: set `reading` to accurate Hiragana (Furigana), `romaji` to Hepburn Romaji, `pitchAccent` to standard Tokyo pitch accent (e.g. "Heiban [0] (平板型)" or "Nakadaka [2]"), and `ipa` optional.',
    '- For English target words: set `ipa` to General American IPA (e.g. "/ˈʃædoʊɪŋ/"), `reading` to syllable stress guide (e.g. "SHA-dow-ing"), `pitchAccent` to primary stress pattern, and `romaji` to empty string.',
    '- Provide a practical `pronunciationTip` focused on articulation, linking, or mora/stress timing.',
    '- Provide 1–2 short `conversationExamples` with natural translations in the learner’s UI language.',
  ].join('\n');

  const response = await withGeminiRetry(() =>
    ctx.standard.models.generateContent({
      model: ctx.models.dictionary,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: DICTIONARY_SCHEMA,
      },
    })
  );

  const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
  const defaultPos: Record<UiLocale, string> = {
    en: 'expression',
    ja: '表現',
    'zh-Hant': '用語',
    'zh-Hans': '用语',
  };
  return {
    word: String(parsed.word || word),
    lemma: String(parsed.lemma || word),
    language,
    uiLocale,
    reading: String(parsed.reading || ''),
    romaji: parsed.romaji ? String(parsed.romaji) : undefined,
    ipa: parsed.ipa ? String(parsed.ipa) : undefined,
    pitchAccent: parsed.pitchAccent ? String(parsed.pitchAccent) : undefined,
    partOfSpeech: String(parsed.partOfSpeech || defaultPos[uiLocale]),
    contextualMeaning: String(parsed.contextualMeaning || ''),
    dictionaryDefinitions: Array.isArray(parsed.dictionaryDefinitions)
      ? parsed.dictionaryDefinitions.map(String)
      : [],
    usageExample: String(parsed.usageExample || sentence || word),
    usageExampleTranslation: String(parsed.usageExampleTranslation || ''),
    pronunciationTip: String(parsed.pronunciationTip || ''),
    conversationExamples: Array.isArray(parsed.conversationExamples)
      ? (parsed.conversationExamples as Array<{ sentence: string; translation: string }>)
      : [],
    isDegraded: false,
    source: `gemini:${ctx.models.dictionary}`,
    cached: false,
  };
}

// ---------------------------------------------------------------------------
// Audio Part Helper (Inline for <=10MB, Gemini Files API for >10MB)
// ---------------------------------------------------------------------------

function normalizeAudioMimeType(mimeType?: string): string {
  const lower = (mimeType || 'audio/wav').toLowerCase().split(';')[0].trim();
  if (
    [
      'audio/wav',
      'audio/x-wav',
      'audio/webm',
      'audio/mp4',
      'audio/m4a',
      'audio/ogg',
      'audio/mpeg',
    ].includes(lower)
  ) {
    return lower === 'audio/x-wav' ? 'audio/wav' : lower;
  }
  return 'audio/wav';
}

async function withGeminiAudioPart<T>(
  audioBytes: Uint8Array,
  rawMimeType: string | undefined,
  run: (part: {
    inlineData?: { mimeType: string; data: string };
    fileData?: { fileUri: string; mimeType: string };
  }) => Promise<T>
): Promise<T> {
  const mimeType = normalizeAudioMimeType(rawMimeType);
  if (audioBytes.length <= INLINE_AUDIO_MAX_BYTES) {
    return run({
      inlineData: {
        mimeType,
        data: uint8ToBase64(audioBytes),
      },
    });
  }

  const ctx = await requireClientContext();
  const blob = new Blob([audioBytes.slice()], { type: mimeType });
  const uploaded = await withGeminiRetry(() =>
    ctx.standard.files.upload({
      file: blob,
      config: { mimeType },
    })
  );

  try {
    if (!uploaded.uri) {
      throw new GeminiApiError('Gemini Files API upload did not return a file URI.', 500);
    }
    return await run({
      fileData: {
        fileUri: uploaded.uri,
        mimeType,
      },
    });
  } finally {
    if (uploaded.name) {
      void ctx.standard.files.delete({ name: uploaded.name }).catch(() => {});
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Post-Recording Audio Transcription Fallback
// ---------------------------------------------------------------------------

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new GeminiApiError(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`, 504));
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function transcribeAudioWithGeminiBrowser(
  audioBytes: Uint8Array,
  language: LanguageCode,
  mimeType = 'audio/wav',
  strictLiteral = true
): Promise<string> {
  const ctx = await requireClientContext();
  const langLabel = language === 'ja' ? 'Japanese' : 'English';
  const promptText = strictLiteral
    ? `Perform strict literal, non-correcting verbatim transcription of the spoken ${langLabel} speech in this audio. Rules: (1) Transcribe ONLY what is audibly pronounced. (2) DO NOT autocorrect mispronunciations, slurred syllables, hesitations, false starts, or wrong words into expected textbook phrases or grammatically polished sentences. (3) Output [unclear] for mumbled or unintelligible speech instead of guessing. (4) Return ONLY the literal spoken transcript with no commentary or translation; return an empty string if there is only silence or noise.`
    : `Transcribe the spoken ${langLabel} speech in this audio verbatim. Return ONLY the exact spoken words with natural punctuation—no commentary, no translation, and if there is only silence or noise return an empty string.`;

  const response = await withTimeout(
    withGeminiAudioPart(audioBytes, mimeType, (audioPart) =>
      withGeminiRetry(
        () =>
          ctx.standard.models.generateContent({
            model: ctx.models.transcribe,
            config: {
              temperature: 0,
            },
            contents: [
              {
                role: 'user',
                parts: [
                  audioPart,
                  {
                    text: promptText,
                  },
                ],
              },
            ],
          }),
        2,
        600
      )
    ),
    60_000,
    'Audio transcription'
  );

  return cleanAsrRepetitions((response.text || '').trim());
}

// ---------------------------------------------------------------------------
// 4. Tiered Shadowing Pronunciation Coaching
// ---------------------------------------------------------------------------

const AUDIO_COACHING_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    phoneme_issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING },
          phoneme_or_mora: { type: Type.STRING },
          observed_issue: { type: Type.STRING },
          how_to_fix: { type: Type.STRING },
          severity: { type: Type.STRING, description: 'low, medium, or high' },
        },
        required: ['word', 'phoneme_or_mora', 'observed_issue', 'how_to_fix', 'severity'],
      },
    },
    rhythm_and_intonation_notes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    top_2_actionable_drills: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    encouragement: { type: Type.STRING },
  },
  required: [
    'phoneme_issues',
    'rhythm_and_intonation_notes',
    'top_2_actionable_drills',
    'encouragement',
  ],
};

function parseCoachingResponse(
  rawText: string,
  uiLocale: UiLocale = 'en'
): AudioCoachingFeedback {
  const parsed = JSON.parse(rawText || '{}') as Partial<AudioCoachingFeedback>;
  const issues: AudioPhonemeIssue[] = Array.isArray(parsed.phoneme_issues)
    ? parsed.phoneme_issues
        .filter((i) => i && typeof i.word === 'string')
        .slice(0, 5)
        .map((i) => ({
          word: String(i.word),
          phoneme_or_mora: String(i.phoneme_or_mora || ''),
          observed_issue: String(i.observed_issue || ''),
          how_to_fix: String(i.how_to_fix || ''),
          severity:
            i.severity === 'high' || i.severity === 'low' ? i.severity : 'medium',
        }))
    : [];

  const defaultEncouragement: Record<UiLocale, string> = {
    en: 'Great take—keep practicing the drills above to lock in natural rhythm.',
    ja: '素晴らしい録音です！上の重点ドリルを続けて自然なリズムを定着させましょう。',
    'zh-Hant': '很棒的練習！持續進行上方的重點訓練，就能穩定掌握自然語調與節奏。',
    'zh-Hans': '很棒的练习！持续进行上方的重点训练，就能稳定掌握自然语调与节奏。',
  };

  return {
    phoneme_issues: issues,
    rhythm_and_intonation_notes: Array.isArray(parsed.rhythm_and_intonation_notes)
      ? parsed.rhythm_and_intonation_notes.map(String).slice(0, 4)
      : [],
    top_2_actionable_drills: Array.isArray(parsed.top_2_actionable_drills)
      ? parsed.top_2_actionable_drills.map(String).slice(0, 2)
      : [],
    encouragement:
      typeof parsed.encouragement === 'string' && parsed.encouragement.trim()
        ? parsed.encouragement.trim()
        : defaultEncouragement[uiLocale],
  };
}

function summarizeWordDiffHotspots(detReport: Record<string, unknown>): string {
  const priority = Array.isArray(detReport.priorityTokens)
    ? (detReport.priorityTokens as Array<Record<string, unknown>>)
    : [];
  const diff = Array.isArray(detReport.wordDiff)
    ? (detReport.wordDiff as Array<Record<string, unknown>>)
    : [];

  const source =
    priority.length > 0
      ? priority
      : diff.filter(
          (t) =>
            t &&
            (t.status === 'omitted' ||
              t.status === 'substituted' ||
              t.status === 'stt_uncertain')
        );

  const items = source.slice(0, 18).map((tok) => {
    const status = String(tok.status || 'discrepancy');
    const expected = String(tok.expectedWord || tok.word || '').trim();
    const spoken = String(tok.word || '').trim();
    if (status === 'substituted' && expected && spoken && expected !== spoken) {
      return `${expected} -> ${spoken} (substituted)`;
    }
    if (status === 'stt_uncertain') {
      const note = typeof tok.explanation === 'string' && tok.explanation.trim()
        ? ` — ${tok.explanation.trim()}`
        : '';
      return `${expected || spoken} (SenseVoice low confidence${note})`;
    }
    return `${expected || spoken} (${status})`;
  });

  return items.length > 0 ? items.join('; ') : 'None (high lexical match)';
}

export async function generateNativeAudioCoachingBrowser(params: {
  detReport: Record<string, unknown>;
  wavBytes: Uint8Array;
  audioMimeType?: string;
  language: LanguageCode;
  mode: 'listen_repeat' | 'simultaneous';
  uiLocale?: UiLocale;
}): Promise<AudioCoachingFeedback> {
  const { detReport, wavBytes, audioMimeType, language, mode } = params;
  const uiLocale = normalizeUiLocale(params.uiLocale);
  const ctx = await requireClientContext();

  const dims = (detReport.dimensions || {}) as Record<string, unknown>;
  const metrics = (detReport.metrics || {}) as Record<string, unknown>;
  const rawTarget = String(detReport.targetText || '');
  const rawRecognized = String(detReport.recognizedTranscript || detReport.recognizedText || '');
  const targetSample =
    rawTarget.length > 2600 ? `${rawTarget.slice(0, 1600)} ... ${rawTarget.slice(-800)}` : rawTarget;
  const recognizedSample =
    rawRecognized.length > 2600
      ? `${rawRecognized.slice(0, 1600)} ... ${rawRecognized.slice(-800)}`
      : rawRecognized;

  const speechRateVal = detReport.speechRateValue ?? metrics.speechRateValue ?? 0;
  const speechRateUnit =
    detReport.speechRateUnit ?? metrics.speechRateUnit ?? (language === 'ja' ? 'Moras/min' : 'WPM');
  const targetRateVal = detReport.targetRateValue ?? metrics.targetRateValue ?? 0;
  const f0StdSt = detReport.f0StdSt ?? metrics.f0StdSt ?? 0;
  const pauses = detReport.unplannedPauseCount ?? metrics.unplannedPauseCount ?? 0;

  const prompt = [
    'You are an expert English/Japanese shadowing pronunciation coach listening directly to the learner’s raw audio recording.',
    'Numeric scores were already computed deterministically—DO NOT invent or contradict numeric scores. Focus purely on specific audible phonetic, mora/stress, rhythm, and intonation coaching.',
    `Studied target language: ${language === 'ja' ? 'Japanese' : 'English'}`,
    `Coaching feedback output language: ${describeOutputLanguage(uiLocale)}`,
    `Mode: ${mode}`,
    `Target text: ${targetSample}`,
    `Recognized transcript: ${recognizedSample}`,
    `Deterministic telemetry: overall=${detReport.overallScore}%, accuracy=${dims.contentAccuracy}%, pronunciation=${dims.pronunciation}%, fluency=${dims.fluency}%, prosody=${dims.prosody}%, speechRate=${speechRateVal} ${speechRateUnit} (target ${targetRateVal}), F0_std=${f0StdSt} ST, unplannedPauses=${pauses}.`,
    'Instructions:',
    `- Keep each \`phoneme_issues[].word\` as the exact target-language word from the target text and \`phoneme_or_mora\` as its phonetic/IPA/Hiragana cue.`,
    `- Write \`observed_issue\`, \`how_to_fix\`, \`rhythm_and_intonation_notes\`, \`top_2_actionable_drills\`, and \`encouragement\` strictly in the coaching feedback output language (${uiLocale}). Keep \`severity\` strictly one of "low", "medium", or "high".`,
    language === 'ja'
      ? '- Inspect audible Japanese pitch accent drops (高低アクセント), long vowels (長音), geminate stops (促音 っ), flap /r/, and mora evenness.'
      : '- Inspect audible English vowel reduction, consonant clusters, final stops, word stress, linking, and phrase-final intonation.',
    '- Return up to 4 specific `phoneme_issues` anchored to actual words in the target text.',
    '- Return 2–3 concise `rhythm_and_intonation_notes`.',
    '- Return exactly 2 concrete `top_2_actionable_drills` the learner can run immediately.',
    '- Return one warm, specific 1–2 sentence `encouragement`.',
  ].join('\n');

  const response = await withTimeout(
    withGeminiAudioPart(wavBytes, audioMimeType, (audioPart) =>
      withGeminiRetry(
        () =>
          ctx.standard.models.generateContent({
            model: ctx.models.coaching,
            contents: [
              {
                role: 'user',
                parts: [audioPart, { text: prompt }],
              },
            ],
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              responseMimeType: 'application/json',
              responseSchema: AUDIO_COACHING_SCHEMA,
            },
          }),
        2,
        700
      )
    ),
    60_000,
    'Native audio coaching'
  );

  return parseCoachingResponse(response.text || '{}', uiLocale);
}

export async function generateTelemetryCoachingBrowser(params: {
  detReport: Record<string, unknown>;
  language: LanguageCode;
  mode: 'listen_repeat' | 'simultaneous';
  uiLocale?: UiLocale;
}): Promise<AudioCoachingFeedback> {
  const { detReport, language, mode } = params;
  const uiLocale = normalizeUiLocale(params.uiLocale);
  const ctx = await requireClientContext();

  const dims = (detReport.dimensions || {}) as Record<string, unknown>;
  const metrics = (detReport.metrics || {}) as Record<string, unknown>;
  const rawTarget = String(detReport.targetText || '');
  const rawRecognized = String(detReport.recognizedTranscript || detReport.recognizedText || '');
  const targetSample =
    rawTarget.length > 2400 ? `${rawTarget.slice(0, 1400)} ... ${rawTarget.slice(-800)}` : rawTarget;
  const recognizedSample =
    rawRecognized.length > 2400
      ? `${rawRecognized.slice(0, 1400)} ... ${rawRecognized.slice(-800)}`
      : rawRecognized;

  const speechRateVal = detReport.speechRateValue ?? metrics.speechRateValue ?? 0;
  const speechRateUnit =
    detReport.speechRateUnit ?? metrics.speechRateUnit ?? (language === 'ja' ? 'Moras/min' : 'WPM');
  const targetRateVal = detReport.targetRateValue ?? metrics.targetRateValue ?? 0;
  const f0StdSt = detReport.f0StdSt ?? metrics.f0StdSt ?? 0;
  const pauses = detReport.unplannedPauseCount ?? metrics.unplannedPauseCount ?? 0;
  const durationSec = detReport.durationSec ?? metrics.durationSec ?? 0;
  const omittedCount = metrics.omittedCount ?? 0;
  const substitutedCount = metrics.substitutedCount ?? 0;
  const hotspots = summarizeWordDiffHotspots(detReport);

  const prompt = [
    'You are an expert English/Japanese shadowing coach reviewing a long shadowing session via acoustic DSP telemetry and word-by-word ASR alignment.',
    'Numeric scores were already computed deterministically—DO NOT invent or contradict numeric scores. Base every piece of feedback strictly on the observed word-diff discrepancies and acoustic metrics below.',
    `Studied target language: ${language === 'ja' ? 'Japanese' : 'English'}`,
    `Coaching feedback output language: ${describeOutputLanguage(uiLocale)}`,
    `Mode: ${mode}`,
    `Recording duration: ${durationSec}s`,
    `Deterministic scores: overall=${detReport.overallScore}%, accuracy=${dims.contentAccuracy}%, pronunciation=${dims.pronunciation}%, fluency=${dims.fluency}%, prosody=${dims.prosody}%.`,
    `Acoustic DSP telemetry: speechRate=${speechRateVal} ${speechRateUnit} (target ${targetRateVal}), F0_pitch_variation=${f0StdSt} ST, unplannedPauses=${pauses}, omitted=${omittedCount}, substituted=${substitutedCount}, clipped=${Boolean(detReport.isClipped ?? metrics.isClipped)}.`,
    `Top word-diff discrepancies: ${hotspots}`,
    `Target transcript excerpt: ${targetSample}`,
    `Recognized speech excerpt: ${recognizedSample}`,
    'Instructions:',
    `- Keep each \`phoneme_issues[].word\` as the exact target-language word from the target text and \`phoneme_or_mora\` as its phonetic/IPA/Hiragana cue.`,
    `- Write \`observed_issue\`, \`how_to_fix\`, \`rhythm_and_intonation_notes\`, \`top_2_actionable_drills\`, and \`encouragement\` strictly in the coaching feedback output language (${uiLocale}). Keep \`severity\` strictly one of "low", "medium", or "high".`,
    language === 'ja'
      ? '- Anchor up to 4 `phoneme_issues` to actual omitted/substituted words above, noting their Hiragana reading, pitch accent/mora timing, long vowels (長音), or geminates (促音).'
      : '- Anchor up to 4 `phoneme_issues` to actual omitted/substituted words above, noting IPA/stress, consonant clusters, linking, or vowel reduction.',
    '- Return 2–3 concise `rhythm_and_intonation_notes` referencing the measured pace, pauses, and pitch variation.',
    '- Return exactly 2 concrete `top_2_actionable_drills` tailored for this session.',
    '- Return one warm, specific 1–2 sentence `encouragement`.',
  ].join('\n');

  const response = await withTimeout(
    withGeminiRetry(
      () =>
        ctx.standard.models.generateContent({
          model: ctx.models.dictionary,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: AUDIO_COACHING_SCHEMA,
          },
        }),
      2,
      600
    ),
    25_000,
    'Telemetry shadowing coaching'
  );

  return parseCoachingResponse(response.text || '{}', uiLocale);
}

export interface TieredCoachingResult {
  coaching: AudioCoachingFeedback;
  modelName: string;
  coachingSourcePrefix: string;
  categoryLabel: string;
  analysisMethod: string;
  tier: 'native_audio' | 'telemetry';
  fallbackNotice?: string;
}

export async function generateTieredShadowingCoachingBrowser(params: {
  detReport: Record<string, unknown>;
  audioBytes?: Uint8Array | null;
  audioMimeType?: string;
  language: LanguageCode;
  mode: 'listen_repeat' | 'simultaneous';
  durationSec: number;
  uiLocale?: UiLocale;
}): Promise<TieredCoachingResult> {
  const { detReport, audioBytes, audioMimeType, language, mode, durationSec } = params;
  const uiLocale = normalizeUiLocale(params.uiLocale);
  const ctx = await requireClientContext();
  const eligibleForNativeAudio =
    durationSec <= NATIVE_AUDIO_COACHING_MAX_SEC && Boolean(audioBytes && audioBytes.length > 44);

  const labels: Record<
    UiLocale,
    { nativeCategory: string; telemetryCategory: string; fallback: (msg: string) => string }
  > = {
    en: {
      nativeCategory: 'Native Audio Pronunciation',
      telemetryCategory: 'Telemetry & Lexical Coaching',
      fallback: (msg) =>
        `Native audio model was busy (${msg}); generated fast telemetry coaching instead.`,
    },
    ja: {
      nativeCategory: '音声直接リスニング発音指導',
      telemetryCategory: '音響データ・語彙コーチング',
      fallback: (msg) =>
        `音声解析モデルが混雑していたため（${msg}）、高速な音響データ指導に切り替えました。`,
    },
    'zh-Hant': {
      nativeCategory: '原生音訊發音指導',
      telemetryCategory: '聲學指標與字詞指導',
      fallback: (msg) =>
        `原生音訊分析模型忙碌中（${msg}），已自動切換為快速聲學指標指導。`,
    },
    'zh-Hans': {
      nativeCategory: '原生音频发音指导',
      telemetryCategory: '声学指标与字词指导',
      fallback: (msg) =>
        `原生音频分析模型繁忙（${msg}），已自动切换为快速声学指标指导。`,
    },
  };
  const locLabels = labels[uiLocale];

  if (eligibleForNativeAudio && audioBytes) {
    try {
      const coaching = await generateNativeAudioCoachingBrowser({
        detReport,
        wavBytes: audioBytes,
        audioMimeType,
        language,
        mode,
        uiLocale,
      });
      return {
        coaching,
        modelName: ctx.models.coaching,
        coachingSourcePrefix: 'gemini_native_audio',
        categoryLabel: locLabels.nativeCategory,
        analysisMethod: 'deterministic_acoustics_gemini_coaching',
        tier: 'native_audio',
      };
    } catch (nativeErr) {
      const nativeMsg =
        nativeErr instanceof Error ? nativeErr.message : 'Native audio coaching unavailable.';
      const fallbackCoaching = await generateTelemetryCoachingBrowser({
        detReport,
        language,
        mode,
        uiLocale,
      });
      return {
        coaching: fallbackCoaching,
        modelName: ctx.models.dictionary,
        coachingSourcePrefix: 'gemini_telemetry_fallback',
        categoryLabel: locLabels.telemetryCategory,
        analysisMethod: 'deterministic_acoustics_telemetry_coaching',
        tier: 'telemetry',
        fallbackNotice: locLabels.fallback(nativeMsg),
      };
    }
  }

  const coaching = await generateTelemetryCoachingBrowser({
    detReport,
    language,
    mode,
    uiLocale,
  });
  return {
    coaching,
    modelName: ctx.models.dictionary,
    coachingSourcePrefix: 'gemini_telemetry',
    categoryLabel: locLabels.telemetryCategory,
    analysisMethod: 'deterministic_acoustics_telemetry_coaching',
    tier: 'telemetry',
  };
}

// ---------------------------------------------------------------------------
// 5. Reference Pronunciation Audio TTS
// ---------------------------------------------------------------------------

export async function synthesizePronunciationWavBrowser(
  text: string,
  language: LanguageCode
): Promise<{ audioBase64: string; mimeType: string }> {
  const ctx = await requireClientContext();
  const voiceName = language === 'ja' ? 'Aoede' : 'Kore';

  const response = await withGeminiRetry(() =>
    ctx.tts.models.generateContent({
      model: ctx.models.tts,
      contents: [{ role: 'user', parts: [{ text }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    })
  );

  const parts = response.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    if (part.inlineData?.data) {
      return {
        audioBase64: part.inlineData.data,
        mimeType: part.inlineData.mimeType || 'audio/wav',
      };
    }
  }

  throw new GeminiApiError('Gemini TTS did not return audio data.', 502);
}
