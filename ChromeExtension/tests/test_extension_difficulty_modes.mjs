import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { evaluateAcousticsAndAlignmentBrowser } from '../src/services/acousticsBrowser.ts';
import {
  getExtensionSettings,
  updateExtensionSettings,
} from '../src/services/extensionDb.ts';
import { TRANSLATIONS, UI_LOCALES, getTranslations } from '../src/i18n/translations.ts';
import { normalizeShadowingDifficulty } from '../src/types.ts';

const DUMMY_ACOUSTICS = {
  isValidWav: true,
  isSilent: false,
  durationSec: 2.2,
  rmsDb: -20,
  energyDb: -20,
  energyDynamicRangeDb: 12,
  pauseCount: 0,
  silenceRatio: 0.15,
  voicedFrames: 24,
  f0StdHz: 20,
  f0StdSt: 2.1,
  f0MedianHz: 170,
  pitchContour: [165, 175, 170],
  peakClipRatio: 0,
  isClipped: false,
};

test('normalizeShadowingDifficulty migrates legacy easy/medium and defaults to regular', () => {
  assert.equal(normalizeShadowingDifficulty(undefined), 'regular');
  assert.equal(normalizeShadowingDifficulty(null), 'regular');
  assert.equal(normalizeShadowingDifficulty(''), 'regular');
  assert.equal(normalizeShadowingDifficulty('easy'), 'regular');
  assert.equal(normalizeShadowingDifficulty('regular'), 'regular');
  assert.equal(normalizeShadowingDifficulty('medium'), 'hard');
  assert.equal(normalizeShadowingDifficulty('hard'), 'hard');
});

test('acousticsBrowser integrates Hard Mode (Local Whisper) wordConfidences cleanly', () => {
  const hardReport = evaluateAcousticsAndAlignmentBrowser({
    targetText: 'Speaking clearly matters today.',
    recognizedText: 'Speaking clearly matters today',
    language: 'en',
    durationSec: 2.2,
    targetDurationSec: 2.2,
    acoustics: DUMMY_ACOUSTICS,
    uiLocale: 'en',
    difficulty: 'hard',
    wordConfidences: [
      { word: 'Speaking', probability: 0.94 },
      { word: 'clearly', probability: 0.32 },
      { word: 'matters', probability: 0.91 },
      { word: 'today', probability: 0.89 },
    ],
  });

  assert.equal(hardReport.difficulty, 'hard');
  assert.equal(hardReport.phonemeComparison, undefined);
  const wordDiff = hardReport.wordDiff;
  const uncertain = wordDiff.find((w) => w.word === 'clearly');
  assert.ok(uncertain, 'Expected "clearly" in wordDiff');
  assert.equal(uncertain.status, 'stt_uncertain');
  assert.ok(hardReport.metrics.uncertainSttCount >= 1);

  const regularReport = evaluateAcousticsAndAlignmentBrowser({
    targetText: 'Speaking clearly matters today.',
    recognizedText: 'Speaking clearly matters today',
    language: 'en',
    durationSec: 2.2,
    targetDurationSec: 2.2,
    acoustics: DUMMY_ACOUSTICS,
    uiLocale: 'en',
    difficulty: 'regular',
  });
  assert.equal(regularReport.difficulty, 'regular');
  assert.equal(regularReport.metrics.uncertainSttCount, 0);
});

test('shadowingDifficulty defaults to regular, migrates legacy easy/medium, and persists hard', async () => {
  const store = new Map();
  const prevLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  try {
    const initial = await getExtensionSettings();
    assert.equal(initial.shadowingDifficulty, 'regular');

    // Legacy 'easy' migrates to 'regular'
    store.set('echolearning_ext_shadowingDifficulty', JSON.stringify('easy'));
    const migratedEasy = await getExtensionSettings();
    assert.equal(migratedEasy.shadowingDifficulty, 'regular');

    // Legacy 'medium' migrates to 'hard'
    store.set('echolearning_ext_shadowingDifficulty', JSON.stringify('medium'));
    const migratedMedium = await getExtensionSettings();
    assert.equal(migratedMedium.shadowingDifficulty, 'hard');

    const reg = await updateExtensionSettings({ shadowingDifficulty: 'regular' });
    assert.equal(reg.shadowingDifficulty, 'regular');

    const hard = await updateExtensionSettings({ shadowingDifficulty: 'hard' });
    assert.equal(hard.shadowingDifficulty, 'hard');

    const reloaded = await getExtensionSettings();
    assert.equal(reloaded.shadowingDifficulty, 'hard');
  } finally {
    globalThis.localStorage = prevLocalStorage;
  }
});

