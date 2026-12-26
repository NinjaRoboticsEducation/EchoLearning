import assert from 'node:assert/strict';
import test from 'node:test';

import { GeminiQuotaError } from '../src/services/geminiClient.ts';
import {
  buildCondensedTranscriptDigest,
  buildQaOnlyHistoryRecord,
  computeDynamicQaQuestionCount,
  computeQaOverallScore,
  evaluateQaSession,
  generateQaSession,
  resolveQuestionAudioRange,
  speakQaQuestion,
  summarizeQaAnswerDelivery,
  verifyTopicTimestampSpread,
} from '../src/services/qaService.ts';
import { previewStudyBackup } from '../src/services/storage.ts';

function makeLongMaterial() {
  const segments = Array.from({ length: 60 }, (_, idx) => ({
    id: `seg-abcdefghijk-${idx}`,
    index: idx,
    startTime: idx * 10,
    endTime: idx * 10 + 9,
    text: `Segment ${idx} explains topic number ${Math.floor(idx / 12)} with detailed examples about learning.`,
  }));
  return {
    videoId: 'abcdefghijk',
    title: 'Long Comprehension Lesson',
    channel: 'EchoChannel',
    language: 'en',
    level: 'B2',
    durationSec: 600,
    captionSource: 'youtube_asr',
    captionNote: 'test',
    segments,
  };
}

test('buildCondensedTranscriptDigest samples start, middle, and end of long transcripts', () => {
  const material = makeLongMaterial();
  const digest = buildCondensedTranscriptDigest(material, 900);
  assert.ok(digest.length <= 900);
  assert.ok(digest.includes('[id=seg-abcdefghijk-0 | 0.0s–9.0s]'), 'Digest must include exact segment id and timestamps');
  assert.ok(digest.includes('Segment 0'), 'Digest must include first segment');
  assert.ok(digest.includes('Segment 59'), 'Digest must include final segment');
  assert.ok(digest.includes('topic number 2'), 'Digest must include middle section');
});

test('verifyTopicTimestampSpread passes well-spread questions and flags clustered ones', () => {
  const spread = [
    { id: 'q1', index: 1, topic: 'Intro', questionText: 'Q1?', expectedKeyPoints: ['a'], sourceTimestampSec: 20 },
    { id: 'q2', index: 2, topic: 'Core', questionText: 'Q2?', expectedKeyPoints: ['b'], sourceTimestampSec: 180 },
    { id: 'q3', index: 3, topic: 'Deep', questionText: 'Q3?', expectedKeyPoints: ['c'], sourceTimestampSec: 320 },
    { id: 'q4', index: 4, topic: 'Tips', questionText: 'Q4?', expectedKeyPoints: ['d'], sourceTimestampSec: 470 },
    { id: 'q5', index: 5, topic: 'End', questionText: 'Q5?', expectedKeyPoints: ['e'], sourceTimestampSec: 580 },
  ];
  const spreadRes = verifyTopicTimestampSpread(spread, 600);
  assert.equal(spreadRes.ok, true);
  assert.equal(spreadRes.distinctBuckets, 3);
  assert.ok(spreadRes.spanRatio > 0.9);

  const clustered = spread.map((q, i) => ({ ...q, sourceTimestampSec: 10 + i * 5 }));
  const clusterRes = verifyTopicTimestampSpread(clustered, 600);
  assert.equal(clusterRes.ok, false);
  assert.equal(clusterRes.distinctBuckets, 1);
  assert.ok(clusterRes.warning);
});

test('computeQaOverallScore enforces voice (30/30/20/20) and text-only (37.5/37.5/25/0) rubrics', () => {
  const voice = computeQaOverallScore({
    comprehensionRecall: 80,
    accuracyCompleteness: 70,
    expressionGrammarPhrasing: 90,
    confidenceFluency: 60,
  });
  assert.deepEqual(voice.weightsApplied, {
    comprehensionRecall: 0.3,
    accuracyCompleteness: 0.3,
    expressionGrammarPhrasing: 0.2,
    confidenceFluency: 0.2,
  });
  // 80*0.3 + 70*0.3 + 90*0.2 + 60*0.2 = 24 + 21 + 18 + 12 = 75
  assert.equal(voice.overallScore, 75);

  const textOnly = computeQaOverallScore({
    comprehensionRecall: 80,
    accuracyCompleteness: 80,
    expressionGrammarPhrasing: 60,
    confidenceFluency: null,
  });
  assert.deepEqual(textOnly.weightsApplied, {
    comprehensionRecall: 0.375,
    accuracyCompleteness: 0.375,
    expressionGrammarPhrasing: 0.25,
    confidenceFluency: 0,
  });
  const weightSum =
    textOnly.weightsApplied.comprehensionRecall +
    textOnly.weightsApplied.accuracyCompleteness +
    textOnly.weightsApplied.expressionGrammarPhrasing +
    textOnly.weightsApplied.confidenceFluency;
  assert.equal(weightSum, 1);
  // 80*0.375 + 80*0.375 + 60*0.25 = 30 + 30 + 15 = 75
  assert.equal(textOnly.overallScore, 75);
});

