import assert from 'node:assert/strict';
import test from 'node:test';

import {
  LOCALE_LABELS,
  TRANSLATIONS,
  UI_LOCALES,
  getTranslations,
} from '../src/i18n/translations.ts';
import {
  getExtensionSettings,
  updateExtensionSettings,
} from '../src/services/extensionDb.ts';
import {
  computeDeterministicWordDiffBrowser,
  evaluateAcousticsAndAlignmentBrowser,
} from '../src/services/acousticsBrowser.ts';

function collectLeafEntries(obj, prefix = '') {
  const entries = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      entries.push(...collectLeafEntries(v, path));
    } else {
      entries.push([path, v]);
    }
  }
  return entries;
}

test('4-language translations cover every key without empty values or zh-Hant Simplified leaks', () => {
  assert.deepEqual([...UI_LOCALES], ['en', 'ja', 'zh-Hant', 'zh-Hans']);
  assert.equal(Object.keys(LOCALE_LABELS).length, 4);

  const enLeaves = collectLeafEntries(TRANSLATIONS.en);
  assert.ok(enLeaves.length >= 100, 'Expected comprehensive translation coverage');

  // Common Simplified-only characters that must never appear in Traditional Chinese (zh-Hant)
  const simplifiedOnlyRe = /[视频链词汇设麦风历记并发语简录师个为这们来时间关闭开启请点击选择检测试储备还汇导网页]/;

  for (const locale of UI_LOCALES) {
    const t = getTranslations(locale);
    const leaves = collectLeafEntries(t);
    assert.equal(
      leaves.length,
      enLeaves.length,
      `Locale ${locale} leaf count mismatch`
    );

    for (let i = 0; i < enLeaves.length; i += 1) {
      const [path, enVal] = enLeaves[i];
      const [locPath, locVal] = leaves[i];
      assert.equal(locPath, path);

      if (typeof enVal === 'function') {
        assert.equal(typeof locVal, 'function', `${locale}.${path} should be a function`);
        const sample = locVal(3, 12, 5);
        assert.equal(typeof sample, 'string');
        assert.ok(sample.trim().length > 0, `${locale}.${path} returned empty string`);
        if (locale === 'zh-Hant') {
          assert.equal(
            simplifiedOnlyRe.test(sample),
            false,
            `zh-Hant.${path} leaked Simplified character in: ${sample}`
          );
        }
      } else {
        assert.equal(typeof locVal, 'string', `${locale}.${path} should be a string`);
        assert.ok(locVal.trim().length > 0, `${locale}.${path} should be non-empty`);
        if (locale === 'zh-Hant') {
          assert.equal(
            simplifiedOnlyRe.test(locVal),
            false,
            `zh-Hant.${path} leaked Simplified character in: ${locVal}`
          );
        }
      }
    }

    if (locale !== 'en') {
      assert.notEqual(t.nav.studio, TRANSLATIONS.en.nav.studio);
      assert.notEqual(t.home.generateBtn, TRANSLATIONS.en.home.generateBtn);
      assert.notEqual(t.shadowing.recordYourself, TRANSLATIONS.en.shadowing.recordYourself);
      assert.notEqual(t.settings.strictLiteralTitle, TRANSLATIONS.en.settings.strictLiteralTitle);
      assert.notEqual(t.micSetup.allowMicBtn, TRANSLATIONS.en.micSetup.allowMicBtn);
      assert.notEqual(t.studio.drawerTabLabel, TRANSLATIONS.en.studio.drawerTabLabel);
    }
  }
});

test('strictLiteralAsr defaults to true and persists across updates', async () => {
  const store = new Map();
  const prevLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  try {
    const initial = await getExtensionSettings();
    assert.equal(initial.strictLiteralAsr, true);

    const disabled = await updateExtensionSettings({ strictLiteralAsr: false });
    assert.equal(disabled.strictLiteralAsr, false);

    const reloaded = await getExtensionSettings();
    assert.equal(reloaded.strictLiteralAsr, false);

    const reenabled = await updateExtensionSettings({ strictLiteralAsr: true });
    assert.equal(reenabled.strictLiteralAsr, true);
  } finally {
    globalThis.localStorage = prevLocalStorage;
  }
});

