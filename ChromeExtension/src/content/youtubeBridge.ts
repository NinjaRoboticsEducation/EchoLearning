import type {
  YouTubeBridgeCaptionCheckResponse,
  YouTubeBridgeCaptionResponse,
  YouTubeBridgeCommand,
  YouTubeBridgeEvent,
  YouTubeBridgeState,
} from '../background/messages';
import {
  MAIN_BRIDGE_CHANNEL,
  isMainBridgeResponseMessage,
  type MainBridgeRequestPayload,
  type MainBridgeResponsePayload,
} from './mainBridgeProtocol';
import {
  extractCaptionTracksFromPlayerResponse,
  extractCaptionsWithInnertubeFallback,
  extractInnertubeApiKeyFromText,
  extractPlayerResponseFromText,
  type YouTubePlayerResponse,
} from '../services/captionParser';
import { evaluateRangeGuardTick } from './rangeGuardUtils';

(function initEchoLearningYouTubeBridge() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const globalFlag = '__echoLearningBridgeInitialized';
  if ((window as unknown as Record<string, unknown>)[globalFlag]) return;
  (window as unknown as Record<string, unknown>)[globalFlag] = true;

  let activeVideoEl: HTMLVideoElement | null = null;
  let lastUrl = window.location.href;
  let lastVideoId = extractVideoId(lastUrl);
  let lastAdState = false;
  let pendingSeekSec: number | null = null;
  let pendingPlayAfterSeek = false;
  let ignoreNextPauseEvent = false;
  let echoControlActive = false;
  let endGuardTriggeredForVideo: string | null = null;

  function cancelYouTubeUpNextAutoplay(): void {
    try {
      const cancelBtn = document.querySelector<HTMLElement>(
        '.ytp-autonav-endscreen-upnext-cancel-button, .ytp-upnext-cancel-button'
      );
      if (cancelBtn) {
        cancelBtn.click();
      }
    } catch {
      // Ignore DOM click errors
    }
  }

  function guardEndOfVideo(video: HTMLVideoElement): boolean {
    if (!echoControlActive || isAdPlaying()) return false;
    const dur = Number.isFinite(video.duration) ? video.duration : 0;
    if (dur <= 1.2) return false;
    if (!video.paused && video.currentTime >= dur - 0.18) {
      const vid = extractVideoId(window.location.href) || 'current';
      if (endGuardTriggeredForVideo === vid) return true;
      endGuardTriggeredForVideo = vid;
      ignoreNextPauseEvent = true;
      try {
        video.pause();
        video.currentTime = Math.max(0, dur - 0.18);
      } catch {
        // Ignore pause/seek errors
      }
      cancelYouTubeUpNextAutoplay();
      if (activeRange && !activeRange.settled) {
        const sid = activeRange.sessionId;
        activeRange.settled = true;
        clearActiveRange(undefined, true);
        sendEvent({ type: 'YT_EVT_SEGMENT_ENDED', sessionId: sid });
      }
      sendEvent({ type: 'YT_EVT_VIDEO_ENDED' });
      sendEvent({ type: 'YT_EVT_STATE', state: readBridgeState() });
      return true;
    }
    if (video.currentTime < dur - 0.8) {
      endGuardTriggeredForVideo = null;
    }
    return false;
  }

  interface RangeGuard {
    sessionId: number;
    startSec: number;
    endSec: number;
    startedAtMs: number;
    seekSettled: boolean;
    reseeked: boolean;
    rafId: number | null;
    intervalId: ReturnType<typeof setInterval> | null;
    settled: boolean;
  }
  let activeRange: RangeGuard | null = null;

  function extractVideoId(rawUrl: string): string | null {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.pathname === '/watch') {
        const v = parsed.searchParams.get('v');
        return v && /^[A-Za-z0-9_-]{11}$/.test(v) ? v : null;
      }
      const shorts = parsed.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
      if (shorts) return shorts[1];
      const live = parsed.pathname.match(/^\/live\/([A-Za-z0-9_-]{11})/);
      if (live) return live[1];
    } catch {
      return null;
    }
    return null;
  }

  function findVideoElement(): HTMLVideoElement | null {
    return (
      document.querySelector<HTMLVideoElement>('video.html5-main-video') ||
      document.querySelector<HTMLVideoElement>('video')
    );
  }

  function isAdPlaying(): boolean {
    return Boolean(document.querySelector('.html5-video-player.ad-showing'));
  }

  function sendEvent(evt: YouTubeBridgeEvent): void {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        void chrome.runtime.sendMessage(evt).catch(() => {
          // Side panel might be closed; ignore
        });
      }
    } catch {
      // Ignore
    }
  }

  function readBridgeState(): YouTubeBridgeState {
    const video = findVideoElement();
    const ad = isAdPlaying();
    const titleEl =
      document.querySelector<HTMLElement>('h1.ytd-watch-metadata yt-formatted-string') ||
      document.querySelector<HTMLElement>('#title h1');
    const channelEl =
      document.querySelector<HTMLElement>('#owner #channel-name a') ||
      document.querySelector<HTMLElement>('ytd-channel-name a');

    return {
      videoId: extractVideoId(window.location.href),
      title: titleEl?.textContent?.trim() || document.title.replace(/\s*-\s*YouTube$/i, '').trim(),
      channel: channelEl?.textContent?.trim() || undefined,
      currentTime: video && Number.isFinite(video.currentTime) ? video.currentTime : 0,
      duration: video && Number.isFinite(video.duration) ? video.duration : 0,
      isPlaying: Boolean(video && !video.paused && !video.ended && !ad),
      playbackRate: video && Number.isFinite(video.playbackRate) ? video.playbackRate : 1,
      isAdPlaying: ad,
      readyState: video ? video.readyState : 0,
    };
  }

  function clearActiveRange(reason?: 'manual_pause' | 'replaced' | 'cancelled' | 'error', silent = false) {
    if (!activeRange) return;
    const guard = activeRange;
    activeRange = null;
    if (guard.rafId !== null) cancelAnimationFrame(guard.rafId);
    if (guard.intervalId !== null) clearInterval(guard.intervalId);
    if (!guard.settled && !silent && reason) {
      guard.settled = true;
      sendEvent({
        type: 'YT_EVT_SEGMENT_CANCELLED',
        sessionId: guard.sessionId,
        reason,
      });
    }
  }

  function checkAdStateChange(): boolean {
    const ad = isAdPlaying();
    if (ad !== lastAdState) {
      lastAdState = ad;
      if (ad && activeRange) {
        clearActiveRange('cancelled', false);
      }
      sendEvent({ type: 'YT_EVT_AD_STATE', isAd: ad });
      sendEvent({ type: 'YT_EVT_STATE', state: readBridgeState() });
    }
    return ad;
  }

  function flushPendingSeek(video: HTMLVideoElement): void {
    if (pendingSeekSec === null || video.readyState < 1) return;
    const target = Math.max(0, pendingSeekSec);
    pendingSeekSec = null;
    try {
      video.currentTime = target;
    } catch {
      // Ignore transient seek errors
    }
    if (pendingPlayAfterSeek) {
      pendingPlayAfterSeek = false;
      void video.play().catch(() => {});
    }
  }

  function seekToSeconds(seconds: number, playAfterSeek = false): void {
    const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    const video = findVideoElement();
    if (!video || video.readyState < 1) {
      pendingSeekSec = safeSec;
      pendingPlayAfterSeek = playAfterSeek;
      return;
    }
    pendingSeekSec = null;
    pendingPlayAfterSeek = false;
    try {
      video.currentTime = safeSec;
    } catch {
      // Ignore
    }
    if (playAfterSeek) {
      void video.play().catch(() => {});
    }
  }

  function startRangeGuard(sessionId: number, startSec: number, endSec: number): void {
    clearActiveRange('replaced', false);
    if (checkAdStateChange()) {
      sendEvent({
        type: 'YT_EVT_SEGMENT_CANCELLED',
        sessionId,
        reason: 'error',
      });
      return;
    }

    const safeStart = Math.max(0, startSec);
    const safeEnd = Math.max(safeStart + 0.15, endSec);
    const guard: RangeGuard = {
      sessionId,
      startSec: safeStart,
      endSec: safeEnd,
      startedAtMs: Date.now(),
      seekSettled: false,
      reseeked: false,
      rafId: null,
      intervalId: null,
      settled: false,
    };
    activeRange = guard;

    seekToSeconds(safeStart, true);

    const evaluateGuard = (video: HTMLVideoElement): boolean => {
      if (!activeRange || activeRange.sessionId !== guard.sessionId || guard.settled) return true;
      const result = evaluateRangeGuardTick(
        {
          startSec: guard.startSec,
          endSec: guard.endSec,
          startedAtMs: guard.startedAtMs,
          seekSettled: guard.seekSettled,
          reseeked: guard.reseeked,
        },
        {
          currentTime: video.currentTime,
          readyState: video.readyState,
          seeking: video.seeking,
        },
        Date.now()
      );
      guard.seekSettled = result.nextSeekSettled;
      guard.reseeked = result.nextReseeked;

      if (result.action === 'reseek') {
        seekToSeconds(guard.startSec, true);
        return false;
      }
      if (result.action === 'end') {
        guard.settled = true;
        clearActiveRange(undefined, true);
        ignoreNextPauseEvent = true;
        try {
          video.pause();
        } catch {
          // Ignore
        }
        sendEvent({
          type: 'YT_EVT_SEGMENT_ENDED',
          sessionId: guard.sessionId,
        });
        sendEvent({ type: 'YT_EVT_STATE', state: readBridgeState() });
        return true;
      }
      return false;
    };

    const tick = () => {
      if (!activeRange || activeRange.sessionId !== guard.sessionId || guard.settled) return;
      if (checkAdStateChange()) return;

      const video = findVideoElement();
      if (!video) return;

      if (evaluateGuard(video)) return;

      guard.rafId = requestAnimationFrame(tick);
    };

    guard.rafId = requestAnimationFrame(tick);
    guard.intervalId = setInterval(() => {
      if (!activeRange || activeRange.sessionId !== guard.sessionId || guard.settled) return;
      const video = findVideoElement();
      if (!video || isAdPlaying()) return;
      evaluateGuard(video);
    }, 50);
  }

  function attachVideoListeners(video: HTMLVideoElement): void {
    if (activeVideoEl === video) return;
    activeVideoEl = video;

    const pushState = () => {
      checkAdStateChange();
      sendEvent({ type: 'YT_EVT_STATE', state: readBridgeState() });
    };

    video.addEventListener('loadedmetadata', () => {
      flushPendingSeek(video);
      pushState();
    });
    video.addEventListener('play', () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      if (dur > 1.2 && video.currentTime < dur - 0.5) {
        endGuardTriggeredForVideo = null;
      }
      pushState();
    });
    video.addEventListener('timeupdate', () => {
      guardEndOfVideo(video);
    });
    video.addEventListener('seeked', () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      if (dur > 1.2 && video.currentTime < dur - 0.5) {
        endGuardTriggeredForVideo = null;
      }
      if (activeRange && !activeRange.settled) {
        if (Math.abs(video.currentTime - activeRange.startSec) <= 1.2) {
          activeRange.seekSettled = true;
          if (video.paused && !isAdPlaying()) {
            void video.play().catch(() => {});
          }
        }
      }
      pushState();
    });
    video.addEventListener('ratechange', pushState);
    video.addEventListener('pause', () => {
      if (ignoreNextPauseEvent) {
        ignoreNextPauseEvent = false;
      } else if (activeRange && !activeRange.settled) {
        clearActiveRange('manual_pause', false);
      }
      pushState();
    });
    video.addEventListener('ended', () => {
      if (echoControlActive && !isAdPlaying()) {
        cancelYouTubeUpNextAutoplay();
        const dur = Number.isFinite(video.duration) ? video.duration : 0;
        if (dur > 1.2) {
          ignoreNextPauseEvent = true;
          try {
            video.pause();
            video.currentTime = Math.max(0, dur - 0.18);
          } catch {
            // Ignore
          }
        }
        setTimeout(cancelYouTubeUpNextAutoplay, 250);
      }
      if (activeRange && !activeRange.settled) {
        const sid = activeRange.sessionId;
        activeRange.settled = true;
        clearActiveRange(undefined, true);
        sendEvent({ type: 'YT_EVT_SEGMENT_ENDED', sessionId: sid });
      }
      sendEvent({ type: 'YT_EVT_VIDEO_ENDED' });
      pushState();
    });

    if (video.readyState >= 1) {
      flushPendingSeek(video);
    }
  }

  function checkNavigationAndVideo(): void {
    const href = window.location.href;
    const vid = extractVideoId(href);
    if (href !== lastUrl || vid !== lastVideoId) {
      lastUrl = href;
      lastVideoId = vid;
      clearActiveRange('cancelled', true);
      pendingSeekSec = null;
      pendingPlayAfterSeek = false;
      sendEvent({
        type: 'YT_EVT_VIDEO_CHANGED',
        videoId: vid,
        url: href,
        title: document.title.replace(/\s*-\s*YouTube$/i, '').trim(),
      });
    }
    const video = findVideoElement();
    if (video) {
      attachVideoListeners(video);
    }
    checkAdStateChange();
  }

  window.addEventListener('yt-navigate-finish', () => {
    setTimeout(checkNavigationAndVideo, 60);
  });
  window.addEventListener('popstate', () => {
    setTimeout(checkNavigationAndVideo, 60);
  });

  // Periodic sync while playing + lightweight SPA/ad guard
  setInterval(() => {
    checkNavigationAndVideo();
    const video = findVideoElement();
    if (video && !video.paused && !video.ended) {
      if (!guardEndOfVideo(video)) {
        sendEvent({ type: 'YT_EVT_STATE', state: readBridgeState() });
      }
    }
  }, 180);

  function findPlayerResponseInDocumentScripts(videoId: string): YouTubePlayerResponse | null {
    const scripts = document.querySelectorAll('script');
    for (let i = 0; i < scripts.length; i += 1) {
      const content = scripts[i]?.textContent || '';
      if (!content || !content.includes('ytInitialPlayerResponse')) continue;
      const parsed = extractPlayerResponseFromText(content, videoId);
      if (parsed && parsed.videoDetails?.videoId === videoId) {
        return parsed;
      }
    }
    return null;
  }

  function findInnertubeApiKeyInDocumentScripts(): string | null {
    const scripts = document.querySelectorAll('script');
    for (let i = 0; i < scripts.length; i += 1) {
      const content = scripts[i]?.textContent || '';
      if (!content || !content.includes('INNERTUBE_API_KEY')) continue;
      const key = extractInnertubeApiKeyFromText(content);
      if (key) return key;
    }
    return null;
  }

  function checkCaptionsAvailability(videoId: string): YouTubeBridgeCaptionCheckResponse {
    try {
      const playerResponse = findPlayerResponseInDocumentScripts(videoId);
      if (!playerResponse) {
        return { ok: false, hasCaptions: false, languages: [], isAutoGenerated: false };
      }
      const tracks = extractCaptionTracksFromPlayerResponse(playerResponse);
      const languages = Array.from(
        new Set(
          tracks
            .map((t) => (t.languageCode || '').trim())
            .filter(Boolean)
        )
      );
      const hasManual = tracks.some(
        (t) => t.kind !== 'asr' && !String(t.vssId || '').startsWith('a.')
      );
      return {
        ok: true,
        hasCaptions: tracks.length > 0,
        languages,
        isAutoGenerated: tracks.length > 0 && !hasManual,
      };
    } catch {
      return { ok: false, hasCaptions: false, languages: [], isAutoGenerated: false };
    }
  }

  function requestFromMainWorld(
    payload: MainBridgeRequestPayload,
    timeoutMs: number
  ): Promise<MainBridgeResponsePayload | null> {
    const requestId = `echo_mb_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    return new Promise<MainBridgeResponsePayload | null>((resolve) => {
      let settled = false;
      const done = (result: MainBridgeResponsePayload | null) => {
        if (settled) return;
        settled = true;
        window.removeEventListener('message', onMessage);
        clearTimeout(timer);
        resolve(result);
      };
      const onMessage = (event: MessageEvent<unknown>) => {
        if (event.source !== window) return;
        if (event.origin !== window.location.origin) return;
        if (!isMainBridgeResponseMessage(event.data)) return;
        if (event.data.requestId !== requestId) return;
        done(event.data.payload);
      };
      const timer = setTimeout(() => done(null), timeoutMs);
      window.addEventListener('message', onMessage);
      try {
        window.postMessage(
          {
            channel: MAIN_BRIDGE_CHANNEL,
            direction: 'TO_MAIN',
            requestId,
            payload,
          },
          window.location.origin
        );
      } catch {
        done(null);
      }
    });
  }

  async function extractCaptionsForVideo(
    videoId: string,
    preferredLanguage: 'en' | 'ja'
  ): Promise<YouTubeBridgeCaptionResponse> {
    // 1. Primary path: ask MAIN-world bridge so InnerTube POSTs carry genuine Origin: https://www.youtube.com
    let mainBridgeError: string | undefined;
    const mainResp = await requestFromMainWorld(
      { type: 'EXTRACT_CAPTIONS', videoId, preferredLanguage },
      15000
    );
    if (mainResp && mainResp.ok && 'captions' in mainResp && mainResp.captions?.cues?.length) {
      return { ok: true, captions: mainResp.captions };
    }
    if (mainResp && !mainResp.ok && 'error' in mainResp && mainResp.error) {
      mainBridgeError = mainResp.error;
    }

    // 2. Secondary fallback: isolated-world extraction
    try {
      let playerResponse = findPlayerResponseInDocumentScripts(videoId);
      let innertubeApiKey = findInnertubeApiKeyInDocumentScripts();
      let htmlText: string | null = null;

      if (!playerResponse || !innertubeApiKey) {
        const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
        const res = await fetch(watchUrl, { credentials: 'omit' });
        if (res.ok) {
          htmlText = await res.text();
          if (!playerResponse) {
            playerResponse = extractPlayerResponseFromText(htmlText, videoId);
          }
          if (!innertubeApiKey) {
            innertubeApiKey = extractInnertubeApiKeyFromText(htmlText);
          }
        } else if (!playerResponse) {
          return {
            ok: false,
            error:
              mainBridgeError ||
              `Failed to fetch YouTube watch page (HTTP ${res.status}).`,
          };
        }
      }

      const captions = await extractCaptionsWithInnertubeFallback({
        videoId,
        preferredLanguage,
        initialPlayerResponse: playerResponse,
        innertubeApiKey,
        htmlText,
        credentials: 'omit',
      });
      return { ok: true, captions };
    } catch (err) {
      const isoErr = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        error: mainBridgeError || isoErr,
      };
    }
  }

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
      if (!message || typeof message !== 'object' || !('type' in message)) return false;
      const cmd = message as YouTubeBridgeCommand;
      echoControlActive = true;
      const video = findVideoElement();

      switch (cmd.type) {
        case 'YT_CMD_GET_STATE': {
          if (video) attachVideoListeners(video);
          sendResponse({ ok: true, state: readBridgeState() });
          return false;
        }
        case 'YT_CMD_SEEK': {
          clearActiveRange('cancelled', true);
          seekToSeconds(cmd.seconds, false);
          sendResponse({ ok: true, state: readBridgeState() });
          return false;
        }
        case 'YT_CMD_PLAY': {
          if (video && !isAdPlaying()) {
            void video.play().catch(() => {});
          }
          sendResponse({ ok: true, state: readBridgeState() });
          return false;
        }
        case 'YT_CMD_PAUSE': {
          ignoreNextPauseEvent = true;
          clearActiveRange('cancelled', true);
          if (video) {
            try {
              video.pause();
            } catch {
              // Ignore
            }
          }
          sendResponse({ ok: true, state: readBridgeState() });
          return false;
        }
        case 'YT_CMD_SET_RATE': {
          if (video && Number.isFinite(cmd.rate) && cmd.rate >= 0.25 && cmd.rate <= 2.5) {
            video.playbackRate = cmd.rate;
          }
          sendResponse({ ok: true, state: readBridgeState() });
          return false;
        }
        case 'YT_CMD_PLAY_RANGE': {
          startRangeGuard(cmd.sessionId, cmd.startSec, cmd.endSec);
          sendResponse({ ok: true, state: readBridgeState() });
          return false;
        }
        case 'YT_CMD_CANCEL_RANGE': {
          clearActiveRange('cancelled', Boolean(cmd.silent));
          if (cmd.pauseVideo && video) {
            ignoreNextPauseEvent = true;
            try {
              video.pause();
            } catch {
              // Ignore
            }
          }
          sendResponse({ ok: true, state: readBridgeState() });
          return false;
        }
        case 'YT_CMD_GET_CAPTIONS': {
          void extractCaptionsForVideo(cmd.videoId, cmd.preferredLanguage).then((result) => {
            sendResponse(result);
          });
          return true;
        }
        case 'YT_CMD_CHECK_CAPTIONS': {
          const syncRes = checkCaptionsAvailability(cmd.videoId);
          if (syncRes.ok) {
            sendResponse(syncRes);
            return false;
          }
          void requestFromMainWorld(
            { type: 'CHECK_CAPTIONS', videoId: cmd.videoId },
            3500
          ).then((mainRes) => {
            if (mainRes && mainRes.ok && 'hasCaptions' in mainRes) {
              sendResponse(mainRes);
            } else {
              sendResponse(syncRes);
            }
          });
          return true;
        }
        default:
          return false;
      }
    });
  }

  checkNavigationAndVideo();
})();
