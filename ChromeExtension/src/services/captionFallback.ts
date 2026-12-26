import { Type, type Schema } from '@google/genai';
import type {
  ExtractedCaptionCue,
  ExtractedYouTubeCaptions,
} from '../background/messages';
import type {
  LanguageCode,
  MaterialTranslationsMap,
  SubtitleQualityTier,
  TranscriptSegment,
  UiLocale,
  VideoMaterial,
} from '../types';
import {
  extractPlayerResponseFromText,
  parseCaptionJson3,
  parseCaptionXml,
  selectBestCaptionTrack,
} from './captionParser';
import { getExtensionSettings, getGeminiApiKey } from './extensionDb';
import { stripInlineFuriganaFromText } from './furiganaUtils';
import {
  chunkSegmentsWithOverlap,
  generateBalancedSubtitleChunksBrowser,
  isSameBaseLanguage,
  parseInlineFuriganaTokens,
  tokenizeDeterministic,
} from './geminiClient';
import {
  generateJapaneseFuriganaBatch,
  promptJsonLocal,
  translateBatchLocal,
} from './localAiService';

export {
  extractPlayerResponseFromText,
  parseCaptionJson3,
  parseCaptionXml,
  selectBestCaptionTrack,
};

const SENTENCE_END_RE = /[.!?。！？](?:["'”」』）)]*)?$/;
const CLAUSE_BREAK_RE = /[,;、，；](?:["'”」』）)]*)?$/;

function joinCueTexts(cues: ExtractedCaptionCue[], language: LanguageCode): string {
  if (cues.length === 0) return '';
  if (language === 'ja') {
    let out = '';
    for (const cue of cues) {
      const part = cue.text.trim();
      if (!part) continue;
      if (!out) {
        out = part;
      } else {
        const lastCh = out[out.length - 1];
        const firstCh = part[0];
        const bothAsciiWord = /[A-Za-z0-9]$/.test(lastCh) && /^[A-Za-z0-9]/.test(firstCh);
        out += bothAsciiWord ? ` ${part}` : part;
      }
    }
    return out.replace(/\s{2,}/g, ' ').trim();
  }
  return cues
    .map((c) => c.text.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function mergeCaptionCuesToSegments(
  rawCues: ExtractedCaptionCue[],
  language: LanguageCode,
  videoId: string
): TranscriptSegment[] {
  const sorted = rawCues
    .filter((c) => c && typeof c.text === 'string' && c.text.trim().length > 0)
    .map((c) => ({
      startSec: Math.max(0, Number(c.startSec) || 0),
      endSec: Math.max(
        (Number(c.startSec) || 0) + 0.3,
        Number(c.endSec) || (Number(c.startSec) || 0) + 2.5
      ),
      text: c.text.trim(),
    }))
    .sort((a, b) => a.startSec - b.startSec);

  if (sorted.length === 0) return [];

  // Deduplicate immediate identical rolling ASR cues
  const deduped: ExtractedCaptionCue[] = [];
  for (const cue of sorted) {
    const prev = deduped[deduped.length - 1];
    if (
      prev &&
      prev.text === cue.text &&
      Math.abs(cue.startSec - prev.startSec) < 0.8
    ) {
      prev.endSec = Math.max(prev.endSec, cue.endSec);
      continue;
    }
    deduped.push({ ...cue });
  }

  const rawGroups: Array<{
    startSec: number;
    endSec: number;
    text: string;
  }> = [];

  let buffer: ExtractedCaptionCue[] = [];
  const maxCharLen = language === 'ja' ? 70 : 145;

  const flushBuffer = () => {
    if (buffer.length === 0) return;
    const startSec = buffer[0].startSec;
    const endSec = buffer[buffer.length - 1].endSec;
    const text = joinCueTexts(buffer, language);
    buffer = [];
    if (!text) return;
    rawGroups.push({ startSec, endSec, text });
  };

  for (let i = 0; i < deduped.length; i += 1) {
    const cue = deduped[i];
    buffer.push(cue);

    const groupStart = buffer[0].startSec;
    const groupEnd = cue.endSec;
    const duration = groupEnd - groupStart;
    const joinedText = joinCueTexts(buffer, language);
    const nextCue = i + 1 < deduped.length ? deduped[i + 1] : null;
    const gapToNext = nextCue ? nextCue.startSec - groupEnd : 0;
    const wouldExceedMax = nextCue ? nextCue.endSec - groupStart > 10.0 : false;
    const endsSentence = SENTENCE_END_RE.test(cue.text);
    const endsClause = CLAUSE_BREAK_RE.test(cue.text);

    if (duration >= 9.5) {
      flushBuffer();
    } else if (wouldExceedMax && duration >= 2.0) {
      flushBuffer();
    } else if (duration >= 3.0 && endsSentence) {
      flushBuffer();
    } else if (duration >= 5.5 && endsClause) {
      flushBuffer();
    } else if (duration >= 3.0 && joinedText.length >= maxCharLen) {
      flushBuffer();
    } else if (duration >= 2.5 && gapToNext >= 2.0) {
      flushBuffer();
    } else if (duration >= 7.5) {
      flushBuffer();
    }
  }
  flushBuffer();

  // Merge a tiny trailing remainder (< 1.5s) into the previous group if total stays <= 10.5s
  if (rawGroups.length >= 2) {
    const last = rawGroups[rawGroups.length - 1];
    const prev = rawGroups[rawGroups.length - 2];
    if (last.endSec - last.startSec < 1.5 && last.endSec - prev.startSec <= 10.5) {
      prev.endSec = Math.max(prev.endSec, last.endSec);
      prev.text =
        language === 'ja' ? `${prev.text}${last.text}` : `${prev.text} ${last.text}`;
      rawGroups.pop();
    }
  }

  // Enforce strict monotonic timestamps (startTime >= prevEnd, endTime > startTime)
  const segments: TranscriptSegment[] = [];
  for (let idx = 0; idx < rawGroups.length; idx += 1) {
    const grp = rawGroups[idx];
    let startTime = Number(Math.max(0, grp.startSec).toFixed(2));
    if (segments.length > 0) {
      const prev = segments[segments.length - 1];
      if (startTime < prev.endTime) {
        if (startTime >= prev.startTime + 0.5) {
          prev.endTime = startTime;
        } else {
          startTime = prev.endTime;
        }
      }
    }
    const endTime = Number(Math.max(startTime + 0.5, grp.endSec).toFixed(2));
    segments.push({
      id: `seg-${videoId}-${idx}`,
      index: idx,
      startTime,
      endTime,
      text: grp.text,
      tokens: tokenizeDeterministic(grp.text, language),
    });
  }

  return segments;
}

const FLASH_LITE_ENRICH_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          furigana: { type: Type.STRING },
          translation: { type: Type.STRING },
        },
        required: ['index', 'furigana', 'translation'],
      },
    },
  },
  required: ['items'],
};

async function tryEnrichJapaneseSegmentsWithFlashLite(
  segments: TranscriptSegment[],
  timeoutMs: number
): Promise<Map<number, { furigana?: string; translation?: string }>> {
  const result = new Map<number, { furigana?: string; translation?: string }>();
  if (segments.length === 0) return result;

  const [apiKey, settings] = await Promise.all([getGeminiApiKey(), getExtensionSettings()]);
  if (!apiKey) return result;

  const { GoogleGenAI } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey });
  const batch = segments.slice(0, 40);
  const prompt = [
    'For each numbered Japanese sentence below, output:',
    '1. `furigana`: the exact sentence with inline `漢字(かんじ)` readings for every Kanji word.',
    '2. `translation`: a concise natural English translation.',
    'Keep `index` matching the input `index`.',
    JSON.stringify(batch.map((s) => ({ index: s.index, text: s.text }))),
  ].join('\n');

  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Flash-Lite enrichment timeout')), timeoutMs);
  });

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: settings.models.dictionary || 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: FLASH_LITE_ENRICH_SCHEMA,
        },
      }),
      timeoutPromise,
    ]);
    const parsed = JSON.parse(response.text || '{}') as {
      items?: Array<{ index?: number; furigana?: string; translation?: string }>;
    };
    if (Array.isArray(parsed.items)) {
      for (const item of parsed.items) {
        if (typeof item?.index === 'number') {
          result.set(item.index, {
            furigana: typeof item.furigana === 'string' ? item.furigana.trim() : undefined,
            translation:
              typeof item.translation === 'string' ? item.translation.trim() : undefined,
          });
        }
      }
    }
  } finally {
    if (timer) clearTimeout(timer);
  }

  return result;
}

