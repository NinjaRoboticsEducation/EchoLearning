import { Modality } from '@google/genai';
import type { LiveConnectConfig, LiveServerMessage, Session } from '@google/genai';
import type { LiveAsrCallbacks, LiveAsrSessionHandle } from '../platform/types';
import type { LanguageCode } from '../types';
import { cleanAsrRepetitions } from './acousticsBrowser';
import { getGeminiApiKey } from './extensionDb';
import { getBrowserLiveClient, uint8ToBase64 } from './geminiClient';

export const MAX_SESSION_ROLLOVERS = 40;

export function getRolloverBackoffMs(rolloverCount: number): number {
  return Math.min(2000, 400 * 2 ** Math.min(Math.max(0, rolloverCount), 3));
}

function buildLiveConfig(
  liveModel: string,
  language: LanguageCode,
  silenceMs: number
): LiveConnectConfig {
  const isTranscribeModel = liveModel.toLowerCase().includes('transcribe');
  const clampedSilence = Math.max(
    250,
    Math.min(2000, Number.isFinite(silenceMs) ? silenceMs : 650)
  );

  if (isTranscribeModel) {
    return {
      responseModalities: [Modality.TEXT],
      inputAudioTranscription: {
        languageCodes: [language === 'ja' ? 'ja-JP' : 'en-US'],
      },
      realtimeInputConfig: {
        automaticActivityDetection: {
          silenceDurationMs: clampedSilence,
        },
      },
    };
  }

  return {
    responseModalities: [Modality.AUDIO],
    inputAudioTranscription: {},
    systemInstruction:
      'You are a silent, strictly literal speech recognition listener during a language shadowing drill. Do not speak or interrupt the learner. Never autocorrect mispronounced, incomplete, slurred, or wrong words into grammatically polished target sentences—transcribe strictly and literally what is audibly heard.',
    realtimeInputConfig: {
      automaticActivityDetection: {
        silenceDurationMs: clampedSilence,
      },
    },
  };
}

