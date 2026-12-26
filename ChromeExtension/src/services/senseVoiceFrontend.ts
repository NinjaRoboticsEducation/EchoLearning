/**
 * Pure TypeScript SenseVoice-Small (INT8) acoustic frontend, CMVN normalizer,
 * control token builder, VAD chunker, and CTC greedy decoder with raw peak
 * softmax word confidences.
 *
 * Pinned Hugging Face Model Spec (verified 2026-12-25):
 *   Repo:     DennisHuang648/SenseVoiceSmall-onnx (mirror of iic/SenseVoiceSmall-onnx)
 *   License:  Apache-2.0
 *   Revision: 0e0d0a81fe03a27c0d56329ff6fc2dcc3fe01f7e
 *   Files:
 *     - model_quant.onnx  (241,216,270 bytes, HTTP 302 -> *.hf.co)
 *     - am.mvn            (11,203 bytes, <AddShift> 560 + <Rescale> 560, post-LFR CMVN)
 *     - tokens.json       (352,064 bytes, JSON array of 25,055 SentencePiece tokens)
 *   ONNX Inputs (FunASR SenseVoiceSmall export):
 *     - speech:          float32 [1, T_lfr, 560]
 *     - speech_lengths:  int32   [1]
 *     - language:        int32   [1]  (en=4, ja=11; auto=0 disabled for strict lock)
 *     - textnorm:        int32   [1]  (woitn=15 literal decoding, withitn=14)
 *   ONNX Outputs:
 *     - ctc_logits:      float32 [1, T_lfr + 4, 25055]
 *     - encoder_out_lens: int32  [1]
 *   Verified special token IDs in tokens.json:
 *     - 0: <unk> (CTC blank)
 *     - 24884: <|zh|>, 24885: <|en|>, 24888: <|yue|>, 24892: <|ja|>, 24896: <|ko|>
 *     - 24992: <|nospeech|>, 25016: <|withitn|>, 25017: <|woitn|>
 */
import type { LanguageCode, TranscribeWordConfidence } from '../types';

export const SENSEVOICE_REPO_ID = 'DennisHuang648/SenseVoiceSmall-onnx';
export const SENSEVOICE_REVISION = '0e0d0a81fe03a27c0d56329ff6fc2dcc3fe01f7e';
export const SENSEVOICE_BASE_URL = `https://huggingface.co/${SENSEVOICE_REPO_ID}/resolve/${SENSEVOICE_REVISION}`;
export const SENSEVOICE_CACHE_NAME = 'echo-sensevoice-cache';
export const LEGACY_TRANSFORMERS_CACHE_NAME = 'transformers-cache';

export const SENSEVOICE_FILES = {
  model: 'model_quant.onnx',
  cmvn: 'am.mvn',
  tokens: 'tokens.json',
} as const;

export const SENSEVOICE_URLS = {
  model: `${SENSEVOICE_BASE_URL}/${SENSEVOICE_FILES.model}`,
  cmvn: `${SENSEVOICE_BASE_URL}/${SENSEVOICE_FILES.cmvn}`,
  tokens: `${SENSEVOICE_BASE_URL}/${SENSEVOICE_FILES.tokens}`,
} as const;

export const SAMPLE_RATE = 16000;
export const FRAME_LENGTH = 400; // 25 ms @ 16 kHz
export const FRAME_SHIFT = 160;  // 10 ms @ 16 kHz
export const FFT_SIZE = 512;
export const N_MELS = 80;
export const LFR_M = 7;
export const LFR_N = 6;
export const LFR_DIM = N_MELS * LFR_M; // 560
export const CTC_BLANK_ID = 0;

/**
 * FunASR SenseVoice ONNX integer query token mappings.
 * Strictly locks language to `en` or `ja` (never `auto=0`) and `textnorm` to `woitn=15`.
 */
export const SENSEVOICE_LANGUAGE_IDS: Record<LanguageCode, number> = {
  en: 4,
  ja: 11,
};
export const SENSEVOICE_TEXTNORM_WOITN_ID = 15;
export const SENSEVOICE_TEXTNORM_WITHITN_ID = 14;

export interface SenseVoiceControlIds {
  languageId: number;
  textnormId: number;
}

export function buildSenseVoiceControlIds(language: LanguageCode): SenseVoiceControlIds {
  return {
    languageId: language === 'ja' ? SENSEVOICE_LANGUAGE_IDS.ja : SENSEVOICE_LANGUAGE_IDS.en,
    textnormId: SENSEVOICE_TEXTNORM_WOITN_ID,
  };
}

export interface CmvnStats {
  shift: Float32Array;
  scale: Float32Array;
}

