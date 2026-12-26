import type {
  YouTubeBridgeCaptionCheckResponse,
  YouTubeBridgeCaptionResponse,
} from '../background/messages';

export const MAIN_BRIDGE_CHANNEL = 'ECHO_LEARNING_YT_MAIN_BRIDGE_V1';

export type MainBridgeRequestPayload =
  | { type: 'PING' }
  | { type: 'CHECK_CAPTIONS'; videoId: string }
  | {
      type: 'EXTRACT_CAPTIONS';
      videoId: string;
      preferredLanguage: 'en' | 'ja';
    };

export type MainBridgeResponsePayload =
  | { ok: true; pong: true }
  | YouTubeBridgeCaptionCheckResponse
  | YouTubeBridgeCaptionResponse
  | { ok: false; error: string };

export interface MainBridgeRequestMessage {
  channel: typeof MAIN_BRIDGE_CHANNEL;
  direction: 'TO_MAIN';
  requestId: string;
  payload: MainBridgeRequestPayload;
}

export interface MainBridgeResponseMessage {
  channel: typeof MAIN_BRIDGE_CHANNEL;
  direction: 'FROM_MAIN';
  requestId: string;
  payload: MainBridgeResponsePayload;
}

export const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function isValidYouTubeVideoId(videoId: unknown): videoId is string {
  return typeof videoId === 'string' && YOUTUBE_VIDEO_ID_RE.test(videoId);
}

export function isValidPreferredLanguage(lang: unknown): lang is 'en' | 'ja' {
  return lang === 'en' || lang === 'ja';
}

export function isMainBridgeRequestMessage(
  data: unknown
): data is MainBridgeRequestMessage {
  if (!data || typeof data !== 'object') return false;
  const rec = data as Record<string, unknown>;
  if (rec.channel !== MAIN_BRIDGE_CHANNEL) return false;
  if (rec.direction !== 'TO_MAIN') return false;
  if (typeof rec.requestId !== 'string' || !rec.requestId.trim()) return false;
  if (!rec.payload || typeof rec.payload !== 'object') return false;
  const type = (rec.payload as Record<string, unknown>).type;
  return type === 'PING' || type === 'CHECK_CAPTIONS' || type === 'EXTRACT_CAPTIONS';
}

export function isMainBridgeResponseMessage(
  data: unknown
): data is MainBridgeResponseMessage {
  if (!data || typeof data !== 'object') return false;
  const rec = data as Record<string, unknown>;
  if (rec.channel !== MAIN_BRIDGE_CHANNEL) return false;
  if (rec.direction !== 'FROM_MAIN') return false;
  if (typeof rec.requestId !== 'string' || !rec.requestId.trim()) return false;
  return Boolean(rec.payload && typeof rec.payload === 'object');
}
