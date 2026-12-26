import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Loader2,
  Mic,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  Youtube,
} from 'lucide-react';
import type {
  BackgroundRequest,
  BackgroundResponse,
  YouTubeBridgeCommand,
  YouTubeBridgeEvent,
  YouTubeBridgeState,
} from '../background/messages';
import { getTranslations } from '../i18n/translations';
import { DEMO_EN_VIDEO_ID, DEMO_JA_VIDEO_ID } from '../services/demoLesson';
import type { UiLocale } from '../types';
import { drawWaveformFrame } from '../utils/audio';
import {
  formatTimestamp,
  type RangeCancelReason,
  type RangePlaybackOptions,
  type RecordingVisualizerState,
  type YouTubePlayerHandle,
} from './youtubeTypes';

interface ExtensionYouTubeControllerProps {
  videoId: string;
  currentTime: number;
  isPlaying: boolean;
  playbackRate: number;
  loopSegment: { startTime: number; endTime: number } | null;
  activeSegmentText?: string;
  language?: 'en' | 'ja';
  locale?: UiLocale;
  recordingVisualizer?: RecordingVisualizerState | null;
  analyserNodeRef?: React.MutableRefObject<AnalyserNode | null>;
  onStopRecording?: () => void;
  onSkipListenRecordNow?: () => void;
  onTimeUpdate: (timeSec: number) => void;
  onPlayStateChange: (playing: boolean) => void;
  onPlaybackRateChange: (rate: number) => void;
  onToggleLoopSegment: () => void;
  onPrevSegment: () => void;
  onNextSegment: () => void;
  onVideoEnded?: () => void;
  onOpenInYouTube?: () => void;
  playerRefOut: React.MutableRefObject<YouTubePlayerHandle | null>;
}

const SPEED_OPTIONS = [0.75, 0.85, 1.0, 1.25] as const;