/**
 * Parses Kaldi-format `am.mvn` text containing `<AddShift> 560 560` and `<Rescale> 560 560`.
 */
export function parseAmMvn(mvnText: string): CmvnStats {
  const lines = (mvnText || '').split(/\r?\n/);
  const parseVector = (line?: string): number[] => {
    if (!line) return [];
    const match = line.match(/\[([^\]]+)\]/);
    if (!match) return [];
    return match[1]
      .trim()
      .split(/\s+/)
      .map(Number)
      .filter((n) => Number.isFinite(n));
  };

  let shiftVals: number[] = [];
  let scaleVals: number[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].includes('<AddShift>')) {
      shiftVals = parseVector(lines[i + 1]);
    } else if (lines[i].includes('<Rescale>')) {
      scaleVals = parseVector(lines[i + 1]);
    }
  }

  if (shiftVals.length === 0 || scaleVals.length === 0 || shiftVals.length !== scaleVals.length) {
    throw new Error(
      `Invalid am.mvn CMVN file (shift=${shiftVals.length}, scale=${scaleVals.length}).`
    );
  }

  return {
    shift: Float32Array.from(shiftVals),
    scale: Float32Array.from(scaleVals),
  };
}

/**
 * Applies post-LFR CMVN normalization: `(x + shift) * scale` in place.
 */
export function applyCmvnInPlace(
  features: Float32Array,
  numFrames: number,
  featDim: number,
  cmvn: CmvnStats
): Float32Array {
  if (cmvn.shift.length !== featDim || cmvn.scale.length !== featDim) {
    throw new Error(
      `CMVN dimension mismatch: expected ${featDim}, got ${cmvn.shift.length}.`
    );
  }
  for (let t = 0; t < numFrames; t += 1) {
    const base = t * featDim;
    for (let d = 0; d < featDim; d += 1) {
      features[base + d] = (features[base + d] + cmvn.shift[d]) * cmvn.scale[d];
    }
  }
  return features;
}

// ---------------------------------------------------------------------------
// Compact Radix-2 Float32 FFT + 80-bin Log Mel-Filterbank
// ---------------------------------------------------------------------------

function hzToMel(hz: number): number {
  return 1127.0 * Math.log(1.0 + hz / 700.0);
}

let cachedHammingWindow: Float32Array | null = null;
let cachedMelBank: Array<{ start: number; weights: Float32Array }> | null = null;
let cachedBitRev: Uint16Array | null = null;
let cachedTwiddleCos: Float32Array | null = null;
let cachedTwiddleSin: Float32Array | null = null;

function ensureFftTables() {
  if (cachedBitRev && cachedTwiddleCos && cachedTwiddleSin) return;
  const n = FFT_SIZE;
  const bits = Math.round(Math.log2(n));
  const rev = new Uint16Array(n);
  for (let i = 0; i < n; i += 1) {
    let x = i;
    let r = 0;
    for (let b = 0; b < bits; b += 1) {
      r = (r << 1) | (x & 1);
      x >>= 1;
    }
    rev[i] = r;
  }
  const cos = new Float32Array(n / 2);
  const sin = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i += 1) {
    const angle = (-2 * Math.PI * i) / n;
    cos[i] = Math.cos(angle);
    sin[i] = Math.sin(angle);
  }
  cachedBitRev = rev;
  cachedTwiddleCos = cos;
  cachedTwiddleSin = sin;
}

function getHammingWindow(): Float32Array {
  if (cachedHammingWindow) return cachedHammingWindow;
  const w = new Float32Array(FRAME_LENGTH);
  for (let i = 0; i < FRAME_LENGTH; i += 1) {
    w[i] = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (FRAME_LENGTH - 1));
  }
  cachedHammingWindow = w;
  return w;
}

function getMelFilterBank(): Array<{ start: number; weights: Float32Array }> {
  if (cachedMelBank) return cachedMelBank;
  const numFftBins = FFT_SIZE / 2;
  const lowMel = hzToMel(20);
  const highMel = hzToMel(SAMPLE_RATE / 2);
  const melDelta = (highMel - lowMel) / (N_MELS + 1);
  const fftBinWidth = SAMPLE_RATE / FFT_SIZE;

  const bank: Array<{ start: number; weights: Float32Array }> = [];
  for (let m = 0; m < N_MELS; m += 1) {
    const leftMel = lowMel + m * melDelta;
    const centerMel = lowMel + (m + 1) * melDelta;
    const rightMel = lowMel + (m + 2) * melDelta;

    const rawWeights: number[] = [];
    let firstBin = -1;
    for (let k = 0; k < numFftBins; k += 1) {
      const mel = hzToMel(k * fftBinWidth);
      let w = 0;
      if (mel > leftMel && mel < centerMel) {
        w = (mel - leftMel) / (centerMel - leftMel);
      } else if (mel >= centerMel && mel < rightMel) {
        w = (rightMel - mel) / (rightMel - centerMel);
      }
      if (w > 0) {
        if (firstBin === -1) firstBin = k;
        rawWeights.push(w);
      } else if (firstBin !== -1) {
        break;
      }
    }
    bank.push({
      start: Math.max(0, firstBin),
      weights: Float32Array.from(rawWeights),
    });
  }
  cachedMelBank = bank;
  return bank;
}

