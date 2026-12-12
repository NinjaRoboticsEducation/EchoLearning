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

export type AcousticsWorkerPayload =
  | {
      type: 'analyzeWav';
      wavBuffer: ArrayBuffer;
    }
  | {
      type: 'evaluateTake';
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
    };

export type AcousticsWorkerRequest = AcousticsWorkerPayload & { id: string };

export type AcousticsWorkerResponse =
  | { id: string; ok: true; acoustics: WavAcoustics; report?: Record<string, unknown> }
  | { id: string; ok: false; error: string };

self.addEventListener('message', (event: MessageEvent<AcousticsWorkerRequest>) => {
  const msg = event.data;
  if (!msg || !msg.id) return;

  try {
    if (msg.type === 'analyzeWav') {
      const acoustics = analyzeWavAcousticsBrowser(msg.wavBuffer);
      self.postMessage({ id: msg.id, ok: true, acoustics } satisfies AcousticsWorkerResponse);
      return;
    }

    if (msg.type === 'evaluateTake') {
      const bytes = msg.wavBuffer ? new Uint8Array(msg.wavBuffer) : null;
      const hasWav = Boolean(bytes && bytes.length > 0 && isWavBytes(bytes));
      const acoustics: WavAcoustics = hasWav
        ? analyzeWavAcousticsBrowser(bytes!)
        : msg.clientAcoustics || {
            isValidWav: true,
            isSilent: false,
            durationSec: msg.durationSec || msg.targetDurationSec || 2,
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
        targetText: msg.targetText,
        recognizedText: msg.recognizedText,
        language: msg.language,
        durationSec: msg.durationSec || acoustics.durationSec,
        targetDurationSec: msg.targetDurationSec || acoustics.durationSec || 2,
        acoustics,
        mode: msg.mode,
        simulatedTake: msg.simulatedTake,
        uiLocale: msg.uiLocale,
        difficulty: msg.difficulty,
        wordConfidences: msg.wordConfidences,
      });

      self.postMessage({
        id: msg.id,
        ok: true,
        acoustics,
        report,
      } satisfies AcousticsWorkerResponse);
      return;
    }

    self.postMessage({
      id: (msg as { id: string }).id,
      ok: false,
      error: 'Unknown acoustics worker message type.',
    } satisfies AcousticsWorkerResponse);
  } catch (err) {
    self.postMessage({
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Acoustics worker execution failed.',
    } satisfies AcousticsWorkerResponse);
  }
});
