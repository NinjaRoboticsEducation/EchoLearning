import type {
  BackgroundRequest,
  BackgroundResponse,
  ExtractedYouTubeCaptions,
  YouTubeBridgeCaptionCheckResponse,
  YouTubeBridgeCaptionResponse,
  YouTubeTabInfo,
} from '../background/messages';
import { getTranslations } from '../i18n/translations';
import {
  cleanAsrRepetitions,
  isWavBytes,
  mergeAudioCoachingIntoReportBrowser,
  type WavAcoustics,
} from '../services/acousticsBrowser';
import {
  buildBalancedCaptionMaterial,
  buildLocalCaptionMaterial,
  buildMaterialFromExtractedCaptions,
  routeFetchTranscriptTiers,
} from '../services/captionFallback';
import {
  extractCaptionTracksFromPlayerResponse,
  extractCaptionsWithInnertubeFallback,
  extractInnertubeApiKeyFromText,
  extractPlayerResponseFromText,
} from '../services/captionParser';
import { lookupDemoDictionaryEntry, seedDemoLessonsIfEmpty } from '../services/demoLesson';
import {
  clearExtCaches,
  clearExtLocalModels,
  deleteExtHistoryReport,
  deleteExtMaterial,
  deleteExtVocabularyItem,
  deleteGeminiApiKey,
  getAllExtHistory,
  getAllExtMaterials,
  getAllExtVocabulary,
  getExtAudioRecordingBlob,
  getExtCachedDictionary,
  getExtCachedTts,
  getExtMaterialById,
  getExtStorageEstimate,
  getExtensionSettings,
  getGeminiApiKey,
  importExtStudyBackup,
  maskApiKey,
  purgeStalePcmChunks,
  setExtCachedDictionary,
  setExtCachedTts,
  setGeminiApiKey,
  saveExtAudioRecording,
  updateExtMaterialSegment,
  updateExtensionSettings,
  upsertExtHistoryReport,
  upsertExtMaterial,
  upsertExtVocabularyItem,
} from '../services/extensionDb';
import {
  base64ToUint8,
  clearCachedGeminiClients,
  extractGeminiStatusCode,
  extractYouTubeIdBrowser,
  fetchYouTubeOembed,
  GeminiApiError,
  GeminiQuotaError,
  GeminiServiceUnavailableError,
  generateTieredShadowingCoachingBrowser,
  generateYouTubeShadowingMaterialBrowser,
  isSameBaseLanguage,
  lookupDictionaryWithGeminiBrowser,
  NATIVE_AUDIO_COACHING_MAX_SEC,
  sha256HexBrowser,
  synthesizePronunciationWavBrowser,
  tokenizeSentenceBrowser,
  transcribeAudioWithGeminiBrowser,
  translateSegmentsBatchBrowser,
  uint8ToBase64,
  validateGeminiApiKey,
} from '../services/geminiClient';
import { connectBrowserLiveAsr } from '../services/liveAsrClient';
import { translateBatchLocal } from '../services/localAiService';
import {
  normalizeShadowingDifficulty,
  type DictionaryLookupResult,
  type LanguageCode,
  type SavedMaterial,
  type ShadowingDifficulty,
  type SubtitleQualityTier,
  type SystemStatus,
  type ThinkingLevel,
  type TranscribePreviewResult,
  type UiLocale,
  type VideoMaterial,
  type WordToken,
} from '../types';
import { analyzeWavInWorker, evaluateTakeInWorker } from '../workers/acousticsClient';
import type {
  CaptionAvailabilityInfo,
  EchoPlatform,
  LiveAsrCallbacks,
  LiveAsrSessionHandle,
  ShadowingAnalyzeRequest,
  ShadowingCoachRequest,
  ShadowingEvaluateRequest,
  TranscriptFetchRequest,
} from './types';