function fftPowerSpectrum(realBuf: Float32Array, imagBuf: Float32Array, outPower: Float32Array) {
  ensureFftTables();
  const n = FFT_SIZE;
  const rev = cachedBitRev!;
  const twCos = cachedTwiddleCos!;
  const twSin = cachedTwiddleSin!;

  for (let i = 0; i < n; i += 1) {
    const j = rev[i];
    if (j > i) {
      const tr = realBuf[i];
      realBuf[i] = realBuf[j];
      realBuf[j] = tr;
      const ti = imagBuf[i];
      imagBuf[i] = imagBuf[j];
      imagBuf[j] = ti;
    }
  }

  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k += 1) {
        const idx1 = start + k;
        const idx2 = idx1 + half;
        const twIdx = k * step;
        const wr = twCos[twIdx];
        const wi = twSin[twIdx];
        const vr = realBuf[idx2] * wr - imagBuf[idx2] * wi;
        const vi = realBuf[idx2] * wi + imagBuf[idx2] * wr;
        realBuf[idx2] = realBuf[idx1] - vr;
        imagBuf[idx2] = imagBuf[idx1] - vi;
        realBuf[idx1] += vr;
        imagBuf[idx1] += vi;
      }
    }
  }

  const bins = n / 2;
  for (let k = 0; k < bins; k += 1) {
    const re = realBuf[k];
    const im = imagBuf[k];
    outPower[k] = re * re + im * im;
  }
}

/**
 * Extracts 80-bin Kaldi-compatible log Mel-filterbank features (`[T_fbank, 80]`).
 */
export function computeLogMelFbank(pcm16k: Float32Array): {
  data: Float32Array;
  numFrames: number;
} {
  if (!pcm16k || pcm16k.length < FRAME_LENGTH) {
    return { data: new Float32Array(0), numFrames: 0 };
  }

  const numFrames = 1 + Math.floor((pcm16k.length - FRAME_LENGTH) / FRAME_SHIFT);
  const out = new Float32Array(numFrames * N_MELS);
  const window = getHammingWindow();
  const melBank = getMelFilterBank();
  const realBuf = new Float32Array(FFT_SIZE);
  const imagBuf = new Float32Array(FFT_SIZE);
  const power = new Float32Array(FFT_SIZE / 2);
  const floorEps = 1.1920929e-7;

  // Match Kaldi/FunASR scale (int16 amplitude range improves numerical parity with am.mvn)
  const scaleToInt16 = 32768.0;

  for (let f = 0; f < numFrames; f += 1) {
    const offset = f * FRAME_SHIFT;
    // Remove DC offset per frame
    let mean = 0;
    for (let i = 0; i < FRAME_LENGTH; i += 1) {
      mean += pcm16k[offset + i] * scaleToInt16;
    }
    mean /= FRAME_LENGTH;

    // Pre-emphasis (0.97) + Hamming window
    realBuf.fill(0);
    imagBuf.fill(0);
    let prev = pcm16k[offset] * scaleToInt16 - mean;
    realBuf[0] = prev * (1 - 0.97) * window[0];
    for (let i = 1; i < FRAME_LENGTH; i += 1) {
      const curr = pcm16k[offset + i] * scaleToInt16 - mean;
      realBuf[i] = (curr - 0.97 * prev) * window[i];
      prev = curr;
    }

    fftPowerSpectrum(realBuf, imagBuf, power);

    const outBase = f * N_MELS;
    for (let m = 0; m < N_MELS; m += 1) {
      const { start, weights } = melBank[m];
      let energy = 0;
      for (let j = 0; j < weights.length; j += 1) {
        energy += power[start + j] * weights[j];
      }
      out[outBase + m] = Math.log(Math.max(energy, floorEps));
    }
  }

  return { data: out, numFrames };
}

/**
 * Low Frame Rate (LFR) stacking matching FunASR `apply_lfr(inputs, lfr_m=7, lfr_n=6)`.
 * Produces `[T_lfr, 560]` with edge frame replication.
 */