test('generateQaSession + evaluateQaSession use <= 2 cloud calls, handle 404 fallback, and force text-only normalization', async () => {
  const material = makeLongMaterial();
  let cloudCalls = 0;
  const modelsUsed = [];

  const gen = await generateQaSession({
    material,
    questionCount: 5,
    uiLocale: 'zh-Hant',
    _hasApiKeyOverride: true,
    _modelsOverride: {
      subtitleLite: 'gemini-3.5-flash-lite',
      dictionary: 'gemini-3.1-flash-lite',
    },
    _cloudGenerateOverride: async (model) => {
      cloudCalls += 1;
      modelsUsed.push(model);
      if (model === 'gemini-3.5-flash-lite') {
        const err = new Error('404 NOT_FOUND');
        err.status = 404;
        throw err;
      }
      return JSON.stringify({
        topics: ['Intro', 'Middle', 'End'],
        questions: [
          { id: 'q1', topic: 'Intro', questionText: 'What is topic 0?', expectedKeyPoints: ['topic 0'], sourceTimestampSec: 10 },
          { id: 'q2', topic: 'Body', questionText: 'What is topic 1?', expectedKeyPoints: ['topic 1'], sourceTimestampSec: 150 },
          { id: 'q3', topic: 'Mid', questionText: 'What is topic 2?', expectedKeyPoints: ['topic 2'], sourceTimestampSec: 300 },
          { id: 'q4', topic: 'Later', questionText: 'What is topic 3?', expectedKeyPoints: ['topic 3'], sourceTimestampSec: 450 },
          { id: 'q5', topic: 'Wrap', questionText: 'What is topic 4?', expectedKeyPoints: ['topic 4'], sourceTimestampSec: 580 },
        ],
      });
    },
  });

  assert.equal(gen.questions.length, 5);
  assert.equal(gen.used404Fallback, true);
  assert.equal(gen.modelUsed, 'gemini-3.1-flash-lite');
  assert.equal(gen.spreadCheck.ok, true);

  let evalCloudCalls = 0;
  const textTurns = gen.questions.map((q) => ({
    questionId: q.id,
    answerMode: 'text',
    rawTranscript: `It covers ${q.expectedKeyPoints[0]}.`,
    answeredAt: '2026-12-25T00:00:00Z',
  }));

  const report = await evaluateQaSession({
    material,
    questions: gen.questions,
    turns: textTurns,
    uiLocale: 'zh-Hant',
    _hasApiKeyOverride: true,
    _cloudGenerateOverride: async () => {
      evalCloudCalls += 1;
      return JSON.stringify({
        comprehensionRecall: 90,
        accuracyCompleteness: 80,
        expressionGrammarPhrasing: 80,
        confidenceFluency: 95, // must be forced to null for text-only!
        summary: '整體理解良好。',
        itemFeedback: gen.questions.map((q) => ({
          questionId: q.id,
          status: 'strong',
          score: 85,
          coveredKeyPoints: q.expectedKeyPoints,
          missedKeyPoints: [],
          feedback: '回答切題。',
          modelAnswer: `It discusses ${q.expectedKeyPoints[0]}.`,
        })),
      });
    },
  });

  assert.equal(evalCloudCalls, 1);
  assert.ok(cloudCalls <= 2); // 1 primary 404 + 1 fallback
  assert.equal(report.pillars.confidenceFluency, null);
  assert.equal(report.weightsApplied.confidenceFluency, 0);
  assert.equal(report.weightsApplied.comprehensionRecall, 0.375);
});

