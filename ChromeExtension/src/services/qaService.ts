import { Type, type Schema } from '@google/genai';
import { platform } from '../platform';
import type {
  LanguageCode,
  QaAnswerTurn,
  QaEvaluationReport,
  QaItemStatus,
  QaPillarScores,
  QaQuestionCount,
  QaQuestionFeedback,
  QaQuestionItem,
  ShadowingAssessmentReport,
  TranscribeWordConfidence,
  TranscriptSegment,
  UiLocale,
  VideoMaterial,
} from '../types';
import {
  DEFAULT_EXT_MODELS,
  getExtensionSettings,
  getGeminiApiKey,
} from './extensionDb';
import {
  extractGeminiStatusCode,
  GeminiQuotaError,
  getBrowserLiveClient,
  runWithSubtitleLite404Fallback,
  withGeminiRetry,
} from './geminiClient';
import { promptJsonLocal, speakWithWebSpeech, stopWebSpeech } from './localAiService';

// ---------------------------------------------------------------------------
// Pure Testable Helpers
// ---------------------------------------------------------------------------

function formatMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Builds a condensed transcript digest spanning the ENTIRE video (beginning,
 * middle, and end) so both Cloud and Local Nano Q&A generators cover all topics.
 */
export function buildCondensedTranscriptDigest(
  material: Pick<VideoMaterial, 'segments' | 'durationSec'>,
  maxChars = 4000
): string {
  const segments = (material.segments || []).filter(
    (s) => s && typeof s.text === 'string' && s.text.trim().length > 0
  );
  if (segments.length === 0) return '';

  const lines = segments.map(
    (s) =>
      `[id=${s.id} | ${s.startTime.toFixed(1)}s–${s.endTime.toFixed(1)}s] ${s.text.trim().replace(/\s+/g, ' ')}`
  );
  const full = lines.join('\n');
  if (full.length <= maxChars) return full;

  // Evenly sample lines across the full duration (always keeping first and last)
  const targetChars = Math.max(400, maxChars - 80);
  const avgLineLen = Math.max(24, Math.ceil(full.length / lines.length));
  const maxLines = Math.max(3, Math.floor(targetChars / avgLineLen));
  const step = (lines.length - 1) / Math.max(1, maxLines - 1);

  const pickedIndices = new Set<number>();
  for (let i = 0; i < maxLines; i += 1) {
    pickedIndices.add(Math.min(lines.length - 1, Math.round(i * step)));
  }
  pickedIndices.add(0);
  pickedIndices.add(lines.length - 1);

  const sorted = Array.from(pickedIndices).sort((a, b) => a - b);
  const sampled = sorted.map((idx) => lines[idx]).join('\n');
  if (sampled.length <= maxChars) return sampled;
  return `${sampled.slice(0, Math.floor(maxChars * 0.48))}\n...\n${sampled.slice(-Math.floor(maxChars * 0.48))}`;
}

export interface TopicSpreadCheck {
  ok: boolean;
  distinctBuckets: number;
  spanRatio: number;
  minTimestampSec: number;
  maxTimestampSec: number;
  warning?: string;
}

/**
 * Auto-calculates Q&A question count strictly from the scoped clip duration:
 * ~1 question per 2 minutes, clamped cleanly to [1, 10].
 */
export function computeDynamicQaQuestionCount(
  segments: Array<Pick<TranscriptSegment, 'startTime' | 'endTime'>>
): number {
  if (!Array.isArray(segments) || segments.length === 0) return 1;
  const starts = segments.map((s) => Math.max(0, Number(s.startTime) || 0));
  const ends = segments.map((s) => Math.max(0, Number(s.endTime) || 0));
  const spanSec = Math.max(0, Math.max(...ends) - Math.min(...starts));
  const sumSec = segments.reduce(
    (sum, s) => sum + Math.max(0, (Number(s.endTime) || 0) - (Number(s.startTime) || 0)),
    0
  );
  const scopedDurationSec = Math.max(spanSec, sumSec);
  return Math.max(1, Math.min(10, Math.round(scopedDurationSec / 120)));
}

/**
 * Snaps a question's source range to the covering TranscriptSegment(s),
 * preferring exact `sourceSegmentIds` matches before falling back to timestamp overlap.
 */
