import {
  analyzeWavAcousticsBrowser,
  evaluateAcousticsAndAlignmentBrowser,
  isWavBytes,
  type WavAcoustics,
} from '../services/acousticsBrowser';
import type {
  ShadowingDifficulty,
  TranscribeWordConfidence,
  UiLocale,
} from '../types';
import type { AcousticsWorkerPayload, AcousticsWorkerRequest, AcousticsWorkerResponse } from './acoustics.worker';

let workerInstance: Worker | null = null;
let workerFailed = false;
let reqCounter = 0;

interface PendingJob {
  resolve: (res: { acoustics: WavAcoustics; report?: Record<string, unknown> }) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, PendingJob>();

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;

  try {
    const workerUrl =
      typeof chrome !== 'undefined' && chrome.runtime?.getURL
        ? chrome.runtime.getURL('workers/acoustics.worker.js')
        : '/workers/acoustics.worker.js';

    const w = new Worker(workerUrl);
    w.onmessage = (event: MessageEvent<AcousticsWorkerResponse>) => {
      const msg = event.data;
      if (!msg?.id) return;
      const job = pending.get(msg.id);
      if (!job) return;
      pending.delete(msg.id);
      clearTimeout(job.timer);
      if (msg.ok) {
        job.resolve({ acoustics: msg.acoustics, report: msg.report });
      } else {
        job.reject(new Error(msg.error));
      }
    };
    w.onerror = () => {
      workerFailed = true;
      for (const [id, job] of pending.entries()) {
        clearTimeout(job.timer);
        job.reject(new Error('Acoustics worker failed; falling back to main thread.'));
        pending.delete(id);
      }
      w.terminate();
      workerInstance = null;
    };
    workerInstance = w;
    return w;
  } catch {
    workerFailed = true;
    return null;
  }
}

function runInWorker(
  request: AcousticsWorkerPayload,
  transferables: Transferable[]
): Promise<{ acoustics: WavAcoustics; report?: Record<string, unknown> }> | null {
  const w = getWorker();
  if (!w) return null;

  const id = `ac_${++reqCounter}_${Date.now()}`;
  const fullReq = { ...request, id } as AcousticsWorkerRequest;

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Acoustics worker timed out.'));
    }, 15000);

    pending.set(id, { resolve, reject, timer });
    try {
      w.postMessage(fullReq, transferables);
    } catch (err) {
      pending.delete(id);
      clearTimeout(timer);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export async function analyzeWavInWorker(wavBuffer: ArrayBuffer): Promise<WavAcoustics> {
  const copy = wavBuffer.slice(0);
  try {
    const workerRes = await runInWorker({ type: 'analyzeWav', wavBuffer: copy }, [copy]);
    if (workerRes) return workerRes.acoustics;
  } catch {
    // Graceful main-thread fallback
  }
  return analyzeWavAcousticsBrowser(wavBuffer);
}

export async function evaluateTakeInWorker(params: {
  wavBuffer: ArrayBuffer | null;
  clientAcoustics?: WavAcoustics | null;
  targetText: string;
  recognizedText: string;
  language: 'en' | 'ja';
  durationSec: number;
  targetDurationSec: number;
  mode?: 'listen_repeat' | 'simultaneous';
  simulatedTake?: boolean;
  uiLocale?: UiLocale;
  difficulty?: ShadowingDifficulty;
  wordConfidences?: Array<TranscribeWordConfidence | number>;
}): Promise<{ acoustics: WavAcoustics; report: Record<string, unknown> }> {
  const copy = params.wavBuffer ? params.wavBuffer.slice(0) : null;
  const transferables: Transferable[] = copy ? [copy] : [];

  try {
    const workerRes = await runInWorker(
      {
        type: 'evaluateTake',
        wavBuffer: copy,
        clientAcoustics: params.clientAcoustics,
        targetText: params.targetText,
        recognizedText: params.recognizedText,
        language: params.language,
        durationSec: params.durationSec,
        targetDurationSec: params.targetDurationSec,
        mode: params.mode,
        simulatedTake: params.simulatedTake,
        uiLocale: params.uiLocale,
        difficulty: params.difficulty,
        wordConfidences: params.wordConfidences,
      },
      transferables
    );
    if (workerRes?.report) {
      return { acoustics: workerRes.acoustics, report: workerRes.report };
    }
  } catch {
    // Graceful main-thread fallback
  }

  const bytes = params.wavBuffer ? new Uint8Array(params.wavBuffer) : null;
  const hasWav = Boolean(bytes && bytes.length > 0 && isWavBytes(bytes));
  const acoustics: WavAcoustics = hasWav
    ? analyzeWavAcousticsBrowser(bytes!)
    : params.clientAcoustics || {
        isValidWav: true,
        isSilent: false,
        durationSec: params.durationSec || params.targetDurationSec || 2,
        rmsDb: -24,
        energyDb: -24,
        energyDynamicRangeDb: 12,
        pauseCount: 0,
        silenceRatio: 0.15,
        voicedFrames: 25,
        f0StdHz: 18,
        f0StdSt: 1.8,
        f0MedianHz: 165,
        pitchContour: [],
        peakClipRatio: 0,
        isClipped: false,
      };

  const report = evaluateAcousticsAndAlignmentBrowser({
    targetText: params.targetText,
    recognizedText: params.recognizedText,
    language: params.language,
    durationSec: params.durationSec || acoustics.durationSec,
    targetDurationSec: params.targetDurationSec || acoustics.durationSec || 2,
    acoustics,
    mode: params.mode,
    simulatedTake: params.simulatedTake,
    uiLocale: params.uiLocale,
    difficulty: params.difficulty,
    wordConfidences: params.wordConfidences,
  });

  return { acoustics, report };
}
