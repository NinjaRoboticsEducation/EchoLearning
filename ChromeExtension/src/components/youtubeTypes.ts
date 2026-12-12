import type { ShadowingDifficulty, ShadowingMode } from '../types';

export type RecordingSessionState =
  | 'idle'
  | 'permission'
  | 'listening'
  | 'recording'
  | 'paused'
  | 'finalizing'
  | 'ready'
  | 'analyzing'
  | 'reviewed';

export interface RecordingVisualizerState {
  sessionState: RecordingSessionState;
  mode: ShadowingMode;
  difficulty?: ShadowingDifficulty;
  recordingSec: number;
  targetDurationSec: number;
  liveRecognizedText?: string;
  isStreamingChunk?: boolean;
  videoEndedDuringRecording?: boolean;
}

export type RangeCancelReason =
  | 'manual_pause'
  | 'replaced'
  | 'cancelled'
  | 'unmount'
  | 'error';

export interface RangePlaybackOptions {
  startSec: number;
  endSec: number;
  onComplete: () => void;
  onCancel?: (reason: RangeCancelReason) => void;
}

export interface YouTubePlayerHandle {
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  playSegmentRange: (options: RangePlaybackOptions) => number;
  cancelSegmentRange: (opts?: { pauseVideo?: boolean; silent?: boolean }) => void;
  play: () => void;
  pause: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setPlaybackRate: (rate: number) => void;
}

export function formatTimestamp(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(
    2,
    '0'
  )}.${tenths}`;
}
