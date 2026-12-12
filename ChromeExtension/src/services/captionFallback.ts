import { Type, type Schema } from '@google/genai';
import type {
  ExtractedCaptionCue,
  ExtractedYouTubeCaptions,
} from '../background/messages';
import type { LanguageCode, TranscriptSegment, VideoMaterial } from '../types';
import {
  extractPlayerResponseFromText,
  parseCaptionJson3,
  parseCaptionXml,
  selectBestCaptionTrack,
} from './captionParser';
import { getExtensionSettings, getGeminiApiKey } from './extensionDb';
import {
  parseInlineFuriganaTokens,
  tokenizeDeterministic,
} from './geminiClient';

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
    level:
      captions.language === 'ja'
        ? 'YouTube Subtitles (JA)'
        : 'YouTube Subtitles (EN)',
    durationSec,
    captionSource: captions.isAutoGenerated ? 'youtube_asr' : 'youtube_manual',
    captionNote: `Generated using script-generated YouTube ${trackKindLabel} subtitles${
      captions.trackName ? ` (${captions.trackName})` : ''
    } because ${primaryModel} was temporarily unavailable · Cached locally in IndexedDB.`,
    segments,
  };
}