export function connectBrowserLiveAsr(
  language: LanguageCode,
  silenceMs: number,
  callbacks: LiveAsrCallbacks
): LiveAsrSessionHandle {
  let liveSession: Session | null = null;
  let closed = false;
  let stopping = false;
  let reconnecting = false;
  let rolloverCount = 0;
  let committedText = '';
  let latestInterim = '';
  let stopTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let stopResolve: ((finalText: string) => void) | null = null;
  const pendingAudioFrames: Uint8Array[] = [];

  const joinTranscript = (committed: string, interim: string): string => {
    const sep = language === 'ja' ? '' : ' ';
    const pieces = [committed.trim(), interim.trim()].filter(Boolean);
    return cleanAsrRepetitions(pieces.join(sep));
  };

  const appendCommitted = (piece: string) => {
    const trimmed = piece.trim();
    if (!trimmed) return;
    const sep =
      language === 'ja' || !committedText || committedText.endsWith(' ') ? '' : ' ';
    committedText = `${committedText}${sep}${trimmed}`;
  };

  const closeUpstream = () => {
    if (liveSession) {
      const ref = liveSession;
      liveSession = null;
      try {
        ref.close();
      } catch {
        // Ignore close errors
      }
    }
  };

  const finalizeAndClose = () => {
    if (closed) return;
    closed = true;
    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    const finalText = joinTranscript(committedText, latestInterim);
    callbacks.onComplete?.(finalText);
    if (stopResolve) {
      const res = stopResolve;
      stopResolve = null;
      res(finalText);
    }
    closeUpstream();
    callbacks.onClose?.();
  };

  const connectUpstream = async () => {
    if (closed || stopping || reconnecting) return;
    reconnecting = true;
    try {
      const key = await getGeminiApiKey();
      if (!key) {
        callbacks.onStatus?.(
          'error',
          'Gemini API key is not configured. Add your key in Settings to use Live ASR.'
        );
        finalizeAndClose();
        return;
      }

      const { liveAi, liveModel } = await getBrowserLiveClient();
      const config = buildLiveConfig(liveModel, language, silenceMs);

      const session = await liveAi.live.connect({
        model: liveModel,
        config,
        callbacks: {
          onopen: () => {
            callbacks.onOpen?.();
            callbacks.onStatus?.('connected');
          },
          onmessage: (msg: LiveServerMessage) => {
            if (closed) return;
            const sc = msg.serverContent as
              | {
                  inputTranscription?: { text?: string };
                  interimInputTranscription?: { text?: string };
                  turnComplete?: boolean;
                }
              | undefined;
            if (!sc) return;

            if (sc.inputTranscription?.text) {
              const delta = sc.inputTranscription.text;
              appendCommitted(delta);
              latestInterim = '';
              const full = joinTranscript(committedText, '');
              callbacks.onTranscript?.(full);
            } else if (sc.interimInputTranscription?.text) {
              latestInterim = sc.interimInputTranscription.text;
              const full = joinTranscript(committedText, latestInterim);
              callbacks.onTranscript?.(full);
            }

            if (stopTimer && sc.turnComplete) {
              finalizeAndClose();
            }
          },
          onerror: (errEvent) => {
            if (closed) return;
            const detail =
              errEvent && typeof errEvent === 'object' && 'message' in errEvent
                ? String((errEvent as { message?: unknown }).message || 'Gemini Live stream error')
                : 'Gemini Live stream error';
            if (latestInterim) {
              appendCommitted(latestInterim);
              latestInterim = '';
            }
            if (rolloverCount >= MAX_SESSION_ROLLOVERS || stopping) {
              callbacks.onStatus?.('error', detail);
              callbacks.onError?.(new Error(detail));
            }
          },
          onclose: () => {
            if (liveSession === session) {
              liveSession = null;
            }
            if (closed) return;
            if (latestInterim) {
              appendCommitted(latestInterim);
              latestInterim = '';
            }
            if (stopping) {
              finalizeAndClose();
              return;
            }
            if (rolloverCount < MAX_SESSION_ROLLOVERS) {
              const delayMs = getRolloverBackoffMs(rolloverCount);
              rolloverCount += 1;
              reconnectTimer = setTimeout(() => {
                reconnectTimer = null;
                void connectUpstream();
              }, delayMs);
              return;
            }
            callbacks.onStatus?.('disconnected');
          },
        },
      });

      if (closed) {
        try {
          session.close();
        } catch {
          // Ignore
        }
        return;
      }

      liveSession = session;

      if (pendingAudioFrames.length > 0) {
        for (const frame of pendingAudioFrames.splice(0)) {
          try {
            session.sendRealtimeInput({
              audio: {
                data: uint8ToBase64(frame),
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          } catch {
            break;
          }
        }
      }
    } catch (err) {
      if (closed) return;
      const message =
        err instanceof Error
          ? err.message
          : 'Could not open Gemini Live voice recognition session.';
      callbacks.onStatus?.('error', message);
      callbacks.onError?.(new Error(message));
      if (rolloverCount === 0) {
        finalizeAndClose();
      }
    } finally {
      reconnecting = false;
    }
  };

  void connectUpstream();

  return {
    sendPcmChunk(pcm16Bytes: Uint8Array) {
      if (closed || stopping || pcm16Bytes.length === 0) return;
      if (!liveSession) {
        if (pendingAudioFrames.length < 60) {
          pendingAudioFrames.push(pcm16Bytes);
        }
        return;
      }
      try {
        liveSession.sendRealtimeInput({
          audio: {
            data: uint8ToBase64(pcm16Bytes),
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } catch {
        if (pendingAudioFrames.length < 60) {
          pendingAudioFrames.push(pcm16Bytes);
        }
      }
    },

    stop(): Promise<string> {
      if (closed) {
        return Promise.resolve(joinTranscript(committedText, latestInterim));
      }
      stopping = true;
      if (liveSession) {
        try {
          liveSession.sendRealtimeInput({ audioStreamEnd: true });
        } catch {
          // Ignore
        }
      }
      return new Promise<string>((resolve) => {
        stopResolve = resolve;
        stopTimer = setTimeout(() => {
          finalizeAndClose();
        }, 900);
      });
    },

    close() {
      finalizeAndClose();
    },

    isOpen() {
      return !closed && liveSession !== null;
    },
  };
}