function sendBackgroundMessage(req: BackgroundRequest): Promise<BackgroundResponse> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return Promise.resolve({ ok: false, error: 'Chrome extension runtime unavailable.' });
  }
  return new Promise<BackgroundResponse>((resolve) => {
    try {
      chrome.runtime.sendMessage(req, (resp: BackgroundResponse | undefined) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message || 'Runtime error' });
          return;
        }
        resolve(resp ?? { ok: false, error: 'Empty background response.' });
      });
    } catch (err) {
      resolve({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

export class NoYouTubeCaptionsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NoYouTubeCaptionsError';
  }
}

function normalizeExtractedCaptionsMeta(
  cap: ExtractedYouTubeCaptions,
  meta: { title: string; channel: string }
): ExtractedYouTubeCaptions {
  return {
    ...cap,
    title:
      cap.title && !cap.title.startsWith('YouTube Video (')
        ? cap.title
        : meta.title || cap.title,
    channel:
      cap.channel && cap.channel !== 'YouTube Creator'
        ? cap.channel
        : meta.channel || cap.channel,
  };
}

async function tryRelayCaptionsFromTab(
  videoId: string,
  preferredLanguage: LanguageCode,
  meta: { title: string; channel: string }
): Promise<{
  captions: ExtractedYouTubeCaptions | null;
  isReceivingEndMissing?: boolean;
  error?: string;
}> {
  const relayResp = await sendBackgroundMessage({
    type: 'BG_RELAY_TO_YOUTUBE_TAB',
    command: {
      type: 'YT_CMD_GET_CAPTIONS',
      videoId,
      preferredLanguage,
    },
  });
  if (!relayResp.ok) {
    console.warn('[EchoLearning Captions] Tab relay failed:', relayResp.error);
    return {
      captions: null,
      isReceivingEndMissing: Boolean(relayResp.isReceivingEndMissing),
      error: relayResp.error,
    };
  }
  if ('bridgeResponse' in relayResp) {
    const captionResp = relayResp.bridgeResponse as YouTubeBridgeCaptionResponse | undefined;
    if (captionResp?.ok && captionResp.captions && captionResp.captions.cues.length > 0) {
      return {
        captions: normalizeExtractedCaptionsMeta(captionResp.captions, meta),
      };
    }
    if (captionResp?.error) {
      console.warn('[EchoLearning Captions] YouTube bridge caption error:', captionResp.error);
      return { captions: null, error: captionResp.error };
    }
  }
  return { captions: null };
}

async function fetchYouTubeCaptionsViaBridgeOrDirect(
  videoId: string,
  preferredLanguage: LanguageCode,
  meta: { title: string; channel: string }
): Promise<ExtractedYouTubeCaptions | null> {
  // 1. Try any open/matching YouTube tab via youtubeBridge.ts -> MAIN-world bridge (Origin: https://www.youtube.com)
  const relay = await tryRelayCaptionsFromTab(videoId, preferredLanguage, meta);
  if (relay.captions) return relay.captions;

  // 2. Fallback: direct watch page fetch from Side Panel (only if tab wasn't orphaned, works for non-POT-gated tracks)
  if (!relay.isReceivingEndMissing) {
    try {
      const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
      const res = await fetch(watchUrl, { credentials: 'omit' });
      if (res.ok) {
        const html = await res.text();
        const playerResponse = extractPlayerResponseFromText(html, videoId);
        const innertubeApiKey = extractInnertubeApiKeyFromText(html);
        const directCaptions = await extractCaptionsWithInnertubeFallback({
          videoId,
          preferredLanguage,
          initialPlayerResponse: playerResponse,
          innertubeApiKey,
          htmlText: html,
          credentials: 'omit',
        });
        if (directCaptions && directCaptions.cues.length > 0) {
          return normalizeExtractedCaptionsMeta(directCaptions, meta);
        }
      }
    } catch (err) {
      console.warn('[EchoLearning Captions] Direct Side Panel caption fetch failed:', err);
    }
  }

  // 3. Auto-open/navigate/reload stale YouTube tab so MAIN-world bridge executes with Origin: https://www.youtube.com
  if (typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function') {
    const openResp = await sendBackgroundMessage({
      type: 'BG_OPEN_YOUTUBE_VIDEO',
      videoId,
      reloadIfStale: true,
    });
    if (openResp.ok) {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const polled = await tryRelayCaptionsFromTab(videoId, preferredLanguage, meta);
        if (polled.captions) return polled.captions;
      }
    } else {
      console.warn('[EchoLearning Captions] Failed to open/reload YouTube tab:', openResp.error);
    }
  }

  return null;
}

function isQuotaError(err: unknown): boolean {
  if (err instanceof NoYouTubeCaptionsError) return false;
  if (err instanceof GeminiQuotaError) return true;
  return extractGeminiStatusCode(err) === 429;
}

function isServiceUnavailableFallbackError(err: unknown): boolean {
  if (err instanceof NoYouTubeCaptionsError) {
    return false;
  }
  if (err instanceof GeminiServiceUnavailableError) {
    return true;
  }
  if (err instanceof GeminiApiError) {
    if (err.statusCode === 503 || err.statusCode === 504) {
      return true;
    }
    if (
      err.statusCode === 500 &&
      /high demand|overloaded|UNAVAILABLE|503|504|temporarily unavailable/i.test(err.message)
    ) {
      return true;
    }
  }
  return false;
}

let seededOnBoot = false;
async function ensureInitialDemoMaterials(): Promise<void> {
  if (seededOnBoot) return;
  seededOnBoot = true;
  try {
    void purgeStalePcmChunks().catch(() => {});
    const existing = await getAllExtMaterials();
    if (existing.length === 0) {
      await seedDemoLessonsIfEmpty();
    }
  } catch {
    // Ignore IDB initialization errors in non-browser tests
  }
}

