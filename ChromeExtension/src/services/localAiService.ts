import type { LanguageCode, UiLocale } from '../types';
import {
  generateFuriganaBatchLocal,
  generateFuriganaLocal,
} from '../workers/furiganaClient';
import type { FuriganaResult } from './furiganaUtils';

export type BuiltInAiAvailability =
  | 'readily'
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'after-download'
  | 'unavailable';

interface TranslatorInstance {
  translate(input: string): Promise<string>;
  destroy?: () => void;
}

interface TranslatorConstructor {
  availability?: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
  create(opts: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (m: {
      addEventListener: (
        evt: string,
        cb: (e: { loaded?: number; total?: number }) => void
      ) => void;
    }) => void;
  }): Promise<TranslatorInstance>;
}

interface LanguageModelInstance {
  prompt(
    input: string,
    opts?: { responseConstraint?: Record<string, unknown> }
  ): Promise<string>;
  destroy?: () => void;
}

interface LanguageModelConstructor {
  availability?: () => Promise<string>;
  create(opts?: {
    initialPrompts?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  }): Promise<LanguageModelInstance>;
}

function getTranslatorApi(): TranslatorConstructor | null {
  const g = globalThis as unknown as { Translator?: TranslatorConstructor };
  return g.Translator && typeof g.Translator.create === 'function' ? g.Translator : null;
}

function getLanguageModelApi(): LanguageModelConstructor | null {
  const g = globalThis as unknown as { LanguageModel?: LanguageModelConstructor };
  return g.LanguageModel && typeof g.LanguageModel.create === 'function'
    ? g.LanguageModel
    : null;
}

export function normalizeTranslatorLangTag(code: LanguageCode | UiLocale): string {
  switch (code) {
    case 'zh-Hant':
      return 'zh-Hant';
    case 'zh-Hans':
      return 'zh-Hans';
    case 'ja':
      return 'ja';
    default:
      return 'en';
  }
}