test('4-language i18n covers Regular & Hard modes with zero zh-Hant Simplified leaks and zero Phoneme CTC leftovers', () => {
  const expectedShadowingKeys = [
    'difficultyLabel',
    'difficultyRegular',
    'difficultyHard',
    'difficultyRegularTag',
    'difficultyHardTag',
    'difficultyRegularDesc',
    'difficultyHardDesc',
    'modelDownloadTitleHard',
    'modelDownloadDescHard',
    'downloadAndActivate',
    'downloadingModelProgress',
    'readyOfflineBadge',
    'hfPermissionDenied',
    'modelLoadFailed',
    'localWhisperBadge',
    'localWhisperPlaceholder',
    'finalizingLocalWhisper',
    'reportDifficultyRegular',
    'reportDifficultyHard',
  ];

  const forbiddenLegacyKeys = [
    'difficultyEasy',
    'difficultyMedium',
    'difficultyEasyTag',
    'difficultyMediumTag',
    'difficultyEasyDesc',
    'difficultyMediumDesc',
    'modelDownloadTitleMedium',
    'modelDownloadDescMedium',
    'localPhonemeBadge',
    'localPhonemePlaceholder',
    'finalizingLocalPhoneme',
    'reportDifficultyEasy',
    'reportDifficultyMedium',
    'phonemeCardTitle',
    'phonemeAccuracyLabel',
    'phonemeTargetLabel',
    'phonemeSpokenLabel',
    'phonemeLegendGood',
    'phonemeLegendClose',
    'phonemeLegendMissed',
    'phonemePolishTitle',
    'phonemeHeardLabel',
    'phonemeExpectedLabel',
    'phonemeNotHeard',
    'phonemeAllGood',
    'showRawIpa',
    'hideRawIpa',
  ];

  const storageKeys = [
    'localModelsLabel',
    'clearLocalModelsBtn',
    'clearingLocalModels',
    'clearedLocalModelsNotice',
  ];

  const simplifiedOnlyRe = /[视频链词汇设麦风历记并发语简录师个为这们来时间关闭开启请点击选择检测试储备还汇导网页]/;

  for (const locale of UI_LOCALES) {
    const t = getTranslations(locale);
    for (const k of expectedShadowingKeys) {
      const val = t.shadowing[k];
      assert.ok(val, `Missing ${locale}.shadowing.${k}`);
      if (locale !== 'en' && typeof val === 'string') {
        assert.notEqual(val, TRANSLATIONS.en.shadowing[k]);
      }
      if (locale === 'zh-Hant' && typeof val === 'string') {
        assert.equal(simplifiedOnlyRe.test(val), false, `zh-Hant.shadowing.${k} leaked Simplified: ${val}`);
      }
      if (typeof val === 'string') {
        assert.equal(/wav2vec|phoneme ctc|音素\s*ctc|raw ipa/i.test(val), false, `Unexpected legacy CTC text in ${locale}.shadowing.${k}: ${val}`);
      }
    }
    for (const legacyKey of forbiddenLegacyKeys) {
      assert.equal(t.shadowing[legacyKey], undefined, `Legacy key ${locale}.shadowing.${legacyKey} must be removed`);
    }
    for (const k of storageKeys) {
      const val = t.storageCard[k];
      assert.ok(val, `Missing ${locale}.storageCard.${k}`);
      if (locale !== 'en' && typeof val === 'string') {
        assert.notEqual(val, TRANSLATIONS.en.storageCard[k]);
      }
      if (locale === 'zh-Hant' && typeof val === 'string') {
        assert.equal(simplifiedOnlyRe.test(val), false, `zh-Hant.storageCard.${k} leaked Simplified: ${val}`);
      }
    }
  }

  assert.equal(fs.existsSync(path.resolve('src/utils/phonetics.ts')), false);

  const workerSrc = fs.readFileSync(path.resolve('src/workers/localAsr.worker.ts'), 'utf8');
  assert.ok(workerSrc.includes('onnxruntime-web'));
  assert.ok(workerSrc.includes('SENSEVOICE_CACHE_NAME'));
  assert.ok(workerSrc.includes('runInferenceWithTensorDisposal'));
  assert.equal(/@huggingface\/transformers|AutoModelForCTC|AutoFeatureExtractor|wav2vec2|PhonemeRunner|HARD_MODEL_ID/.test(workerSrc), false);

  const studioSrc = fs.readFileSync(path.resolve('src/components/ShadowingStudio.tsx'), 'utf8');
  assert.equal(/startDemoTake|handleSimulateDemoTake|Start Demo Take|phonemeComparison/i.test(studioSrc), false);
});
