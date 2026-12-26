import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildBalancedCaptionMaterial,
  buildLocalCaptionMaterial,
  formatTranscriptSourceTag,
  routeFetchTranscriptTiers,
} from '../src/services/captionFallback.ts';
import {
  DEFAULT_EXT_MODELS,
  getExtensionSettings,
  sanitizeModelOverrides,
  updateExtensionSettings,
} from '../src/services/extensionDb.ts';
import {
  chunkSegmentsWithOverlap,
  GeminiQuotaError,
  GeminiServiceUnavailableError,
  generateBalancedSubtitleChunksBrowser,
  isSameBaseLanguage,
  runWithSubtitleLite404Fallback,
  withGeminiRetry,
} from '../src/services/geminiClient.ts';
import { previewStudyBackup } from '../src/services/storage.ts';

function makeSegments(count, videoId = 'abcdefghijk') {
  return Array.from({ length: count }, (_, idx) => ({
    id: `seg-${videoId}-${idx}`,
    index: idx,
    startTime: idx * 3,
    endTime: idx * 3 + 2.8,
    text: `Sentence number ${idx}.`,
  }));
}

test('chunkSegmentsWithOverlap creates 10-15 cue windows with 1-2 overlap context cues and preserves IDs', () => {
  const segs = makeSegments(28);
  const windows = chunkSegmentsWithOverlap(segs, 12, 2);

  assert.equal(windows.length, 3);
  assert.equal(windows[0].beforeContext.length, 0);
  assert.equal(windows[0].targetCues.length, 12);
  assert.equal(windows[0].afterContext.length, 2);
  assert.equal(windows[0].afterContext[0].id, 'seg-abcdefghijk-12');

  assert.equal(windows[1].beforeContext.length, 2);
  assert.equal(windows[1].beforeContext[0].id, 'seg-abcdefghijk-10');
  assert.equal(windows[1].targetCues.length, 12);
  assert.equal(windows[1].afterContext.length, 2);

  assert.equal(windows[2].beforeContext.length, 2);
  assert.equal(windows[2].targetCues.length, 4);
  assert.equal(windows[2].afterContext.length, 0);

  // Flattened target IDs must match input segments 1:1 with exact timestamps
  const flatTargets = windows.flatMap((w) => w.targetCues);
  assert.equal(flatTargets.length, segs.length);
  for (let i = 0; i < segs.length; i += 1) {
    assert.equal(flatTargets[i].id, segs[i].id);
    assert.equal(flatTargets[i].startTime, segs[i].startTime);
    assert.equal(flatTargets[i].endTime, segs[i].endTime);
  }
});

test('429 fast retry stops after maxQuotaAttempts (2) instead of long 503 backoff', async () => {
  let calls = 0;
  const start = Date.now();
  await assert.rejects(
    () =>
      withGeminiRetry(
        async () => {
          calls += 1;
          const err = new Error('429 RESOURCE_EXHAUSTED');
          err.status = 429;
          throw err;
        },
        4,
        1500,
        undefined,
        { maxQuotaAttempts: 2 }
      ),
    (err) => err instanceof GeminiQuotaError
  );
  const elapsed = Date.now() - start;
  assert.equal(calls, 2);
  assert.ok(elapsed < 2500, `Expected fast 429 bailout (<2500ms), got ${elapsed}ms`);
});