/**
 * Formats transcript source labels cleanly using explicit model-name tags,
 * mapping legacy v1/early-v2 labels on display without mutating IndexedDB.
 */
export function formatTranscriptSourceTag(
  level: string | undefined,
  language: LanguageCode
): string {
  const langUpper = language === 'ja' ? 'JA' : 'EN';
  const raw = (level || '').trim();
  if (!raw) return `YouTube Subtitle (${langUpper})`;
  if (/^Balanced Subtitles\s*\((JA|EN)\)$/i.test(raw)) {
    return `gemini-3.5-flash-lite (${langUpper})`;
  }
  if (/^(Local Offline|YouTube Subtitles)\s*\((JA|EN)\)$/i.test(raw)) {
    return `YouTube Subtitle (${langUpper})`;
  }
  return raw;
}

export async function buildMaterialFromExtractedCaptions(params: {
  captions: ExtractedYouTubeCaptions;
  primaryModel?: string;
  enrichWithFlashLite?: boolean;
  flashLiteTimeoutMs?: number;
  enrichFn?: (
    segments: TranscriptSegment[]
  ) => Promise<Map<number, { furigana?: string; translation?: string }>>;
}): Promise<VideoMaterial> {
  const { captions } = params;
  const primaryModel = params.primaryModel || 'gemini-4-hydrogen';
  const segments = mergeCaptionCuesToSegments(
    captions.cues,
    captions.language,
    captions.videoId
  );

  if (segments.length === 0) {
    throw new Error('No spoken subtitle segments could be extracted from YouTube.');
  }

  // Optional, non-blocking single-attempt Japanese Furigana + translation enrichment via gemini-3.1-flash-lite
  if (captions.language === 'ja' && params.enrichWithFlashLite !== false) {
    try {
      const enrichments = params.enrichFn
        ? await params.enrichFn(segments)
        : await tryEnrichJapaneseSegmentsWithFlashLite(
            segments,
            params.flashLiteTimeoutMs ?? 6000
          );

      for (const seg of segments) {
        const extra = enrichments.get(seg.index);
        if (!extra) continue;
        if (extra.furigana) {
          seg.furigana = extra.furigana;
          seg.tokens = parseInlineFuriganaTokens(extra.furigana, seg.text);
        }
        if (extra.translation) {
          seg.translation = extra.translation;
        }
      }
    } catch {
      // Deterministic tokenization already populated on every segment; never block fallback
    }
  }

  const durationSec = Number(Math.max(10, segments[segments.length - 1].endTime).toFixed(1));
  const trackKindLabel = captions.isAutoGenerated
    ? 'auto-generated (ASR)'
    : 'manual';

  return {
    videoId: captions.videoId,
    title: captions.title || `YouTube Video (${captions.videoId})`,
    channel: captions.channel || 'YouTube Creator',
    language: captions.language,
    level: `YouTube Subtitle (${captions.language === 'ja' ? 'JA' : 'EN'})`,
    durationSec,
    captionSource: captions.isAutoGenerated ? 'youtube_asr' : 'youtube_manual',
    captionNote: `Generated using script-generated YouTube ${trackKindLabel} subtitles${
      captions.trackName ? ` (${captions.trackName})` : ''
    } because ${primaryModel} was temporarily unavailable · Cached locally in IndexedDB.`,
    segments,
  };
}

