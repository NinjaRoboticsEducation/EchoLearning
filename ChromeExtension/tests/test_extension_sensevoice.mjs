import assert from 'node:assert/strict';
import test from 'node:test';

import { MAX_SESSION_ROLLOVERS, getRolloverBackoffMs } from '../src/services/liveAsrClient.ts';
import {
  applyCmvnInPlace,
  buildSenseVoiceControlIds,
  decodeSenseVoiceCtc,
  extractSenseVoiceFeatures,
  LFR_DIM,
  parseAmMvn,
  SENSEVOICE_LANGUAGE_IDS,
  SENSEVOICE_TEXTNORM_WOITN_ID,
  splitPcmByVad,
} from '../src/services/senseVoiceFrontend.ts';
import {
  createSerializedRunner,
  runInferenceWithTensorDisposal,
} from '../src/workers/localAsr.worker.ts';

function makeSyntheticSpeech(durationSec, sampleRate = 16000) {
  const len = Math.round(durationSec * sampleRate);
  const pcm = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    // Voiced bursts with quiet gaps every 4 seconds
    const t = i / sampleRate;
    const mod = (t % 4) < 3.2 ? 0.35 : 0.002;
    pcm[i] = mod * Math.sin(2 * Math.PI * 220 * t) + mod * 0.4 * Math.sin(2 * Math.PI * 440 * t);
  }
  return pcm;
}

test('extractSenseVoiceFeatures produces finite [T_lfr, 560] matrix and parses am.mvn CMVN', () => {
  const shiftArr = new Array(LFR_DIM).fill(-1.5);
  const scaleArr = new Array(LFR_DIM).fill(0.2);
  const mvnText = [
    '<Nnet>',
    '<Splice> 560 560',
    `<AddShift> 560 560`,
    `<LearnRateCoef> 0 [ ${shiftArr.join(' ')} ]`,
    `<Rescale> 560 560`,
    `<LearnRateCoef> 0 [ ${scaleArr.join(' ')} ]`,
    '</Nnet>',
  ].join('\n');

  const cmvn = parseAmMvn(mvnText);
  assert.equal(cmvn.shift.length, 560);
  assert.equal(cmvn.scale.length, 560);

  const pcm = makeSyntheticSpeech(1.5);
  const feat = extractSenseVoiceFeatures(pcm, cmvn);
  assert.equal(feat.featDim, 560);
  assert.ok(feat.numFrames > 10);
  assert.equal(feat.data.length, feat.numFrames * 560);
  for (let i = 0; i < feat.data.length; i += 1) {
    assert.ok(Number.isFinite(feat.data[i]), `Feature value at ${i} must be finite`);
  }

  const tiny = Float32Array.from([10, 20, ...new Array(558).fill(0)]);
  applyCmvnInPlace(tiny, 1, 560, cmvn);
  assert.ok(Math.abs(tiny[0] - (10 - 1.5) * 0.2) < 1e-4);
  assert.ok(Math.abs(tiny[1] - (20 - 1.5) * 0.2) < 1e-4);
});

test('buildSenseVoiceControlIds strictly locks en/ja and sets woitn=15', () => {
  const en = buildSenseVoiceControlIds('en');
  assert.equal(en.languageId, SENSEVOICE_LANGUAGE_IDS.en);
  assert.equal(en.languageId, 4);
  assert.equal(en.textnormId, SENSEVOICE_TEXTNORM_WOITN_ID);
  assert.equal(en.textnormId, 15);

  const ja = buildSenseVoiceControlIds('ja');
  assert.equal(ja.languageId, SENSEVOICE_LANGUAGE_IDS.ja);
  assert.equal(ja.languageId, 11);
  assert.equal(ja.textnormId, 15);
});

test('decodeSenseVoiceCtc collapses blanks/repeats, strips tags, and returns peak softmax confidences in [0, 1]', () => {
  const vocab = ['<unk>', '<|en|>', '<|woitn|>', '▁hello', '▁wor', 'ld', '今日', 'は'];
  const vocabSize = vocab.length;
  // Frames: <|en|>, <|woitn|>, blank, ▁hello, ▁hello, blank, ▁wor, ld, blank
  const frameIds = [1, 2, 0, 3, 3, 0, 4, 5, 0];
  const logits = new Float32Array(frameIds.length * vocabSize).fill(-2);
  frameIds.forEach((id, t) => {
    logits[t * vocabSize + id] = 6.0;
  });

  const enRes = decodeSenseVoiceCtc({
    logits,
    numFrames: frameIds.length,
    vocabSize,
    tokens: vocab,
    language: 'en',
  });
  assert.equal(enRes.text, 'hello world');
  assert.equal(enRes.wordConfidences.length, 2);
  assert.equal(enRes.wordConfidences[0].word, 'hello');
  assert.equal(enRes.wordConfidences[1].word, 'world');
  for (const w of enRes.wordConfidences) {
    assert.ok(w.probability >= 0 && w.probability <= 1);
    assert.ok(w.probability > 0.9);
  }
  assert.ok(enRes.meanConfidence !== null && enRes.meanConfidence > 0.9);

  // Japanese decoding concatenates cleanly without spaces
  const jaIds = [6, 6, 0, 7];
  const jaLogits = new Float32Array(jaIds.length * vocabSize).fill(-2);
  jaIds.forEach((id, t) => {
    jaLogits[t * vocabSize + id] = 5.0;
  });
  const jaRes = decodeSenseVoiceCtc({
    logits: jaLogits,
    numFrames: jaIds.length,
    vocabSize,
    tokens: vocab,
    language: 'ja',
  });
  assert.equal(jaRes.text, '今日は');
  assert.equal(jaRes.wordConfidences.length, 2);
});