export async function getTranslatorAvailability(
  sourceLang: LanguageCode | UiLocale,
  targetLang: LanguageCode | UiLocale
): Promise<BuiltInAiAvailability> {
  const api = getTranslatorApi();
  if (!api || typeof api.availability !== 'function') {
    return 'unavailable';
  }
  try {
    const status = await api.availability({
      sourceLanguage: normalizeTranslatorLangTag(sourceLang),
      targetLanguage: normalizeTranslatorLangTag(targetLang),
    });
    if (
      status === 'available' ||
      status === 'readily' ||
      status === 'downloadable' ||
      status === 'after-download' ||
      status === 'downloading'
    ) {
      return status;
    }
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export function isTranslatorReady(status: BuiltInAiAvailability): boolean {
  return status === 'available' || status === 'readily';
}

export function isTranslatorDownloadable(status: BuiltInAiAvailability): boolean {
  return status === 'downloadable' || status === 'after-download';
}

/**
 * Creates or downloads a Chrome Built-in Translator model pack.
 * NOTE: When `availability` is `downloadable`, Chrome requires a user gesture
 * (e.g., clicking "Enable Offline Translator") before calling this function.
 */
export async function createOrDownloadTranslator(
  sourceLang: LanguageCode | UiLocale,
  targetLang: LanguageCode | UiLocale,
  onProgress?: (pct: number) => void
): Promise<TranslatorInstance | null> {
  const api = getTranslatorApi();
  if (!api) return null;

  try {
    return await api.create({
      sourceLanguage: normalizeTranslatorLangTag(sourceLang),
      targetLanguage: normalizeTranslatorLangTag(targetLang),
      monitor: onProgress
        ? (m) => {
            m.addEventListener('downloadprogress', (e) => {
              const loaded = Number(e?.loaded ?? 0);
              const total = Number(e?.total ?? 1);
              const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
              onProgress(pct);
            });
          }
        : undefined,
    });
  } catch {
    return null;
  }
}

/**
 * Translates a batch of strings locally using Chrome's built-in Translator API.
 * Never triggers a download silently when unavailable/downloadable — returns
 * `{ needsDownload: true, translations: null }` so the UI can show a gesture button.
 */
export async function translateBatchLocal(
  texts: string[],
  sourceLang: LanguageCode | UiLocale,
  targetLang: LanguageCode | UiLocale,
  options?: { allowDownload?: boolean; onProgress?: (pct: number) => void }
): Promise<{
  translations: string[] | null;
  needsDownload: boolean;
  unavailable: boolean;
}> {
  if (texts.length === 0) {
    return { translations: [], needsDownload: false, unavailable: false };
  }
  const src = normalizeTranslatorLangTag(sourceLang);
  const tgt = normalizeTranslatorLangTag(targetLang);
  if (src === tgt) {
    return { translations: [...texts], needsDownload: false, unavailable: false };
  }

  const avail = await getTranslatorAvailability(sourceLang, targetLang);
  if (avail === 'unavailable') {
    return { translations: null, needsDownload: false, unavailable: true };
  }
  if (!isTranslatorReady(avail) && !options?.allowDownload) {
    return { translations: null, needsDownload: true, unavailable: false };
  }

  const translator = await createOrDownloadTranslator(
    sourceLang,
    targetLang,
    options?.onProgress
  );
  if (!translator) {
    return {
      translations: null,
      needsDownload: isTranslatorDownloadable(avail),
      unavailable: true,
    };
  }

  try {
    const out: string[] = [];
    for (const item of texts) {
      const clean = (item || '').trim();
      if (!clean) {
        out.push('');
        continue;
      }
      out.push((await translator.translate(clean)).trim());
    }
    return { translations: out, needsDownload: false, unavailable: false };
  } catch {
    return { translations: null, needsDownload: false, unavailable: true };
  } finally {
    translator.destroy?.();
  }
}

// ---------------------------------------------------------------------------
// Chrome Built-in LanguageModel (Gemini Nano)
// ---------------------------------------------------------------------------

export async function getLanguageModelAvailability(): Promise<BuiltInAiAvailability> {
  const api = getLanguageModelApi();
  if (!api || typeof api.availability !== 'function') {
    return 'unavailable';
  }
  try {
    const status = await api.availability();
    if (
      status === 'available' ||
      status === 'readily' ||
      status === 'downloadable' ||
      status === 'after-download' ||
      status === 'downloading'
    ) {
      return status;
    }
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export async function promptJsonLocal<T>(
  prompt: string,
  responseConstraint?: Record<string, unknown>,
  systemPrompt?: string
): Promise<T | null> {
  const api = getLanguageModelApi();
  if (!api) return null;

  const avail = await getLanguageModelAvailability();
  if (!isTranslatorReady(avail)) return null;

  let session: LanguageModelInstance | null = null;
  try {
    session = await api.create(
      systemPrompt
        ? { initialPrompts: [{ role: 'system', content: systemPrompt }] }
        : undefined
    );
    const raw = await session.prompt(
      prompt,
      responseConstraint ? { responseConstraint } : undefined
    );
    if (!raw || typeof raw !== 'string') return null;
    const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```\s*$/, '');
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  } finally {
    session?.destroy?.();
  }
}

// ---------------------------------------------------------------------------
// Web Speech API TTS Fallback (Offline / 429)
// ---------------------------------------------------------------------------

export function speakWithWebSpeech(
  text: string,
  language: LanguageCode,
  options?: { rate?: number }
): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    typeof window.speechSynthesis === 'undefined' ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return Promise.resolve(false);
  }
  const clean = (text || '').trim();
  if (!clean) return Promise.resolve(false);

  return new Promise<boolean>((resolve) => {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = language === 'ja' ? 'ja-JP' : 'en-US';
      utterance.rate = options?.rate ?? 0.96;

      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      utterance.onend = () => done(true);
      utterance.onerror = () => done(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve(false);
    }
  });
}

export function stopWebSpeech(): void {
  try {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore
  }
}

// ---------------------------------------------------------------------------
// Deterministic Offline Japanese Furigana (Bundled Lindera IPADIC WASM)
// ---------------------------------------------------------------------------

export function generateJapaneseFurigana(text: string): Promise<FuriganaResult> {
  return generateFuriganaLocal(text);
}

export function generateJapaneseFuriganaBatch(texts: string[]): Promise<FuriganaResult[]> {
  return generateFuriganaBatchLocal(texts);
}