/**
 * Local Mode (0 Gemini API calls):
 * 1. Merge YouTube caption cues into monotonic segments.
 * 2. Optional Chrome Built-in Gemini Nano cleanup (6–8 cues + 1–2 overlap context).
 * 3. Deterministic Lindera IPADIC WASM Furigana for Japanese.
 * 4. Optional Chrome Built-in Translator API for target `uiLocale` (exposes `translatorNeedsDownload` when pack missing).
 */
export async function buildLocalCaptionMaterial(params: {
  captions: ExtractedYouTubeCaptions;
  uiLocale: UiLocale;
  downgradeNotice?: string;
  useNanoCleanup?: boolean;
  skipTranslation?: boolean;
  _furiganaBatchFn?: typeof generateJapaneseFuriganaBatch;
  _translateLocalFn?: typeof translateBatchLocal;
  _nanoPromptFn?: typeof promptJsonLocal;
}): Promise<{
  material: VideoMaterial;
  translatorNeedsDownload: boolean;
}> {
  const { captions, uiLocale } = params;
  const segments = mergeCaptionCuesToSegments(
    captions.cues,
    captions.language,
    captions.videoId
  );
  if (segments.length === 0) {
    throw new Error('No spoken subtitle segments could be extracted from YouTube.');
  }

  // Optional Gemini Nano cleanup (6–8 cues per chunk + 1–2 overlapping read-only context cues)
  if (params.useNanoCleanup !== false) {
    const nanoFn = params._nanoPromptFn ?? promptJsonLocal;
    const nanoWindows = chunkSegmentsWithOverlap(segments, 7, 2);
    for (const win of nanoWindows) {
      const allowedIds = new Set(win.targetCues.map((c) => c.id));
      const schema = {
        type: 'object',
        properties: {
          segments: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['id', 'text'],
            },
          },
        },
        required: ['segments'],
      };
      const prompt = [
        `Fix obvious ASR typos and punctuation in these ${captions.language === 'ja' ? 'Japanese' : 'English'} subtitle cues.`,
        'Process ONLY targetCues and strictly keep each id. Do NOT output ruby or HTML tags.',
        JSON.stringify({
          beforeContext: win.beforeContext,
          targetCues: win.targetCues.map((c) => ({ id: c.id, text: c.text })),
          afterContext: win.afterContext,
        }),
      ].join('\n');
      const nanoRes = await nanoFn<{ segments?: Array<{ id?: string; text?: string }> }>(
        prompt,
        schema
      );
      if (nanoRes?.segments && Array.isArray(nanoRes.segments)) {
        for (const item of nanoRes.segments) {
          if (!item?.id || !allowedIds.has(item.id) || typeof item.text !== 'string') continue;
          const trimmed = item.text.trim();
          if (!trimmed) continue;
          const seg = segments.find((s) => s.id === item.id);
          if (seg) seg.text = trimmed;
        }
      }
    }
  }

  // Deterministic bundled Lindera IPADIC Furigana for Japanese (never ask Nano for <ruby>)
  if (captions.language === 'ja') {
    const furiganaFn = params._furiganaBatchFn ?? generateJapaneseFuriganaBatch;
    try {
      const furiganaResults = await furiganaFn(segments.map((s) => s.text));
      for (let i = 0; i < segments.length; i += 1) {
        const res = furiganaResults[i];
        if (!res) continue;
        segments[i].furigana = res.furigana;
        if (Array.isArray(res.tokens) && res.tokens.length > 0) {
          segments[i].tokens = res.tokens;
        }
      }
    } catch {
      // Deterministic regex tokenizer already populated on every segment
    }
  } else {
    for (const seg of segments) {
      seg.tokens = tokenizeDeterministic(seg.text, captions.language);
    }
  }

  // Optional Chrome Built-in Translator API (0 Gemini API calls)
  let translatorNeedsDownload = false;
  const translations: MaterialTranslationsMap = {};
  if (!params.skipTranslation && !isSameBaseLanguage(captions.language, uiLocale)) {
    const translateFn = params._translateLocalFn ?? translateBatchLocal;
    const localTrans = await translateFn(
      segments.map((s) => s.text),
      captions.language,
      uiLocale
    );
    if (localTrans.needsDownload) {
      translatorNeedsDownload = true;
    } else if (localTrans.translations) {
      const localeMap: Record<string, string> = {};
      for (let i = 0; i < segments.length; i += 1) {
        const t = (localTrans.translations[i] || '').trim();
        if (t) {
          localeMap[segments[i].id] = t;
          if (uiLocale === 'en') {
            segments[i].translation = t;
          }
        }
      }
      if (Object.keys(localeMap).length > 0) {
        translations[uiLocale] = localeMap;
      }
    }
  }

  const durationSec = Number(Math.max(10, segments[segments.length - 1].endTime).toFixed(1));
  const trackKindLabel = captions.isAutoGenerated ? 'auto-generated (ASR)' : 'manual';

  return {
    translatorNeedsDownload,
    material: {
      videoId: captions.videoId,
      title: captions.title || `YouTube Video (${captions.videoId})`,
      channel: captions.channel || 'YouTube Creator',
      language: captions.language,
      level: `YouTube Subtitle (${captions.language === 'ja' ? 'JA' : 'EN'})`,
      durationSec,
      captionSource: captions.isAutoGenerated ? 'youtube_asr' : 'youtube_manual',
      captionNote: params.downgradeNotice
        ? `${params.downgradeNotice} · YouTube ${trackKindLabel} subtitles processed 100% locally (0 Gemini calls).`
        : `Local offline processing using YouTube ${trackKindLabel} subtitles${
            captions.trackName ? ` (${captions.trackName})` : ''
          } · 0 Gemini calls.`,
      ...(Object.keys(translations).length > 0 ? { translations } : {}),
      segments,
    },
  };
}