test('acoustics handles [unclear] tokens cleanly as stt_uncertain across all locales', () => {
  const expectedEnExplanations = {
    en: "Speech around 'clearly' was unclear or mumbled.",
    ja: '「clearly」付近の発音が不明瞭でした。',
    'zh-Hant': '「clearly」附近的發音含糊不清。',
    'zh-Hans': '「clearly」附近的发音含糊不清。',
  };
  const expectedJaExplanations = {
    en: "Speech around 'コーヒー' was unclear or mumbled.",
    ja: '「コーヒー」付近の発音が不明瞭でした。',
    'zh-Hant': '「コーヒー」附近的發音含糊不清。',
    'zh-Hans': '「コーヒー」附近的发音含糊不清。',
  };

  for (const uiLocale of UI_LOCALES) {
    const enBrowser = computeDeterministicWordDiffBrowser(
      'Speaking clearly matters today.',
      'Speaking [unclear] matters today',
      'en',
      uiLocale
    );
    const unclearToken = enBrowser.wordDiff.find((t) => t.word === '[unclear]');
    assert.ok(unclearToken, 'Expected [unclear] token to be preserved');
    assert.equal(unclearToken.status, 'stt_uncertain');
    assert.equal(unclearToken.expectedWord, 'clearly');
    assert.equal(unclearToken.explanation, expectedEnExplanations[uiLocale]);
    assert.equal(enBrowser.uncertainSttCount, 1);
    assert.equal(enBrowser.contentAccuracyEstimate, 75);

    const jaBrowser = computeDeterministicWordDiffBrowser(
      '毎朝コーヒーを飲みます。',
      '毎朝[unclear]を飲みます',
      'ja',
      uiLocale
    );
    const jaUnclear = jaBrowser.wordDiff.find((t) => t.word === '[unclear]');
    assert.ok(jaUnclear);
    assert.equal(jaUnclear.status, 'stt_uncertain');
    assert.equal(jaUnclear.expectedWord, 'コーヒー');
    assert.equal(jaUnclear.explanation, expectedJaExplanations[uiLocale]);
    assert.equal(jaBrowser.uncertainSttCount, 1);
    assert.equal(jaBrowser.contentAccuracyEstimate, 77.8);
  }

  // Full evaluation when entire utterance was [unclear] should never crash
  const dummyAcoustics = {
    isValidWav: true,
    isSilent: false,
    durationSec: 2.0,
    rmsDb: -22,
    energyDb: -22,
    energyDynamicRangeDb: 10,
    pauseCount: 0,
    silenceRatio: 0.2,
    voicedFrames: 20,
    f0StdHz: 18,
    f0StdSt: 1.8,
    f0MedianHz: 165,
    pitchContour: [160, 168, 165],
    peakClipRatio: 0,
    isClipped: false,
  };
  const bOnlyUnclear = evaluateAcousticsAndAlignmentBrowser({
    targetText: 'Speaking clearly matters.',
    recognizedText: '[unclear]',
    language: 'en',
    durationSec: 2.0,
    targetDurationSec: 2.0,
    acoustics: dummyAcoustics,
    uiLocale: 'zh-Hant',
  });
  assert.equal(bOnlyUnclear.assessmentStatus, 'scored');
  assert.equal(bOnlyUnclear.overallScore, 39.4);
  assert.equal(bOnlyUnclear.accuracyScore, 0);
  assert.equal(bOnlyUnclear.pronunciationScore, 30.9);
  assert.equal(bOnlyUnclear.fluencyScore, 56.3);
  assert.equal(bOnlyUnclear.prosodyScore, 94.2);
  assert.equal(bOnlyUnclear.metrics.omittedCount, 2);
  assert.equal(bOnlyUnclear.metrics.uncertainSttCount, 1);
  assert.equal(bOnlyUnclear.coachingSource, 'deterministic_baseline');
});