test('routeFetchTranscriptTiers steps down High -> Balanced -> Local on HTTP 429', async () => {
  const stepDowns = [];
  const callOrder = [];

  const result = await routeFetchTranscriptTiers({
    requestedTier: 'high',
    isQuotaError: (err) => err instanceof GeminiQuotaError,
    isUnavailableError: (err) => err instanceof GeminiServiceUnavailableError,
    notices: {
      highToBalanced: 'High->Balanced',
      balancedToLocal: 'Offline Mode · Quota Reached',
    },
    onStepDown: (tier, notice) => stepDowns.push({ tier, notice }),
    runHigh: async () => {
      callOrder.push('high');
      throw new GeminiQuotaError('429 high');
    },
    runHigh503Fallback: async () => {
      callOrder.push('high503');
      throw new Error('should not run');
    },
    runBalanced: async (notice) => {
      callOrder.push(`balanced:${notice}`);
      throw new GeminiQuotaError('429 balanced');
    },
    runLocal: async (notice) => {
      callOrder.push(`local:${notice}`);
      return {
        translatorNeedsDownload: true,
        material: {
          videoId: 'abcdefghijk',
          title: 'Local Test',
          channel: 'Test',
          language: 'ja',
          level: 'Local Offline (JA)',
          durationSec: 20,
          captionSource: 'youtube_asr',
          captionNote: notice || '',
          segments: makeSegments(2),
        },
      };
    },
  });

  assert.deepEqual(callOrder, [
    'high',
    'balanced:High->Balanced',
    'local:Offline Mode · Quota Reached',
  ]);
  assert.deepEqual(stepDowns, [
    { tier: 'balanced', notice: 'High->Balanced' },
    { tier: 'local', notice: 'Offline Mode · Quota Reached' },
  ]);
  assert.equal(result.effectiveTier, 'local');
  assert.equal(result.downgradeNotice, 'Offline Mode · Quota Reached');
  assert.equal(result.translatorNeedsDownload, true);
});

test('routeFetchTranscriptTiers keeps 503 caption fallback on High tier', async () => {
  let ran503 = false;
  const result = await routeFetchTranscriptTiers({
    requestedTier: 'high',
    isQuotaError: (err) => err instanceof GeminiQuotaError,
    isUnavailableError: (err) => err instanceof GeminiServiceUnavailableError,
    notices: {
      highToBalanced: 'High->Balanced',
      balancedToLocal: 'Offline Mode · Quota Reached',
    },
    runHigh: async () => {
      throw new GeminiServiceUnavailableError('503 unavailable', 503);
    },
    runHigh503Fallback: async () => {
      ran503 = true;
      return {
        videoId: 'abcdefghijk',
        title: 'Fallback 503',
        channel: 'Test',
        language: 'en',
        level: 'YouTube Subtitles (EN)',
        durationSec: 15,
        captionSource: 'youtube_asr',
        captionNote: '503 fallback',
        segments: makeSegments(2),
      };
    },
    runBalanced: async () => {
      throw new Error('should not run');
    },
    runLocal: async () => {
      throw new Error('should not run');
    },
  });

  assert.equal(ran503, true);
  assert.equal(result.material.title, 'Fallback 503');
  assert.equal(result.downgradeNotice, undefined);
});