/**
 * Balanced Mode: YouTube captions -> 1-pass paragraph-window JSON via `subtitleLite`
 * (with automatic single-shot HTTP 404 fallback to `models.dictionary`).
 */
export async function buildBalancedCaptionMaterial(params: {
  captions: ExtractedYouTubeCaptions;
  uiLocale: UiLocale;
  downgradeNotice?: string;
  maxAttempts?: number;
  onProgress?: (completedChunks: number, totalChunks: number, model: string) => void;
  onRetry?: (attempt: number, maxAttempts: number, model: string, status: number) => void;
  _furiganaBatchFn?: typeof generateJapaneseFuriganaBatch;
  _generateJsonOverride?: (model: string, prompt: string) => Promise<string>;
  _modelsOverride?: { subtitleLite: string; dictionary: string };
}): Promise<{
  material: VideoMaterial;
  modelUsed: string;
  used404Fallback: boolean;
}> {
  const { captions, uiLocale } = params;
  const segments = mergeCaptionCuesToSegments(
    captions.cues,
    captions.language,
    captions.videoId
  );
  if (segments.length === 0) {
    throw new Error('No spoken subtitle segments could be extracted from YouTube.');
  }

  const { refinedById, modelUsed, used404Fallback } =
    await generateBalancedSubtitleChunksBrowser({
      segments,
      language: captions.language,
      uiLocale,
      chunkSize: 12,
      overlap: 2,
      maxAttempts: params.maxAttempts ?? 4,
      onProgress: params.onProgress,
      onRetry: params.onRetry,
      _generateJsonOverride: params._generateJsonOverride,
      _modelsOverride: params._modelsOverride,
    });

  const skipTranslation = isSameBaseLanguage(captions.language, uiLocale);
  const localeMap: Record<string, string> = {};

  for (const seg of segments) {
    const refined = refinedById.get(seg.id);
    if (!refined) continue;
    if (refined.text) {
      seg.text =
        captions.language === 'ja'
          ? stripInlineFuriganaFromText(refined.text) || seg.text
          : refined.text;
    }
    if (!skipTranslation && refined.translation) {
      localeMap[seg.id] = refined.translation;
      if (uiLocale === 'en') {
        seg.translation = refined.translation;
      }
    }
  }

  // Deterministic bundled Lindera IPADIC Furigana for Japanese (keeps `seg.text` 100% pure)
  if (captions.language === 'ja') {
    const furiganaFn = params._furiganaBatchFn ?? generateJapaneseFuriganaBatch;
    try {
      const furiganaResults = await furiganaFn(segments.map((s) => s.text));
      for (let i = 0; i < segments.length; i += 1) {
        const res = furiganaResults[i];
        if (res && Array.isArray(res.tokens) && res.tokens.length > 0) {
          segments[i].furigana = res.furigana;
          segments[i].tokens = res.tokens;
        } else {
          segments[i].tokens = tokenizeDeterministic(segments[i].text, 'ja');
        }
      }
    } catch {
      for (const seg of segments) {
        seg.tokens = tokenizeDeterministic(seg.text, 'ja');
      }
    }
  } else {
    for (const seg of segments) {
      seg.tokens = tokenizeDeterministic(seg.text, captions.language);
    }
  }

  const translations: MaterialTranslationsMap = {};
  if (Object.keys(localeMap).length > 0) {
    translations[uiLocale] = localeMap;
  }

  const durationSec = Number(Math.max(10, segments[segments.length - 1].endTime).toFixed(1));
  const trackKindLabel = captions.isAutoGenerated ? 'auto-generated (ASR)' : 'manual';

  return {
    modelUsed,
    used404Fallback,
    material: {
      videoId: captions.videoId,
      title: captions.title || `YouTube Video (${captions.videoId})`,
      channel: captions.channel || 'YouTube Creator',
      language: captions.language,
      level: `${modelUsed} (${captions.language === 'ja' ? 'JA' : 'EN'})`,
      durationSec,
      captionSource: captions.isAutoGenerated ? 'youtube_asr' : 'youtube_manual',
      captionNote: `${params.downgradeNotice ? `${params.downgradeNotice} · ` : ''}YouTube ${trackKindLabel} subtitles refined with ${modelUsed} · Cached locally in IndexedDB.`,
      ...(Object.keys(translations).length > 0 ? { translations } : {}),
      segments,
    },
  };
}

