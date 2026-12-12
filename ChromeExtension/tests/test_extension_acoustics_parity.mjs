import assert from 'node:assert/strict';
import test from 'node:test';

import {
  analyzeWavAcousticsBrowser,
  evaluateAcousticsAndAlignmentBrowser,
} from '../src/services/acousticsBrowser.ts';

function buildPcm16MonoWav(samples, sampleRate = 16000) {
  const dataSize = samples.length * 2;
  const buf = new Uint8Array(44 + dataSize);
  const view = new DataView(buf.buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      buf[offset + i] = str.charCodeAt(i);
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(44 + i * 2, samples[i], true);
  }
  return buf;
}

function generateVoicedToneSamples({
  durationSec = 2.4,
  sampleRate = 16000,
  baseHz = 165,
  vibratoHz = 25,
  amplitude = 9500,
  insertPause = false,
}) {
  const total = Math.round(durationSec * sampleRate);
  const samples = new Int16Array(total);
  let phase = 0;
  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    if (insertPause && t >= 1.0 && t <= 1.4) {
      samples[i] = 0;
      continue;
    }
    const instHz = baseHz + Math.sin(2 * Math.PI * 1.6 * t) * vibratoHz;
    phase += (2 * Math.PI * instHz) / sampleRate;
    const harmonic = 0.72 * Math.sin(phase) + 0.28 * Math.sin(2 * phase);
    samples[i] = Math.max(-32767, Math.min(32767, Math.round(harmonic * amplitude)));
  }
  return samples;
}

test('acousticsBrowser matches golden parity on voiced EN WAV with self-repair', () => {
  const wavBytes = buildPcm16MonoWav(
    generateVoicedToneSamples({ durationSec: 2.5, baseHz: 150, vibratoHz: 22, insertPause: true })
  );

  const browserAcoustics = analyzeWavAcousticsBrowser(wavBytes);
  assert.equal(browserAcoustics.isValidWav, true);
  assert.equal(browserAcoustics.isSilent, false);
  assert.equal(browserAcoustics.durationSec, 2.5);
  assert.equal(browserAcoustics.rmsDb, -16);
  assert.equal(browserAcoustics.energyDb, -16);
  assert.equal(browserAcoustics.energyDynamicRangeDb, 0.2);
  assert.equal(browserAcoustics.pauseCount, 1);
  assert.equal(browserAcoustics.silenceRatio, 0.16);
  assert.equal(browserAcoustics.voicedFrames, 105);
  assert.equal(browserAcoustics.f0StdHz, 16.56);
  assert.equal(browserAcoustics.f0StdSt, 2.01);
  assert.equal(browserAcoustics.f0MedianHz, 150.9);
  assert.equal(browserAcoustics.peakClipRatio, 0);
  assert.equal(browserAcoustics.isClipped, false);
  assert.equal(browserAcoustics.pitchContour.length, 105);
  assert.deepEqual(browserAcoustics.pitchContour.slice(0, 4), [153.8, 158.4, 163.3, 166.7]);

  const browserReport = evaluateAcousticsAndAlignmentBrowser({
    targetText: 'Speaking clearly is mostly about steady rhythm.',
    recognizedText: 'Speaking cle clearly is mostly about steady rhythm',
    language: 'en',
    durationSec: browserAcoustics.durationSec,
    targetDurationSec: 2.4,
    acoustics: browserAcoustics,
    mode: 'listen_repeat',
    uiLocale: 'en',
  });

  assert.equal(browserReport.assessmentStatus, 'scored');
  assert.equal(browserReport.hardGateTriggered, false);
  assert.equal(browserReport.overallScore, 93.4);
  assert.equal(browserReport.accuracyScore, 100);
  assert.equal(browserReport.pronunciationScore, 100);
  assert.equal(browserReport.fluencyScore, 77);
  assert.equal(browserReport.prosodyScore, 89.9);
  assert.equal(browserReport.speechRateValue, 228.6);
  assert.equal(browserReport.targetRateValue, 175);
  assert.equal(browserReport.speechRateUnit, 'wpm');
  assert.equal(browserReport.coachingSource, 'deterministic_baseline');
  assert.deepEqual(browserReport.dimensions, {
    contentAccuracy: 100,
    pronunciation: 100,
    fluency: 77,
    prosody: 89.9,
  });
  assert.deepEqual(browserReport.metrics, {
    speechRateValue: 228.6,
    targetRateValue: 175,
    speechRateUnit: 'wpm',
    durationSec: 2.5,
    targetDurationSec: 2.4,
    omittedCount: 0,
    substitutedCount: 0,
    uncertainSttCount: 0,
  });
  assert.deepEqual(browserReport.wordDiff, [
    { word: 'Speaking', status: 'correct' },
    { word: 'cle', status: 'self_repair', explanation: "Natural self-repair before 'clearly'." },
    { word: 'clearly', status: 'correct' },
    { word: 'is', status: 'correct' },
    { word: 'mostly', status: 'correct' },
    { word: 'about', status: 'correct' },
    { word: 'steady', status: 'correct' },
    { word: 'rhythm', status: 'correct' },
  ]);
});