test('runWithSubtitleLite404Fallback falls back once from gemini-3.5-flash-lite to gemini-3.1-flash-lite', async () => {
  const modelsTried = [];
  const res = await runWithSubtitleLite404Fallback({
    primaryModel: 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-3.1-flash-lite',
    execute: async (model) => {
      modelsTried.push(model);
      if (model === 'gemini-3.5-flash-lite') {
        const err = new Error('404 NOT_FOUND');
        err.status = 404;
        throw err;
      }
      return '{"segments":[]}';
    },
  });

  assert.deepEqual(modelsTried, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
  assert.equal(res.used404Fallback, true);
  assert.equal(res.modelUsed, 'gemini-3.1-flash-lite');
});

test('generateBalancedSubtitleChunksBrowser and buildBalancedCaptionMaterial preserve IDs and timestamps', async () => {
  const captions = {
    videoId: 'abcdefghijk',
    title: 'Balanced JA Test',
    channel: 'Channel',
    language: 'ja',
    isAutoGenerated: true,
    cues: [
      { startSec: 0, endSec: 3.5, text: '今日はいい天気ですね。' },
      { startSec: 3.5, endSec: 7.2, text: '東京へいく予定です。' },
    ],
  };

  const modelsCalled = [];
  const built = await buildBalancedCaptionMaterial({
    captions,
    uiLocale: 'zh-Hant',
    _modelsOverride: {
      subtitleLite: 'gemini-3.5-flash-lite',
      dictionary: 'gemini-3.1-flash-lite',
    },
    _generateJsonOverride: async (model, prompt) => {
      modelsCalled.push(model);
      const jsonLine = prompt.split('\n').at(-1);
      const payload = JSON.parse(jsonLine);
      return JSON.stringify({
        segments: payload.targetCues.map((c, idx) => ({
          id: c.id,
          text: idx === 1 ? '東京へ行く予定です。' : c.text,
          furigana: idx === 1 ? '東京(とうきょう)へ行(い)く予定(よてい)です。' : '今日(きょう)はいい天気(てんき)ですね。',
          translation: idx === 1 ? '我計畫去東京。' : '今天天氣真好呢。',
        })),
      });
    },
  });

  assert.deepEqual(modelsCalled, ['gemini-3.5-flash-lite']);
  assert.equal(built.modelUsed, 'gemini-3.5-flash-lite');
  assert.equal(built.material.segments.length, 2);
  assert.equal(built.material.segments[0].startTime, 0);
  assert.equal(built.material.segments[1].text, '東京へ行く予定です。');
  assert.equal(
    built.material.translations?.['zh-Hant']?.[built.material.segments[1].id],
    '我計畫去東京。'
  );
  // Same-language skip check
  assert.equal(isSameBaseLanguage('en', 'en'), true);
  assert.equal(isSameBaseLanguage('ja', 'ja'), true);
  assert.equal(isSameBaseLanguage('ja', 'zh-Hant'), false);

  // Verify generateBalancedSubtitleChunksBrowser ignores hallucinated IDs
  const direct = await generateBalancedSubtitleChunksBrowser({
    segments: makeSegments(2),
    language: 'en',
    uiLocale: 'en',
    _generateJsonOverride: async () =>
      JSON.stringify({
        segments: [
          { id: 'seg-abcdefghijk-0', text: 'Corrected zero.', translation: 'Should be skipped' },
          { id: 'hallucinated-id', text: 'Bad cue' },
        ],
      }),
  });
  assert.equal(direct.refinedById.has('hallucinated-id'), false);
  assert.equal(direct.refinedById.get('seg-abcdefghijk-0')?.translation, undefined);
});

test('buildLocalCaptionMaterial makes 0 Gemini calls and surfaces translatorNeedsDownload', async () => {
  const prevFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('Local mode must not call network fetch!');
  };

  try {
    const res = await buildLocalCaptionMaterial({
      captions: {
        videoId: 'abcdefghijk',
        title: 'Local JA',
        channel: 'Local',
        language: 'ja',
        isAutoGenerated: true,
        cues: [{ startSec: 0, endSec: 3.5, text: '今日は晴れです。' }],
      },
      uiLocale: 'en',
      _nanoPromptFn: async () => null,
      _furiganaBatchFn: async (texts) =>
        texts.map((text) => ({
          text,
          furigana: '今日(きょう)は晴(は)れです。',
          rubyHtml: '<ruby>今日<rt>きょう</rt></ruby>は<ruby>晴<rt>は</rt></ruby>れです。',
          tokens: [{ surface: '今日', reading: 'きょう', isKanji: true }],
        })),
      _translateLocalFn: async () => ({
        translations: null,
        needsDownload: true,
        unavailable: false,
      }),
    });

    assert.equal(fetchCalls, 0);
    assert.equal(res.translatorNeedsDownload, true);
    assert.equal(res.material.segments[0].furigana, '今日(きょう)は晴(は)れです。');
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('extensionDb defaults subtitleLite to gemini-3.5-flash-lite without forced rewrite and persists v2 prefs', async () => {
  const store = new Map();
  const prevLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  try {
    assert.equal(DEFAULT_EXT_MODELS.subtitleLite, 'gemini-3.5-flash-lite');
    assert.equal(DEFAULT_EXT_MODELS.dictionary, 'gemini-3.1-flash-lite');
    assert.equal(sanitizeModelOverrides({ subtitleLite: 'gemini-3.5-flash-lite' }).subtitleLite, 'gemini-3.5-flash-lite');
    assert.equal(sanitizeModelOverrides({ dictionary: 'gemini-3.5-flash-lite' }).dictionary, 'gemini-3.5-flash-lite');

    const initial = await getExtensionSettings();
    assert.equal(initial.subtitleQualityTier, 'balanced');
    assert.equal(initial.showFurigana, true);
    assert.equal(initial.showTranslation, true);

    await updateExtensionSettings({
      subtitleQualityTier: 'local',
      showFurigana: false,
      showTranslation: false,
    });
    const updated = await getExtensionSettings();
    assert.equal(updated.subtitleQualityTier, 'local');
    assert.equal(updated.showFurigana, false);
    assert.equal(updated.showTranslation, false);
  } finally {
    globalThis.localStorage = prevLocalStorage;
  }
});

test('previewStudyBackup accepts optional translations, sessionKind, and qaReport backward-compatibly', async () => {
  const payload = {
    format: 'echolearning-study',
    schemaVersion: 2,
    vocabulary: [],
    history: [
      {
        id: 'rep-1',
        videoId: 'abcdefghijk',
        videoTitle: 'Demo',
        language: 'ja',
        mode: 'listen_repeat',
        createdAt: '2026-12-25T00:00:00Z',
        targetText: 'こんにちは',
        recognizedTranscript: 'こんにちは',
        overallScore: 95,
        segmentIds: ['seg-abcdefghijk-0'],
        dimensions: { contentAccuracy: 100, pronunciation: 95, fluency: 90, prosody: 92 },
        metrics: {
          speechRateValue: 300,
          targetRateValue: 300,
          durationSec: 2,
          targetDurationSec: 2,
          omittedCount: 0,
          substitutedCount: 0,
          uncertainSttCount: 0,
        },
        scoreExplanation: 'Great',
        wordDiff: [{ word: 'こんにちは', status: 'correct' }],
        pronunciationFeedback: [],
        improvementSuggestions: [],
        sessionKind: 'qa_only',
        qaReport: {
          id: 'qa-1',
          videoId: 'abcdefghijk',
          videoTitle: 'Demo',
          language: 'ja',
          uiLocale: 'zh-Hant',
          questionCount: 5,
          sourceTier: 'cloud',
          overallScore: 88,
          weightsApplied: {
            comprehensionRecall: 0.375,
            accuracyCompleteness: 0.375,
            expressionGrammarPhrasing: 0.25,
            confidenceFluency: 0,
          },
          pillars: {
            comprehensionRecall: 90,
            accuracyCompleteness: 88,
            expressionGrammarPhrasing: 85,
            confidenceFluency: null,
          },
          summary: 'Nice work',
          questions: [],
          turns: [],
          itemFeedback: [],
          createdAt: '2026-12-25T00:00:00Z',
        },
      },
    ],
    materials: [
      {
        videoId: 'abcdefghijk',
        title: 'Demo',
        channel: 'Echo',
        language: 'ja',
        level: 'N3',
        durationSec: 10,
        captionSource: 'youtube_asr',
        captionNote: 'ok',
        translations: {
          'zh-Hant': { 'seg-abcdefghijk-0': '你好' },
        },
        segments: [{ id: 'seg-abcdefghijk-0', index: 0, startTime: 0, endTime: 3, text: 'こんにちは' }],
      },
    ],
  };

  const file = new File([JSON.stringify(payload)], 'backup.json', { type: 'application/json' });
  const parsed = await previewStudyBackup(file);
  assert.equal(parsed.materials[0].translations?.['zh-Hant']?.['seg-abcdefghijk-0'], '你好');
  assert.equal(parsed.history[0].sessionKind, 'qa_only');
  assert.equal(parsed.history[0].qaReport?.overallScore, 88);
});

test('model-name source tags, legacy formatTranscriptSourceTag mapping, and medium-only thinking lock work cleanly', async () => {
  // New Balanced material uses exact model name + (LANG)
  const bal = await buildBalancedCaptionMaterial({
    captions: {
      videoId: 'abcdefghijk',
      title: 'Tag Test',
      channel: 'Chan',
      language: 'ja',
      isAutoGenerated: true,
      cues: [{ startSec: 0, endSec: 3.5, text: 'こんにちは。' }],
    },
    uiLocale: 'en',
    _modelsOverride: {
      subtitleLite: 'gemini-3.5-flash-lite',
      dictionary: 'gemini-3.1-flash-lite',
    },
    _generateJsonOverride: async () =>
      JSON.stringify({ segments: [{ id: 'seg-abcdefghijk-0', text: 'こんにちは。' }] }),
  });
  assert.equal(bal.material.level, 'gemini-3.5-flash-lite (JA)');

  // New Local material uses YouTube Subtitle (EN/JA)
  const loc = await buildLocalCaptionMaterial({
    captions: {
      videoId: 'abcdefghijk',
      title: 'Local EN',
      channel: 'Chan',
      language: 'en',
      isAutoGenerated: true,
      cues: [{ startSec: 0, endSec: 3.5, text: 'Hello everyone.' }],
    },
    uiLocale: 'ja',
    _nanoPromptFn: async () => null,
    _translateLocalFn: async () => ({ translations: null, needsDownload: false, unavailable: true }),
  });
  assert.equal(loc.material.level, 'YouTube Subtitle (EN)');

  // Legacy label display mapping
  assert.equal(formatTranscriptSourceTag('Balanced Subtitles (JA)', 'ja'), 'gemini-3.5-flash-lite (JA)');
  assert.equal(formatTranscriptSourceTag('Balanced Subtitles (EN)', 'en'), 'gemini-3.5-flash-lite (EN)');
  assert.equal(formatTranscriptSourceTag('Local Offline (JA)', 'ja'), 'YouTube Subtitle (JA)');
  assert.equal(formatTranscriptSourceTag('YouTube Subtitles (EN)', 'en'), 'YouTube Subtitle (EN)');
  assert.equal(
    formatTranscriptSourceTag('gemini-4-hydrogen medium thinking (JA)', 'ja'),
    'gemini-4-hydrogen medium thinking (JA)'
  );
  assert.equal(formatTranscriptSourceTag('Demo Lesson (JLPT N3)', 'ja'), 'Demo Lesson (JLPT N3)');

  // Medium-only thinking lock in extensionDb
  const store = new Map();
  const prevLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  try {
    store.set('echolearning_ext_youtubeThinkingLevel', JSON.stringify('high'));
    const s1 = await getExtensionSettings();
    assert.equal(s1.youtubeThinkingLevel, 'medium');
    const s2 = await updateExtensionSettings({ youtubeThinkingLevel: 'high' });
    assert.equal(s2.youtubeThinkingLevel, 'medium');
  } finally {
    globalThis.localStorage = prevLocalStorage;
  }
});

test('Balanced mode steps down to Local on 503 after retries naming gemini-3.5-flash-lite, and NoYouTubeCaptionsError never blames gemini-4-hydrogen', async () => {
  const stepDowns = [];
  const res503 = await routeFetchTranscriptTiers({
    requestedTier: 'balanced',
    isQuotaError: (err) => err instanceof GeminiQuotaError,
    isUnavailableError: (err) => err instanceof GeminiServiceUnavailableError,
    notices: {
      highToBalanced: 'High->Balanced',
      balancedToLocal: 'Offline Mode · Quota Reached',
      balancedUnavailableToLocal: 'gemini-3.5-flash-lite was temporarily unavailable after 4 attempts — switched to YouTube Subtitle (local offline).',
    },
    onStepDown: (tier, notice) => stepDowns.push({ tier, notice }),
    runHigh: async () => {
      throw new Error('should not run high');
    },
    runHigh503Fallback: async () => {
      throw new Error('should not run high503');
    },
    runBalanced: async () => {
      throw new GeminiServiceUnavailableError('503 on gemini-3.5-flash-lite', 503);
    },
    runLocal: async (notice) => ({
      translatorNeedsDownload: false,
      material: {
        videoId: '5PRNGE_txQ4',
        title: 'Local Fallback',
        channel: 'Echo',
        language: 'ja',
        level: 'YouTube Subtitle (JA)',
        durationSec: 20,
        captionSource: 'youtube_asr',
        captionNote: notice || '',
        segments: makeSegments(2, '5PRNGE_txQ4'),
      },
    }),
  });

  assert.equal(res503.effectiveTier, 'local');
  assert.match(res503.downgradeNotice || '', /gemini-3\.5-flash-lite/);
  assert.doesNotMatch(res503.downgradeNotice || '', /gemini-4-hydrogen/);
  assert.equal(stepDowns[0]?.tier, 'local');

  // Verify NoYouTubeCaptionsError copy does not blame gemini-4-hydrogen across all 4 locales
  const { getTranslations, UI_LOCALES } = await import('../src/i18n/translations.ts');
  for (const loc of UI_LOCALES) {
    const t = getTranslations(loc);
    assert.doesNotMatch(t.home.noCaptionsExtractedError, /gemini-4-hydrogen/);
    assert.match(t.home.balancedUnavailableFallback('gemini-3.5-flash-lite'), /gemini-3\.5-flash-lite/);
  }
});
