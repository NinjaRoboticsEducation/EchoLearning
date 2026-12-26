import assert from 'node:assert/strict';
import test from 'node:test';

import {
  GeminiApiError,
  GeminiServiceUnavailableError,
  GeminiYouTubeError,
  withGeminiRetry,
} from '../src/services/geminiClient.ts';
import {
  buildMaterialFromExtractedCaptions,
  extractPlayerResponseFromText,
  mergeCaptionCuesToSegments,
  parseCaptionJson3,
  parseCaptionXml,
  selectBestCaptionTrack,
} from '../src/services/captionFallback.ts';
import {
  extractCaptionsWithInnertubeFallback,
} from '../src/services/captionParser.ts';
import {
  TRANSLATIONS,
  UI_LOCALES,
  getTranslations,
} from '../src/i18n/translations.ts';

test('withGeminiRetry retries exactly 4 times on HTTP 503 UNAVAILABLE and throws GeminiServiceUnavailableError', async () => {
  let attempts = 0;
  const retryEvents = [];
  const prevWarn = console.warn;
  const loggedWarns = [];
  console.warn = (...args) => {
    loggedWarns.push(args);
  };

  try {
    await assert.rejects(
      () =>
        withGeminiRetry(
          async () => {
            attempts += 1;
            const err = new Error(
              JSON.stringify({
                error: {
                  code: 503,
                  message:
                    'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.',
                  status: 'UNAVAILABLE',
                },
              })
            );
            err.status = 503;
            throw err;
          },
          4,
          5,
          (attempt, maxAttempts, status, waitMs) => {
            retryEvents.push({ attempt, maxAttempts, status, waitMs });
          }
        ),
      (err) => {
        assert.ok(err instanceof GeminiServiceUnavailableError);
        assert.ok(err instanceof GeminiApiError);
        assert.equal(err instanceof GeminiYouTubeError, false);
        assert.equal(err.statusCode, 503);
        assert.doesNotMatch(err.message, /private|unlisted|age-restricted/i);
        return true;
      }
    );

    assert.equal(attempts, 4);
    assert.deepEqual(
      retryEvents.map((e) => [e.attempt, e.maxAttempts, e.status]),
      [
        [2, 4, 503],
        [3, 4, 503],
        [4, 4, 503],
      ]
    );
    assert.ok(
      loggedWarns.some(
        (args) =>
          args[0] === '[EchoLearning Gemini]' &&
          args[1]?.status === 503
      )
    );
  } finally {
    console.warn = prevWarn;
  }
});

test('withGeminiRetry fixes 400 auth check and tightens GeminiYouTubeError regex', async () => {
  const prevError = console.error;
  console.error = () => {};

  try {
    // 1. Generic 400 INVALID_ARGUMENT without API_KEY must NOT be misclassified as auth failure
    await assert.rejects(
      () =>
        withGeminiRetry(
          async () => {
            const err = new Error('INVALID_ARGUMENT: Request payload too large');
            err.status = 400;
            throw err;
          },
          4,
          5
        ),
      (err) => {
        assert.ok(err instanceof GeminiApiError);
        assert.equal(err.statusCode, 400);
        assert.doesNotMatch(err.message, /authentication failed/i);
        return true;
      }
    );

    // 2. 400 with API key not valid MUST be classified as auth failure
    await assert.rejects(
      () =>
        withGeminiRetry(
          async () => {
            const err = new Error('API key not valid. Please pass a valid API key.');
            err.status = 400;
            throw err;
          },
          4,
          5
        ),
      (err) => {
        assert.ok(err instanceof GeminiApiError);
        assert.match(err.message, /authentication failed/i);
        return true;
      }
    );

    // 3. Actual private video error MUST throw GeminiYouTubeError
    await assert.rejects(
      () =>
        withGeminiRetry(
          async () => {
            const err = new Error('Cannot access this private video');
            err.status = 400;
            throw err;
          },
          4,
          5
        ),
      (err) => err instanceof GeminiYouTubeError
    );

    // 4. Browser withGeminiRetry also throws GeminiServiceUnavailableError on plain 503 UNAVAILABLE message
    let overloadAttempts = 0;
    const prevWarn = console.warn;
    console.warn = () => {};
    try {
      await assert.rejects(
        () =>
          withGeminiRetry(
            async () => {
              overloadAttempts += 1;
              const err = new Error('UNAVAILABLE: model overloaded');
              err.status = 503;
              throw err;
            },
            4,
            5
          ),
        (err) => {
          assert.ok(err instanceof GeminiServiceUnavailableError);
          assert.equal(err instanceof GeminiYouTubeError, false);
          assert.equal(err.statusCode, 503);
          return true;
        }
      );
    } finally {
      console.warn = prevWarn;
    }
    assert.equal(overloadAttempts, 4);
  } finally {
    console.error = prevError;
  }
});