test('generateQaSession downgrades to local Gemini Nano on HTTP 429', async () => {
  const material = makeLongMaterial();
  let nanoCalled = false;

  const gen = await generateQaSession({
    material,
    questionCount: 5,
    uiLocale: 'en',
    _hasApiKeyOverride: true,
    _cloudGenerateOverride: async () => {
      throw new GeminiQuotaError('429 quota exceeded');
    },
    _nanoPromptOverride: async () => {
      nanoCalled = true;
      return {
        topics: ['Intro', 'End'],
        questions: [
          { topic: 'Intro', questionText: 'Summarize start?', expectedKeyPoints: ['start'], sourceTimestampSec: 10 },
          { topic: 'End', questionText: 'Summarize end?', expectedKeyPoints: ['end'], sourceTimestampSec: 550 },
        ],
      };
    },
  });

  assert.equal(nanoCalled, true);
  assert.equal(gen.sourceTier, 'local_nano');
  assert.equal(gen.modelUsed, 'gemini-nano');
  assert.ok(gen.downgradeNotice);
});

test('speakQaQuestion reuses tts_cache and falls back to Web Speech on 429', async () => {
  let ttsCalls = 0;
  let webSpeechCalls = 0;

  const cachedRes = await speakQaQuestion('What is the main point?', 'en', {
    _pronounceTtsOverride: async () => {
      ttsCalls += 1;
      return { audioBase64: 'AAAA', mimeType: 'audio/wav', cached: true };
    },
    _playAudioOverride: async () => () => {},
    _webSpeechOverride: async () => {
      webSpeechCalls += 1;
      return true;
    },
  });
  assert.equal(cachedRes.source, 'tts_cache');
  assert.equal(ttsCalls, 1);
  assert.equal(webSpeechCalls, 0);

  const fallbackRes = await speakQaQuestion('What happened next?', 'en', {
    _pronounceTtsOverride: async () => {
      throw new GeminiQuotaError('429 TTS quota');
    },
    _webSpeechOverride: async () => {
      webSpeechCalls += 1;
      return true;
    },
  });
  assert.equal(fallbackRes.source, 'web_speech');
  assert.equal(webSpeechCalls, 1);
});

test('summarizeQaAnswerDelivery and buildQaOnlyHistoryRecord round-trip through previewStudyBackup', async () => {
  const delivery = summarizeQaAnswerDelivery({
    rawTranscript: 'The speaker explained shadowing rhythm clearly.',
    durationSec: 4,
    pauseCount: 1,
    language: 'en',
    wordConfidences: [
      { word: 'speaker', probability: 0.92 },
      { word: 'shadowing', probability: 0.41 },
    ],
  });
  assert.equal(delivery.pauseCount, 1);
  assert.equal(delivery.speechRateValue, 90);
  assert.deepEqual(delivery.lowConfidenceWords, ['shadowing']);

  const qaReport = {
    id: 'qa_roundtrip_1',
    videoId: 'abcdefghijk',
    videoTitle: 'Roundtrip Lesson',
    language: 'en',
    uiLocale: 'en',
    questionCount: 5,
    sourceTier: 'cloud',
    overallScore: 84,
    weightsApplied: {
      comprehensionRecall: 0.3,
      accuracyCompleteness: 0.3,
      expressionGrammarPhrasing: 0.2,
      confidenceFluency: 0.2,
    },
    pillars: {
      comprehensionRecall: 88,
      accuracyCompleteness: 82,
      expressionGrammarPhrasing: 85,
      confidenceFluency: 79,
    },
    summary: 'Strong overall recall.',
    questions: [],
    turns: [],
    itemFeedback: [],
    createdAt: '2026-12-25T00:00:00Z',
  };

  const historyRec = buildQaOnlyHistoryRecord(qaReport);
  assert.equal(historyRec.sessionKind, 'qa_only');
  assert.equal(historyRec.qaReport?.id, 'qa_roundtrip_1');

  const backupFile = new File(
    [
      JSON.stringify({
        format: 'echolearning-study',
        schemaVersion: 2,
        vocabulary: [],
        materials: [],
        history: [historyRec],
      }),
    ],
    'qa-backup.json',
    { type: 'application/json' }
  );
  const parsed = await previewStudyBackup(backupFile);
  assert.equal(parsed.history.length, 1);
  assert.equal(parsed.history[0].sessionKind, 'qa_only');
  assert.equal(parsed.history[0].qaReport?.overallScore, 84);
});