export function resolveQuestionAudioRange(
  question: Pick<
    QaQuestionItem,
    'sourceTimestampSec' | 'sourceEndTimestampSec' | 'sourceSegmentIds'
  >,
  scopedSegments: Array<Pick<TranscriptSegment, 'startTime' | 'endTime'> & { id?: string }>
): { startSec: number; endSec: number } {
  if (!Array.isArray(scopedSegments) || scopedSegments.length === 0) {
    const start = Math.max(0, Number(question.sourceTimestampSec) || 0);
    const rawEnd = Number(question.sourceEndTimestampSec);
    const end = Number.isFinite(rawEnd) && rawEnd > start ? rawEnd : start + 5;
    return { startSec: Number(start.toFixed(2)), endSec: Number(Math.max(start + 1.5, end).toFixed(2)) };
  }

  const ordered = [...scopedSegments].sort((a, b) => a.startTime - b.startTime);
  const scopeStart = Math.max(0, Number(ordered[0].startTime) || 0);
  const scopeEnd = Math.max(scopeStart + 0.5, Number(ordered[ordered.length - 1].endTime) || scopeStart + 2);

  // Priority 1: Exact cited segment IDs
  const citedIds = Array.isArray(question.sourceSegmentIds)
    ? question.sourceSegmentIds.filter((id) => typeof id === 'string' && id.trim().length > 0)
    : [];
  if (citedIds.length > 0) {
    const idSet = new Set(citedIds);
    const matchedById = ordered.filter((seg) => seg.id && idSet.has(seg.id));
    if (matchedById.length > 0) {
      let startSec = Math.max(scopeStart, matchedById[0].startTime);
      let endSec = Math.min(scopeEnd, matchedById[matchedById.length - 1].endTime);
      const minEnd = Math.min(scopeEnd, startSec + 1.5);
      endSec = Math.max(minEnd, endSec);
      if (endSec <= startSec) {
        startSec = scopeStart;
        endSec = scopeEnd;
      }
      return {
        startSec: Number(startSec.toFixed(2)),
        endSec: Number(endSec.toFixed(2)),
      };
    }
  }

  // Priority 2: Timestamp overlap / nearest-segment fallback
  const qStartRaw = Number(question.sourceTimestampSec);
  const qStart = Number.isFinite(qStartRaw)
    ? Math.max(scopeStart, Math.min(scopeEnd, qStartRaw))
    : scopeStart;
  const qEndRaw = Number(question.sourceEndTimestampSec);
  const qEnd = Number.isFinite(qEndRaw) && qEndRaw > qStart
    ? Math.max(qStart, Math.min(scopeEnd, qEndRaw))
    : qStart;

  const overlapping = ordered.filter(
    (seg) => seg.endTime >= qStart - 0.15 && seg.startTime <= qEnd + 0.15
  );

  let startSec: number;
  let endSec: number;
  if (overlapping.length > 0) {
    startSec = Math.max(scopeStart, overlapping[0].startTime);
    endSec = Math.min(scopeEnd, overlapping[overlapping.length - 1].endTime);
  } else {
    // Pick nearest segment to qStart
    let nearest = ordered[0];
    let bestDist = Infinity;
    for (const seg of ordered) {
      const center = (seg.startTime + seg.endTime) / 2;
      const dist = Math.abs(center - qStart);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = seg;
      }
    }
    startSec = Math.max(scopeStart, nearest.startTime);
    endSec = Math.min(scopeEnd, nearest.endTime);
  }

  const minEnd = Math.min(scopeEnd, startSec + 1.5);
  endSec = Math.max(minEnd, endSec);
  if (endSec <= startSec) {
    startSec = scopeStart;
    endSec = scopeEnd;
  }

  return {
    startSec: Number(startSec.toFixed(2)),
    endSec: Number(endSec.toFixed(2)),
  };
}

/**
 * Checks whether generated questions span distinct timestamps across start,
 * middle, and end of the video (skips multi-bucket warnings on short/tiny scopes).
 */
export function verifyTopicTimestampSpread(
  questions: QaQuestionItem[],
  durationSec: number,
  rangeStartSec = 0
): TopicSpreadCheck {
  if (questions.length === 0) {
    return {
      ok: false,
      distinctBuckets: 0,
      spanRatio: 0,
      minTimestampSec: 0,
      maxTimestampSec: 0,
      warning: 'No questions generated.',
    };
  }
  const safeDur = Math.max(
    1,
    Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : Math.max(...questions.map((q) => (q.sourceTimestampSec || 0) - rangeStartSec), 1)
  );
  if (questions.length <= 2 || safeDur < 30) {
    const timestamps = questions
      .map((q) => Math.max(rangeStartSec, Math.min(rangeStartSec + safeDur, Number(q.sourceTimestampSec) || rangeStartSec)))
      .sort((a, b) => a - b);
    const minTimestampSec = timestamps[0];
    const maxTimestampSec = timestamps[timestamps.length - 1];
    return {
      ok: true,
      distinctBuckets: Math.min(3, questions.length),
      spanRatio: Number(((maxTimestampSec - minTimestampSec) / safeDur).toFixed(3)),
      minTimestampSec,
      maxTimestampSec,
    };
  }
  const timestamps = questions
    .map((q) => Math.max(rangeStartSec, Math.min(rangeStartSec + safeDur, Number(q.sourceTimestampSec) || rangeStartSec)))
    .sort((a, b) => a - b);

  const minTimestampSec = timestamps[0];
  const maxTimestampSec = timestamps[timestamps.length - 1];
  const spanRatio = Number(((maxTimestampSec - minTimestampSec) / safeDur).toFixed(3));

  const buckets = new Set<number>();
  for (const ts of timestamps) {
    const ratio = (ts - rangeStartSec) / safeDur;
    if (ratio < 0.333) buckets.add(0);
    else if (ratio < 0.666) buckets.add(1);
    else buckets.add(2);
  }

  const requiredBuckets = questions.length >= 3 && safeDur >= 15 ? 2 : 1;
  const ok = buckets.size >= requiredBuckets && (questions.length < 3 || safeDur < 15 || spanRatio >= 0.35);
  return {
    ok,
    distinctBuckets: buckets.size,
    spanRatio,
    minTimestampSec,
    maxTimestampSec,
    warning: ok
      ? undefined
      : 'Questions appear clustered in one portion of the video; consider regenerating for broader topic coverage.',
  };
}

export interface QaRubricResult {
  overallScore: number;
  weightsApplied: {
    comprehensionRecall: number;
    accuracyCompleteness: number;
    expressionGrammarPhrasing: number;
    confidenceFluency: number;
  };
}

function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
}

/**
 * Computes the locked 4-pillar Q&A overall score:
 * - Voice answers (`confidenceFluency !== null`): 30% / 30% / 20% / 20%
 * - Text-only answers (`confidenceFluency === null`): re-normalized 37.5% / 37.5% / 25% / 0%
 */