test('parseCaptionJson3, parseCaptionXml, and mergeCaptionCuesToSegments produce monotonic 3-10s EN/JA segments', () => {
  const enJson3 = JSON.stringify({
    events: [
      { tStartMs: 0, dDurationMs: 1800, segs: [{ utf8: 'Good morning,\n' }] },
      { tStartMs: 1800, dDurationMs: 1900, segs: [{ utf8: 'welcome back to the show.' }] },
      { tStartMs: 3700, dDurationMs: 1500, segs: [{ utf8: '♪' }] },
      { tStartMs: 4200, dDurationMs: 2100, segs: [{ utf8: 'Today we will practice ' }] },
      { tStartMs: 6300, dDurationMs: 2200, segs: [{ utf8: 'natural rhythm and stress.' }] },
    ],
  });

  const enCues = parseCaptionJson3(enJson3);
  assert.equal(enCues.length, 4);
  assert.equal(enCues[0].text, 'Good morning,');

  const enSegments = mergeCaptionCuesToSegments(enCues, 'en', 'testEn12345');
  assert.equal(enSegments.length, 2);
  assert.equal(enSegments[0].text, 'Good morning, welcome back to the show.');
  assert.equal(enSegments[1].text, 'Today we will practice natural rhythm and stress.');
  for (let i = 0; i < enSegments.length; i += 1) {
    const seg = enSegments[i];
    const dur = seg.endTime - seg.startTime;
    assert.ok(dur >= 3 && dur <= 10, `Expected 3-10s segment duration, got ${dur}`);
    assert.ok(seg.tokens && seg.tokens.length > 0);
    if (i > 0) {
      assert.ok(seg.startTime >= enSegments[i - 1].endTime);
    }
  }

  const jaXml = [
    '<?xml version="1.0" encoding="utf-8" ?>',
    '<transcript>',
    '<text start="0.5" dur="2.1">おはようございます。</text>',
    '<text start="2.6" dur="2.2">今日も日本語の勉強を</text>',
    '<text start="4.8" dur="1.9">頑張りましょう。</text>',
    '<text start="7.0" dur="1.6">[音楽]</text>',
    '<text start="8.8" dur="2.0">発音とリズムを</text>',
    '<text start="10.8" dur="2.3">意識して話します。</text>',
    '</transcript>',
  ].join('');

  const jaCues = parseCaptionXml(jaXml);
  assert.equal(jaCues.length, 5);
  const jaSegments = mergeCaptionCuesToSegments(jaCues, 'ja', 'testJa12345');
  assert.ok(jaSegments.length >= 2);
  for (let i = 0; i < jaSegments.length; i += 1) {
    const seg = jaSegments[i];
    const dur = seg.endTime - seg.startTime;
    assert.ok(dur >= 3 && dur <= 10, `Expected 3-10s JA segment duration, got ${dur}`);
    assert.ok(seg.tokens && seg.tokens.length > 0);
    if (i > 0) {
      assert.ok(seg.startTime >= jaSegments[i - 1].endTime);
    }
  }
});

test('extractPlayerResponseFromText, selectBestCaptionTrack, and buildMaterialFromExtractedCaptions work end-to-end', async () => {
  const fakeHtml = `
    <html><head></head><body>
    <script>var ytInitialData = {"test":"ok"};</script>
    <script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"abcDEF12345","title":"Sample JA Talk","author":"Echo Host"},"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=abcDEF12345&lang=ja&kind=asr","languageCode":"ja","kind":"asr","name":{"simpleText":"Japanese (auto-generated)"}},{"baseUrl":"https://www.youtube.com/api/timedtext?v=abcDEF12345&lang=ja","languageCode":"ja","name":{"simpleText":"Japanese"}},{"baseUrl":"https://www.youtube.com/api/timedtext?v=abcDEF12345&lang=en","languageCode":"en","name":{"simpleText":"English"}}]}}};</script>
    </body></html>
  `;

  const playerResponse = extractPlayerResponseFromText(fakeHtml, 'abcDEF12345');
  assert.ok(playerResponse);
  const tracks = playerResponse.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  const bestJa = selectBestCaptionTrack(tracks, 'ja');
  assert.ok(bestJa);
  assert.equal(bestJa.language, 'ja');
  assert.equal(bestJa.isAutoGenerated, false);
  assert.equal(bestJa.trackName, 'Japanese');

  // Verify Flash-Lite failure gracefully falls back to tokenizeDeterministic
  const material = await buildMaterialFromExtractedCaptions({
    captions: {
      videoId: 'abcDEF12345',
      title: 'Sample JA Talk',
      channel: 'Echo Host',
      language: 'ja',
      isAutoGenerated: true,
      trackName: 'Japanese (auto-generated)',
      cues: [
        { startSec: 0, endSec: 2.0, text: '毎朝コーヒーを飲みます。' },
        { startSec: 2.0, endSec: 4.1, text: '日本語を勉強しています。' },
      ],
    },
    primaryModel: 'gemini-4-hydrogen',
    enrichWithFlashLite: true,
    enrichFn: async () => {
      throw new Error('503 Flash-Lite also busy');
    },
  });

  assert.equal(material.captionSource, 'youtube_asr');
  assert.match(material.captionNote, /script-generated YouTube/i);
  assert.match(material.captionNote, /gemini-4-hydrogen/);
  assert.ok(material.segments.length >= 1);
  assert.ok(material.segments[0].tokens && material.segments[0].tokens.length > 0);
});