test('splitPcmByVad keeps every chunk <= 25s on a 65s recording', () => {
  const longPcm = makeSyntheticSpeech(65);
  const chunks = splitPcmByVad(longPcm, {
    sampleRate: 16000,
    targetChunkSec: 20,
    maxChunkSec: 25,
  });
  assert.ok(chunks.length >= 3);
  for (const ch of chunks) {
    const durSec = ch.samples.length / 16000;
    assert.ok(durSec <= 25.001, `Chunk exceeded 25s hard cap: ${durSec.toFixed(2)}s`);
    assert.ok(durSec > 0.5);
  }
});

test('100-chunk (~33 min) SenseVoice inference stress test disposes every input and output tensor', async () => {
  const cmvn = {
    shift: new Float32Array(LFR_DIM).fill(0),
    scale: new Float32Array(LFR_DIM).fill(1),
  };
  const vocab = ['<unk>', '▁ok'];
  const smallChunk = makeSyntheticSpeech(0.5); // fast synthetic payload executed 100 times

  let liveInputs = 0;
  let liveOutputs = 0;
  let disposedInputs = 0;
  let disposedOutputs = 0;
  let sawBadControl = false;

  const mockSession = {
    async run(feeds) {
      if (feeds.language.data[0] !== 4 || feeds.textnorm.data[0] !== 15) {
        sawBadControl = true;
      }
      liveOutputs += 2;
      const logits = new Float32Array(2 * vocab.length);
      logits[1] = 5;
      return {
        ctc_logits: {
          data: logits,
          dims: [1, 2, vocab.length],
          dispose() {
            liveOutputs -= 1;
            disposedOutputs += 1;
          },
        },
        encoder_out_lens: {
          data: Int32Array.from([2]),
          dims: [1],
          dispose() {
            liveOutputs -= 1;
            disposedOutputs += 1;
          },
        },
      };
    },
  };

  const factory = {
    float32(data, dims) {
      liveInputs += 1;
      return {
        data,
        dims,
        dispose() {
          liveInputs -= 1;
          disposedInputs += 1;
        },
      };
    },
    int32(data, dims) {
      liveInputs += 1;
      return {
        data,
        dims,
        dispose() {
          liveInputs -= 1;
          disposedInputs += 1;
        },
      };
    },
  };

  const iterations = 100;
  for (let i = 0; i < iterations; i += 1) {
    const out = await runInferenceWithTensorDisposal({
      session: mockSession,
      createTensor: factory,
      pcmChunk: smallChunk,
      language: 'en',
      cmvn,
      tokens: vocab,
    });
    assert.equal(out.text, 'ok');
  }

  assert.equal(sawBadControl, false, 'Every chunk must lock language=en(4) and textnorm=woitn(15)');
  assert.equal(liveInputs, 0, 'Zero input tensors may remain undisposed');
  assert.equal(liveOutputs, 0, 'Zero output tensors may remain undisposed');
  assert.equal(disposedInputs, iterations * 4);
  assert.equal(disposedOutputs, iterations * 2);
});

test('liveAsrClient MAX_SESSION_ROLLOVERS supports 40+ min sessions with bounded backoff', () => {
  assert.ok(MAX_SESSION_ROLLOVERS >= 40);
  assert.equal(getRolloverBackoffMs(0), 400);
  assert.equal(getRolloverBackoffMs(1), 800);
  assert.equal(getRolloverBackoffMs(2), 1600);
  assert.equal(getRolloverBackoffMs(3), 2000);
  assert.equal(getRolloverBackoffMs(20), 2000);
});

test('createSerializedRunner prevents "Session already started" overlaps and skips stale previews', async () => {
  const runner = createSerializedRunner();
  let inFlight = 0;
  let maxOverlap = 0;
  const events = [];

  const runSessionTask = async (label, delayMs) => {
    if (inFlight > 0) {
      throw new Error('Session already started');
    }
    inFlight += 1;
    maxOverlap = Math.max(maxOverlap, inFlight);
    events.push(`start:${label}`);
    await new Promise((r) => setTimeout(r, delayMs));
    events.push(`end:${label}`);
    inFlight -= 1;
    return label;
  };

  // Enqueue preview 1 and yield a microtask so it is actively in-flight,
  // then enqueue preview 2 (superseded by 3), preview 3 (superseded by final), and final.
  const p1 = runner.enqueuePreview('prev-1', () => runSessionTask('prev-1', 25));
  await Promise.resolve();
  const p2 = runner.enqueuePreview('prev-2', () => runSessionTask('prev-2', 20));
  const p3 = runner.enqueuePreview('prev-3', () => runSessionTask('prev-3', 20));
  const fin = runner.enqueueFinal(() => runSessionTask('final', 10));

  const [r1, r2, r3, rf] = await Promise.all([p1, p2, p3, fin]);
  assert.equal(maxOverlap, 1);
  assert.deepEqual(r1, { skipped: false, value: 'prev-1' });
  assert.deepEqual(r2, { skipped: true });
  assert.deepEqual(r3, { skipped: true });
  assert.equal(rf, 'final');
  assert.deepEqual(events, ['start:prev-1', 'end:prev-1', 'start:final', 'end:final']);
  assert.equal(runner.getPendingCount(), 0);
});