export interface TierRouterResult {
  material: VideoMaterial;
  effectiveTier: SubtitleQualityTier;
  downgradeNotice?: string;
  translatorNeedsDownload: boolean;
}

/**
 * Pure 3-tier subtitle orchestrator with deterministic `429` step-down:
 *   High -> (429) -> Balanced -> (429) -> Local
 *   High -> (503) -> Legacy caption fallback
 * Directly testable in Node without Chrome runtime globals.
 */
export async function routeFetchTranscriptTiers(params: {
  requestedTier: SubtitleQualityTier;
  runHigh: () => Promise<VideoMaterial>;
  runHigh503Fallback: (err: unknown) => Promise<VideoMaterial>;
  runBalanced: (downgradeNotice?: string) => Promise<VideoMaterial>;
  runLocal: (downgradeNotice?: string) => Promise<{
    material: VideoMaterial;
    translatorNeedsDownload: boolean;
  }>;
  isQuotaError: (err: unknown) => boolean;
  isUnavailableError: (err: unknown) => boolean;
  notices: {
    highToBalanced: string;
    balancedToLocal: string;
    balancedUnavailableToLocal?: string;
  };
  onStepDown?: (nextTier: SubtitleQualityTier, notice: string) => void;
}): Promise<TierRouterResult> {
  let activeTier: SubtitleQualityTier = params.requestedTier;
  let downgradeNotice: string | undefined;

  if (activeTier === 'high') {
    try {
      const material = await params.runHigh();
      return { material, effectiveTier: 'high', translatorNeedsDownload: false };
    } catch (err) {
      if (params.isQuotaError(err)) {
        activeTier = 'balanced';
        downgradeNotice = params.notices.highToBalanced;
        params.onStepDown?.('balanced', downgradeNotice);
      } else if (params.isUnavailableError(err)) {
        const material = await params.runHigh503Fallback(err);
        return {
          material,
          effectiveTier: 'balanced',
          downgradeNotice: undefined,
          translatorNeedsDownload: false,
        };
      } else {
        throw err;
      }
    }
  }

  if (activeTier === 'balanced') {
    try {
      const material = await params.runBalanced(downgradeNotice);
      return {
        material,
        effectiveTier: 'balanced',
        downgradeNotice,
        translatorNeedsDownload: false,
      };
    } catch (err) {
      if (params.isQuotaError(err)) {
        activeTier = 'local';
        downgradeNotice = params.notices.balancedToLocal;
        params.onStepDown?.('local', downgradeNotice);
      } else if (params.isUnavailableError(err)) {
        activeTier = 'local';
        downgradeNotice =
          params.notices.balancedUnavailableToLocal || params.notices.balancedToLocal;
        params.onStepDown?.('local', downgradeNotice);
      } else {
        throw err;
      }
    }
  }

  const localRes = await params.runLocal(downgradeNotice);
  return {
    material: localRes.material,
    effectiveTier: 'local',
    downgradeNotice,
    translatorNeedsDownload: localRes.translatorNeedsDownload,
  };
}