export function applyLfr(
  fbankData: Float32Array,
  numFrames: number,
  lfrM = LFR_M,
  lfrN = LFR_N,
  featDim = N_MELS
): { data: Float32Array; numFrames: number; featDim: number } {
  if (numFrames <= 0) {
    return { data: new Float32Array(0), numFrames: 0, featDim: featDim * lfrM };
  }
  const tLfr = Math.ceil(numFrames / lfrN);
  const outDim = featDim * lfrM;
  const out = new Float32Array(tLfr * outDim);
  const leftPad = Math.floor((lfrM - 1) / 2);

  for (let i = 0; i < tLfr; i += 1) {
    const center = i * lfrN;
    const outBase = i * outDim;
    for (let j = 0; j < lfrM; j += 1) {
      const srcIdx = Math.max(0, Math.min(numFrames - 1, center - leftPad + j));
      const srcBase = srcIdx * featDim;
      out.set(fbankData.subarray(srcBase, srcBase + featDim), outBase + j * featDim);
    }
  }

  return { data: out, numFrames: tLfr, featDim: outDim };
}

/**
 * Full SenseVoice frontend pipeline: PCM 16kHz -> FBank(80) -> LFR(7,6 -> 560) -> optional CMVN.
 */
export function extractSenseVoiceFeatures(
  pcm16k: Float32Array,
  cmvn?: CmvnStats | null
): { data: Float32Array; numFrames: number; featDim: number } {
  const fbank = computeLogMelFbank(pcm16k);
  if (fbank.numFrames === 0) {
    return { data: new Float32Array(0), numFrames: 0, featDim: LFR_DIM };
  }
  const lfr = applyLfr(fbank.data, fbank.numFrames, LFR_M, LFR_N, N_MELS);
  if (cmvn) {
    applyCmvnInPlace(lfr.data, lfr.numFrames, lfr.featDim, cmvn);
  }
  return lfr;
}

// ---------------------------------------------------------------------------
// CTC Greedy Decoder + Raw Peak Softmax Word Confidences
// ---------------------------------------------------------------------------

export interface SenseVoiceDecodeResult {
  text: string;
  wordConfidences: TranscribeWordConfidence[];
  meanConfidence: number | null;
}

const SPECIAL_TAG_RE = /^<\|.*\|>$/;

/**
 * Greedy CTC decode collapsing blanks (`id === 0`) and consecutive duplicates,
 * stripping `<|...|>` prefix tags, and computing exact peak softmax probabilities
 * per decoded word/unit.
 */
export function decodeSenseVoiceCtc(params: {
  logits: Float32Array;
  numFrames: number;
  vocabSize: number;
  tokens: string[];
  language: LanguageCode;
}): SenseVoiceDecodeResult {
  const { logits, numFrames, vocabSize, tokens, language } = params;
  if (numFrames <= 0 || vocabSize <= 0 || tokens.length === 0) {
    return { text: '', wordConfidences: [], meanConfidence: null };
  }

  let prevId = -1;
  const emitted: Array<{ piece: string; prob: number }> = [];

  for (let t = 0; t < numFrames; t += 1) {
    const base = t * vocabSize;
    let bestId = 0;
    let maxLogit = -Infinity;
    for (let v = 0; v < vocabSize; v += 1) {
      const val = logits[base + v];
      if (val > maxLogit) {
        maxLogit = val;
        bestId = v;
      }
    }

    if (bestId !== CTC_BLANK_ID && bestId !== prevId) {
      // Exact softmax probability at the peak token
      let sumExp = 0;
      for (let v = 0; v < vocabSize; v += 1) {
        sumExp += Math.exp(logits[base + v] - maxLogit);
      }
      const peakProb = sumExp > 0 ? Math.min(1, Math.max(0, 1 / sumExp)) : 0;
      const rawTok = tokens[bestId] ?? '';
      if (
        rawTok &&
        rawTok !== '<unk>' &&
        rawTok !== '<s>' &&
        rawTok !== '</s>' &&
        !SPECIAL_TAG_RE.test(rawTok)
      ) {
        emitted.push({ piece: rawTok, prob: peakProb });
      }
    }
    prevId = bestId;
  }

  if (emitted.length === 0) {
    return { text: '', wordConfidences: [], meanConfidence: null };
  }

  if (language === 'ja') {
    const wordConfidences: TranscribeWordConfidence[] = [];
    let text = '';
    for (const item of emitted) {
      const cleanPiece = item.piece.replace(/▁/g, '').trim();
      if (!cleanPiece) continue;
      text += cleanPiece;
      wordConfidences.push({
        word: cleanPiece,
        probability: Number(item.prob.toFixed(3)),
      });
    }
    const meanConfidence =
      wordConfidences.length > 0
        ? Number(
            (
              wordConfidences.reduce((s, w) => s + (w.probability ?? 0), 0) /
              wordConfidences.length
            ).toFixed(3)
          )
        : null;
    return { text: text.trim(), wordConfidences, meanConfidence };
  }

  // English: group SentencePiece `▁`-prefixed subwords into whole words
  const groupedWords: Array<{ word: string; probs: number[] }> = [];
  for (const item of emitted) {
    const startsNewWord = item.piece.startsWith('▁') || groupedWords.length === 0;
    const clean = item.piece.replace(/▁/g, '');
    if (!clean) continue;
    if (startsNewWord) {
      groupedWords.push({ word: clean, probs: [item.prob] });
    } else {
      const last = groupedWords[groupedWords.length - 1];
      last.word += clean;
      last.probs.push(item.prob);
    }
  }

  const wordConfidences: TranscribeWordConfidence[] = groupedWords.map((g) => ({
    word: g.word,
    probability: Number(
      (g.probs.reduce((a, b) => a + b, 0) / Math.max(1, g.probs.length)).toFixed(3)
    ),
  }));
  const text = wordConfidences.map((w) => w.word).join(' ').trim();
  const meanConfidence =
    wordConfidences.length > 0
      ? Number(
          (
            wordConfidences.reduce((s, w) => s + (w.probability ?? 0), 0) /
            wordConfidences.length
          ).toFixed(3)
        )
      : null;

  return { text, wordConfidences, meanConfidence };
}

