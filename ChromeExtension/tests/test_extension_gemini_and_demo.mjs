import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEMO_EN_MATERIAL,
  DEMO_JA_MATERIAL,
  lookupDemoDictionaryEntry,
} from '../src/services/demoLesson.ts';
import {
  DEFAULT_EXT_MODELS,
  maskApiKey,
  sanitizeModelOverrides,
} from '../src/services/extensionDb.ts';
import {
  extractYouTubeIdBrowser,
  parseInlineFuriganaTokens,
  tokenizeDeterministic,
  uint8ToBase64,
  base64ToUint8,
} from '../src/services/geminiClient.ts';

test('geminiClient YouTube ID parser handles standard, shorts, live, and youtu.be URLs', () => {
  assert.equal(extractYouTubeIdBrowser('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeIdBrowser('https://youtu.be/dQw4w9WgXcQ?t=12'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeIdBrowser('https://www.youtube.com/shorts/abcdefghijk'), 'abcdefghijk');
  assert.equal(extractYouTubeIdBrowser('https://www.youtube.com/live/12345678901'), '12345678901');
  assert.equal(extractYouTubeIdBrowser('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
});

test('geminiClient furigana and deterministic tokenizers produce valid tokens', () => {
  const jaTokens = parseInlineFuriganaTokens(
    '日本語(にほんご)を勉強(べんきょう)します。',
    '日本語を勉強します。'
  );
  assert.equal(jaTokens[0].surface, '日本語');
  assert.equal(jaTokens[0].reading, 'にほんご');
  assert.equal(jaTokens[0].isKanji, true);

  const enTokens = tokenizeDeterministic("Hello, world! It's working.", 'en');
  assert.ok(enTokens.some((t) => t.surface === "It's"));
});

test('base64 helpers round-trip binary bytes without Node Buffer', () => {
  const original = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
  const b64 = uint8ToBase64(original);
  const decoded = base64ToUint8(b64);
  assert.deepEqual(decoded, original);
});

test('extensionDb model sanitization and key masking work cleanly', () => {
  const sanitized = sanitizeModelOverrides({
    youtube: 'gemini-4-hydrogen',
    subtitleLite: 'gemini-3.5-flash-lite',
    liveAsr: 'bad model with spaces',
  });
  assert.equal(sanitized.subtitleLite, 'gemini-3.5-flash-lite');
  assert.equal(sanitized.dictionary, 'gemini-3.1-flash-lite');
  assert.equal(sanitized.liveAsr, DEFAULT_EXT_MODELS.liveAsr);
  assert.equal(maskApiKey('AIzaSyABCDEF123456'), 'AIzaSy••••••3456');

  // Verify explicit gemini-3.5-flash-lite is no longer forcibly rewritten
  const custom = sanitizeModelOverrides({ dictionary: 'gemini-3.5-flash-lite' });
  assert.equal(custom.dictionary, 'gemini-3.5-flash-lite');
});

test('demoLesson provides offline EN + JA lessons and dictionary entries', () => {
  assert.equal(DEMO_JA_MATERIAL.segments.length, 4);
  assert.equal(DEMO_EN_MATERIAL.segments.length, 4);
  const jaEntry = lookupDemoDictionaryEntry('発音', 'ja', 'en');
  assert.ok(jaEntry);
  assert.equal(jaEntry.reading, 'はつおん');

  const enEntry = lookupDemoDictionaryEntry('rhythm', 'en', 'zh-Hant');
  assert.ok(enEntry);
  assert.equal(enEntry.ipa, '/ˈrɪðəm/');
  assert.equal(enEntry.uiLocale, 'zh-Hant');
});