test('computeDynamicQaQuestionCount scales by clip duration and clamps to 1..10', () => {
  assert.equal(computeDynamicQaQuestionCount([{ startTime: 0, endTime: 15 }]), 1);
  assert.equal(computeDynamicQaQuestionCount([{ startTime: 10, endTime: 250 }]), 2);
  assert.equal(computeDynamicQaQuestionCount([{ startTime: 0, endTime: 600 }]), 5);
  assert.equal(computeDynamicQaQuestionCount([{ startTime: 0, endTime: 1200 }]), 10);
  assert.equal(computeDynamicQaQuestionCount([{ startTime: 0, endTime: 2400 }]), 10);
});

test('generateQaSession scopes strictly to selected segments and resolveQuestionAudioRange snaps/clamps cleanly', async () => {
  const material = makeLongMaterial();
  const scoped = material.segments.slice(10, 12); // 100s..119s only (2 sentences)
  let capturedPrompt = '';

  const gen = await generateQaSession({
    material,
    scopedSegments: scoped,
    uiLocale: 'en',
    _hasApiKeyOverride: true,
    _cloudGenerateOverride: async (_model, prompt) => {
      capturedPrompt = prompt;
      return JSON.stringify({
        topics: ['Scoped'],
        questions: [
          {
            id: 'q1',
            topic: 'Scoped Topic',
            questionText: 'What did segment 10 cover?',
            expectedKeyPoints: ['topic 0'],
            sourceTimestampSec: 50, // intentionally out-of-range to test clamping
            sourceEndTimestampSec: 300,
          },
        ],
      });
    },
  });

  assert.equal(gen.questionCount, 1);
  assert.deepEqual(gen.scopedSegmentIds, ['seg-abcdefghijk-10', 'seg-abcdefghijk-11']);
  assert.ok(capturedPrompt.includes('Segment 10'), 'Prompt must include scoped segment 10');
  assert.ok(capturedPrompt.includes('Segment 11'), 'Prompt must include scoped segment 11');
  assert.equal(capturedPrompt.includes('Segment 0 '), false, 'Prompt must NOT leak outside segment 0');
  assert.equal(capturedPrompt.includes('Segment 59'), false, 'Prompt must NOT leak outside segment 59');
  assert.equal(gen.questions[0].sourceTimestampSec, 100);
  assert.equal(gen.questions[0].sourceEndTimestampSec, 119);
  assert.equal(gen.spreadCheck.ok, true);

  // Snap & clamp check for Listen to the content
  const snapped = resolveQuestionAudioRange(
    { sourceTimestampSec: 103, sourceEndTimestampSec: 106 },
    scoped
  );
  assert.equal(snapped.startSec, 100);
  assert.equal(snapped.endSec, 109);

  // Dynamic count (1 question) round-trips through schemaVersion: 2 backup validation
  const qaRec = buildQaOnlyHistoryRecord({
    id: 'qa_dyn_1',
    videoId: 'abcdefghijk',
    videoTitle: 'Dynamic Scoped QA',
    language: 'en',
    uiLocale: 'en',
    questionCount: 1,
    scopedSegmentIds: gen.scopedSegmentIds,
    sourceTier: 'cloud',
    overallScore: 90,
    weightsApplied: {
      comprehensionRecall: 0.375,
      accuracyCompleteness: 0.375,
      expressionGrammarPhrasing: 0.25,
      confidenceFluency: 0,
    },
    pillars: {
      comprehensionRecall: 90,
      accuracyCompleteness: 90,
      expressionGrammarPhrasing: 90,
      confidenceFluency: null,
    },
    summary: 'Great scoped recall.',
    questions: gen.questions,
    turns: [],
    itemFeedback: [],
    createdAt: '2026-12-26T00:00:00Z',
  });
  const file = new File(
    [
      JSON.stringify({
        format: 'echolearning-study',
        schemaVersion: 2,
        vocabulary: [],
        materials: [],
        history: [qaRec],
      }),
    ],
    'dyn-qa.json',
    { type: 'application/json' }
  );
  const parsed = await previewStudyBackup(file);
  assert.equal(parsed.history[0].qaReport?.questionCount, 1);
  assert.deepEqual(parsed.history[0].qaReport?.scopedSegmentIds, gen.scopedSegmentIds);
});