export const ExtensionYouTubeController: React.FC<ExtensionYouTubeControllerProps> = ({
  videoId,
  currentTime,
  isPlaying,
  playbackRate,
  loopSegment,
  activeSegmentText,
  language = 'ja',
  locale = 'en',
  recordingVisualizer,
  analyserNodeRef,
  onStopRecording,
  onSkipListenRecordNow,
  onTimeUpdate,
  onPlayStateChange,
  onPlaybackRateChange,
  onToggleLoopSegment,
  onPrevSegment,
  onNextSegment,
  onVideoEnded,
  onOpenInYouTube,
  playerRefOut,
}) => {
  const t = getTranslations(locale);
  const isDemoLesson = videoId === DEMO_JA_VIDEO_ID || videoId === DEMO_EN_VIDEO_ID;
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [bridgeVideoId, setBridgeVideoId] = useState<string | null>(null);
  const bridgeVideoIdRef = useRef<string | null>(null);
  bridgeVideoIdRef.current = bridgeVideoId;
  const [isAdPlaying, setIsAdPlaying] = useState(false);
  const [duration, setDuration] = useState(20);
  const visualizerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const visualizerAnimRef = useRef<number | null>(null);
  const visualizerTranscriptRef = useRef<HTMLParagraphElement | null>(null);

  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const loopSegmentRef = useRef(loopSegment);
  loopSegmentRef.current = loopSegment;
  const activeSegmentTextRef = useRef(activeSegmentText);
  activeSegmentTextRef.current = activeSegmentText;

  const sessionSeqRef = useRef(0);
  const activeRangeSessionRef = useRef<{
    id: number;
    startSec: number;
    endSec: number;
    onComplete: () => void;
    onCancel?: (reason: RangeCancelReason) => void;
    settled: boolean;
  } | null>(null);
  const demoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const sendCommand = async (command: YouTubeBridgeCommand): Promise<YouTubeBridgeState | null> => {
    if (isDemoLesson || typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      return null;
    }
    return new Promise<YouTubeBridgeState | null>((resolve) => {
      try {
        const req: BackgroundRequest = {
          type: 'BG_RELAY_TO_YOUTUBE_TAB',
          videoId,
          command,
        };
        chrome.runtime.sendMessage(req, (resp: BackgroundResponse | undefined) => {
          if (chrome.runtime.lastError || !resp?.ok) {
            setBridgeConnected(false);
            resolve(null);
            return;
          }
          const bridgeResp = (resp as { bridgeResponse?: { state?: YouTubeBridgeState } })
            .bridgeResponse;
          if (bridgeResp?.state) {
            setBridgeConnected(true);
            setBridgeVideoId(bridgeResp.state.videoId);
            setIsAdPlaying(bridgeResp.state.isAdPlaying);
            if (bridgeResp.state.duration > 0) {
              setDuration(bridgeResp.state.duration);
            }
            resolve(bridgeResp.state);
            return;
          }
          resolve(null);
        });
      } catch {
        resolve(null);
      }
    });
  };

  const stopDemoPlayback = () => {
    if (demoTimerRef.current) {
      clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  };

  const settleRangeCancelled = (reason: RangeCancelReason, silent = false) => {
    const active = activeRangeSessionRef.current;
    if (!active) return;
    activeRangeSessionRef.current = null;
    if (!active.settled) {
      active.settled = true;
      if (!silent) {
        active.onCancel?.(reason);
      }
    }
  };

  // Expose exact YouTubePlayerHandle contract
  useEffect(() => {
    const handle: YouTubePlayerHandle = {
      seekTo: (seconds: number, allowSeekAhead = true) => {
        const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
        onTimeUpdate(safe);
        if (!isDemoLesson) {
          void sendCommand({ type: 'YT_CMD_SEEK', seconds: safe, allowSeekAhead });
        }
      },
      playSegmentRange: (options: RangePlaybackOptions) => {
        settleRangeCancelled('replaced', false);
        const sessionId = ++sessionSeqRef.current;
        const startSec = Math.max(0, options.startSec);
        const endSec = Math.max(startSec + 0.15, options.endSec);

        activeRangeSessionRef.current = {
          id: sessionId,
          startSec,
          endSec,
          onComplete: options.onComplete,
          onCancel: options.onCancel,
          settled: false,
        };

        if (isDemoLesson) {
          stopDemoPlayback();
          onTimeUpdate(startSec);
          onPlayStateChange(true);

          if (
            typeof window !== 'undefined' &&
            'speechSynthesis' in window &&
            activeSegmentTextRef.current
          ) {
            try {
              const utter = new SpeechSynthesisUtterance(activeSegmentTextRef.current);
              utter.lang = language === 'ja' ? 'ja-JP' : 'en-US';
              utter.rate = Math.max(0.6, Math.min(1.5, playbackRateRef.current));
              window.speechSynthesis.speak(utter);
            } catch {
              // Ignore speechSynthesis unavailability
            }
          }

          let cursor = startSec;
          const stepMs = 80;
          demoTimerRef.current = setInterval(() => {
            cursor += (stepMs / 1000) * playbackRateRef.current;
            onTimeUpdate(Math.min(endSec, cursor));
            if (cursor >= endSec) {
              stopDemoPlayback();
              onPlayStateChange(false);
              const cur = activeRangeSessionRef.current;
              if (cur && cur.id === sessionId && !cur.settled) {
                cur.settled = true;
                activeRangeSessionRef.current = null;
                cur.onComplete();
              }
            }
          }, stepMs);
        } else {
          onTimeUpdate(startSec);
          onPlayStateChange(true);
          void sendCommand({
            type: 'YT_CMD_PLAY_RANGE',
            sessionId,
            startSec,
            endSec,
          });
        }
        return sessionId;
      },
      cancelSegmentRange: (opts?: { pauseVideo?: boolean; silent?: boolean }) => {
        settleRangeCancelled('cancelled', Boolean(opts?.silent));
        if (isDemoLesson) {
          stopDemoPlayback();
          if (opts?.pauseVideo !== false) {
            onPlayStateChange(false);
          }
        } else {
          void sendCommand({
            type: 'YT_CMD_CANCEL_RANGE',
            pauseVideo: opts?.pauseVideo,
            silent: opts?.silent,
          });
          if (opts?.pauseVideo !== false) {
            onPlayStateChange(false);
          }
        }
      },
      play: () => {
        onPlayStateChange(true);
        if (isDemoLesson) {
          stopDemoPlayback();
          let cursor = currentTimeRef.current;
          demoTimerRef.current = setInterval(() => {
            cursor += 0.1 * playbackRateRef.current;
            onTimeUpdate(cursor);
            if (cursor >= durationRef.current) {
              stopDemoPlayback();
              onPlayStateChange(false);
              onVideoEnded?.();
            }
          }, 100);
        } else {
          void sendCommand({ type: 'YT_CMD_PLAY' });
        }
      },
      pause: () => {
        onPlayStateChange(false);
        if (isDemoLesson) {
          stopDemoPlayback();
        } else {
          void sendCommand({ type: 'YT_CMD_PAUSE' });
        }
      },
      getCurrentTime: () => currentTimeRef.current,
      getDuration: () => durationRef.current,
      setPlaybackRate: (rate: number) => {
        onPlaybackRateChange(rate);
        if (!isDemoLesson) {
          void sendCommand({ type: 'YT_CMD_SET_RATE', rate });
        }
      },
    };

    playerRefOut.current = handle;
    return () => {
      stopDemoPlayback();
      settleRangeCancelled('unmount', true);
      if (playerRefOut.current === handle) {
        playerRefOut.current = null;
      }
    };
  }, [videoId, isDemoLesson, language]);

  // Listen to YouTube content script events
  useEffect(() => {
    if (isDemoLesson || typeof chrome === 'undefined' || !chrome.runtime?.onMessage) {
      return;
    }

    void sendCommand({ type: 'YT_CMD_GET_STATE' });

    const listener = (message: unknown) => {
      if (!message || typeof message !== 'object' || !('type' in message)) return;
      const evt = message as
        | YouTubeBridgeEvent
        | { type: 'YT_EVT_ACTIVE_TAB_INFO'; tab?: { videoId?: string | null } | null };

      if (evt.type === 'YT_EVT_STATE') {
        const st = evt.state;
        setBridgeConnected(true);
        setBridgeVideoId(st.videoId);
        setIsAdPlaying(st.isAdPlaying);
        if (st.duration > 0) setDuration(st.duration);
        if (st.videoId === videoId) {
          onTimeUpdate(st.currentTime);
          onPlayStateChange(st.isPlaying);
          if (Math.abs(st.playbackRate - playbackRateRef.current) > 0.02) {
            onPlaybackRateChange(st.playbackRate);
          }

          // Enforce UI-toggled segment loop when playing normally
          const loop = loopSegmentRef.current;
          if (loop && st.isPlaying && !activeRangeSessionRef.current && st.currentTime >= loop.endTime - 0.05) {
            void sendCommand({ type: 'YT_CMD_SEEK', seconds: loop.startTime, allowSeekAhead: true });
          }
        }
      } else if (evt.type === 'YT_EVT_AD_STATE') {
        setIsAdPlaying(evt.isAd);
      } else if (evt.type === 'YT_EVT_SEGMENT_ENDED') {
        const active = activeRangeSessionRef.current;
        if (active && active.id === evt.sessionId && !active.settled) {
          active.settled = true;
          activeRangeSessionRef.current = null;
          onPlayStateChange(false);
          active.onComplete();
        }
      } else if (evt.type === 'YT_EVT_SEGMENT_CANCELLED') {
        const active = activeRangeSessionRef.current;
        if (active && active.id === evt.sessionId && !active.settled) {
          active.settled = true;
          activeRangeSessionRef.current = null;
          onPlayStateChange(false);
          active.onCancel?.(evt.reason);
        }
      } else if (evt.type === 'YT_EVT_VIDEO_ENDED') {
        onPlayStateChange(false);
        onVideoEnded?.();
      } else if (
        evt.type === 'YT_EVT_VIDEO_CHANGED' ||
        evt.type === 'YT_EVT_ACTIVE_TAB_INFO'
      ) {
        const nextVid =
          evt.type === 'YT_EVT_VIDEO_CHANGED' ? evt.videoId : evt.tab?.videoId ?? null;
        if (nextVid === videoId) {
          void sendCommand({ type: 'YT_CMD_GET_STATE' });
          setTimeout(() => {
            void sendCommand({ type: 'YT_CMD_GET_STATE' });
          }, 700);
        } else if (nextVid !== null) {
          setBridgeVideoId(nextVid);
        }
      }
    };

    chrome.runtime.onMessage.addListener(listener);
    const pollTimer = setInterval(() => {
      if (bridgeVideoIdRef.current !== videoId) {
        void sendCommand({ type: 'YT_CMD_GET_STATE' });
      }
    }, 1500);
    return () => {
      clearInterval(pollTimer);
      chrome.runtime.onMessage.removeListener(listener);
    };
  }, [videoId, isDemoLesson]);

  const isSyncedToVideo = isDemoLesson || (bridgeConnected && bridgeVideoId === videoId);
  const progressPct =
    duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;

  const vizSessionState = recordingVisualizer?.sessionState;
  const showVisualizer = Boolean(
    recordingVisualizer &&
      (vizSessionState === 'permission' ||
        vizSessionState === 'listening' ||
        vizSessionState === 'recording' ||
        vizSessionState === 'paused' ||
        vizSessionState === 'finalizing')
  );

  // Animate live waveform canvas inside the sticky Interactive Video Player while recording
  useEffect(() => {
    if (vizSessionState !== 'recording') return;
    const canvas = visualizerCanvasRef.current;
    const analyser = analyserNodeRef?.current;
    if (!canvas || !analyser) return;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    const render = () => {
      visualizerAnimRef.current = requestAnimationFrame(render);
      drawWaveformFrame(canvas, analyser, dataArray, 36);
    };
    render();
    return () => {
      if (visualizerAnimRef.current) {
        cancelAnimationFrame(visualizerAnimRef.current);
        visualizerAnimRef.current = null;
      }
    };
  }, [vizSessionState, analyserNodeRef]);

  // Auto-scroll compact visualizer live transcript to latest accumulated text
  useEffect(() => {
    const el = visualizerTranscriptRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [recordingVisualizer?.liveRecognizedText]);

  return (
    <div className="sticky top-[64px] z-30 bg-[#191b25]/95 backdrop-blur-md border border-[#3b494c] rounded-2xl px-3 py-2.5 space-y-2 shadow-lg min-w-0 max-w-full overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 min-h-[36px]">
        {/* Left: Transport Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevSegment}
            aria-label={t.player.prevSegment}
            className="p-1.5 rounded-full bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => (isPlaying ? playerRefOut.current?.pause() : playerRefOut.current?.play())}
            aria-label={isPlaying ? t.player.pause : t.player.play}
            className="w-8 h-8 rounded-full bg-[#00e5ff] hover:bg-[#3beeff] text-[#001f24] flex items-center justify-center shadow-[0_0_12px_rgba(0,229,255,0.28)] cursor-pointer shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={onNextSegment}
            aria-label={t.player.nextSegment}
            className="p-1.5 rounded-full bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleLoopSegment}
            aria-pressed={Boolean(loopSegment)}
            aria-label={t.player.loop}
            className={`px-2 py-1 rounded-full text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
              loopSegment
                ? 'bg-[#00e5ff]/20 border-[#00e5ff]/60 text-[#c3f5ff]'
                : 'bg-[#0c0e17] border-[#3b494c] text-[#bac9cc] hover:text-[#e1e1ef]'
            }`}
          >
            <Repeat className="w-3 h-3" />
            <span>{loopSegment ? t.player.looping : t.player.loop}</span>
          </button>
        </div>

        {/* Right: Speed + Sync Badge */}
        <div className="flex items-center gap-1.5">
          <div
            className="flex items-center bg-[#0c0e17] border border-[#3b494c] rounded-full p-0.5"
            role="group"
            aria-label={t.player.playbackSpeedAria}
          >
            {SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => playerRefOut.current?.setPlaybackRate(rate)}
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-tabular font-semibold cursor-pointer ${
                  Math.abs(playbackRate - rate) < 0.03
                    ? 'bg-[#00e5ff] text-[#001f24]'
                    : 'text-[#bac9cc] hover:text-[#e1e1ef]'
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Progress Bar & Status Line */}
      <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
        <span className="font-mono-tabular text-[#bac9cc] shrink-0">
          {formatTimestamp(currentTime)} / {formatTimestamp(duration)}
        </span>

        <div className="flex-1 min-w-[40px] h-1.5 bg-[#0c0e17] rounded-full overflow-hidden border border-[#3b494c]/60">
          <div
            className="h-full bg-[#00e5ff] transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {isAdPlaying ? (
          <span className="text-[10px] font-semibold text-[#ffb1c4] shrink-0">
            {t.player.waitingForAd}
          </span>
        ) : isDemoLesson ? (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#92e700]/15 text-[#c2ff77] border border-[#92e700]/35 shrink-0">
            {t.player.offlineDemoAudio}
          </span>
        ) : isSyncedToVideo ? (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#00e5ff]/15 text-[#c3f5ff] border border-[#00e5ff]/35 flex items-center gap-1 shrink-0">
            <Youtube className="w-3 h-3 text-[#00e5ff]" />
            <span>{t.player.synced}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={onOpenInYouTube}
            className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#282933] hover:bg-[#373943] text-[#c3f5ff] border border-[#00e5ff]/40 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ExternalLink className="w-2.5 h-2.5" />
            <span>{t.player.openInYouTube}</span>
          </button>
        )}
      </div>

      {/* Moved Live Voice Input Visualizer (active during permission/listening/recording/paused/finalizing) */}
      {showVisualizer && recordingVisualizer && (
        <div
          data-testid="player-voice-visualizer"
          className="pt-2 border-t border-[#3b494c]/70 space-y-2 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e1e1ef] min-w-0 flex-1">
              {vizSessionState === 'permission' || vizSessionState === 'finalizing' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00e5ff] shrink-0" />
              ) : vizSessionState === 'listening' ? (
                <Volume2 className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
              ) : vizSessionState === 'paused' ? (
                <Pause className="w-3.5 h-3.5 text-[#ffb1c4] shrink-0" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-[#ffb1c4] animate-pulse shrink-0" />
              )}
              <span className="truncate">
                {vizSessionState === 'permission'
                  ? t.player.requestingMic
                  : vizSessionState === 'listening'
                  ? t.player.listeningToNative
                  : vizSessionState === 'paused'
                  ? t.player.recordingPaused
                  : vizSessionState === 'finalizing'
                  ? t.player.finalizingTake
                  : recordingVisualizer.mode === 'simultaneous'
                  ? t.player.simultaneousRecordingNow
                  : t.player.recordingNow}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-mono-tabular font-semibold text-[#c3f5ff]">
                {recordingVisualizer.recordingSec.toFixed(1)}s /{' '}
                {recordingVisualizer.targetDurationSec.toFixed(1)}s
              </span>

              {vizSessionState === 'listening' && onSkipListenRecordNow && (
                <button
                  type="button"
                  onClick={onSkipListenRecordNow}
                  className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#00e5ff] hover:bg-[#3beeff] text-[#001f24] cursor-pointer whitespace-nowrap"
                >
                  {t.shadowing.recordImmediately}
                </button>
              )}

              {onStopRecording && vizSessionState !== 'finalizing' && (
                <button
                  type="button"
                  data-testid="player-stop-recording"
                  onClick={onStopRecording}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#b20055] hover:bg-[#cc0062] text-[#ffc0cf] border border-[#ffb1c4]/45 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Square className="w-2.5 h-2.5 fill-current" />
                  <span>{t.player.stopRecording}</span>
                </button>
              )}
            </div>
          </div>

          {(vizSessionState === 'recording' || vizSessionState === 'paused') && (
            <>
              <canvas
                ref={visualizerCanvasRef}
                width={380}
                height={36}
                className="w-full h-9 bg-[#0c0e17] border border-[#3b494c] rounded-xl"
              />
              <div className="px-2.5 py-1.5 bg-[#0c0e17] border border-[#3b494c] rounded-xl flex items-start justify-between gap-2 min-w-0">
                <p
                  ref={visualizerTranscriptRef}
                  className="text-[11px] text-[#e1e1ef] max-h-14 overflow-y-auto transcript-scroll leading-snug break-words min-w-0 flex-1"
                >
                  {recordingVisualizer.liveRecognizedText?.trim() ||
                    (recordingVisualizer.difficulty === 'hard'
                      ? t.shadowing.localWhisperPlaceholder
                      : t.player.liveAsrWaiting)}
                </p>
                {recordingVisualizer.isStreamingChunk && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#92e700]/15 text-[#c2ff77] border border-[#92e700]/40 text-[10px] font-semibold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#c2ff77] animate-pulse" />
                    <span>{t.player.streamingPcm}</span>
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