test('4-language translations cover all new retry and subtitle fallback keys without zh-Hant Simplified leaks', () => {
  const simplifiedOnlyRe =
    /[视频链词汇设麦风历记并发语简录师个为这们来时间关闭开启请点击选择检测试储备还汇导网页]/;

  const newKeys = [
    'attemptProgress',
    'attemptBusyRetrying',
    'fallbackSwitchingNotice',
    'fallbackExtractingCaptions',
    'fallbackGeneratedBanner',
    'fallbackNoCaptionsError',
    'youtubeSubtitlesBadge',
  ];

  for (const locale of UI_LOCALES) {
    const t = getTranslations(locale);
    for (const key of newKeys) {
      const val = t.home[key];
      const rendered =
        typeof val === 'function' ? val(2, 4, 'gemini-4-hydrogen', 503) : val;
      assert.equal(typeof rendered, 'string');
      assert.ok(rendered.trim().length > 0, `${locale}.home.${key} must be non-empty`);
      if (locale !== 'en') {
        const enVal = TRANSLATIONS.en.home[key];
        const enRendered =
          typeof enVal === 'function' ? enVal(2, 4, 'gemini-4-hydrogen', 503) : enVal;
        assert.notEqual(rendered, enRendered, `${locale}.home.${key} must be localized`);
      }
      if (locale === 'zh-Hant') {
        assert.equal(
          simplifiedOnlyRe.test(rendered),
          false,
          `zh-Hant.home.${key} leaked Simplified character: ${rendered}`
        );
      }
    }
  }
});

test('extractCaptionsWithInnertubeFallback uses credentials omit and falls back ANDROID -> IOS', async () => {
  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    const clientName = body?.context?.client?.clientName;
    calls.push({ url: String(url), credentials: init.credentials, clientName });

    if (String(url).includes('/youtubei/v1/player')) {
      if (clientName === 'ANDROID') {
        // Simulate ANDROID returning empty captionTracks so IOS fallback triggers
        return new Response(
          JSON.stringify({
            videoDetails: { videoId: '5PRNGE_txQ4', title: 'Test JA' },
            captions: { playerCaptionsTracklistRenderer: { captionTracks: [] } },
          }),
          { status: 200 }
        );
      }
      if (clientName === 'IOS') {
        return new Response(
          JSON.stringify({
            videoDetails: { videoId: '5PRNGE_txQ4', title: 'Test JA', author: 'Echo' },
            captions: {
              playerCaptionsTracklistRenderer: {
                captionTracks: [
                  {
                    baseUrl: 'https://www.youtube.com/api/timedtext?v=5PRNGE_txQ4&lang=ja&kind=asr',
                    languageCode: 'ja',
                    kind: 'asr',
                  },
                ],
              },
            },
          }),
          { status: 200 }
        );
      }
    }

    // Timedtext json3 response
    return new Response(
      JSON.stringify({
        events: [{ tStartMs: 0, dDurationMs: 2500, segs: [{ utf8: 'こんにちは世界' }] }],
      }),
      { status: 200 }
    );
  };

  const extracted = await extractCaptionsWithInnertubeFallback({
    videoId: '5PRNGE_txQ4',
    preferredLanguage: 'ja',
    initialPlayerResponse: null,
    innertubeApiKey: 'TEST_KEY',
    credentials: 'include', // must be overridden to 'omit' for ANDROID/IOS mobile clients
    fetchImpl: fakeFetch,
  });

  assert.equal(extracted.language, 'ja');
  assert.equal(extracted.cues.length, 1);
  assert.equal(extracted.cues[0].text, 'こんにちは世界');

  const playerCalls = calls.filter((c) => c.url.includes('/youtubei/v1/player'));
  assert.deepEqual(
    playerCalls.map((c) => [c.clientName, c.credentials]),
    [
      ['ANDROID', 'omit'],
      ['IOS', 'omit'],
    ]
  );
  const timedtextCall = calls.find((c) => c.url.includes('/api/timedtext'));
  assert.ok(timedtextCall);
  assert.equal(timedtextCall.credentials, 'omit');
});