export function computeQaOverallScore(pillars: QaPillarScores): QaRubricResult {
  const comp = clampScore(pillars.comprehensionRecall);
  const acc = clampScore(pillars.accuracyCompleteness);
  const expr = clampScore(pillars.expressionGrammarPhrasing);

  if (pillars.confidenceFluency === null || pillars.confidenceFluency === undefined) {
    const weightsApplied = {
      comprehensionRecall: 0.375,
      accuracyCompleteness: 0.375,
      expressionGrammarPhrasing: 0.25,
      confidenceFluency: 0,
    };
    const raw =
      comp * weightsApplied.comprehensionRecall +
      acc * weightsApplied.accuracyCompleteness +
      expr * weightsApplied.expressionGrammarPhrasing;
    return {
      overallScore: clampScore(raw),
      weightsApplied,
    };
  }

  const conf = clampScore(pillars.confidenceFluency);
  const weightsApplied = {
    comprehensionRecall: 0.3,
    accuracyCompleteness: 0.3,
    expressionGrammarPhrasing: 0.2,
    confidenceFluency: 0.2,
  };
  const raw =
    comp * weightsApplied.comprehensionRecall +
    acc * weightsApplied.accuracyCompleteness +
    expr * weightsApplied.expressionGrammarPhrasing +
    conf * weightsApplied.confidenceFluency;
  return {
    overallScore: clampScore(raw),
    weightsApplied,
  };
}

export function summarizeQaAnswerDelivery(params: {
  rawTranscript: string;
  durationSec?: number;
  pauseCount?: number;
  language: LanguageCode;
  wordConfidences?: Array<TranscribeWordConfidence | number>;
}): Pick<
  QaAnswerTurn,
  'durationSec' | 'pauseCount' | 'hesitationRate' | 'speechRateValue' | 'meanCtcConfidence' | 'lowConfidenceWords'
> {
  const durationSec = Math.max(0.1, Number(params.durationSec || 0));
  const pauseCount = Math.max(0, Math.round(Number(params.pauseCount || 0)));
  const clean = (params.rawTranscript || '').trim();
  const unitCount =
    params.language === 'ja'
      ? Math.max(0, clean.replace(/\s+|[、。！？「」『』.,!?]/g, '').length)
      : clean
          .split(/\s+/)
          .filter(Boolean).length;
  const speechRateValue = Number(((unitCount / durationSec) * 60).toFixed(1));
  const hesitationRate = Number((pauseCount / Math.max(1, durationSec / 10)).toFixed(2));

  let meanCtcConfidence: number | null = null;
  const lowConfidenceWords: string[] = [];
  if (Array.isArray(params.wordConfidences) && params.wordConfidences.length > 0) {
    const probs: number[] = [];
    for (const item of params.wordConfidences) {
      if (typeof item === 'number' && Number.isFinite(item)) {
        probs.push(item);
      } else if (item && typeof item === 'object' && typeof item.probability === 'number') {
        probs.push(item.probability);
        if (item.probability < 0.5 && item.word) {
          lowConfidenceWords.push(item.word);
        }
      }
    }
    if (probs.length > 0) {
      meanCtcConfidence = Number(
        (probs.reduce((sum, p) => sum + p, 0) / probs.length).toFixed(3)
      );
    }
  }

  return {
    durationSec: Number(durationSec.toFixed(2)),
    pauseCount,
    hesitationRate,
    speechRateValue,
    meanCtcConfidence,
    lowConfidenceWords: lowConfidenceWords.slice(0, 8),
  };
}

