import type { LanguageCode } from '../types';
import {
  cleanRepetitionLoops,
  concatFloat32Arrays,
  splitPcmAtSilenceBoundary,
} from '../utils/audio';

/**
 * Joins an already-committed transcript prefix with a newly transcribed slice,
 * deduplicating small boundary overlaps and removing repetition loops.
 */
export function joinAccumulatedTranscript(
  committed: string,
  addition: string,
  language: LanguageCode
): string {
  const left = cleanRepetitionLoops(committed || '');
  const right = cleanRepetitionLoops(addition || '');
  if (!left) return right;
  if (!right) return left;

  if (language === 'ja') {
    const maxOverlap = Math.min(6, left.length, right.length);
    for (let len = maxOverlap; len >= 1; len -= 1) {
      if (left.endsWith(right.slice(0, len))) {
        const trimmedRight = right.slice(len);
        return cleanRepetitionLoops(trimmedRight ? `${left}${trimmedRight}` : left);
      }
    }
    return cleanRepetitionLoops(`${left}${right}`);
  }

  const leftWords = left.split(/\s+/).filter(Boolean);
  const rightWords = right.split(/\s+/).filter(Boolean);
  const maxWords = Math.min(3, leftWords.length, rightWords.length);
  const norm = (w: string) =>
    w
      .toLowerCase()
      .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');

  for (let count = maxWords; count >= 1; count -= 1) {
    let matched = true;
    for (let i = 0; i < count; i += 1) {
      const a = norm(leftWords[leftWords.length - count + i]);
      const b = norm(rightWords[i]);
      if (!a || a !== b) {
        matched = false;
        break;
      }
    }
    if (matched) {
      const rest = rightWords.slice(count).join(' ');
      return cleanRepetitionLoops(rest ? `${left} ${rest}` : left);
    }
  }

  return cleanRepetitionLoops(`${left} ${right}`);
}

export interface LocalAsrLiveAccumulatorOptions {
  language: LanguageCode;
  sampleRate?: number;
  commitMinSec?: number;
  commitMaxSec?: number;
  minPreviewSec?: number;
  minDeltaSec?: number;
  transcribeFn: (
    pcm: Float32Array,
    language: LanguageCode
  ) => Promise<{ text: string; skipped?: boolean }>;
}

/**
 * Pure state machine that accumulates live local ASR text across long sessions
 * by committing finalized chunks at low-energy silence boundaries while running
 * non-destructive live previews on the current active utterance.
 */
export class LocalAsrLiveAccumulator {
  private readonly language: LanguageCode;
  private readonly sampleRate: number;
  private readonly commitMinSec: number;
  private readonly commitMaxSec: number;
  private readonly minPreviewSec: number;
  private readonly minDeltaSec: number;
  private readonly transcribeFn: LocalAsrLiveAccumulatorOptions['transcribeFn'];

  private committedText = '';
  private pendingChunks: Float32Array[] = [];
  private pendingSamples = 0;
  private lastPreviewSamples = 0;
  private inFlight = false;
  private generation = 0;

  constructor(options: LocalAsrLiveAccumulatorOptions) {
    this.language = options.language;
    this.sampleRate = options.sampleRate ?? 16000;
    this.commitMinSec = options.commitMinSec ?? 5.0;
    this.commitMaxSec = options.commitMaxSec ?? 8.5;
    this.minPreviewSec = options.minPreviewSec ?? 1.0;
    this.minDeltaSec = options.minDeltaSec ?? 1.0;
    this.transcribeFn = options.transcribeFn;
  }

  pushPcm(chunk: Float32Array): void {
    if (!chunk || chunk.length === 0) return;
    this.pendingChunks.push(chunk);
    this.pendingSamples += chunk.length;
  }

  reset(): void {
    this.generation += 1;
    this.committedText = '';
    this.pendingChunks = [];
    this.pendingSamples = 0;
    this.lastPreviewSamples = 0;
    this.inFlight = false;
  }

  getCommittedText(): string {
    return this.committedText;
  }

  getCombinedText(interim?: string): string {
    if (!interim) return this.committedText;
    return joinAccumulatedTranscript(this.committedText, interim, this.language);
  }

  async tick(): Promise<string | null> {
    if (this.inFlight) return null;
    if (this.pendingSamples < Math.round(this.sampleRate * this.minPreviewSec)) {
      return null;
    }

    const gen = this.generation;
    const commitMinSamples = Math.round(this.sampleRate * this.commitMinSec);
    const commitMaxSamples = Math.round(this.sampleRate * this.commitMaxSec);
    const minDeltaSamples = Math.round(this.sampleRate * this.minDeltaSec);

    if (this.pendingSamples >= commitMinSamples) {
      const split = splitPcmAtSilenceBoundary(
        this.pendingChunks,
        Math.round(this.sampleRate * 3),
        commitMaxSamples,
        this.sampleRate
      );
      const shouldCommit =
        split.remainingSamples > 0 || this.pendingSamples >= commitMaxSamples;

      if (shouldCommit && split.flushSlice.length > 0) {
        this.pendingChunks = split.remainingChunks;
        this.pendingSamples = split.remainingSamples;
        this.lastPreviewSamples = 0;
        this.inFlight = true;
        try {
          const res = await this.transcribeFn(split.flushSlice, this.language);
          if (gen !== this.generation || res.skipped) {
            return null;
          }
          const clean = String(res.text || '').trim();
          if (clean) {
            this.committedText = joinAccumulatedTranscript(
              this.committedText,
              clean,
              this.language
            );
          }
          return this.committedText;
        } finally {
          if (gen === this.generation) {
            this.inFlight = false;
          }
        }
      }
    }

    // Preview path for the active uncommitted sentence
    if (this.pendingSamples - this.lastPreviewSamples < minDeltaSamples) {
      return null;
    }

    const previewPcm = concatFloat32Arrays(this.pendingChunks);
    this.lastPreviewSamples = this.pendingSamples;
    this.inFlight = true;
    try {
      const res = await this.transcribeFn(previewPcm, this.language);
      if (gen !== this.generation || res.skipped) {
        return null;
      }
      const clean = String(res.text || '').trim();
      if (!clean) {
        return this.committedText || null;
      }
      return joinAccumulatedTranscript(this.committedText, clean, this.language);
    } finally {
      if (gen === this.generation) {
        this.inFlight = false;
      }
    }
  }
}