export const extensionPlatform: EchoPlatform = {
  capabilities: {
    runtimeTarget: 'extension',
    hasLocalServer: false,
    hasTailscale: false,
    hasMcp: false,
    requiresByok: true,
    supportsActiveTabDetection: true,
  },

  async healthCheck() {
    const key = await getGeminiApiKey();
    return {
      ok: true,
      mode: 'extension',
      keyConfigured: key.length > 0,
    };
  },

  async getSystemStatus(): Promise<SystemStatus> {
    const [settings, materials, vocabulary, history] = await Promise.all([
      getExtensionSettings(),
      getAllExtMaterials().catch(() => []),
      getAllExtVocabulary().catch(() => []),
      getAllExtHistory().catch(() => []),
    ]);

    return {
      geminiConfigured: settings.hasApiKey,
      models: {
        youtube: settings.models.youtube,
        liveAsr: settings.models.liveAsr,
        coaching: settings.models.coaching,
        dictionary: settings.models.dictionary,
      },
      youtubeThinkingLevel: settings.youtubeThinkingLevel,
      strictLiteralAsr: settings.strictLiteralAsr,
      shadowingDifficulty: settings.shadowingDifficulty,
      sqliteReady: false,
      tailscale: {
        installed: false,
        running: false,
        ip: '',
        hostname: '',
        enabled: false,
      },
      mcp: {
        stdioCommand: '',
        httpEndpoint: '',
        httpEnabled: false,
        stdioEnabled: false,
      },
      counts: {
        materials: materials.length,
        vocabulary: vocabulary.length,
        history: history.length,
      },
    };
  },

  async updateSystemSettings(patch: Record<string, unknown>): Promise<SystemStatus> {
    const nextThinking: ThinkingLevel | undefined =
      patch.youtube_thinking_level !== undefined || patch.youtubeThinkingLevel !== undefined
        ? 'medium'
        : undefined;

    const nextLocale =
      typeof patch.uiLocale === 'string' ? (patch.uiLocale as UiLocale) : undefined;
    const nextMic =
      typeof patch.micPermissionGranted === 'boolean' ? patch.micPermissionGranted : undefined;
    const nextStrictLiteral =
      typeof patch.strictLiteralAsr === 'boolean'
        ? patch.strictLiteralAsr
        : typeof patch.strict_literal_asr === 'boolean'
        ? patch.strict_literal_asr
        : undefined;
    const nextDifficulty: ShadowingDifficulty | undefined =
      patch.shadowingDifficulty === 'regular' ||
      patch.shadowingDifficulty === 'hard' ||
      patch.shadowingDifficulty === 'easy' ||
      patch.shadowingDifficulty === 'medium'
        ? normalizeShadowingDifficulty(patch.shadowingDifficulty)
        : undefined;

    await updateExtensionSettings({
      youtubeThinkingLevel: nextThinking,
      uiLocale: nextLocale,
      micPermissionGranted: nextMic,
      strictLiteralAsr: nextStrictLiteral,
      shadowingDifficulty: nextDifficulty,
    });
    return extensionPlatform.getSystemStatus();
  },

  storage: {
    async getMaterials(): Promise<SavedMaterial[]> {
      await ensureInitialDemoMaterials();
      return getAllExtMaterials();
    },
    getMaterialById: (videoId) => getExtMaterialById(videoId),
    saveMaterial: (video) => upsertExtMaterial(video),
    updateMaterialSegment: (videoId, segmentId, payload) =>
      updateExtMaterialSegment(videoId, segmentId, payload),
    deleteMaterial: (videoId) => deleteExtMaterial(videoId),
    getVocabulary: () => getAllExtVocabulary(),
    saveVocabularyItem: (item) => upsertExtVocabularyItem(item),
    removeVocabularyItem: (id) => deleteExtVocabularyItem(id),
    getHistory: () => getAllExtHistory(),
    savePracticeReport: (report) => upsertExtHistoryReport(report),
    deletePracticeReport: (id) => deleteExtHistoryReport(id),
    async getAudioUrl(recordingId: string): Promise<string | null> {
      if (!recordingId) return null;
      const blob = await getExtAudioRecordingBlob(recordingId);
      if (!blob) return null;
      return URL.createObjectURL(blob);
    },
    importBackup: (backup) => importExtStudyBackup(backup),
  },

  ai: {
    async fetchTranscript(req: TranscriptFetchRequest): Promise<VideoMaterial> {
      const videoId = extractYouTubeIdBrowser(req.urlOrId);
      if (!videoId) {
        throw new Error(
          'Please enter a valid YouTube video URL or 11-character video ID.'
        );
      }

      const uiLocale = req.uiLocale || 'en';
      const t = getTranslations(uiLocale);
      const settings = await getExtensionSettings().catch(() => null);
      const primaryModel = settings?.models?.youtube || 'gemini-4-hydrogen';
      const balancedModel = settings?.models?.subtitleLite || 'gemini-3.5-flash-lite';
      const requestedTier: SubtitleQualityTier =
        req.subtitleQualityTier || settings?.subtitleQualityTier || 'balanced';

      req.onProgress?.({
        message: t.home.checkingLibrary,
        progress: 16,
      });

      const meta = await fetchYouTubeOembed(videoId);
      let cachedCaptions: ExtractedYouTubeCaptions | null = null;
      const loadCaptionsOnce = async (): Promise<ExtractedYouTubeCaptions> => {
        if (cachedCaptions) return cachedCaptions;
        req.onProgress?.({
          title: meta.title,
          message: t.home.fallbackExtractingCaptions,
          progress: 38,
        });
        const extracted = await fetchYouTubeCaptionsViaBridgeOrDirect(
          videoId,
          req.preferredLanguage,
          meta
        );
        if (!extracted || extracted.cues.length === 0) {
          throw new NoYouTubeCaptionsError(t.home.noCaptionsExtractedError);
        }
        cachedCaptions = extracted;
        return extracted;
      };

      const routed = await routeFetchTranscriptTiers({
        requestedTier,
        isQuotaError,
        isUnavailableError: isServiceUnavailableFallbackError,
        notices: {
          highToBalanced: t.home.downgradeHighToBalanced,
          balancedToLocal: t.home.downgradeBalancedToLocal,
          balancedUnavailableToLocal: t.home.balancedUnavailableFallback(balancedModel),
        },
        onStepDown: (nextTier, notice) => {
          req.onProgress?.({
            title: meta.title,
            message: notice,
            progress: nextTier === 'balanced' ? 50 : 72,
            downgradeNotice: notice,
            effectiveTier: nextTier,
          });
        },
        runHigh: async () => {
          req.onProgress?.({
            title: meta.title,
            message: t.home.attemptProgress(1, 4, primaryModel),
            progress: 32,
          });
          return generateYouTubeShadowingMaterialBrowser({
            videoId,
            preferredLanguage: req.preferredLanguage,
            thinkingLevel: req.thinkingLevel,
            uiLocale,
            title: meta.title,
            channel: meta.channel,
            maxAttempts: 4,
            onProgress: (info) => {
              const msg =
                info.attempt === 1
                  ? t.home.attemptProgress(info.attempt, info.maxAttempts, info.model)
                  : t.home.attemptBusyRetrying(
                      info.attempt,
                      info.maxAttempts,
                      info.model,
                      info.status || 503
                    );
              req.onProgress?.({
                title: meta.title,
                message: msg,
                progress: info.progress,
              });
            },
          });
        },
        runHigh503Fallback: async () => {
          const switchingNotice = t.home.fallbackSwitchingNotice(primaryModel);
          req.onProgress?.({
            title: meta.title,
            message: switchingNotice,
            progress: 76,
            fallbackNotice: switchingNotice,
          });
          let captions: ExtractedYouTubeCaptions;
          try {
            captions = await loadCaptionsOnce();
          } catch (capErr) {
            if (capErr instanceof NoYouTubeCaptionsError) {
              throw new GeminiServiceUnavailableError(
                t.home.fallbackNoCaptionsError(primaryModel),
                503
              );
            }
            throw capErr;
          }
          return buildMaterialFromExtractedCaptions({
            captions,
            primaryModel,
            enrichWithFlashLite: true,
          });
        },
        runBalanced: async (downgradeNotice) => {
          const captions = await loadCaptionsOnce();
          const { material } = await buildBalancedCaptionMaterial({
            captions,
            uiLocale,
            downgradeNotice,
            maxAttempts: 4,
            onRetry: (attempt, maxAttempts, model, status) => {
              req.onProgress?.({
                title: meta.title,
                message: t.home.attemptBusyRetrying(attempt, maxAttempts, model, status),
                progress: Math.min(82, 42 + attempt * 8),
                downgradeNotice,
                effectiveTier: 'balanced',
              });
            },
            onProgress: (done, total, model) => {
              const pct = 45 + Math.round((done / Math.max(1, total)) * 42);
              req.onProgress?.({
                title: meta.title,
                message: t.home.balancedChunkProgress(done, total, model),
                progress: pct,
                downgradeNotice,
                effectiveTier: 'balanced',
              });
            },
          });
          return material;
        },
        runLocal: async (downgradeNotice) => {
          const captions = await loadCaptionsOnce();
          req.onProgress?.({
            title: meta.title,
            message: t.home.localProcessingProgress,
            progress: 78,
            downgradeNotice,
            effectiveTier: 'local',
          });
          return buildLocalCaptionMaterial({
            captions,
            uiLocale,
            downgradeNotice,
          });
        },
      });

      req.onProgress?.({
        title: routed.material.title,
        message: 'Saving shadowing transcript locally...',
        progress: 94,
        downgradeNotice: routed.downgradeNotice,
        translatorNeedsDownload: routed.translatorNeedsDownload,
        effectiveTier: routed.effectiveTier,
      });

      await upsertExtMaterial(routed.material);
      return routed.material;
    },

    retokenizeSegment(text: string, language: LanguageCode): Promise<WordToken[]> {
      return tokenizeSentenceBrowser(text, language);
    },

    async lookupDictionary(req): Promise<DictionaryLookupResult> {
      const normalizedWord = req.word.normalize('NFC').toLowerCase();
      const sentenceHash = (await sha256HexBrowser(req.sentence.normalize('NFC'))).slice(0, 16);
      const cacheKey = await sha256HexBrowser(
        `${req.uiLocale}:${req.language}:${normalizedWord}:${sentenceHash}`
      );

      const cached = await getExtCachedDictionary(cacheKey);
      if (cached) {
        return { ...cached, uiLocale: req.uiLocale, cached: true };
      }

      const apiKey = await getGeminiApiKey();
      if (!apiKey) {
        const demoEntry = lookupDemoDictionaryEntry(
          req.word,
          req.language,
          req.uiLocale,
          req.sentence
        );
        if (demoEntry) return demoEntry;
        throw new Error(
          'Add your Google AI Studio Gemini API key to look up new words beyond the built-in Demo Lesson.'
        );
      }

      try {
        const result = await lookupDictionaryWithGeminiBrowser({
          word: req.word,
          sentence: req.sentence,
          language: req.language,
          uiLocale: req.uiLocale,
        });
        await setExtCachedDictionary({
          cacheKey,
          language: req.language,
          uiLocale: req.uiLocale,
          word: req.word,
          sentenceHash,
          result,
        }).catch(() => {});
        return result;
      } catch (err) {
        const demoEntry = lookupDemoDictionaryEntry(
          req.word,
          req.language,
          req.uiLocale,
          req.sentence
        );
        if (demoEntry) return demoEntry;
        throw err;
      }
    },

    async pronounceTts(text: string, language: LanguageCode) {
      const cacheKey = await sha256HexBrowser(`tts:${language}:${text.normalize('NFC')}`);
      const cached = await getExtCachedTts(cacheKey);
      if (cached) {
        const bytes = new Uint8Array(await cached.audioBlob.arrayBuffer());
        return {
          audioBase64: uint8ToBase64(bytes),
          mimeType: cached.mimeType,
          cached: true,
        };
      }

      const generated = await synthesizePronunciationWavBrowser(text, language);
      const bytes = base64ToUint8(generated.audioBase64);
      const blob = new Blob([bytes.slice()], { type: generated.mimeType });
      await setExtCachedTts({
        cacheKey,
        language,
        text,
        mimeType: generated.mimeType,
        audioBlob: blob,
      }).catch(() => {});

      return {
        audioBase64: generated.audioBase64,
        mimeType: generated.mimeType,
        cached: false,
      };
    },

    async transcribeAudio(params): Promise<TranscribePreviewResult> {
      const arrayBuf = await params.audioBlob.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const acoustics: WavAcoustics = isWavBytes(bytes)
        ? await analyzeWavInWorker(arrayBuf)
        : (params.clientAcoustics as WavAcoustics | undefined) || {
            isValidWav: true,
            isSilent: false,
            durationSec: params.durationSec || 0,
            rmsDb: -24,
            energyDb: -24,
            energyDynamicRangeDb: 12,
            pauseCount: 0,
            silenceRatio: 0.2,
            voicedFrames: 25,
            f0StdHz: 18,
            f0StdSt: 1.8,
            f0MedianHz: 165,
            pitchContour: [],
            peakClipRatio: 0,
            isClipped: false,
          };

      let recognizedText = '';
      let asrError: string | undefined;

      const settings = await getExtensionSettings();
      const apiKey = settings.hasApiKey ? await getGeminiApiKey() : '';
      const strictLiteral =
        typeof params.strictLiteral === 'boolean' ? params.strictLiteral : settings.strictLiteralAsr;
      if (acoustics.isValidWav && !acoustics.isSilent) {
        if (!apiKey) {
          asrError = 'No API key configured (local acoustic scoring still works!).';
        } else {
          try {
            recognizedText = await transcribeAudioWithGeminiBrowser(
              bytes,
              params.language,
              params.audioBlob.type || 'audio/wav',
              strictLiteral
            );
          } catch (err) {
            asrError = err instanceof Error ? err.message : 'Gemini transcription failed.';
          }
        }
      }

      return {
        recognizedText,
        isSilent: recognizedText.length > 0 ? false : acoustics.isSilent,
        durationSec: acoustics.durationSec,
        rmsDb: acoustics.rmsDb,
        pauseCount: acoustics.pauseCount,
        silenceRatio: acoustics.silenceRatio,
        pitchContour: acoustics.pitchContour,
        f0StdSt: acoustics.f0StdSt,
        asrError,
        chunkCount: 1,
      };
    },

    async analyzeShadowing(req: ShadowingAnalyzeRequest): Promise<Record<string, unknown>> {
      const primaryBlob = req.wavBlob || req.uploadBlob || null;
      const arrayBuf = primaryBlob ? await primaryBlob.arrayBuffer() : null;
      const bytes = arrayBuf ? new Uint8Array(arrayBuf) : null;
      const hasAudio = Boolean(bytes && bytes.length > 44);

      let recordingId: string | undefined;
      if (hasAudio && primaryBlob) {
        recordingId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        await saveExtAudioRecording(
          recordingId,
          primaryBlob,
          primaryBlob.type || 'audio/wav'
        ).catch(() => {});
      }

      const preAcoustics: WavAcoustics | null =
        bytes && isWavBytes(bytes) && arrayBuf
          ? await analyzeWavInWorker(arrayBuf)
          : (req.clientAcoustics as WavAcoustics | undefined) || null;

      let recognizedText = cleanAsrRepetitions(req.recognizedText || '');
      const settings = await getExtensionSettings();
      const apiKey = settings.hasApiKey ? await getGeminiApiKey() : '';

      const isRegularCloudAsr =
        !req.difficulty || normalizeShadowingDifficulty(req.difficulty) === 'regular';

      if (
        isRegularCloudAsr &&
        !recognizedText &&
        hasAudio &&
        bytes &&
        apiKey &&
        preAcoustics?.isValidWav &&
        !preAcoustics.isSilent
      ) {
        try {
          recognizedText = await transcribeAudioWithGeminiBrowser(
            bytes,
            req.language,
            primaryBlob?.type || 'audio/wav',
            settings.strictLiteralAsr
          );
        } catch {
          // Proceed cleanly to deterministic worker scorer
        }
      }

      const { acoustics, report } = await evaluateTakeInWorker({
        wavBuffer: arrayBuf,
        clientAcoustics: preAcoustics,
        targetText: req.targetText,
        recognizedText,
        language: req.language,
        durationSec: req.durationSec || preAcoustics?.durationSec || 0,
        targetDurationSec: req.targetDurationSec || preAcoustics?.durationSec || 2,
        mode: req.mode,
        simulatedTake: !hasAudio,
        uiLocale: req.uiLocale,
        difficulty: req.difficulty ? normalizeShadowingDifficulty(req.difficulty) : undefined,
        wordConfidences: req.wordConfidences,
      });

      if (recordingId) {
        report.recordingId = recordingId;
      }

      const effectiveDurationSec =
        Number(report.durationSec ?? req.durationSec ?? acoustics.durationSec ?? 0) || 0;
      const coachingTier: 'native_audio' | 'telemetry' =
        effectiveDurationSec <= NATIVE_AUDIO_COACHING_MAX_SEC && hasAudio
          ? 'native_audio'
          : 'telemetry';
      report.coachingTier = coachingTier;

      const canRunAiCoaching = report.hardGateTriggered === false && Boolean(apiKey);
      const deferCoaching = req.deferCoaching ?? true;

      if (deferCoaching) {
        report.coachingStatus = canRunAiCoaching ? 'pending' : 'complete';
        report.analysisMethod = canRunAiCoaching
          ? 'deterministic_acoustics_pending_coaching'
          : 'deterministic_acoustics_only';
      } else if (canRunAiCoaching) {
        try {
          const tiered = await generateTieredShadowingCoachingBrowser({
            detReport: report,
            audioBytes: bytes,
            audioMimeType: primaryBlob?.type || 'audio/wav',
            language: req.language,
            mode: req.mode,
            durationSec: effectiveDurationSec,
            uiLocale: req.uiLocale,
          });
          Object.assign(
            report,
            mergeAudioCoachingIntoReportBrowser(
              report,
              tiered.coaching,
              tiered.modelName,
              tiered.coachingSourcePrefix,
              tiered.categoryLabel
            )
          );
          report.coachingStatus = 'complete';
          report.coachingTier = tiered.tier;
          report.analysisMethod = tiered.analysisMethod;
          if (tiered.fallbackNotice) {
            report.coachingError = tiered.fallbackNotice;
          }
        } catch (err) {
          report.coachingStatus = 'failed';
          report.coachingError =
            err instanceof Error ? err.message : 'AI coaching unavailable for this take.';
          report.analysisMethod = 'deterministic_acoustics_only';
        }
      } else {
        report.coachingStatus = 'complete';
        report.analysisMethod = 'deterministic_acoustics_only';
      }

      report.videoId = req.videoId;
      report.videoTitle = req.videoTitle;
      report.segmentIds = req.segmentIds;
      report.uiLocale = req.uiLocale;

      return report;
    },

    async coachShadowing(req: ShadowingCoachRequest): Promise<Record<string, unknown>> {
      const apiKey = await getGeminiApiKey();
      const baseReport = req.report as unknown as Record<string, unknown>;
      const uiLocale = req.uiLocale;

      if (!apiKey) {
        return {
          coachingStatus: 'complete',
          uiLocale,
        };
      }

      const durationSec = Number(req.report.metrics?.durationSec ?? 0) || 0;
      const recordingId = String(req.report.recordingId || '').trim();
      let audioBytes: Uint8Array | null = null;
      let audioMimeType = 'audio/wav';

      if (durationSec <= NATIVE_AUDIO_COACHING_MAX_SEC && recordingId) {
        const blob = await getExtAudioRecordingBlob(recordingId);
        if (blob) {
          audioBytes = new Uint8Array(await blob.arrayBuffer());
          audioMimeType = blob.type || 'audio/wav';
        }
      }

      try {
        const tiered = await generateTieredShadowingCoachingBrowser({
          detReport: baseReport,
          audioBytes,
          audioMimeType,
          language: req.report.language,
          mode: req.report.mode,
          durationSec,
          uiLocale,
        });
        const merged = mergeAudioCoachingIntoReportBrowser(
          baseReport,
          tiered.coaching,
          tiered.modelName,
          tiered.coachingSourcePrefix,
          tiered.categoryLabel
        );
        return {
          uiLocale,
          coachingStatus: 'complete',
          coachingTier: tiered.tier,
          coachingSource: merged.coachingSource,
          coachingError: tiered.fallbackNotice || undefined,
          analysisMethod: tiered.analysisMethod,
          audioCoaching: merged.audioCoaching,
          phoneme_issues: merged.phoneme_issues,
          rhythm_and_intonation_notes: merged.rhythm_and_intonation_notes,
          top_2_actionable_drills: merged.top_2_actionable_drills,
          encouragement: merged.encouragement,
          pronunciationFeedback: merged.pronunciationFeedback,
          improvementSuggestions: merged.improvementSuggestions,
          scoreExplanation: merged.scoreExplanation,
        };
      } catch (err) {
        return {
          uiLocale,
          coachingStatus: 'failed',
          coachingTier: durationSec <= NATIVE_AUDIO_COACHING_MAX_SEC ? 'native_audio' : 'telemetry',
          coachingError:
            err instanceof Error ? err.message : 'AI pronunciation coaching unavailable.',
          analysisMethod: 'deterministic_acoustics_only',
        };
      }
    },

    async evaluateShadowing(req: ShadowingEvaluateRequest): Promise<Record<string, unknown>> {
      const wavBytes = req.audioBase64 ? base64ToUint8(req.audioBase64) : null;
      const { report } = await evaluateTakeInWorker({
        wavBuffer: wavBytes ? wavBytes.buffer.slice(wavBytes.byteOffset, wavBytes.byteOffset + wavBytes.byteLength) as ArrayBuffer : null,
        targetText: req.targetText,
        recognizedText: req.webSpeechTranscript,
        language: req.language,
        durationSec: req.durationSec,
        targetDurationSec: req.targetDurationSec,
        mode: req.mode,
        simulatedTake: !wavBytes,
        uiLocale: req.uiLocale,
      });
      return report;
    },
  },

  liveAsr: {
    connect(
      language: LanguageCode,
      silenceMs: number,
      callbacks: LiveAsrCallbacks
    ): LiveAsrSessionHandle {
      return connectBrowserLiveAsr(language, silenceMs, callbacks);
    },
  },

  extension: {
    async getActiveYouTubeTab(): Promise<YouTubeTabInfo | null> {
      const resp = await sendBackgroundMessage({ type: 'BG_GET_ACTIVE_YOUTUBE_TAB' });
      if (resp.ok && 'tab' in resp) {
        return resp.tab;
      }
      return null;
    },

    async openYouTubeVideo(videoId: string, startSec?: number): Promise<void> {
      await sendBackgroundMessage({ type: 'BG_OPEN_YOUTUBE_VIDEO', videoId, startSec });
    },

    async openMicSetupTab(): Promise<void> {
      await sendBackgroundMessage({ type: 'BG_OPEN_MIC_SETUP' });
    },

    getSettingsState() {
      return getExtensionSettings();
    },

    async verifyAndSaveApiKey(apiKey: string) {
      const check = await validateGeminiApiKey(apiKey);
      if (!check.ok) {
        return check;
      }
      await setGeminiApiKey(apiKey);
      clearCachedGeminiClients();
      return { ok: true as const, maskedHint: maskApiKey(apiKey) };
    },

    async deleteApiKey() {
      await deleteGeminiApiKey();
      clearCachedGeminiClients();
    },

    async saveModelOverrides(models) {
      return updateExtensionSettings({ models });
    },

    async loadDemoLesson() {
      return seedDemoLessonsIfEmpty();
    },

    getStorageEstimate() {
      return getExtStorageEstimate();
    },

    clearCaches() {
      return clearExtCaches();
    },

    clearLocalModels() {
      return clearExtLocalModels();
    },

    setShadowingDifficulty(difficulty: ShadowingDifficulty) {
      return updateExtensionSettings({ shadowingDifficulty: difficulty });
    },

    setSubtitleQualityTier(tier: SubtitleQualityTier) {
      return updateExtensionSettings({ subtitleQualityTier: tier });
    },

    setReaderPreferences(prefs: { showFurigana?: boolean; showTranslation?: boolean }) {
      return updateExtensionSettings(prefs);
    },

    async checkCaptionsAvailable(videoId: string): Promise<CaptionAvailabilityInfo> {
      if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return { ok: false, hasCaptions: false, languages: [], isAutoGenerated: false };
      }

      const relayResp = await sendBackgroundMessage({
        type: 'BG_RELAY_TO_YOUTUBE_TAB',
        command: {
          type: 'YT_CMD_CHECK_CAPTIONS',
          videoId,
        },
      });
      if (relayResp.ok && 'bridgeResponse' in relayResp) {
        const res = relayResp.bridgeResponse as YouTubeBridgeCaptionCheckResponse | undefined;
        if (res?.ok) {
          return res;
        }
      }

      try {
        const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
        const resp = await fetch(watchUrl, { credentials: 'include' });
        if (!resp.ok) {
          return { ok: false, hasCaptions: false, languages: [], isAutoGenerated: false };
        }
        const html = await resp.text();
        const playerResponse = extractPlayerResponseFromText(html, videoId);
        if (!playerResponse) {
          return { ok: false, hasCaptions: false, languages: [], isAutoGenerated: false };
        }
        const tracks = extractCaptionTracksFromPlayerResponse(playerResponse);
        const languages = Array.from(
          new Set(tracks.map((t) => (t.languageCode || '').trim()).filter(Boolean))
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
    },

    async ensureMaterialTranslation(
      material: VideoMaterial,
      targetUiLocale: UiLocale,
      tierHint?: SubtitleQualityTier
    ) {
      if (isSameBaseLanguage(material.language, targetUiLocale)) {
        return {
          material,
          translated: false,
          fromCache: false,
          skippedSameLanguage: true,
        };
      }

      const existingMap = material.translations?.[targetUiLocale] || {};
      const missingSegs = material.segments.filter((seg) => {
        if (typeof existingMap[seg.id] === 'string' && existingMap[seg.id].trim()) {
          return false;
        }
        if (
          targetUiLocale === 'en' &&
          typeof seg.translation === 'string' &&
          seg.translation.trim()
        ) {
          return false;
        }
        return seg.text.trim().length > 0;
      });

      if (missingSegs.length === 0) {
        return {
          material,
          translated: true,
          fromCache: true,
          skippedSameLanguage: false,
        };
      }

      const settings = await getExtensionSettings().catch(() => null);
      const effectiveTier: SubtitleQualityTier =
        tierHint || settings?.subtitleQualityTier || 'balanced';
      const t = getTranslations(targetUiLocale);

      const applyAndPersist = async (newEntries: Record<string, string>) => {
        const mergedLocaleMap: Record<string, string> = {
          ...existingMap,
          ...newEntries,
        };
        const updatedMaterial: VideoMaterial = {
          ...material,
          translations: {
            ...(material.translations || {}),
            [targetUiLocale]: mergedLocaleMap,
          },
        };
        await upsertExtMaterial(updatedMaterial).catch(() => {});
        return updatedMaterial;
      };

      if (effectiveTier === 'local') {
        const localRes = await translateBatchLocal(
          missingSegs.map((s) => s.text),
          material.language,
          targetUiLocale
        );
        if (localRes.needsDownload) {
          return {
            material,
            translated: false,
            fromCache: false,
            skippedSameLanguage: false,
            translatorNeedsDownload: true,
          };
        }
        if (localRes.translations) {
          const newEntries: Record<string, string> = {};
          for (let i = 0; i < missingSegs.length; i += 1) {
            const val = (localRes.translations[i] || '').trim();
            if (val) newEntries[missingSegs[i].id] = val;
          }
          const updated = await applyAndPersist(newEntries);
          return {
            material: updated,
            translated: Object.keys(newEntries).length > 0,
            fromCache: false,
            skippedSameLanguage: false,
          };
        }
        return {
          material,
          translated: false,
          fromCache: false,
          skippedSameLanguage: false,
        };
      }

      // Balanced / High tier: batch translate via `subtitleLite` (with 404 fallback + 429 downgrade to local)
      try {
        const { translationsById } = await translateSegmentsBatchBrowser({
          segments: missingSegs.map((s) => ({ id: s.id, text: s.text })),
          sourceLanguage: material.language,
          targetUiLocale,
        });
        const updated = await applyAndPersist(translationsById);
        return {
          material: updated,
          translated: Object.keys(translationsById).length > 0,
          fromCache: false,
          skippedSameLanguage: false,
        };
      } catch (err) {
        if (isQuotaError(err)) {
          const localRes = await translateBatchLocal(
            missingSegs.map((s) => s.text),
            material.language,
            targetUiLocale
          );
          if (localRes.translations) {
            const newEntries: Record<string, string> = {};
            for (let i = 0; i < missingSegs.length; i += 1) {
              const val = (localRes.translations[i] || '').trim();
              if (val) newEntries[missingSegs[i].id] = val;
            }
            const updated = await applyAndPersist(newEntries);
            return {
              material: updated,
              translated: Object.keys(newEntries).length > 0,
              fromCache: false,
              skippedSameLanguage: false,
              downgradeNotice: t.home.downgradeBalancedToLocal,
            };
          }
          return {
            material,
            translated: false,
            fromCache: false,
            skippedSameLanguage: false,
            translatorNeedsDownload: localRes.needsDownload,
            downgradeNotice: t.home.downgradeBalancedToLocal,
          };
        }
        throw err;
      }
    },
  },
};