export function buildDeterministicFallbackEvaluation(params: {
  material: Pick<VideoMaterial, 'videoId' | 'title' | 'language'>;
  questions: QaQuestionItem[];
  turns: QaAnswerTurn[];
  uiLocale: UiLocale;
  sourceTier: 'cloud' | 'local_nano';
  scopedSegmentIds?: string[];
}): QaEvaluationReport {
  const { material, questions, turns, uiLocale, sourceTier, scopedSegmentIds } = params;
  const turnMap = new Map(turns.map((t) => [t.questionId, t]));
  const hasVoice = turns.some((t) => t.answerMode === 'voice');

  const itemFeedback: QaQuestionFeedback[] = questions.map((q) => {
    const turn = turnMap.get(q.id);
    const userAnswer = (turn?.rawTranscript || '').trim();
    const answerLower = userAnswer.toLowerCase();

    const coveredKeyPoints: string[] = [];
    const missedKeyPoints: string[] = [];
    for (const kp of q.expectedKeyPoints) {
      const tokens = kp
        .toLowerCase()
        .split(/[\s,、。・/]+/)
        .filter((w) => w.length >= 2);
      const matched =
        tokens.length > 0
          ? tokens.some((tok) => answerLower.includes(tok))
          : userAnswer.length >= 8;
      if (userAnswer && matched) coveredKeyPoints.push(kp);
      else missedKeyPoints.push(kp);
    }

    const kpRatio =
      q.expectedKeyPoints.length > 0
        ? coveredKeyPoints.length / q.expectedKeyPoints.length
        : userAnswer.length >= 10
        ? 0.7
        : 0;
    const score = Math.round(
      userAnswer ? Math.min(95, 30 + kpRatio * 65) : 0
    );
    const status: QaItemStatus =
      score >= 75 ? 'strong' : score >= 40 ? 'partial' : 'missed';

    return {
      questionId: q.id,
      status,
      score,
      userAnswer,
      coveredKeyPoints,
      missedKeyPoints,
      feedback:
        userAnswer.length === 0
          ? fallbackText(uiLocale, 'empty')
          : status === 'strong'
          ? fallbackText(uiLocale, 'strong')
          : fallbackText(uiLocale, 'partial'),
      modelAnswer: q.expectedKeyPoints.join(material.language === 'ja' ? '、' : '; '),
      ...(q.sourceSegmentIds?.length ? { sourceSegmentIds: q.sourceSegmentIds } : {}),
      sourceTimestampSec: q.sourceTimestampSec,
    };
  });

  const avgItem =
    itemFeedback.length > 0
      ? itemFeedback.reduce((s, f) => s + f.score, 0) / itemFeedback.length
      : 0;

  let confidenceFluency: number | null = null;
  if (hasVoice) {
    const voiceTurns = turns.filter((t) => t.answerMode === 'voice');
    const avgCtc = voiceTurns
      .map((t) => t.meanCtcConfidence)
      .filter((c): c is number => typeof c === 'number');
    const avgPausePenalty =
      voiceTurns.reduce((sum, t) => sum + (t.pauseCount || 0), 0) /
      Math.max(1, voiceTurns.length);
    const baseFluency =
      avgCtc.length > 0
        ? (avgCtc.reduce((a, b) => a + b, 0) / avgCtc.length) * 100
        : 76;
    confidenceFluency = clampScore(Math.max(35, baseFluency - avgPausePenalty * 4));
  }

  const pillars: QaPillarScores = {
    comprehensionRecall: clampScore(avgItem),
    accuracyCompleteness: clampScore(Math.max(0, avgItem - 2)),
    expressionGrammarPhrasing: clampScore(
      turns.some((t) => t.rawTranscript.trim().length >= 8) ? Math.max(45, avgItem) : 0
    ),
    confidenceFluency,
  };
  const { overallScore, weightsApplied } = computeQaOverallScore(pillars);

  return {
    id: `qa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    videoId: material.videoId,
    videoTitle: material.title,
    language: material.language,
    uiLocale,
    questionCount: Math.max(1, Math.min(10, questions.length || 1)),
    ...(scopedSegmentIds && scopedSegmentIds.length > 0 ? { scopedSegmentIds } : {}),
    sourceTier,
    overallScore,
    weightsApplied,
    pillars,
    summary: fallbackText(uiLocale, 'summary'),
    questions,
    turns,
    itemFeedback,
    createdAt: new Date().toISOString(),
  };
}

function fallbackText(
  locale: UiLocale,
  kind: 'empty' | 'strong' | 'partial' | 'summary'
): string {
  const map: Record<UiLocale, Record<typeof kind, string>> = {
    en: {
      empty: 'No answer was recorded for this question.',
      strong: 'Good recall covering the core ideas from this section.',
      partial: 'You touched on part of the idea; review the missed key points below.',
      summary:
        'Scored using local key-point matching fallback because AI evaluation was temporarily unavailable.',
    },
    ja: {
      empty: 'この質問への回答が記録されませんでした。',
      strong: 'このパートの要点をしっかり押さえています。',
      partial: '一部の内容に言及できていますが、下記の抜けポイントも確認しましょう。',
      summary:
        'AI 評価が一時的に利用できなかったため、ローカルの要点照合で採点しました。',
    },
    'zh-Hant': {
      empty: '此題未記錄到回答內容。',
      strong: '已清楚掌握這一段的核心重點。',
      partial: '已提到部分重點，建議對照下方遺漏的重點再次複習。',
      summary:
        '由於 AI 評分暫時無法使用，本次改以本機重點比對完成評估。',
    },
    'zh-Hans': {
      empty: '此题未记录到回答内容。',
      strong: '已清楚掌握这一段的核心要点。',
      partial: '已提到部分要点，建议对照下方遗漏的要点再次复习。',
      summary:
        '由于 AI 评分暂时不可用，本次改用本地要点比对完成评估。',
    },
  };
  return map[locale][kind];
}

// ---------------------------------------------------------------------------
// Schemas & Prompt Helpers
// ---------------------------------------------------------------------------

const QA_GENERATE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    topics: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          index: { type: Type.INTEGER },
          topic: { type: Type.STRING },
          questionText: { type: Type.STRING },
          expectedKeyPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          sourceSegmentIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          sourceTimestampSec: { type: Type.NUMBER },
          sourceEndTimestampSec: { type: Type.NUMBER },
        },
        required: [
          'topic',
          'questionText',
          'expectedKeyPoints',
          'sourceSegmentIds',
          'sourceTimestampSec',
          'sourceEndTimestampSec',
        ],
      },
    },
  },
  required: ['topics', 'questions'],
};

const QA_EVALUATE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    comprehensionRecall: { type: Type.NUMBER },
    accuracyCompleteness: { type: Type.NUMBER },
    expressionGrammarPhrasing: { type: Type.NUMBER },
    confidenceFluency: { type: Type.NUMBER, nullable: true },
    summary: { type: Type.STRING },
    itemFeedback: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          questionId: { type: Type.STRING },
          status: { type: Type.STRING },
          score: { type: Type.NUMBER },
          coveredKeyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
          missedKeyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
          feedback: { type: Type.STRING },
          modelAnswer: { type: Type.STRING },
        },
        required: ['questionId', 'status', 'score', 'feedback', 'modelAnswer'],
      },
    },
  },
  required: [
    'comprehensionRecall',
    'accuracyCompleteness',
    'expressionGrammarPhrasing',
    'summary',
    'itemFeedback',
  ],
};

function describeFeedbackLocale(uiLocale: UiLocale): string {
  switch (uiLocale) {
    case 'zh-Hant':
      return 'Traditional Chinese (繁體中文 — never use Simplified Chinese characters)';
    case 'zh-Hans':
      return 'Simplified Chinese (简体中文)';
    case 'ja':
      return 'Japanese (日本語)';
    default:
      return 'English';
  }
}

function normalizeGeneratedQuestions(
  rawList: unknown,
  questionCount: QaQuestionCount,
  scopeStartSec: number,
  scopeEndSec: number,
  orderedSegments?: TranscriptSegment[]
): QaQuestionItem[] {
  if (!Array.isArray(rawList)) return [];
  const safeStart = Math.max(0, Number.isFinite(scopeStartSec) ? scopeStartSec : 0);
  const safeEnd = Math.max(safeStart + 0.5, Number.isFinite(scopeEndSec) ? scopeEndSec : safeStart + 60);
  const safeDur = safeEnd - safeStart;
  const segById = new Map((orderedSegments || []).map((s) => [s.id, s]));

  return rawList
    .slice(0, questionCount)
    .map((item, idx) => {
      const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const validIds = Array.isArray(rec.sourceSegmentIds)
        ? Array.from(
            new Set(
              rec.sourceSegmentIds
                .map((id) => String(id || '').trim())
                .filter((id) => id && segById.has(id))
            )
          )
        : [];
      const matchedSegs = validIds
        .map((id) => segById.get(id)!)
        .sort((a, b) => a.startTime - b.startTime);

      const rawTs = Number(rec.sourceTimestampSec);
      let ts = Number.isFinite(rawTs)
        ? Math.max(safeStart, Math.min(safeEnd, rawTs))
        : safeStart + (safeDur * idx) / Math.max(1, questionCount);
      const rawEndTs = Number(rec.sourceEndTimestampSec);
      let endTs =
        Number.isFinite(rawEndTs) && rawEndTs > ts
          ? Math.max(ts, Math.min(safeEnd, rawEndTs))
          : Math.min(safeEnd, ts + Math.min(10, safeDur));

      if (matchedSegs.length > 0) {
        ts = Math.max(safeStart, matchedSegs[0].startTime);
        endTs = Math.min(safeEnd, Math.max(ts + 0.5, matchedSegs[matchedSegs.length - 1].endTime));
      }

      const keyPoints = Array.isArray(rec.expectedKeyPoints)
        ? rec.expectedKeyPoints.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 5)
        : [];
      return {
        id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `q${idx + 1}`,
        index: idx + 1,
        topic: typeof rec.topic === 'string' && rec.topic.trim() ? rec.topic.trim() : `Topic ${idx + 1}`,
        questionText: String(rec.questionText || '').trim(),
        expectedKeyPoints: keyPoints,
        ...(validIds.length > 0 ? { sourceSegmentIds: validIds } : {}),
        sourceTimestampSec: Number(ts.toFixed(1)),
        sourceEndTimestampSec: Number(endTs.toFixed(1)),
      };
    })
    .filter((q) => q.questionText.length > 0);
}

// ---------------------------------------------------------------------------
// Batch Call 1: Generate Topic-Spanning Questions
// ---------------------------------------------------------------------------

export interface GenerateQaSessionResult {
  questions: QaQuestionItem[];
  questionCount: number;
  scopedSegmentIds: string[];
  sourceTier: 'cloud' | 'local_nano';
  modelUsed: string;
  used404Fallback: boolean;
  spreadCheck: TopicSpreadCheck;
  downgradeNotice?: string;
}

export async function generateQaSession(params: {
  material: VideoMaterial;
  scopedSegments?: TranscriptSegment[];
  questionCount?: QaQuestionCount;
  uiLocale: UiLocale;
  preferredTier?: 'cloud' | 'local_nano';
  _cloudGenerateOverride?: (model: string, prompt: string) => Promise<string>;
  _nanoPromptOverride?: <T>(prompt: string, schema?: Record<string, unknown>) => Promise<T | null>;
  _hasApiKeyOverride?: boolean;
  _modelsOverride?: { subtitleLite: string; dictionary: string };
}): Promise<GenerateQaSessionResult> {
  const { material, uiLocale } = params;
  const activeSegments =
    Array.isArray(params.scopedSegments) && params.scopedSegments.length > 0
      ? params.scopedSegments
      : material.segments;
  const orderedSegs = [...activeSegments].sort((a, b) => a.startTime - b.startTime);
  const scopeStartSec = orderedSegs.length > 0 ? Math.max(0, orderedSegs[0].startTime) : 0;
  const scopeEndSec =
    orderedSegs.length > 0
      ? Math.max(scopeStartSec + 0.5, orderedSegs[orderedSegs.length - 1].endTime)
      : Math.max(1, material.durationSec || 60);
  const scopeDurationSec = Math.max(1, scopeEndSec - scopeStartSec);
  const scopedSegmentIds = orderedSegs.map((s) => s.id);
  const questionCount: number =
    typeof params.questionCount === 'number' && params.questionCount >= 1
      ? Math.max(1, Math.min(10, Math.round(params.questionCount)))
      : computeDynamicQaQuestionCount(orderedSegs);

  const scopedMaterial = {
    segments: orderedSegs,
    durationSec: scopeDurationSec,
  };
  const digest = buildCondensedTranscriptDigest(scopedMaterial, 4800);
  const langLabel = material.language === 'ja' ? 'Japanese' : 'English';

  const prompt = [
    'You are EchoLearning’s comprehension coach designing an active recall Q&A session for a language learner.',
    `Video title: ${material.title}`,
    `Video language: ${langLabel} (${material.language})`,
    `Selected clip range: [${formatMmSs(scopeStartSec)} – ${formatMmSs(scopeEndSec)}] (${Math.round(scopeDurationSec)}s, ${orderedSegs.length} sentences).`,
    'Instructions:',
    '1. Generate questions STRICTLY from the selected transcript excerpt below — NEVER ask about content outside these lines.',
    `2. Generate exactly ${questionCount} distinct comprehension question(s) covering the key idea(s) across this selected span.`,
    `3. Write every \`questionText\` naturally in ${langLabel} (matching the video language).`,
    `4. Write \`topic\` and \`expectedKeyPoints\` concisely in ${langLabel} so learners can recall target-language concepts.`,
    `5. In \`sourceSegmentIds\`, cite the EXACT segment \`id\` string(s) from \`[id=...]\` where each answer appears, and set \`sourceTimestampSec\` / \`sourceEndTimestampSec\` in decimal seconds strictly within [${scopeStartSec.toFixed(1)}, ${scopeEndSec.toFixed(1)}].`,
    `Selected transcript digest with [id=... | start–end] markers:\n${digest}`,
  ].join('\n');

  const nanoSchema = {
    type: 'object',
    properties: {
      topics: { type: 'array', items: { type: 'string' } },
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            index: { type: 'number' },
            topic: { type: 'string' },
            questionText: { type: 'string' },
            expectedKeyPoints: { type: 'array', items: { type: 'string' } },
            sourceSegmentIds: { type: 'array', items: { type: 'string' } },
            sourceTimestampSec: { type: 'number' },
            sourceEndTimestampSec: { type: 'number' },
          },
          required: ['topic', 'questionText', 'expectedKeyPoints', 'sourceSegmentIds', 'sourceTimestampSec', 'sourceEndTimestampSec'],
        },
      },
    },
    required: ['topics', 'questions'],
  };

  const runNano = async (downgradeNotice?: string): Promise<GenerateQaSessionResult> => {
    const nanoFn = params._nanoPromptOverride ?? promptJsonLocal;
    const raw = await nanoFn<{ topics?: string[]; questions?: unknown[] }>(prompt, nanoSchema);
    const questions = normalizeGeneratedQuestions(
      raw?.questions,
      questionCount,
      scopeStartSec,
      scopeEndSec,
      orderedSegs
    );
    if (questions.length === 0) {
      throw new Error(
        'Offline Gemini Nano (LanguageModel) is unavailable to generate Q&A questions on this device. Connect a Gemini API key or try again later.'
      );
    }
    return {
      questions,
      questionCount,
      scopedSegmentIds,
      sourceTier: 'local_nano',
      modelUsed: 'gemini-nano',
      used404Fallback: false,
      spreadCheck: verifyTopicTimestampSpread(questions, scopeDurationSec, scopeStartSec),
      downgradeNotice,
    };
  };

  const hasKey =
    typeof params._hasApiKeyOverride === 'boolean'
      ? params._hasApiKeyOverride
      : params._cloudGenerateOverride
      ? true
      : (await getGeminiApiKey()).length > 0;

  if (params.preferredTier === 'local_nano' || !hasKey) {
    return runNano();
  }

  let primaryModel = params._modelsOverride?.subtitleLite || DEFAULT_EXT_MODELS.subtitleLite;
  let fallbackModel = params._modelsOverride?.dictionary || DEFAULT_EXT_MODELS.dictionary;
  let callCloud: (model: string, p: string) => Promise<string>;

  if (params._cloudGenerateOverride) {
    callCloud = params._cloudGenerateOverride;
  } else {
    const [settings, { liveAi: _unused }] = await Promise.all([
      getExtensionSettings(),
      getBrowserLiveClient(),
    ]);
    primaryModel = settings.models.subtitleLite || DEFAULT_EXT_MODELS.subtitleLite;
    fallbackModel = settings.models.dictionary || DEFAULT_EXT_MODELS.dictionary;
    const apiKey = await getGeminiApiKey();
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    callCloud = async (model, p) => {
      const res = await withGeminiRetry(
        () =>
          ai.models.generateContent({
            model,
            contents: p,
            config: {
              responseMimeType: 'application/json',
              responseSchema: QA_GENERATE_SCHEMA,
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

  try {
    const { result: rawText, modelUsed, used404Fallback } =
      await runWithSubtitleLite404Fallback({
        primaryModel,
        fallbackModel,
        execute: (model) => callCloud(model, prompt),
      });
    const parsed = JSON.parse(rawText || '{}') as { questions?: unknown[] };
    const questions = normalizeGeneratedQuestions(
      parsed.questions,
      questionCount,
      scopeStartSec,
      scopeEndSec,
      orderedSegs
    );
    if (questions.length === 0) {
      throw new Error('AI returned an empty Q&A question set.');
    }
    return {
      questions,
      questionCount,
      scopedSegmentIds,
      sourceTier: 'cloud',
      modelUsed,
      used404Fallback,
      spreadCheck: verifyTopicTimestampSpread(questions, scopeDurationSec, scopeStartSec),
    };
  } catch (err) {
    const isQuota = err instanceof GeminiQuotaError || extractGeminiStatusCode(err) === 429;
    if (isQuota) {
      console.warn('[EchoLearning Q&A] Quota reached (429) on Batch Call 1; falling back to local Gemini Nano.');
      return runNano(
        uiLocale === 'ja'
          ? 'クォータ上限のためローカル Gemini Nano に切り替えました'
          : uiLocale === 'zh-Hant'
          ? '額度已達上限，已改用本機 Gemini Nano'
          : uiLocale === 'zh-Hans'
          ? '额度已达上限，已切换为本地 Gemini Nano'
          : 'Offline Mode · Quota Reached'
      );
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// TTS Question Playback (Reuses tts_cache -> 429/offline Web Speech fallback)
// ---------------------------------------------------------------------------

export interface SpeakQaResult {
  source: 'tts_cache' | 'gemini_tts' | 'web_speech' | 'none';
  stop: () => void;
}

export async function speakQaQuestion(
  text: string,
  language: LanguageCode,
  options?: {
    _pronounceTtsOverride?: (
      text: string,
      language: LanguageCode
    ) => Promise<{ audioBase64: string; mimeType: string; cached?: boolean }>;
    _webSpeechOverride?: (text: string, language: LanguageCode) => Promise<boolean>;
    _playAudioOverride?: (src: string) => Promise<() => void>;
  }
): Promise<SpeakQaResult> {
  const clean = (text || '').trim();
  if (!clean) return { source: 'none', stop: () => {} };

  const pronounceFn = options?._pronounceTtsOverride ?? platform.ai.pronounceTts;
  const webSpeechFn = options?._webSpeechOverride ?? speakWithWebSpeech;

  try {
    const tts = await pronounceFn(clean, language);
    if (tts?.audioBase64) {
      const dataUrl = `data:${tts.mimeType || 'audio/wav'};base64,${tts.audioBase64}`;
      if (options?._playAudioOverride) {
        const stop = await options._playAudioOverride(dataUrl);
        return { source: tts.cached ? 'tts_cache' : 'gemini_tts', stop };
      }
      if (typeof Audio !== 'undefined') {
        const audio = new Audio(dataUrl);
        void audio.play().catch(() => {});
        return {
          source: tts.cached ? 'tts_cache' : 'gemini_tts',
          stop: () => {
            audio.pause();
            audio.currentTime = 0;
          },
        };
      }
      return { source: tts.cached ? 'tts_cache' : 'gemini_tts', stop: () => {} };
    }
  } catch (err) {
    const status = extractGeminiStatusCode(err);
    console.warn('[EchoLearning Q&A] TTS unavailable; falling back to Web Speech:', status || err);
  }

  const spoke = await webSpeechFn(clean, language);
  return {
    source: spoke ? 'web_speech' : 'none',
    stop: () => stopWebSpeech(),
  };
}

// ---------------------------------------------------------------------------
// Batch Call 2: Evaluate All N Q&A Turns in 1 Structured Call
// ---------------------------------------------------------------------------

export async function evaluateQaSession(params: {
  material: Pick<VideoMaterial, 'videoId' | 'title' | 'language'>;
  questions: QaQuestionItem[];
  turns: QaAnswerTurn[];
  uiLocale: UiLocale;
  scopedSegmentIds?: string[];
  preferredTier?: 'cloud' | 'local_nano';
  _cloudGenerateOverride?: (model: string, prompt: string) => Promise<string>;
  _nanoPromptOverride?: <T>(prompt: string, schema?: Record<string, unknown>) => Promise<T | null>;
  _hasApiKeyOverride?: boolean;
  _modelsOverride?: { subtitleLite: string; dictionary: string };
}): Promise<QaEvaluationReport> {
  const { material, questions, turns, uiLocale, scopedSegmentIds } = params;
  const allTextOnly = turns.every((t) => t.answerMode === 'text');
  const langLabel = material.language === 'ja' ? 'Japanese' : 'English';
  const turnByQ = new Map(turns.map((t) => [t.questionId, t]));

  const evalPayload = questions.map((q) => {
    const t = turnByQ.get(q.id);
    return {
      questionId: q.id,
      topic: q.topic,
      questionText: q.questionText,
      expectedKeyPoints: q.expectedKeyPoints,
      sourceTimestampSec: q.sourceTimestampSec,
      answerMode: t?.answerMode ?? 'text',
      userAnswer: t?.rawTranscript ?? '',
      deliveryTelemetry:
        t?.answerMode === 'voice'
          ? {
              durationSec: t.durationSec,
              pauseCount: t.pauseCount,
              hesitationRate: t.hesitationRate,
              speechRateValue: t.speechRateValue,
              meanCtcConfidence: t.meanCtcConfidence,
              lowConfidenceWords: t.lowConfidenceWords,
            }
          : null,
    };
  });

  const prompt = [
    'You are EchoLearning’s comprehension and speaking evaluator.',
    `Studied video language: ${langLabel} (${material.language}).`,
    `Write \`summary\`, \`itemFeedback[].feedback\`, \`coveredKeyPoints\`, and \`missedKeyPoints\` strictly in ${describeFeedbackLocale(uiLocale)}.`,
    `Write \`itemFeedback[].modelAnswer\` naturally in ${langLabel}.`,
    'Score all 4 pillars from 0 to 100:',
    '- comprehensionRecall: Did the learner understand and recall the main facts?',
    '- accuracyCompleteness: Did they cover the expectedKeyPoints accurately?',
    '- expressionGrammarPhrasing: Grammar, clarity, and natural phrasing in the target language.',
    allTextOnly
      ? '- confidenceFluency: MUST be null because all answers were text-only.'
      : '- confidenceFluency: Delivery fluency from pauseCount, hesitationRate, speechRateValue, and meanCtcConfidence.',
    'For each item, set `status` to "strong" (>=75), "partial" (40-74), or "missed" (<40).',
    `Q&A Pairs JSON:\n${JSON.stringify(evalPayload)}`,
  ].join('\n');

  const buildReportFromParsed = (
    parsed: Record<string, unknown>,
    sourceTier: 'cloud' | 'local_nano'
  ): QaEvaluationReport => {
    const rawFeedback = Array.isArray(parsed.itemFeedback) ? parsed.itemFeedback : [];
    const feedbackMap = new Map<string, Record<string, unknown>>();
    for (const item of rawFeedback) {
      if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).questionId === 'string') {
        feedbackMap.set(String((item as Record<string, unknown>).questionId), item as Record<string, unknown>);
      }
    }

    const itemFeedback: QaQuestionFeedback[] = questions.map((q) => {
      const fb = feedbackMap.get(q.id) || {};
      const turn = turnByQ.get(q.id);
      const rawStatus = String(fb.status || '').toLowerCase();
      const score = clampScore(Number(fb.score ?? 0));
      const status: QaItemStatus =
        rawStatus === 'strong' || rawStatus === 'partial' || rawStatus === 'missed'
          ? rawStatus
          : score >= 75
          ? 'strong'
          : score >= 40
          ? 'partial'
          : 'missed';

      return {
        questionId: q.id,
        status,
        score,
        userAnswer: turn?.rawTranscript ?? '',
        coveredKeyPoints: Array.isArray(fb.coveredKeyPoints)
          ? fb.coveredKeyPoints.map(String)
          : [],
        missedKeyPoints: Array.isArray(fb.missedKeyPoints)
          ? fb.missedKeyPoints.map(String)
          : [],
        feedback:
          typeof fb.feedback === 'string' && fb.feedback.trim()
            ? fb.feedback.trim()
            : fallbackText(uiLocale, status === 'strong' ? 'strong' : 'partial'),
        modelAnswer:
          typeof fb.modelAnswer === 'string' && fb.modelAnswer.trim()
            ? fb.modelAnswer.trim()
            : q.expectedKeyPoints.join(material.language === 'ja' ? '、' : '; '),
        ...(q.sourceSegmentIds?.length ? { sourceSegmentIds: q.sourceSegmentIds } : {}),
        sourceTimestampSec: q.sourceTimestampSec,
      };
    });

    const confidenceRaw = allTextOnly
      ? null
      : typeof parsed.confidenceFluency === 'number' && Number.isFinite(parsed.confidenceFluency)
      ? clampScore(parsed.confidenceFluency)
      : 72;

    const pillars: QaPillarScores = {
      comprehensionRecall: clampScore(Number(parsed.comprehensionRecall ?? 0)),
      accuracyCompleteness: clampScore(Number(parsed.accuracyCompleteness ?? 0)),
      expressionGrammarPhrasing: clampScore(Number(parsed.expressionGrammarPhrasing ?? 0)),
      confidenceFluency: confidenceRaw,
    };
    const { overallScore, weightsApplied } = computeQaOverallScore(pillars);

    return {
      id: `qa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      videoId: material.videoId,
      videoTitle: material.title,
      language: material.language,
      uiLocale,
      questionCount: Math.max(1, Math.min(10, questions.length || 1)),
      ...(scopedSegmentIds && scopedSegmentIds.length > 0 ? { scopedSegmentIds } : {}),
      sourceTier,
      overallScore,
      weightsApplied,
      pillars,
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim()
          : fallbackText(uiLocale, 'summary'),
      questions,
      turns,
      itemFeedback,
      createdAt: new Date().toISOString(),
    };
  };

  const runNanoEval = async (): Promise<QaEvaluationReport> => {
    const nanoFn = params._nanoPromptOverride ?? promptJsonLocal;
    const nanoRes = await nanoFn<Record<string, unknown>>(prompt, {
      type: 'object',
      properties: {
        comprehensionRecall: { type: 'number' },
        accuracyCompleteness: { type: 'number' },
        expressionGrammarPhrasing: { type: 'number' },
        confidenceFluency: { type: ['number', 'null'] },
        summary: { type: 'string' },
        itemFeedback: { type: 'array' },
      },
      required: ['comprehensionRecall', 'accuracyCompleteness', 'expressionGrammarPhrasing', 'summary'],
    });
    if (nanoRes && typeof nanoRes === 'object') {
      return buildReportFromParsed(nanoRes, 'local_nano');
    }
    return buildDeterministicFallbackEvaluation({
      material,
      questions,
      turns,
      uiLocale,
      sourceTier: 'local_nano',
      scopedSegmentIds,
    });
  };

  const hasKey =
    typeof params._hasApiKeyOverride === 'boolean'
      ? params._hasApiKeyOverride
      : params._cloudGenerateOverride
      ? true
      : (await getGeminiApiKey()).length > 0;

  if (params.preferredTier === 'local_nano' || !hasKey) {
    return runNanoEval();
  }

  let primaryModel = params._modelsOverride?.subtitleLite || DEFAULT_EXT_MODELS.subtitleLite;
  let fallbackModel = params._modelsOverride?.dictionary || DEFAULT_EXT_MODELS.dictionary;
  let callCloud: (model: string, p: string) => Promise<string>;

  if (params._cloudGenerateOverride) {
    callCloud = params._cloudGenerateOverride;
  } else {
    const settings = await getExtensionSettings();
    primaryModel = settings.models.subtitleLite || DEFAULT_EXT_MODELS.subtitleLite;
    fallbackModel = settings.models.dictionary || DEFAULT_EXT_MODELS.dictionary;
    const apiKey = await getGeminiApiKey();
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    callCloud = async (model, p) => {
      const res = await withGeminiRetry(
        () =>
          ai.models.generateContent({
            model,
            contents: p,
            config: {
              responseMimeType: 'application/json',
              responseSchema: QA_EVALUATE_SCHEMA,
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

  try {
    const { result: rawText } = await runWithSubtitleLite404Fallback({
      primaryModel,
      fallbackModel,
      execute: (model) => callCloud(model, prompt),
    });
    const parsed = JSON.parse(rawText || '{}') as Record<string, unknown>;
    return buildReportFromParsed(parsed, 'cloud');
  } catch (err) {
    const isQuota = err instanceof GeminiQuotaError || extractGeminiStatusCode(err) === 429;
    if (isQuota) {
      console.warn('[EchoLearning Q&A] Quota reached (429) on Batch Call 2; falling back to local evaluation.');
      return runNanoEval();
    }
    console.warn('[EchoLearning Q&A] Evaluation JSON failed; returning deterministic fallback:', err);
    return buildDeterministicFallbackEvaluation({
      material,
      questions,
      turns,
      uiLocale,
      sourceTier: 'cloud',
      scopedSegmentIds,
    });
  }
}

/**
 * Wraps a standalone `QaEvaluationReport` in a `schemaVersion: 2`-compatible
 * `ShadowingAssessmentReport` record for storage inside `history_reports`.
 */
export function buildQaOnlyHistoryRecord(
  qaReport: QaEvaluationReport
): ShadowingAssessmentReport {
  return {
    id: `hist_${qaReport.id}`,
    videoId: qaReport.videoId,
    videoTitle: qaReport.videoTitle,
    language: qaReport.language,
    uiLocale: qaReport.uiLocale,
    segmentIds: [],
    mode: 'listen_repeat',
    createdAt: qaReport.createdAt,
    targetText: '',
    recognizedTranscript: '',
    overallScore: qaReport.overallScore,
    dimensions: {
      contentAccuracy: qaReport.pillars.comprehensionRecall,
      pronunciation: qaReport.pillars.accuracyCompleteness,
      fluency: qaReport.pillars.expressionGrammarPhrasing,
      prosody: qaReport.pillars.confidenceFluency ?? 0,
    },
    metrics: {
      speechRateValue: 0,
      speechRateUnit: qaReport.language === 'ja' ? 'Moras/min' : 'WPM',
      targetRateValue: 0,
      durationSec: 0,
      targetDurationSec: 0,
      omittedCount: 0,
      substitutedCount: 0,
      uncertainSttCount: 0,
    },
    scoreExplanation: qaReport.summary,
    wordDiff: [],
    pronunciationFeedback: [],
    improvementSuggestions: [],
    sessionKind: 'qa_only',
    qaReport,
  };
}
