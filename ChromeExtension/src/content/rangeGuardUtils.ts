export interface RangeGuardState {
  startSec: number;
  endSec: number;
  startedAtMs: number;
  seekSettled: boolean;
  reseeked: boolean;
}

export interface RangeGuardVideoSnapshot {
  currentTime: number;
  readyState: number;
  seeking: boolean;
}

export type RangeGuardTickAction = 'wait' | 'reseek' | 'continue' | 'end';

export interface RangeGuardTickResult {
  action: RangeGuardTickAction;
  nextSeekSettled: boolean;
  nextReseeked: boolean;
}

/**
 * Pure state-transition evaluator preventing premature segment termination
 * when YouTube's MSE player is still seeking from a later timestamp back to `startSec`.
 */
export function evaluateRangeGuardTick(
  state: RangeGuardState,
  video: RangeGuardVideoSnapshot,
  nowMs: number
): RangeGuardTickResult {
  if (video.readyState < 1 || video.seeking) {
    return {
      action: 'wait',
      nextSeekSettled: state.seekSettled,
      nextReseeked: state.reseeked,
    };
  }

  let seekSettled = state.seekSettled;
  let reseeked = state.reseeked;
  const elapsedMs = Math.max(0, nowMs - state.startedAtMs);

  if (!seekSettled) {
    if (video.currentTime >= state.startSec - 0.75 && video.currentTime < state.endSec - 0.04) {
      seekSettled = true;
      return { action: 'continue', nextSeekSettled: seekSettled, nextReseeked: reseeked };
    }
    if (elapsedMs > 900 && !reseeked) {
      reseeked = true;
      return { action: 'reseek', nextSeekSettled: seekSettled, nextReseeked: reseeked };
    }
    if (elapsedMs > 2500) {
      seekSettled = true;
      return {
        action: video.currentTime >= state.endSec - 0.04 ? 'end' : 'continue',
        nextSeekSettled: seekSettled,
        nextReseeked: reseeked,
      };
    }
    return { action: 'wait', nextSeekSettled: seekSettled, nextReseeked: reseeked };
  }

  return {
    action: video.currentTime >= state.endSec - 0.04 ? 'end' : 'continue',
    nextSeekSettled: seekSettled,
    nextReseeked: reseeked,
  };
}