// ---------------------------------------------------------------------------
// Energy / Silence VAD Chunker (<= 20 s target, 25 s hard cap)
// ---------------------------------------------------------------------------

export interface VadChunk {
  samples: Float32Array;
  startSample: number;
  endSample: number;
}

/**
 * Splits a 16 kHz PCM stream into bounded chunks targeting `targetChunkSec` (20 s)
 * and strictly capped at `maxChunkSec` (25 s), preferring quiet energy valleys.
 */
export function splitPcmByVad(
  pcm16k: Float32Array,
  options?: {
    sampleRate?: number;
    targetChunkSec?: number;
    maxChunkSec?: number;
    searchWindowSec?: number;
    overlapSec?: number;
  }
): VadChunk[] {
  const sr = options?.sampleRate ?? SAMPLE_RATE;
  const targetSamples = Math.round((options?.targetChunkSec ?? 20) * sr);
  const maxSamples = Math.round((options?.maxChunkSec ?? 25) * sr);
  const searchWindowSamples = Math.round((options?.searchWindowSec ?? 3) * sr);
  const overlapSamples = Math.round((options?.overlapSec ?? 0.25) * sr);

  if (pcm16k.length <= maxSamples) {
    return [{ samples: pcm16k, startSample: 0, endSample: pcm16k.length }];
  }

  const chunks: VadChunk[] = [];
  let cursor = 0;
  const frameLen = Math.round(0.05 * sr); // 50 ms RMS window

  while (cursor < pcm16k.length) {
    const remaining = pcm16k.length - cursor;
    if (remaining <= maxSamples) {
      chunks.push({
        samples: pcm16k.subarray(cursor, pcm16k.length),
        startSample: cursor,
        endSample: pcm16k.length,
      });
      break;
    }

    const searchStart = Math.max(cursor + Math.round(sr * 5), cursor + targetSamples - searchWindowSamples);
    const searchEnd = Math.min(cursor + maxSamples, pcm16k.length - frameLen);

    let bestCut = Math.min(cursor + targetSamples, cursor + maxSamples);
    let minEnergy = Infinity;

    for (let pos = searchStart; pos <= searchEnd; pos += frameLen) {
      let sumSq = 0;
      const endPos = Math.min(pos + frameLen, pcm16k.length);
      for (let i = pos; i < endPos; i += 1) {
        sumSq += pcm16k[i] * pcm16k[i];
      }
      const rms = sumSq / Math.max(1, endPos - pos);
      if (rms < minEnergy) {
        minEnergy = rms;
        bestCut = pos + Math.floor((endPos - pos) / 2);
      }
    }

    const safeCut = Math.min(cursor + maxSamples, Math.max(cursor + sr, bestCut));
    chunks.push({
      samples: pcm16k.subarray(cursor, safeCut),
      startSample: cursor,
      endSample: safeCut,
    });
    cursor = Math.max(safeCut - overlapSamples, cursor + Math.round(sr * 0.5));
  }

  return chunks;
}