test('acousticsBrowser matches golden parity on voiced JA WAV with ja locale', () => {
  const wavBytes = buildPcm16MonoWav(
    generateVoicedToneSamples({ durationSec: 2.2, baseHz: 210, vibratoHz: 32, amplitude: 11000 })
  );

  const browserAcoustics = analyzeWavAcousticsBrowser(wavBytes);
  assert.equal(browserAcoustics.isValidWav, true);
  assert.equal(browserAcoustics.isSilent, false);
  assert.equal(browserAcoustics.durationSec, 2.2);
  assert.equal(browserAcoustics.rmsDb, -14.7);
  assert.equal(browserAcoustics.energyDb, -14.7);
  assert.equal(browserAcoustics.energyDynamicRangeDb, 0.1);
  assert.equal(browserAcoustics.pauseCount, 0);
  assert.equal(browserAcoustics.silenceRatio, 0);
  assert.equal(browserAcoustics.voicedFrames, 109);
  assert.equal(browserAcoustics.f0StdHz, 28.8);
  assert.equal(browserAcoustics.f0StdSt, 2.78);
  assert.equal(browserAcoustics.f0MedianHz, 213.3);
  assert.equal(browserAcoustics.isClipped, false);
  assert.equal(browserAcoustics.pitchContour.length, 109);
  assert.deepEqual(browserAcoustics.pitchContour.slice(0, 4), [216.2, 222.2, 228.6, 231.9]);

  const browserReport = evaluateAcousticsAndAlignmentBrowser({
    targetText: '毎朝、コーヒーを飲みながらニュースを聞きます。',
    recognizedText: '毎朝コーヒーを飲みながらニュースを聞きます',
    language: 'ja',
    durationSec: browserAcoustics.durationSec,
    targetDurationSec: 2.1,
    acoustics: browserAcoustics,
    mode: 'simultaneous',
    uiLocale: 'ja',
  });

  assert.equal(browserReport.assessmentStatus, 'scored');
  assert.equal(browserReport.hardGateTriggered, false);
  assert.equal(browserReport.uiLocale, 'ja');
  assert.equal(browserReport.overallScore, 96.5);
  assert.equal(browserReport.speechRateUnit, 'moras/min');
  assert.equal(browserReport.speechRateValue, 627.3);
  assert.equal(browserReport.targetRateValue, 657.1);
  assert.deepEqual(browserReport.dimensions, {
    contentAccuracy: 100,
    pronunciation: 100,
    fluency: 96.6,
    prosody: 90,
  });
  assert.equal(browserReport.wordDiff.length, 10);
});

test('acousticsBrowser matches golden parity on silent, short, clipped, and corrupt WAV hard gates', () => {
  // 1. Silent WAV
  const silentBytes = buildPcm16MonoWav(new Int16Array(16000 * 2));
  assert.deepEqual(analyzeWavAcousticsBrowser(silentBytes), {
    isValidWav: true,
    isSilent: true,
    durationSec: 2,
    rmsDb: -120,
    energyDb: -120,
    energyDynamicRangeDb: 0,
    pauseCount: 0,
    silenceRatio: 1,
    voicedFrames: 0,
    f0StdHz: 0,
    f0StdSt: 0,
    f0MedianHz: 0,
    pitchContour: [],
    peakClipRatio: 0,
    isClipped: false,
  });

  // 2. Clipped WAV
  const clippedSamples = generateVoicedToneSamples({ durationSec: 1.8, amplitude: 52000 });
  const clippedBytes = buildPcm16MonoWav(clippedSamples);
  const bClip = analyzeWavAcousticsBrowser(clippedBytes);
  assert.equal(bClip.isValidWav, true);
  assert.equal(bClip.isSilent, false);
  assert.equal(bClip.durationSec, 1.8);
  assert.equal(bClip.rmsDb, -2.7);
  assert.equal(bClip.voicedFrames, 89);
  assert.equal(bClip.f0StdHz, 29.42);
  assert.equal(bClip.f0StdSt, 4.19);
  assert.equal(bClip.f0MedianHz, 158.4);
  assert.equal(bClip.peakClipRatio, 0.376);
  assert.equal(bClip.isClipped, true);

  // 3. Corrupt WAV
  const badBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(analyzeWavAcousticsBrowser(badBytes), {
    isValidWav: false,
    isSilent: true,
    durationSec: 0,
    rmsDb: -90,
    energyDb: -90,
    energyDynamicRangeDb: 0,
    pauseCount: 0,
    silenceRatio: 1,
    voicedFrames: 0,
    f0StdHz: 0,
    f0StdSt: 0,
    f0MedianHz: 0,
    pitchContour: [],
    peakClipRatio: 0,
    isClipped: false,
    error: 'WAV buffer too short.',
  });

  // 4. Hallucination gate parity
  const bHall = evaluateAcousticsAndAlignmentBrowser({
    targetText: 'Speaking clearly is mostly about steady rhythm.',
    recognizedText: 'thank you for watching',
    language: 'en',
    durationSec: 1.8,
    targetDurationSec: 2.0,
    acoustics: bClip,
    uiLocale: 'zh-Hant',
  });
  assert.equal(bHall.assessmentStatus, 'hallucination_filtered');
  assert.equal(bHall.hardGateTriggered, true);
  assert.equal(bHall.uiLocale, 'zh-Hant');
  assert.equal(bHall.overallScore, 0);
  assert.equal(bHall.coachingSource, 'hard_gate');
  assert.equal(bHall.metrics.omittedCount, 7);
  assert.ok(bHall.wordDiff.every((t) => t.status === 'omitted'));
});
