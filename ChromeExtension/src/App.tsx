import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  FolderOpen,
  Link2,
  Loader2,
  MessageCircleQuestion,
  Mic,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import logoImg from './assets/logo.png';
import type { YouTubeTabInfo } from './background/messages';
import { getTranslations, LOCALE_LABELS, UI_LOCALES } from './i18n/translations';
import { platform } from './platform';
import { formatTranscriptSourceTag } from './services/captionFallback';
import { DEMO_EN_MATERIAL, DEMO_JA_MATERIAL } from './services/demoLesson';
import { isSameBaseLanguage } from './services/geminiClient';
import { createOrDownloadTranslator } from './services/localAiService';
import { buildQaOnlyHistoryRecord } from './services/qaService';
import { extractYouTubeId } from './utils/youtube';
import {
  applyContinuousSegmentSelection,
  resolveContinuousSelection,
} from './utils/segmentSelection';
import {
  DictionaryLookupResult,
  DiffToken,
  LanguageCode,
  normalizeShadowingDifficulty,
  QaEvaluationReport,
  SavedMaterial,
  SavedVocabularyItem,
  ShadowingAssessmentReport,
  ShadowingDifficulty,
  ShadowingMode,
  SubtitleQualityTier,
  SystemStatus,
  ThinkingLevel,
  TranscriptSegment,
  UiLocale,
  VideoMaterial,
  WordToken,
} from './types';
import {
  exportAllStudyDataJson,
  exportVocabularyToCsv,
  isDegradedDictionaryEntry,
  loadCustomVideos,
  loadPracticeHistory,
  loadSavedVocabulary,
  previewStudyBackup,
} from './services/storage';
import { ActiveVideoBanner } from './components/ActiveVideoBanner';
import { ByokSetupView } from './components/ByokSetupView';
import { ExtensionYouTubeController } from './components/ExtensionYouTubeController';
import { StorageMeterCard } from './components/StorageMeterCard';
import type {
  RecordingVisualizerState,
  YouTubePlayerHandle,
} from './components/youtubeTypes';
import { TranscriptReader } from './components/TranscriptReader';
import { DictionaryPopover } from './components/DictionaryPopover';
import {
  RecognizedSpeechPreview,
  S05PreviewState,
  ShadowingStudio,
} from './components/ShadowingStudio';
import { PerformanceReport } from './components/PerformanceReport';
import { QaSessionView } from './components/QaSessionView';
import {
  SessionHistoryView,
  VocabularyVaultView,
} from './components/VocabularyAndHistoryViews';
import { DEMO_EN_VIDEO_ID, DEMO_JA_VIDEO_ID } from './services/demoLesson';

type ActiveTab = 'home' | 'studio' | 'vocabulary' | 'history' | 'settings';

function tabFromHash(): ActiveTab {
  const hash = window.location.hash.slice(1);
  return hash === 'studio' || hash === 'vocabulary' || hash === 'history' || hash === 'settings'
    ? hash
    : 'home';
}

export default function App() {
  const [storageError, setStorageError] = useState<string | null>(null);
  const [backup, setBackup] = useState<Awaited<ReturnType<typeof previewStudyBackup>> | null>(null);
  const [backupStatus, setBackupStatus] = useState('');
  const [backupError, setBackupError] = useState('');
  const backupGeneration = useRef(0);

  const [activeTab, setTab] = useState<ActiveTab>(tabFromHash);
  const [locale, setLocale] = useState<UiLocale>(() => {
    try {
      return UI_LOCALES.find((value) => value === localStorage.getItem('echo_ui_locale')) ?? 'en';
    } catch {
      return 'en';
    }
  });
  const localeIndex = Math.max(0, UI_LOCALES.findIndex((value) => value === locale));
  const t = getTranslations(locale);

  const setActiveTab = (tab: ActiveTab) => {
    window.location.hash = tab;
    setTab(tab);
  };

  useEffect(() => {
    const sync = () => setTab(tabFromHash());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem('echo_ui_locale', locale);
    } catch {
      // Ignore
    }
  }, [locale]);

  useEffect(() => {
    if (!platform.extension) return;
    let active = true;
    void platform.extension
      .getSettingsState()
      .then((settings) => {
        if (!active) return;
        let hasLocal = false;
        try {
          hasLocal = Boolean(localStorage.getItem('echo_ui_locale'));
        } catch {
          hasLocal = false;
        }
        if (!hasLocal && settings.uiLocale && settings.uiLocale !== 'en') {
          setLocale(settings.uiLocale);
        }
        if (settings.subtitleQualityTier) {
          setSubtitleQualityTier(settings.subtitleQualityTier);
        }
        if (typeof settings.showFurigana === 'boolean') {
          setShowFurigana(settings.showFurigana);
        }
        if (typeof settings.showTranslation === 'boolean') {
          setShowTranslation(settings.showTranslation);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Persistent Data & Materials
  const [customVideos, setCustomVideos] = useState<SavedMaterial[]>(() => loadCustomVideos());
  const [savedVocabulary, setSavedVocabulary] = useState<SavedVocabularyItem[]>(() =>
    loadSavedVocabulary()
  );
  const [practiceHistory, setPracticeHistory] = useState<ShadowingAssessmentReport[]>(() =>
    loadPracticeHistory()
  );

  // Gemini Cloud System Status & Preferences (always locked to medium thinking)
  const youtubeThinkingLevel: ThinkingLevel = 'medium';
  const [subtitleQualityTier, setSubtitleQualityTier] = useState<SubtitleQualityTier>('balanced');
  const [activeTabNoCaptions, setActiveTabNoCaptions] = useState(false);
  const [downgradeStatusPill, setDowngradeStatusPill] = useState<string | null>(null);
  const [translatorNeedsDownload, setTranslatorNeedsDownload] = useState(false);
  const [translatorDownloadPct, setTranslatorDownloadPct] = useState<number | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Current Studio Material & Import State
  const [currentVideo, setCurrentVideo] = useState<VideoMaterial | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [preferredFetchLang, setPreferredFetchLang] = useState<LanguageCode>('ja');
  const [isLoadingTranscript, setIsLoadingTranscript] = useState(false);
  const [transcriptProgressMsg, setTranscriptProgressMsg] = useState<string | null>(null);
  const [transcriptProgressPct, setTranscriptProgressPct] = useState<number>(20);
  const [transcriptFallbackNotice, setTranscriptFallbackNotice] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const transcriptPollTokenRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      transcriptPollTokenRef.current += 1;
    };
  }, []);

  // Playback & Sync State
  const playerHandleRef = useRef<YouTubePlayerHandle | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(0);
  const [selectedSegmentIds, setSelectedSegmentIds] = useState<string[]>([]);
  const selectionAnchorIndexRef = useRef<number>(0);
  const [loopSegment, setLoopSegment] = useState<{
    id: string;
    startTime: number;
    endTime: number;
  } | null>(null);
  const [videoEndedCount, setVideoEndedCount] = useState(0);

  // Transcript Reader Preferences
  const [showFurigana, setShowFurigana] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [isTranslatingMaterial, setIsTranslatingMaterial] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const translateReqSeqRef = useRef(0);

  // Floating Dictionary State (C05 request ID + AbortController)
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [selectedWordSentence, setSelectedWordSentence] = useState<string>('');
  const [selectedWordTimestamp, setSelectedWordTimestamp] = useState<number>(0);
  const [dictAnchorRect, setDictAnchorRect] = useState<{ x: number; y: number } | null>(null);
  const [dictionaryResult, setDictionaryResult] = useState<DictionaryLookupResult | null>(null);
  const [isLoadingDict, setIsLoadingDict] = useState(false);
  const [dictError, setDictError] = useState<string | null>(null);
  const dictRequestSeq = useRef(0);
  const dictAbortRef = useRef<AbortController | null>(null);

  // Shadowing & S05/S06 State
  const [shadowingMode, setShadowingMode] = useState<ShadowingMode>('listen_repeat');
  const [shadowingDifficulty, setShadowingDifficulty] = useState<ShadowingDifficulty>(() => {
    try {
      const saved = localStorage.getItem('echo_shadowing_difficulty');
      return normalizeShadowingDifficulty(saved);
    } catch {
      return 'regular';
    }
  });
  const [isShadowingBusy, setIsShadowingBusy] = useState(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [latestReport, setLatestReport] = useState<ShadowingAssessmentReport | null>(null);
  const [activeDiffMap, setActiveDiffMap] = useState<Record<string, DiffToken[]>>({});
  const [activeDiffSegmentIds, setActiveDiffSegmentIds] = useState<string[]>([]);
  const [s05PreviewState, setS05PreviewState] = useState<S05PreviewState>({
    sessionState: 'idle',
    preview: null,
    recordedAudioUrl: null,
    takeSnapshot: null,
    finalizeError: null,
  });
  const triggerAnalyzeRef = useRef<(() => void) | null>(null);
  const triggerRecordAgainRef = useRef<(() => void) | null>(null);
  const triggerStopRecordingRef = useRef<(() => void) | null>(null);
  const triggerSkipListenRecordNowRef = useRef<(() => void) | null>(null);
  const triggerStartListenRepeatRef = useRef<
    ((segments: TranscriptSegment[]) => void) | null
  >(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const [recordingVisualizer, setRecordingVisualizer] = useState<RecordingVisualizerState | null>(null);
  const [isPracticeDrawerOpen, setIsPracticeDrawerOpen] = useState(false);
  const [reportActiveTab, setReportActiveTab] = useState<'shadowing' | 'qa'>('shadowing');
  const [showStandaloneQa, setShowStandaloneQa] = useState(false);
  const [standaloneQaReport, setStandaloneQaReport] = useState<QaEvaluationReport | null>(null);
  const coachingReqSeqRef = useRef(0);
  const coachingAbortRef = useRef<AbortController | null>(null);

  // Gemini Cloud Status Dialog & Active YouTube Tab (Extension)
  const [showGeminiStatus, setShowGeminiStatus] = useState(false);
  const [activeYouTubeTab, setActiveYouTubeTab] = useState<YouTubeTabInfo | null>(null);

  // Lightweight caption availability probe when active YouTube tab changes
  useEffect(() => {
    const ext = platform.extension;
    const vid = activeYouTubeTab?.videoId;
    if (!ext || !vid) {
      setActiveTabNoCaptions(false);
      return;
    }
    let cancelled = false;
    void ext
      .checkCaptionsAvailable(vid)
      .then((info) => {
        if (cancelled) return;
        setActiveTabNoCaptions(info.ok && !info.hasCaptions);
      })
      .catch(() => {
        if (!cancelled) setActiveTabNoCaptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeYouTubeTab?.videoId]);

  const reportSectionRef = useRef<HTMLDivElement | null>(null);

  // Close foldable practice drawer with Escape
  useEffect(() => {
    if (!isPracticeDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPracticeDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPracticeDrawerOpen]);

  const loadSystemStatus = useCallback(async () => {
    try {
      const data = await platform.getSystemStatus();
      setSystemStatus(data);
      if (data.shadowingDifficulty) {
        setShadowingDifficulty(normalizeShadowingDifficulty(data.shadowingDifficulty));
      }
    } catch {
      // Ignore transient offline errors
    }
  }, []);

  // Initial storage sync
  useEffect(() => {
    let active = true;
    (async () => {
      const [mats, vocs, hist] = await Promise.all([
        platform.storage.getMaterials(),
        platform.storage.getVocabulary(),
        platform.storage.getHistory(),
      ]);
      if (!active) return;
      setCustomVideos(mats);
      setSavedVocabulary(vocs);
      setPracticeHistory(hist);
      await loadSystemStatus();
    })();
    return () => {
      active = false;
    };
  }, [loadSystemStatus]);

  // Active YouTube Tab tracking in extension mode
  useEffect(() => {
    if (!platform.extension) return;
    let active = true;
    void platform.extension.getActiveYouTubeTab().then((tab) => {
      if (active) setActiveYouTubeTab(tab);
    });

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      const onMsg = (msg: unknown) => {
        if (!active || !msg || typeof msg !== 'object' || !('type' in msg)) return;
        const rec = msg as { type: string; tab?: YouTubeTabInfo | null; videoId?: string | null; url?: string; title?: string };
        if (rec.type === 'YT_EVT_ACTIVE_TAB_INFO') {
          setActiveYouTubeTab(rec.tab ?? null);
        } else if (rec.type === 'YT_EVT_VIDEO_CHANGED') {
          setActiveYouTubeTab((prev) => ({
            tabId: prev?.tabId ?? -1,
            url: rec.url || prev?.url || '',
            title: rec.title || prev?.title || '',
            videoId: rec.videoId ?? null,
          }));
        }
      };
      chrome.runtime.onMessage.addListener(onMsg);
      return () => {
        active = false;
        chrome.runtime.onMessage.removeListener(onMsg);
      };
    }

    return () => {
      active = false;
    };
  }, []);

  // Refresh system status when opening Settings
  useEffect(() => {
    if (activeTab === 'settings') {
      void loadSystemStatus();
    }
  }, [activeTab, loadSystemStatus]);

  // Synchronize activeSegmentIndex with currentTime
  useEffect(() => {
    if (!currentVideo) return;
    const segs = currentVideo.segments;
    if (!segs || segs.length === 0) return;

    const foundIdx = segs.findIndex(
      (s, idx) =>
        currentTime >= s.startTime - 0.15 &&
        (currentTime < s.endTime || idx === segs.length - 1)
    );

    if (foundIdx !== -1 && foundIdx !== activeSegmentIndex) {
      setActiveSegmentIndex(foundIdx);
    }
  }, [currentTime, currentVideo, activeSegmentIndex]);

  const handleLoadVideoMaterial = (video: VideoMaterial) => {
    playerHandleRef.current?.cancelSegmentRange({ pauseVideo: false, silent: true });
    setCurrentVideo(video);
    setCurrentTime(0);
    setActiveSegmentIndex(0);
    selectionAnchorIndexRef.current = 0;
    setLoopSegment(null);
    setSelectedSegmentIds(
      shadowingMode === 'simultaneous'
        ? video.segments.map((s) => s.id)
        : video.segments.length > 0
        ? [video.segments[0].id]
        : []
    );
    setSelectedWord(null);
    setDictionaryResult(null);
    setLatestReport(null);
    setReportActiveTab('shadowing');
    setShowStandaloneQa(false);
    setStandaloneQaReport(null);
    setActiveDiffMap({});
    setActiveDiffSegmentIds([]);
    setUrlError(null);
    setActiveTab('studio');
  };

  const syncLeftYouTubeTab = (videoId: string, startSec?: number) => {
    if (!platform.extension || !videoId) return;
    if (videoId === DEMO_JA_VIDEO_ID || videoId === DEMO_EN_VIDEO_ID) return;
    void platform.extension.openYouTubeVideo(videoId, startSec).catch(() => {});
  };

  const handleOpenSavedMaterial = async (mat: SavedMaterial) => {
    if (mat.segments && mat.segments.length > 0) {
      handleLoadVideoMaterial(mat);
      syncLeftYouTubeTab(mat.videoId);
      return;
    }
    const full = await platform.storage.getMaterialById(mat.videoId);
    if (full) {
      handleLoadVideoMaterial(full);
      syncLeftYouTubeTab(full.videoId);
    } else {
      handleLoadVideoMaterial(mat);
      syncLeftYouTubeTab(mat.videoId);
    }
  };

  const handleSubtitleQualityTierChange = (nextTier: SubtitleQualityTier) => {
    setSubtitleQualityTier(nextTier);
    if (platform.extension) {
      void platform.extension.setSubtitleQualityTier(nextTier).catch(() => {});
    }
  };

  const handleToggleFuriganaPref = () => {
    setShowFurigana((prev) => {
      const next = !prev;
      if (platform.extension) {
        void platform.extension.setReaderPreferences({ showFurigana: next }).catch(() => {});
      }
      return next;
    });
  };

  const handleToggleTranslationPref = () => {
    setShowTranslation((prev) => {
      const next = !prev;
      if (platform.extension) {
        void platform.extension.setReaderPreferences({ showTranslation: next }).catch(() => {});
      }
      return next;
    });
  };

  const triggerMaterialTranslation = useCallback(
    async (video: VideoMaterial, targetLocale: UiLocale, tierHint?: SubtitleQualityTier) => {
      const ext = platform.extension;
      if (!ext || isSameBaseLanguage(video.language, targetLocale)) return;
      const seq = ++translateReqSeqRef.current;
      setIsTranslatingMaterial(true);
      try {
        const res = await ext.ensureMaterialTranslation(
          video,
          targetLocale,
          tierHint ?? subtitleQualityTier
        );
        if (seq !== translateReqSeqRef.current) return;
        if (res.downgradeNotice) setDowngradeStatusPill(res.downgradeNotice);
        if (res.translatorNeedsDownload) setTranslatorNeedsDownload(true);
        if (!res.fromCache && res.translated) {
          setCurrentVideo((prev) =>
            prev && prev.videoId === video.videoId ? res.material : prev
          );
          setCustomVideos((prev) =>
            prev.map((m) =>
              m.videoId === video.videoId ? { ...m, translations: res.material.translations } : m
            )
          );
        }
      } catch {
        // Keep reader non-blocking if translation fails
      } finally {
        if (seq === translateReqSeqRef.current) {
          setIsTranslatingMaterial(false);
        }
      }
    },
    [subtitleQualityTier]
  );

  // Auto-translate on demand when Translation is ON or uiLocale changes while a lesson is open
  useEffect(() => {
    if (!showTranslation || !currentVideo || !platform.extension) return;
    if (isSameBaseLanguage(currentVideo.language, locale)) return;
    const cachedMap = currentVideo.translations?.[locale];
    const hasAll = currentVideo.segments.every((seg) => {
      if (cachedMap?.[seg.id]?.trim()) return true;
      if (locale === 'en' && seg.translation?.trim()) return true;
      return !seg.text.trim();
    });
    if (hasAll) return;
    void triggerMaterialTranslation(currentVideo, locale);
  }, [showTranslation, locale, currentVideo?.videoId, triggerMaterialTranslation]);

  const handleEnableOfflineTranslator = async () => {
    if (!currentVideo) return;
    setTranslatorDownloadPct(0);
    const created = await createOrDownloadTranslator(
      currentVideo.language,
      locale,
      (pct) => setTranslatorDownloadPct(pct)
    );
    setTranslatorDownloadPct(null);
    if (created) {
      created.destroy?.();
      setTranslatorNeedsDownload(false);
      setDowngradeStatusPill(t.home.offlineTranslatorReady);
      await triggerMaterialTranslation(currentVideo, locale, 'local');
    }
  };

  const handleDifficultyChange = (nextDifficulty: ShadowingDifficulty) => {
    setShadowingDifficulty(nextDifficulty);
    try {
      localStorage.setItem('echo_shadowing_difficulty', nextDifficulty);
    } catch {
      // Ignore
    }
    if (platform.extension) {
      void platform.extension.setShadowingDifficulty(nextDifficulty).catch(() => {});
    }
  };

  const handleModeChange = (nextMode: ShadowingMode) => {
    setShadowingMode(nextMode);
    playerHandleRef.current?.cancelSegmentRange({ pauseVideo: false, silent: true });
    if (nextMode === 'simultaneous') {
      setLoopSegment(null);
      if (currentVideo && currentVideo.segments.length > 0) {
        setSelectedSegmentIds(currentVideo.segments.map((s) => s.id));
        selectionAnchorIndexRef.current = 0;
        setActiveSegmentIndex(0);
        setCurrentTime(0);
        playerHandleRef.current?.pause();
        playerHandleRef.current?.seekTo(0, true);
      }
    } else if (currentVideo && currentVideo.segments.length > 0) {
      const isAtVideoEnd =
        currentVideo.segments.length > 1 &&
        activeSegmentIndex >= currentVideo.segments.length - 1;
      const targetSeg = isAtVideoEnd
        ? currentVideo.segments[0]
        : currentVideo.segments[activeSegmentIndex] || currentVideo.segments[0];
      if (isAtVideoEnd) {
        setActiveSegmentIndex(0);
        setCurrentTime(0);
        playerHandleRef.current?.pause();
        playerHandleRef.current?.seekTo(0, true);
      }
      selectionAnchorIndexRef.current = targetSeg.index;
      setSelectedSegmentIds([targetSeg.id]);
    }
  };

  const submitYouTubeUrl = async (rawInputUrl: string) => {
    setUrlError(null);
    setTranscriptFallbackNotice(null);
    setDowngradeStatusPill(null);
    setTranslatorNeedsDownload(false);

    const extractedId = extractYouTubeId(rawInputUrl);
    if (!extractedId) {
      setUrlError(t.home.invalidUrlError);
      return;
    }

    const pollToken = transcriptPollTokenRef.current + 1;
    transcriptPollTokenRef.current = pollToken;

    setIsLoadingTranscript(true);
    setTranscriptProgressMsg(t.home.checkingLibrary);
    setTranscriptProgressPct(18);

    try {
      const finalVideo = await platform.ai.fetchTranscript({
        urlOrId: extractedId,
        preferredLanguage: preferredFetchLang,
        thinkingLevel: youtubeThinkingLevel,
        subtitleQualityTier,
        uiLocale: locale,
        onProgress: (p) => {
          if (transcriptPollTokenRef.current !== pollToken) return;
          setTranscriptProgressMsg(p.message);
          if (typeof p.progress === 'number') {
            setTranscriptProgressPct(p.progress);
          }
          if (p.fallbackNotice) {
            setTranscriptFallbackNotice(p.fallbackNotice);
          }
          if (p.downgradeNotice) {
            setDowngradeStatusPill(p.downgradeNotice);
          }
          if (p.translatorNeedsDownload) {
            setTranslatorNeedsDownload(true);
          }
        },
      });
      if (transcriptPollTokenRef.current !== pollToken) return;
      setTranscriptProgressPct(100);
      const updatedCustom = await platform.storage.saveMaterial(finalVideo);
      setCustomVideos(updatedCustom);
      handleLoadVideoMaterial(finalVideo);
      setUrlInput('');
    } catch (err: any) {
      if (transcriptPollTokenRef.current !== pollToken) return;
      setUrlError(err?.message || t.home.failedGenerateError);
    } finally {
      if (transcriptPollTokenRef.current === pollToken) {
        setIsLoadingTranscript(false);
        setTranscriptProgressMsg(null);
        setTranscriptProgressPct(0);
        setTranscriptFallbackNotice(null);
      }
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitYouTubeUrl(urlInput);
  };

  async function persistTranscript(video: VideoMaterial): Promise<boolean> {
    try {
      const updated = await platform.storage.saveMaterial(video);
      setCustomVideos(updated);
      setCurrentVideo(video);
      setStorageError(null);
      return true;
    } catch {
      setStorageError(t.home.saveTranscriptError);
      return false;
    }
  }

  // Inline Transcript Editing Handlers
  const handleUpdateSegment = (updatedSegment: TranscriptSegment) => {
    if (!currentVideo) return;
    const newSegments = currentVideo.segments.map((seg) =>
      seg.id === updatedSegment.id ? updatedSegment : seg
    );
    const updatedVideo: VideoMaterial = {
      ...currentVideo,
      segments: newSegments,
      captionNote: 'Transcript edited inline — Furigana and timestamps are synchronized.',
    };
    setCurrentVideo(updatedVideo);
    void platform.storage.updateMaterialSegment(currentVideo.videoId, updatedSegment.id, {
      text: updatedSegment.text,
      tokens: updatedSegment.tokens,
      startTime: updatedSegment.startTime,
      endTime: updatedSegment.endTime,
    });
    void persistTranscript(updatedVideo);
  };

  const handleAddSegmentAfter = (index: number) => {
    if (!currentVideo) return;
    const refSeg = currentVideo.segments[index];
    const startTime = refSeg ? refSeg.endTime : 0;
    const endTime = startTime + 5;
    const newSeg: TranscriptSegment = {
      id: `seg-${currentVideo.videoId}-${Date.now()}`,
      index: index + 1,
      startTime,
      endTime,
      text:
        currentVideo.language === 'ja'
          ? '新しい文をここに入力してください。'
          : 'Enter your new transcript line here.',
      tokens: [],
    };
    const nextSegments = [
      ...currentVideo.segments.slice(0, index + 1),
      newSeg,
      ...currentVideo.segments.slice(index + 1),
    ].map((s, idx) => ({ ...s, index: idx }));

    void persistTranscript({ ...currentVideo, segments: nextSegments });
  };

  const handleDeleteSegment = (segmentId: string) => {
    if (!currentVideo || currentVideo.segments.length <= 1) return;
    const nextSegments = currentVideo.segments
      .filter((s) => s.id !== segmentId)
      .map((s, idx) => ({ ...s, index: idx }));
    const updatedVideo: VideoMaterial = {
      ...currentVideo,
      segments: nextSegments,
    };
    void persistTranscript(updatedVideo);
    setSelectedSegmentIds((prev) => {
      const remaining = prev.filter((id) => id !== segmentId);
      const normalized = resolveContinuousSelection(nextSegments, remaining, 0);
      selectionAnchorIndexRef.current = Math.max(0, normalized.startIndex);
      return normalized.ids;
    });
  };

  const handleSelectSegmentToSeek = (segment: TranscriptSegment) => {
    setActiveSegmentIndex(segment.index);
    setCurrentTime(segment.startTime);
    playerHandleRef.current?.cancelSegmentRange({ pauseVideo: false });
    if (shadowingMode === 'listen_repeat' && selectedSegmentIds.length <= 1) {
      selectionAnchorIndexRef.current = segment.index;
      setSelectedSegmentIds([segment.id]);
    }
    playerHandleRef.current?.seekTo(segment.startTime, true);
    playerHandleRef.current?.play();
  };

  const handlePrevSegment = () => {
    if (!currentVideo) return;
    const nextIdx = Math.max(0, activeSegmentIndex - 1);
    const seg = currentVideo.segments[nextIdx];
    if (seg) handleSelectSegmentToSeek(seg);
  };

  const handleNextSegment = () => {
    if (!currentVideo) return;
    const nextIdx = Math.min(currentVideo.segments.length - 1, activeSegmentIndex + 1);
    const seg = currentVideo.segments[nextIdx];
    if (seg) handleSelectSegmentToSeek(seg);
  };

  const handleToggleLoopSegment = (segment?: TranscriptSegment) => {
    if (!currentVideo) return;
    const target = segment || currentVideo.segments[activeSegmentIndex];
    if (!target) return;
    if (loopSegment && loopSegment.id === target.id) {
      setLoopSegment(null);
    } else {
      setLoopSegment({
        id: target.id,
        startTime: target.startTime,
        endTime: target.endTime,
      });
      playerHandleRef.current?.seekTo(target.startTime, true);
      playerHandleRef.current?.play();
    }
  };

  const handleToggleSegmentSelection = (
    segmentId: string,
    options?: { shiftKey?: boolean }
  ) => {
    if (!currentVideo) return;
    const result = applyContinuousSegmentSelection(
      currentVideo.segments,
      selectedSegmentIds,
      segmentId,
      selectionAnchorIndexRef.current,
      Boolean(options?.shiftKey)
    );
    selectionAnchorIndexRef.current = result.anchorIndex;
    setSelectedSegmentIds(result.ids);
  };

  const handleSelectActiveOnly = () => {
    if (!currentVideo) return;
    const currentSeg =
      currentVideo.segments[activeSegmentIndex] || currentVideo.segments[0];
    if (currentSeg) {
      selectionAnchorIndexRef.current = currentSeg.index;
      setSelectedSegmentIds([currentSeg.id]);
    }
  };

  const handleSelectAllSegments = () => {
    if (!currentVideo) return;
    if (selectedSegmentIds.length === currentVideo.segments.length) {
      const currentSeg =
        currentVideo.segments[activeSegmentIndex] || currentVideo.segments[0];
      if (currentSeg) {
        selectionAnchorIndexRef.current = currentSeg.index;
        setSelectedSegmentIds([currentSeg.id]);
      }
    } else {
      selectionAnchorIndexRef.current = 0;
      setSelectedSegmentIds(currentVideo.segments.map((s) => s.id));
      if (shadowingMode === 'simultaneous') {
        setActiveSegmentIndex(0);
        setCurrentTime(0);
        playerHandleRef.current?.pause();
        playerHandleRef.current?.seekTo(0, true);
      }
    }
  };

  const handleStartShadowingSegment = (segment: TranscriptSegment) => {
    setActiveSegmentIndex(segment.index);
    selectionAnchorIndexRef.current = segment.index;
    setSelectedSegmentIds([segment.id]);
    setShadowingMode('listen_repeat');
    setLoopSegment(null);
    if (triggerStartListenRepeatRef.current) {
      triggerStartListenRepeatRef.current([segment]);
    } else {
      playerHandleRef.current?.seekTo(segment.startTime, true);
      playerHandleRef.current?.play();
    }
  };

  // Dictionary Lookup with C05 request identity + AbortController & C11 degraded check
  const handleWordClick = async (
    word: string,
    sentence: string,
    segment: TranscriptSegment,
    anchorRect: { x: number; y: number },
    _token?: WordToken
  ) => {
    if (!currentVideo) return;
    const cleanWord =
      word.replace(/[.,!?;:"'()「」『』、。！？—-]+/g, '').trim() || word.trim();
    if (!cleanWord) return;

    const reqId = ++dictRequestSeq.current;
    dictAbortRef.current?.abort();
    const controller = new AbortController();
    dictAbortRef.current = controller;

    setSelectedWord(cleanWord);
    setSelectedWordSentence(sentence);
    setSelectedWordTimestamp(segment.startTime);
    setDictAnchorRect(anchorRect);
    setDictError(null);

    setDictionaryResult(null);
    setIsLoadingDict(true);

    try {
      const data = await platform.ai.lookupDictionary({
        word: cleanWord,
        sentence,
        language: currentVideo.language,
        uiLocale: locale,
        signal: controller.signal,
      });
      if (reqId !== dictRequestSeq.current) return;
      setDictionaryResult({ ...data, uiLocale: data.uiLocale || locale });
    } catch (err: any) {
      if (err?.name === 'AbortError' || reqId !== dictRequestSeq.current) return;
      setDictError(err?.message || 'Dictionary lookup failed.');
    } finally {
      if (reqId === dictRequestSeq.current) {
        setIsLoadingDict(false);
      }
    }
  };

  // Automatically re-fetch an open Live Dictionary entry when the user switches UI language
  useEffect(() => {
    if (!selectedWord || !currentVideo || isLoadingDict || !dictionaryResult) return;
    if ((dictionaryResult.uiLocale || 'en') === locale) return;
    const reqId = ++dictRequestSeq.current;
    dictAbortRef.current?.abort();
    const controller = new AbortController();
    dictAbortRef.current = controller;

    setIsLoadingDict(true);
    setDictError(null);
    void (async () => {
      try {
        const data = await platform.ai.lookupDictionary({
          word: selectedWord,
          sentence: selectedWordSentence,
          language: currentVideo.language,
          uiLocale: locale,
          signal: controller.signal,
        });
        if (reqId !== dictRequestSeq.current) return;
        setDictionaryResult({ ...data, uiLocale: data.uiLocale || locale });
      } catch (err: any) {
        if (err?.name === 'AbortError' || reqId !== dictRequestSeq.current) return;
        setDictError(err?.message || 'Dictionary lookup failed.');
      } finally {
        if (reqId === dictRequestSeq.current) {
          setIsLoadingDict(false);
        }
      }
    })();
  }, [locale]);

  const handleCloseDictionary = () => {
    dictRequestSeq.current += 1;
    dictAbortRef.current?.abort();
    setSelectedWord(null);
    setDictionaryResult(null);
    setIsLoadingDict(false);
    setDictError(null);
  };

  const handleAdvanceToNextSegment = (): TranscriptSegment | null => {
    if (!currentVideo || currentVideo.segments.length === 0) return null;
    const nextIndex = activeSegmentIndex + 1;
    if (nextIndex < currentVideo.segments.length) {
      setActiveSegmentIndex(nextIndex);
      return currentVideo.segments[nextIndex];
    }
    return null;
  };

  const handleAdvanceToSegmentIndex = (
    targetIndex: number,
    selectSingle = false
  ): TranscriptSegment | null => {
    if (!currentVideo || currentVideo.segments.length === 0) return null;
    const clampedIndex = Math.max(0, Math.min(targetIndex, currentVideo.segments.length - 1));
    const seg = currentVideo.segments[clampedIndex];
    setActiveSegmentIndex(clampedIndex);
    if (selectSingle && seg) {
      selectionAnchorIndexRef.current = clampedIndex;
      setSelectedSegmentIds([seg.id]);
    }
    return seg;
  };

  const handleSaveVocabularyWord = async (entry: DictionaryLookupResult) => {
    if (!currentVideo) return;
    const newItem: SavedVocabularyItem = {
      id: `vocab-${Date.now()}`,
      word: entry.word,
      lemma: entry.lemma || entry.word,
      language: currentVideo.language,
      reading: entry.reading,
      romaji: entry.romaji,
      ipa: entry.ipa,
      pitchAccent: entry.pitchAccent,
      partOfSpeech: entry.partOfSpeech,
      contextualMeaning: entry.contextualMeaning,
      dictionaryDefinitions: entry.dictionaryDefinitions || [],
      sourceSentence: selectedWordSentence,
      videoId: currentVideo.videoId,
      videoTitle: currentVideo.title,
      timestampSec: selectedWordTimestamp,
      createdAt: new Date().toISOString(),
    };
    try {
      const updated = await platform.storage.saveVocabularyItem(newItem);
      setSavedVocabulary(updated);
      setStorageError(null);
    } catch {
      setStorageError(t.home.saveWordError);
    }
  };

  const runBackgroundCoaching = async (baseReport: ShadowingAssessmentReport) => {
    const reqId = ++coachingReqSeqRef.current;
    coachingAbortRef.current?.abort();
    const controller = new AbortController();
    coachingAbortRef.current = controller;

    setLatestReport((prev) =>
      prev && prev.id === baseReport.id
        ? { ...prev, coachingStatus: 'loading', coachingError: undefined }
        : prev
    );

    try {
      const data: any = await platform.ai.coachShadowing({
        report: baseReport,
        uiLocale: locale,
        signal: controller.signal,
      });

      if (reqId !== coachingReqSeqRef.current) return;

      const enrichedReport: ShadowingAssessmentReport = {
        ...baseReport,
        uiLocale: data.uiLocale || locale,
        coachingStatus:
          data.coachingStatus === 'failed' ? 'failed' : 'complete',
        coachingTier:
          data.coachingTier === 'native_audio' || data.coachingTier === 'telemetry'
            ? data.coachingTier
            : baseReport.coachingTier,
        coachingSource:
          typeof data.coachingSource === 'string'
            ? data.coachingSource
            : baseReport.coachingSource,
        coachingError:
          typeof data.coachingError === 'string' && data.coachingError.trim()
            ? data.coachingError
            : undefined,
        analysisMethod:
          typeof data.analysisMethod === 'string'
            ? data.analysisMethod
            : baseReport.analysisMethod,
        audioCoaching: data.audioCoaching || baseReport.audioCoaching,
        phoneme_issues: Array.isArray(data.phoneme_issues)
          ? data.phoneme_issues
          : baseReport.phoneme_issues,
        rhythm_and_intonation_notes: Array.isArray(data.rhythm_and_intonation_notes)
          ? data.rhythm_and_intonation_notes
          : baseReport.rhythm_and_intonation_notes,
        top_2_actionable_drills: Array.isArray(data.top_2_actionable_drills)
          ? data.top_2_actionable_drills
          : baseReport.top_2_actionable_drills,
        encouragement:
          typeof data.encouragement === 'string'
            ? data.encouragement
            : baseReport.encouragement,
        pronunciationFeedback: Array.isArray(data.pronunciationFeedback)
          ? data.pronunciationFeedback
          : baseReport.pronunciationFeedback,
        improvementSuggestions: Array.isArray(data.improvementSuggestions)
          ? data.improvementSuggestions
          : baseReport.improvementSuggestions,
        scoreExplanation:
          typeof data.scoreExplanation === 'string'
            ? data.scoreExplanation
            : baseReport.scoreExplanation,
      };

      setLatestReport((prev) =>
        prev && prev.id === baseReport.id ? enrichedReport : prev
      );

      if (!enrichedReport.isDemo) {
        const updatedHistory = await platform.storage.savePracticeReport(enrichedReport);
        if (reqId === coachingReqSeqRef.current) {
          setPracticeHistory(updatedHistory);
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || reqId !== coachingReqSeqRef.current) return;
      setLatestReport((prev) =>
        prev && prev.id === baseReport.id
          ? {
              ...prev,
              coachingStatus: 'failed',
              coachingError:
                err?.message || 'AI coaching request failed. Deterministic feedback is shown below.',
            }
          : prev
      );
    }
  };

  const handleReportGenerated = async (report: ShadowingAssessmentReport) => {
    coachingReqSeqRef.current += 1;
    coachingAbortRef.current?.abort();

    setLatestReport(report);
    setReportActiveTab('shadowing');
    setShowStandaloneQa(false);
    setActiveDiffMap({ latest: report.wordDiff });
    setActiveDiffSegmentIds(report.segmentIds);

    // R08: Demo takes never pollute real progress averages
    if (!report.isDemo) {
      const updatedHistory = await platform.storage.savePracticeReport(report);
      setPracticeHistory(updatedHistory);
    }

    setTimeout(() => {
      reportSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 120);

    // Phase 2: Non-blocking tiered Gemini coaching (<= 5 min: native audio; > 5 min: fast Flash Lite telemetry)
    if (!report.isDemo && report.coachingStatus === 'pending') {
      void runBackgroundCoaching(report);
    }
  };

  const handleQaReportComplete = async (qaReport: QaEvaluationReport) => {
    setStandaloneQaReport(qaReport);
    if (latestReport && !latestReport.isDemo && latestReport.videoId === qaReport.videoId) {
      const updatedReport: ShadowingAssessmentReport = {
        ...latestReport,
        qaReport,
      };
      setLatestReport(updatedReport);
      const updatedHistory = await platform.storage.savePracticeReport(updatedReport);
      setPracticeHistory(updatedHistory);
      return;
    }
    const qaOnlyRecord = buildQaOnlyHistoryRecord(qaReport);
    const updatedHistory = await platform.storage.savePracticeReport(qaOnlyRecord);
    setPracticeHistory(updatedHistory);
  };

  const handleOpenQaFromStudio = () => {
    if (latestReport) {
      setReportActiveTab('qa');
    } else {
      setShowStandaloneQa(true);
    }
    setTimeout(() => {
      reportSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 100);
  };

  const handleSeekToQaTimestamp = (sec: number) => {
    if (!currentVideo) return;
    setCurrentTime(sec);
    playerHandleRef.current?.cancelSegmentRange({ pauseVideo: false });
    playerHandleRef.current?.seekTo(sec, true);
    playerHandleRef.current?.play();
  };

  const handleToggleSetting = async (patch: Record<string, boolean | string>) => {
    setIsUpdatingSettings(true);
    setSettingsError(null);
    try {
      const data = await platform.updateSystemSettings(patch);
      setSystemStatus(data);
    } catch (err: any) {
      setSettingsError(err?.message || t.settings.updateSettingsError);
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const handleLaunchDemoLesson = async (lang: 'ja' | 'en' = 'ja') => {
    if (platform.extension) {
      await platform.extension.loadDemoLesson().catch(() => {});
      const mats = await platform.storage.getMaterials().catch(() => []);
      if (mats.length > 0) setCustomVideos(mats);
    }
    const target = lang === 'en' ? DEMO_EN_MATERIAL : DEMO_JA_MATERIAL;
    handleLoadVideoMaterial(target);
  };

  const activeSegment = currentVideo
    ? currentVideo.segments[activeSegmentIndex] || currentVideo.segments[0]
    : null;

  const targetPracticeSegments = currentVideo
    ? resolveContinuousSelection(
        currentVideo.segments,
        selectedSegmentIds,
        activeSegmentIndex
      ).segments
    : [];

  const isCurrentWordSaved = Boolean(
    currentVideo &&
      dictionaryResult &&
      savedVocabulary.some(
        (v) =>
          v.word.toLowerCase() === dictionaryResult.word.toLowerCase() &&
          v.language === currentVideo.language
      )
  );

  const geminiConfigured = systemStatus?.geminiConfigured;
  const strictLiteralAsr = systemStatus?.strictLiteralAsr ?? true;
  const isVisualizerActive = Boolean(
    recordingVisualizer &&
      ['permission', 'listening', 'recording', 'paused', 'finalizing'].includes(
        recordingVisualizer.sessionState
      )
  );
  const navItems: Array<[ActiveTab, string]> = [
    ['studio', t.nav.studio],
    ['vocabulary', t.nav.vocabulary],
    ['history', t.nav.history],
    ['settings', t.nav.settings],
  ];

  return (
    <div className="echo-app">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        {t.nav.skipToContent}
      </a>

      <header className="echo-header">
        <a href="#home" className="echo-brand">
          <img src={logoImg} alt="" className="w-8 h-8 shrink-0 object-contain" />
          <span className="truncate">EchoLearning</span>
        </a>

        <nav aria-label={t.nav.mainNavAria}>
          {navItems.map(([tab, label]) => (
            <a
              key={tab}
              href={`#${tab}`}
              aria-current={activeTab === tab ? 'page' : undefined}
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="echo-header-actions">
          <select
            aria-label={t.nav.interfaceLangAria}
            value={locale}
            onChange={(event) => {
              const next = UI_LOCALES.find((v) => v === event.target.value) ?? 'en';
              setLocale(next);
              if (platform.extension) {
                void platform.updateSystemSettings({ uiLocale: next }).catch(() => {});
              }
            }}
          >
            {UI_LOCALES.map((value) => (
              <option key={value} value={value} lang={value}>
                {LOCALE_LABELS[value]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              void loadSystemStatus();
              setShowGeminiStatus(true);
            }}
            aria-label={t.nav.geminiStatusAria}
            className={`px-3.5 py-1.5 rounded-full border transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              geminiConfigured === false
                ? 'bg-[#b20055]/25 border-[#ffb1c4]/45 text-[#ffb1c4] hover:bg-[#b20055]/35'
                : 'bg-[#282933] border-[#3b494c] text-[#e1e1ef] hover:border-[#00e5ff]/60 hover:bg-[#32343f]'
            }`}
          >
            <Sparkles
              aria-hidden="true"
              className={`w-4 h-4 ${
                geminiConfigured === false ? 'text-[#ffb1c4]' : 'text-[#00e5ff]'
              }`}
            />
            <span className="status-label font-semibold text-xs">
              {geminiConfigured === false
                ? t.nav.apiKeyNeeded
                : t.nav.geminiStatusBtn}
            </span>
          </button>
        </div>
      </header>

      {showGeminiStatus && (
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          aria-labelledby="gemini-status-title"
          onCancel={() => setShowGeminiStatus(false)}
        >
          <h2 id="gemini-status-title" className="text-lg font-bold font-display flex items-center gap-2 text-[#e1e1ef]">
            <span className="w-8 h-8 rounded-xl bg-[#00e5ff]/15 border border-[#00e5ff]/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#00e5ff]" />
            </span>
            <span>{t.geminiModal.title}</span>
          </h2>
          <div className="space-y-3 mt-3 text-xs sm:text-sm">
            <div className="p-3.5 rounded-xl bg-[#0c0e17] border border-[#3b494c] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#bac9cc]">
                  {t.geminiModal.byokKeyStatusLabel}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    geminiConfigured
                      ? 'bg-[#92e700]/15 text-[#c2ff77] border-[#92e700]/40'
                      : 'bg-[#b20055]/25 text-[#ffb1c4] border-[#ffb1c4]/40'
                  }`}
                >
                  {geminiConfigured
                    ? t.geminiModal.verifiedBrowser
                    : t.geminiModal.notConfigured}
                </span>
              </div>
              <p className="text-xs text-[#bac9cc] leading-relaxed">
                {t.geminiModal.byokSecurityDesc}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0c0e17] border border-[#3b494c] space-y-1.5 font-mono-tabular text-xs">
              <div className="text-[#00e5ff] font-sans font-semibold text-[11px] uppercase tracking-wider mb-1">
                {t.geminiModal.modelRoutingTitle}
              </div>
              <div className="text-[#bac9cc] flex items-center justify-between gap-2">
                <span>{t.geminiModal.youtubeAndCoaching}</span>
                <strong className="text-[#e1e1ef]">
                  {systemStatus?.models?.youtube || 'gemini-4-hydrogen'}
                </strong>
              </div>
              <div className="text-[#bac9cc] flex items-center justify-between gap-2">
                <span>{t.geminiModal.liveVoiceRec}</span>
                <strong className="text-[#e1e1ef]">
                  {systemStatus?.models?.liveAsr || 'gemini-3.5-transcribe-live'}
                </strong>
              </div>
              <div className="text-[#bac9cc] flex items-center justify-between gap-2">
                <span>{t.geminiModal.dictionaryAndFurigana}</span>
                <strong className="text-[#e1e1ef]">
                  {systemStatus?.models?.dictionary || 'gemini-3.1-flash-lite'}
                </strong>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2 mt-5">
            <button
              type="button"
              onClick={() => void loadSystemStatus()}
              className="px-4 py-2 text-xs bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] rounded-full cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#00e5ff]" />
              <span>{t.common.refresh}</span>
            </button>
            <button
              autoFocus
              type="button"
              onClick={() => setShowGeminiStatus(false)}
              className="echo-primary text-xs cursor-pointer"
            >
              {t.common.close}
            </button>
          </div>
        </dialog>
      )}

      {/* Non-blocking Floating Dictionary Window (S04) */}
      <DictionaryPopover
        lookupResult={dictionaryResult}
        isLoading={isLoadingDict}
        error={dictError}
        selectedWord={selectedWord}
        anchorRect={dictAnchorRect}
        isSaved={isCurrentWordSaved}
        locale={locale}
        onClose={handleCloseDictionary}
        onSaveWord={handleSaveVocabularyWord}
      />

      <main className="echo-main" id="main-content" tabIndex={-1}>
        {storageError && (
          <p className="echo-error mb-3 px-4 py-2.5 rounded-xl bg-[#93000a]/30 border border-[#ffb4ab]/35" role="alert">
            {storageError}
          </p>
        )}

        {/* HOME PAGE */}
        {(activeTab === 'home' || (activeTab === 'studio' && !currentVideo && !latestReport)) && (
          <div className="space-y-8 min-w-0 max-w-full">
            {platform.extension && (
              <ActiveVideoBanner
                activeTab={activeYouTubeTab}
                currentVideoId={currentVideo?.videoId}
                savedMaterials={customVideos}
                isGenerating={isLoadingTranscript}
                locale={locale}
                subtitleQualityTier={subtitleQualityTier}
                onSubtitleQualityTierChange={handleSubtitleQualityTierChange}
                noCaptionsHint={activeTabNoCaptions}
                onGenerateForActiveVideo={(_vid, url) => {
                  setUrlInput(url);
                  void submitYouTubeUrl(url);
                }}
                onSwitchToMaterial={(mat) => void handleOpenSavedMaterial(mat)}
              />
            )}

            {platform.extension && geminiConfigured === false && (
              <ByokSetupView
                locale={locale}
                onVerifyAndSaveKey={(key) => platform.extension!.verifyAndSaveApiKey(key)}
                onDeleteKey={() => platform.extension!.deleteApiKey()}
                onLoadSettings={() => platform.extension!.getSettingsState()}
                onSaveModelOverrides={(m) => platform.extension!.saveModelOverrides(m)}
                onLaunchDemoLesson={(lang) => handleLaunchDemoLesson(lang)}
                onKeyChanged={loadSystemStatus}
              />
            )}

            <section className="echo-home min-w-0 max-w-full">
              <h1>{t.home.title}</h1>
              <p>
                {t.home.descExtension}
              </p>

              <form className="echo-panel echo-import stitch-glow-cyan min-w-0 max-w-full overflow-hidden" onSubmit={handleUrlSubmit}>
                <div className="space-y-1.5 min-w-0 max-w-full">
                  <label htmlFor="video-url">{t.home.urlLabel}</label>
                  <div className="relative flex items-center min-w-0 max-w-full">
                    <Link2 className="w-4 h-4 text-[#00e5ff] absolute left-3.5 pointer-events-none" />
                    <input
                      id="video-url"
                      value={urlInput}
                      onChange={(event) => setUrlInput(event.target.value)}
                      placeholder={t.home.urlPlaceholder}
                      required
                      disabled={isLoadingTranscript}
                      className="pl-10 pr-10 py-3 text-sm bg-[#0c0e17] border border-[#3b494c] rounded-xl text-[#e1e1ef] placeholder:text-[#849396] min-w-0 max-w-full w-full"
                    />
                    {urlInput && !isLoadingTranscript && (
                      <button
                        type="button"
                        onClick={() => setUrlInput('')}
                        aria-label={t.home.clearUrlAria}
                        className="absolute right-2.5 p-1.5 rounded-full text-[#bac9cc] hover:text-[#e1e1ef] hover:bg-[#282933] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="echo-choice grid grid-cols-1 sm:grid-cols-2 min-w-0" role="group" aria-label={t.home.contentLangAria}>
                  {(['ja', 'en'] as const).map((language) => (
                    <button
                      key={language}
                      type="button"
                      aria-pressed={preferredFetchLang === language}
                      disabled={isLoadingTranscript}
                      onClick={() => setPreferredFetchLang(language)}
                      className="cursor-pointer text-xs sm:text-sm flex items-center justify-center gap-2 py-2.5 min-w-0"
                    >
                      <span className="truncate">
                        {language === 'ja' ? t.home.jaContentBtn : t.home.enContentBtn}
                      </span>
                    </button>
                  ))}
                </div>

                {/* 3-Tier Subtitle Quality Selector (Local / Balanced / High Accuracy) */}
                {platform.extension && (
                  <div className="space-y-1.5 min-w-0 max-w-full">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#bac9cc]">
                        {t.home.subtitleTierLabel}
                      </label>
                    </div>
                    <div
                      role="group"
                      aria-label={t.home.subtitleTierLabel}
                      className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0c0e17] border border-[#3b494c]"
                    >
                      {(
                        [
                          ['local', t.home.tierLocal],
                          ['balanced', t.home.tierBalanced],
                          ['high', t.home.tierHigh],
                        ] as const
                      ).map(([tierId, tierLabel]) => {
                        const isSelected = subtitleQualityTier === tierId;
                        return (
                          <button
                            key={tierId}
                            type="button"
                            disabled={isLoadingTranscript}
                            aria-pressed={isSelected}
                            onClick={() => handleSubtitleQualityTierChange(tierId)}
                            className={`px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors truncate cursor-pointer ${
                              isSelected
                                ? 'bg-[#00e5ff] text-[#001f24] shadow-[0_0_12px_rgba(0,229,255,0.2)]'
                                : 'text-[#bac9cc] hover:text-[#e1e1ef] hover:bg-[#1d1f29]'
                            }`}
                          >
                            {tierLabel}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-[#849396] leading-snug">
                      {subtitleQualityTier === 'local'
                        ? t.home.tierLocalHint
                        : subtitleQualityTier === 'high'
                        ? t.home.tierHighHint
                        : t.home.tierBalancedHint}
                    </p>
                  </div>
                )}

                {isLoadingTranscript && (
                  <div className="space-y-2.5 pt-1 min-w-0 max-w-full overflow-hidden">
                    {transcriptFallbackNotice && (
                      <div
                        role="status"
                        data-testid="fallback-switching-banner"
                        className="px-3.5 py-2.5 rounded-xl bg-[#f59e0b]/15 border border-[#f59e0b]/45 text-xs text-[#fde68a] flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 text-[#fbbf24] shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{transcriptFallbackNotice}</span>
                      </div>
                    )}
                    <div role="status" className="echo-progress justify-between min-w-0 max-w-full overflow-hidden">
                      <span className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                        <Loader2 className="size-4 animate-spin text-[#00e5ff] shrink-0" />
                        <span className="truncate block min-w-0" title={transcriptProgressMsg || ''}>
                          {transcriptProgressMsg}
                        </span>
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#00e5ff] shrink-0">
                        {transcriptProgressPct}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#0c0e17] border border-[#3b494c]/70 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#00e5ff] to-[#c2ff77] rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(8, transcriptProgressPct)}%` }}
                      />
                    </div>
                  </div>
                )}

                {urlError && (
                  <p role="alert" className="echo-error px-3 py-2 rounded-xl bg-[#93000a]/25 border border-[#ffb4ab]/35">
                    {urlError}
                  </p>
                )}

                <button
                  className="echo-primary cursor-pointer text-sm py-3 font-bold tracking-tight flex items-center justify-center gap-2 min-w-0 max-w-full"
                  type="submit"
                  disabled={isLoadingTranscript}
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.home.generateBtn}</span>
                </button>
              </form>
            </section>

            {/* Saved Shadowing Materials Library (Generate Now, Practice Later) */}
            {customVideos.length > 0 && (
              <section className="max-w-3xl mx-auto space-y-4 min-w-0">
                <div className="flex items-center justify-between gap-2 px-0.5 min-w-0">
                  <h2 className="text-base font-bold font-display text-[#e1e1ef] flex items-center gap-2 min-w-0">
                    <FolderOpen className="w-4 h-4 text-[#00e5ff] shrink-0" />
                    <span className="truncate">{t.home.savedTitle}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={async () => setCustomVideos(await platform.storage.getMaterials())}
                    className="px-3 py-1 rounded-full bg-[#191b25] border border-[#3b494c] hover:border-[#00e5ff]/60 text-xs text-[#bac9cc] hover:text-[#e1e1ef] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3 h-3 text-[#00e5ff]" />
                    <span>{t.common.refresh}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 min-w-0">
                  {customVideos.map((video) => (
                    <div
                      key={video.videoId}
                      className="bg-[#191b25] border border-[#3b494c] hover:border-[#00e5ff]/60 hover:bg-[#1d1f29] rounded-2xl p-4 flex items-start justify-between gap-3 transition-all group min-w-0 max-w-full overflow-hidden"
                    >
                      <button
                        type="button"
                        disabled={isLoadingTranscript}
                        onClick={() => handleOpenSavedMaterial(video)}
                        className="text-left min-w-0 flex-1 overflow-hidden space-y-2 cursor-pointer"
                      >
                        <div className="text-xs text-[#bac9cc] flex items-center gap-2 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide border shrink-0 ${
                              video.language === 'ja'
                                ? 'bg-[#92e700]/15 text-[#c2ff77] border-[#92e700]/40'
                                : 'bg-[#00e5ff]/15 text-[#c3f5ff] border-[#00e5ff]/40'
                            }`}
                          >
                            {video.language === 'ja' ? t.common.jaBadge : t.common.enBadge}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[#bac9cc] truncate">
                            {t.home.linesCount(video.segments?.length || 0)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#282933] text-[#c3f5ff] border border-[#3b494c] truncate">
                            {formatTranscriptSourceTag(video.level, video.language)}
                          </span>
                        </div>
                        <div
                          className="text-sm font-bold font-display text-[#e1e1ef] group-hover:text-[#c3f5ff] transition-colors line-clamp-2 break-words [overflow-wrap:anywhere]"
                          title={video.title}
                        >
                          {video.title}
                        </div>
                        <div className="text-xs text-[#bac9cc] truncate">
                          {video.channel}
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-label={t.home.deleteMaterialAria(video.title)}
                        onClick={async () =>
                          setCustomVideos(await platform.storage.deleteMaterial(video.videoId))
                        }
                        className="p-2 text-[#bac9cc] hover:text-[#ffb4ab] hover:bg-[#93000a]/30 rounded-full transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* STUDIO REPORT FALLBACK WHEN MATERIAL DELETED */}
        {activeTab === 'studio' && !currentVideo && latestReport && (
          <section ref={reportSectionRef} className="space-y-3">
            <p role="status" className="echo-progress">
              {t.home.materialUnavailable}
            </p>
            <PerformanceReport
              report={latestReport}
              locale={locale}
              activeTab={reportActiveTab}
              onTabChange={setReportActiveTab}
            />
          </section>
        )}

        {/* PRACTICE STUDIO */}
        {activeTab === 'studio' && currentVideo && (
          <div className="space-y-4 min-w-0 max-w-full">
            {/* Video Metadata Header Card */}
            <div className="bg-[#1d1f29] border border-[#3b494c] rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 min-w-0 max-w-full overflow-hidden">
              <div className="min-w-0 flex-1 overflow-hidden space-y-1.5">
                <h1
                  className="echo-video-title text-[#e1e1ef] break-words [overflow-wrap:anywhere] mb-0"
                  title={currentVideo.title}
                >
                  {currentVideo.title}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#bac9cc] min-w-0">
                  <span className="font-medium text-[#e1e1ef] truncate max-w-full">{currentVideo.channel}</span>
                  <span aria-hidden="true" className="text-[#3b494c]">·</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                      currentVideo.language === 'ja'
                        ? 'bg-[#92e700]/15 text-[#c2ff77] border-[#92e700]/35'
                        : 'bg-[#00e5ff]/15 text-[#c3f5ff] border-[#00e5ff]/35'
                    }`}
                  >
                    {currentVideo.language === 'ja' ? t.common.languageJaFull : t.common.languageEnFull}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#282933] text-[#e1e1ef] border border-[#3b494c] shrink-0">
                    {formatTranscriptSourceTag(currentVideo.level, currentVideo.language)}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#bac9cc] shrink-0">
                    {t.studio.segmentsCount(currentVideo.segments.length)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                data-testid="studio-interactive-qa-btn"
                onClick={handleOpenQaFromStudio}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#0c0e17] hover:bg-[#282933] text-[#c3f5ff] border border-[#00e5ff]/50 flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <MessageCircleQuestion className="w-3.5 h-3.5 text-[#00e5ff]" />
                <span>{t.studio.interactiveQaBtn}</span>
              </button>
            </div>

            {(downgradeStatusPill || translatorNeedsDownload) && (
              <div
                role="status"
                data-testid="downgrade-status-pill"
                className="bg-[#191b25] border border-[#ffb1c4]/40 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#ffb1c4]"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="leading-snug">
                    {downgradeStatusPill || t.home.downgradeBalancedToLocal}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {translatorNeedsDownload && (
                    <button
                      type="button"
                      onClick={() => void handleEnableOfflineTranslator()}
                      disabled={translatorDownloadPct !== null}
                      className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#00e5ff] text-[#001f24] cursor-pointer disabled:opacity-60"
                    >
                      {translatorDownloadPct !== null
                        ? t.home.offlineTranslatorDownloading(translatorDownloadPct)
                        : t.home.enableOfflineTranslator}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={t.common.close}
                    onClick={() => {
                      setDowngradeStatusPill(null);
                      setTranslatorNeedsDownload(false);
                    }}
                    className="p-1 rounded-full text-[#ffb1c4]/80 hover:text-[#ffb1c4] hover:bg-[#282933] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Extension Single-Column Top-to-Bottom Order:
                1. Video Title -> 2. Interactive Video Player (with moved voice visualizer)
                -> 3. Transcript Reader -> 4. AI Shadowing Evaluation Report */}
            <div className="flex flex-col gap-3.5 min-w-0 max-w-full">
              <ExtensionYouTubeController
                key={`ext-player-${currentVideo.videoId}`}
                videoId={currentVideo.videoId}
                currentTime={currentTime}
                isPlaying={isPlaying}
                playbackRate={playbackRate}
                loopSegment={loopSegment}
                activeSegmentText={activeSegment?.text}
                language={currentVideo.language}
                locale={locale}
                recordingVisualizer={recordingVisualizer}
                analyserNodeRef={analyserNodeRef}
                onStopRecording={() => triggerStopRecordingRef.current?.()}
                onSkipListenRecordNow={() => triggerSkipListenRecordNowRef.current?.()}
                onTimeUpdate={setCurrentTime}
                onPlayStateChange={setIsPlaying}
                onPlaybackRateChange={setPlaybackRate}
                onToggleLoopSegment={() => handleToggleLoopSegment()}
                onPrevSegment={handlePrevSegment}
                onNextSegment={handleNextSegment}
                onVideoEnded={() => setVideoEndedCount((c) => c + 1)}
                onOpenInYouTube={() =>
                  void platform.extension?.openYouTubeVideo(currentVideo.videoId, currentTime)
                }
                playerRefOut={playerHandleRef}
              />

              <div className="min-w-0 max-w-full">
                <TranscriptReader
                  language={currentVideo.language}
                  locale={locale}
                  segments={currentVideo.segments}
                  activeSegmentIndex={activeSegmentIndex}
                  selectedSegmentIds={selectedSegmentIds}
                  loopSegmentId={loopSegment?.id || null}
                  showFurigana={showFurigana}
                  showTranslation={
                    showTranslation && !isSameBaseLanguage(currentVideo.language, locale)
                  }
                  isTranslating={isTranslatingMaterial}
                  translationsBySegmentId={currentVideo.translations?.[locale]}
                  autoScroll={autoScroll}
                  activeDiffMap={activeDiffMap}
                  activeDiffSegmentIds={activeDiffSegmentIds}
                  disabledControls={isShadowingBusy}
                  onSelectSegmentToSeek={handleSelectSegmentToSeek}
                  onToggleSegmentSelection={handleToggleSegmentSelection}
                  onSelectAllSegments={handleSelectAllSegments}
                  onResetToActiveSegment={handleSelectActiveOnly}
                  onToggleLoopSegment={handleToggleLoopSegment}
                  onStartShadowingSegment={handleStartShadowingSegment}
                  onWordClick={handleWordClick}
                  onToggleFurigana={handleToggleFuriganaPref}
                  onToggleTranslation={
                    !isSameBaseLanguage(currentVideo.language, locale)
                      ? handleToggleTranslationPref
                      : undefined
                  }
                  onToggleAutoScroll={() => setAutoScroll((v) => !v)}
                  onUpdateSegment={handleUpdateSegment}
                  onAddSegmentAfter={handleAddSegmentAfter}
                  onDeleteSegment={handleDeleteSegment}
                />
              </div>

              {evaluationError && (
                <div
                  role="alert"
                  className="p-3.5 bg-[#93000a]/30 border border-[#ffb4ab]/40 rounded-xl text-xs text-[#ffb4ab]"
                >
                  {evaluationError}
                </div>
              )}

              {/* Foldable Right-Edge AI Shadowing Practice Drawer (kept mounted while folded!) */}
              {activeSegment && (
                <>
                  <button
                    type="button"
                    data-testid="practice-drawer-tab"
                    aria-expanded={isPracticeDrawerOpen}
                    aria-controls="shadowing-practice-drawer"
                    aria-label={
                      isPracticeDrawerOpen
                        ? t.studio.drawerCloseAria
                        : t.studio.drawerOpenAria
                    }
                    onClick={() => setIsPracticeDrawerOpen((open) => !open)}
                    className="fixed right-0 top-[44%] -translate-y-1/2 z-40 bg-[#191b25]/95 hover:bg-[#1d1f29] border border-r-0 border-[#00e5ff]/55 hover:border-[#00e5ff] text-[#c3f5ff] rounded-l-2xl px-2 py-3.5 shadow-[-6px_0_24px_rgba(0,0,0,0.55)] stitch-glow-cyan flex flex-col items-center gap-2 cursor-pointer transition-colors"
                  >
                    {isVisualizerActive ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#ffb1c4] animate-pulse shadow-[0_0_8px_rgba(255,177,196,0.85)]" />
                    ) : (
                      <Mic className="w-3.5 h-3.5 text-[#00e5ff]" />
                    )}
                    <span className="echo-practice-tab text-[11px] font-bold font-display tracking-wider">
                      {t.studio.drawerTabLabel}
                    </span>
                    {!isPracticeDrawerOpen &&
                      isVisualizerActive &&
                      recordingVisualizer && (
                        <span className="font-mono-tabular text-[10px] font-bold text-[#ffb1c4]">
                          {Math.floor(recordingVisualizer.recordingSec)}s
                        </span>
                      )}
                  </button>

                  {isPracticeDrawerOpen && (
                    <div
                      aria-hidden="true"
                      onClick={() => setIsPracticeDrawerOpen(false)}
                      className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px]"
                    />
                  )}

                  <aside
                    id="shadowing-practice-drawer"
                    aria-label={t.studio.drawerTabLabel}
                    aria-hidden={!isPracticeDrawerOpen}
                    className={`fixed right-0 top-[64px] bottom-0 z-50 w-[min(410px,calc(100vw-24px))] bg-[#11131c] border-l border-[#00e5ff]/45 shadow-[-16px_0_48px_rgba(0,0,0,0.78)] flex flex-col transition-transform duration-300 ease-out ${
                      isPracticeDrawerOpen
                        ? 'translate-x-0 visible'
                        : 'translate-x-full invisible pointer-events-none'
                    }`}
                  >
                    <div className="px-4 py-3 bg-[#191b25] border-b border-[#3b494c] flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <Mic className="w-4 h-4 text-[#00e5ff] shrink-0" />
                        <span className="text-sm font-bold font-display text-[#e1e1ef] truncate">
                          {t.studio.drawerTabLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsPracticeDrawerOpen(false)}
                        aria-label={t.studio.drawerCloseAria}
                        className="px-3 py-1 rounded-full text-xs font-semibold bg-[#282933] hover:bg-[#373943] text-[#c3f5ff] border border-[#3b494c] flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <span>{t.studio.foldDrawer}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto transcript-scroll p-3">
                      <ShadowingStudio
                        key={`studio-${currentVideo.videoId}`}
                        videoId={currentVideo.videoId}
                        videoTitle={currentVideo.title}
                        channel={currentVideo.channel}
                        language={currentVideo.language}
                        uiLocale={locale}
                        mode={shadowingMode}
                        difficulty={shadowingDifficulty}
                        showFurigana={showFurigana}
                        strictLiteralAsr={strictLiteralAsr}
                        hasGeminiKey={geminiConfigured !== false}
                        hideInlineVisualizer
                        externalAnalyserRef={analyserNodeRef}
                        allSegments={currentVideo.segments}
                        targetSegments={targetPracticeSegments}
                        activeSegment={activeSegment}
                        isEvaluating={isShadowingBusy}
                        playerHandleRef={playerHandleRef}
                        onModeChange={handleModeChange}
                        onDifficultyChange={handleDifficultyChange}
                        onClearLoopSegment={() => setLoopSegment(null)}
                        onReportGenerated={handleReportGenerated}
                        onPreviewStateChange={setS05PreviewState}
                        onVisualizerStateChange={setRecordingVisualizer}
                        onAutoFoldDrawer={() => setIsPracticeDrawerOpen(false)}
                        onOpenDrawer={() => setIsPracticeDrawerOpen(true)}
                        onBusyStateChange={setIsShadowingBusy}
                        onEvaluationError={setEvaluationError}
                        videoEndedCount={videoEndedCount}
                        latestReport={latestReport}
                        onAdvanceToNextSegment={handleAdvanceToNextSegment}
                        onAdvanceToSegmentIndex={handleAdvanceToSegmentIndex}
                        triggerAnalyzeRef={triggerAnalyzeRef}
                        triggerRecordAgainRef={triggerRecordAgainRef}
                        triggerStopRecordingRef={triggerStopRecordingRef}
                        triggerSkipListenRecordNowRef={triggerSkipListenRecordNowRef}
                        triggerStartListenRepeatRef={triggerStartListenRepeatRef}
                      />
                    </div>
                  </aside>
                </>
              )}
            </div>

            {/* FULL-WIDTH S05: Post-Recording Live Gemini Speech Preview */}
            <RecognizedSpeechPreview
              state={s05PreviewState}
              locale={locale}
              onAnalyzeResult={() => triggerAnalyzeRef.current?.()}
              onRecordAgain={() => triggerRecordAgainRef.current?.()}
            />

            {/* FULL-WIDTH S06: AI Shadowing Evaluation Report & Interactive Q&A */}
            {latestReport ? (
              <div ref={reportSectionRef} className="pt-1">
                <PerformanceReport
                  report={latestReport}
                  locale={locale}
                  activeTab={reportActiveTab}
                  onTabChange={setReportActiveTab}
                  onStartQa={() => setReportActiveTab('qa')}
                  qaContent={
                    <QaSessionView
                      material={currentVideo}
                      scopedSegments={
                        latestReport.segmentIds.length > 0
                          ? currentVideo.segments.filter((s) =>
                              latestReport.segmentIds.includes(s.id)
                            )
                          : targetPracticeSegments
                      }
                      locale={locale}
                      difficulty={shadowingDifficulty}
                      existingReport={latestReport.qaReport ?? standaloneQaReport}
                      onReportComplete={handleQaReportComplete}
                      onSeekToTimestamp={handleSeekToQaTimestamp}
                      onPlaySegmentRange={(startSec, endSec, onDone) => {
                        playerHandleRef.current?.playSegmentRange({
                          startSec,
                          endSec,
                          onComplete: () => onDone?.(),
                          onCancel: () => onDone?.(),
                        });
                      }}
                      onStopSegmentRange={() => {
                        playerHandleRef.current?.cancelSegmentRange({
                          pauseVideo: true,
                          silent: true,
                        });
                      }}
                    />
                  }
                  onRetryCoaching={
                    !latestReport.isDemo
                      ? () => void runBackgroundCoaching(latestReport)
                      : undefined
                  }
                  onReplayOriginalSegment={() => {
                    const firstSeg =
                      currentVideo.segments.find((s) =>
                        latestReport.segmentIds.includes(s.id)
                      ) || activeSegment;
                    if (firstSeg) {
                      handleSelectSegmentToSeek(firstSeg);
                    }
                  }}
                  onRetryPractice={() => {
                    const normalized = resolveContinuousSelection(
                      currentVideo.segments,
                      latestReport.segmentIds,
                      activeSegmentIndex
                    );
                    const matchedSegs = normalized.segments;
                    const firstSeg = matchedSegs[0] || activeSegment;
                    if (firstSeg) {
                      if (matchedSegs.length > 1 && latestReport.mode === 'listen_repeat') {
                        setActiveSegmentIndex(firstSeg.index);
                        selectionAnchorIndexRef.current = firstSeg.index;
                        setSelectedSegmentIds(normalized.ids);
                        setShadowingMode('listen_repeat');
                        setLoopSegment(null);
                        if (triggerStartListenRepeatRef.current) {
                          triggerStartListenRepeatRef.current(matchedSegs);
                        } else {
                          playerHandleRef.current?.seekTo(firstSeg.startTime, true);
                          playerHandleRef.current?.play();
                        }
                      } else {
                        handleStartShadowingSegment(firstSeg);
                      }
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                />
              </div>
            ) : showStandaloneQa ? (
              <div ref={reportSectionRef} className="pt-1">
                <div className="bg-[#1d1f29] border border-[#3b494c] rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold font-display text-[#c3f5ff] flex items-center gap-1.5">
                      <MessageCircleQuestion className="w-4 h-4 text-[#00e5ff]" />
                      <span>{t.qa.title}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={t.common.close}
                      onClick={() => setShowStandaloneQa(false)}
                      className="p-1 rounded-full text-[#bac9cc] hover:text-[#e1e1ef] hover:bg-[#282933] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <QaSessionView
                    material={currentVideo}
                    scopedSegments={targetPracticeSegments}
                    locale={locale}
                    difficulty={shadowingDifficulty}
                    existingReport={standaloneQaReport}
                    onReportComplete={handleQaReportComplete}
                    onSeekToTimestamp={handleSeekToQaTimestamp}
                    onPlaySegmentRange={(startSec, endSec, onDone) => {
                      playerHandleRef.current?.playSegmentRange({
                        startSec,
                        endSec,
                        onComplete: () => onDone?.(),
                        onCancel: () => onDone?.(),
                      });
                    }}
                    onStopSegmentRange={() => {
                      playerHandleRef.current?.cancelSegmentRange({
                        pauseVideo: true,
                        silent: true,
                      });
                    }}
                  />
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* VOCABULARY VAULT */}
        {activeTab === 'vocabulary' && (
          <VocabularyVaultView
            items={savedVocabulary}
            localeIndex={localeIndex}
            onRemoveItem={async (id) => {
              try {
                setSavedVocabulary(await platform.storage.removeVocabularyItem(id));
                setStorageError(null);
              } catch {
                setStorageError(t.home.removeWordError);
              }
            }}
            onExportCsv={() => exportVocabularyToCsv(savedVocabulary)}
            onJumpToVideoSegment={async (videoId, timestampSec) => {
              const targetVid =
                customVideos.find((v) => v.videoId === videoId) ||
                (await platform.storage.getMaterialById(videoId));
              if (targetVid) {
                handleLoadVideoMaterial(targetVid);
                syncLeftYouTubeTab(targetVid.videoId, timestampSec);
                setTimeout(() => {
                  playerHandleRef.current?.seekTo(timestampSec, true);
                  playerHandleRef.current?.play();
                }, 400);
              }
            }}
          />
        )}

        {/* SESSION HISTORY */}
        {activeTab === 'history' && (
          <SessionHistoryView
            reports={practiceHistory}
            localeIndex={localeIndex}
            onDeleteReport={async (id) => {
              try {
                setPracticeHistory(await platform.storage.deletePracticeReport(id));
                setStorageError(null);
              } catch {
                setStorageError(t.home.removeReportError);
              }
            }}
            onSelectReportForReview={async (rep, openTab) => {
              const targetVid =
                customVideos.find((v) => v.videoId === rep.videoId) ||
                (await platform.storage.getMaterialById(rep.videoId));
              if (targetVid) {
                handleLoadVideoMaterial(targetVid);
                setShadowingMode(rep.mode);
                const normalized = resolveContinuousSelection(
                  targetVid.segments,
                  rep.segmentIds,
                  0
                );
                if (normalized.segments.length > 0) {
                  setActiveSegmentIndex(normalized.segments[0].index);
                  selectionAnchorIndexRef.current = normalized.startIndex;
                  setCurrentTime(normalized.segments[0].startTime);
                  setSelectedSegmentIds(normalized.ids);
                  syncLeftYouTubeTab(targetVid.videoId, normalized.segments[0].startTime);
                } else {
                  syncLeftYouTubeTab(targetVid.videoId);
                }
              } else {
                setCurrentVideo(null);
                syncLeftYouTubeTab(rep.videoId);
              }
              setLatestReport(rep);
              setReportActiveTab(openTab ?? (rep.sessionKind === 'qa_only' ? 'qa' : 'shadowing'));
              setShowStandaloneQa(false);
              setActiveDiffMap({ latest: rep.wordDiff });
              setActiveDiffSegmentIds(rep.segmentIds);
              setActiveTab('studio');
              setTimeout(() => {
                reportSectionRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                });
              }, 150);
            }}
          />
        )}

        {/* SETTINGS */}
        {activeTab === 'settings' && (
          <section className="space-y-5">
            <h1 className="echo-page-title text-[#e1e1ef]">{t.nav.settings}</h1>

            {/* Strict Literal Recognition Setting Card */}
            <div className="echo-panel space-y-2.5 stitch-glow-cyan">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold font-display text-[#e1e1ef] mb-0">
                      {t.settings.strictLiteralTitle}
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        strictLiteralAsr
                          ? 'bg-[#92e700]/15 text-[#c2ff77] border-[#92e700]/40'
                          : 'bg-[#282933] text-[#bac9cc] border-[#3b494c]'
                      }`}
                    >
                      {strictLiteralAsr
                        ? t.settings.strictLiteralBadgeOn
                        : t.settings.strictLiteralBadgeOff}
                    </span>
                  </div>
                  <p className="text-xs text-[#bac9cc] leading-relaxed">
                    {t.settings.strictLiteralDesc}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  data-testid="strict-literal-toggle"
                  aria-checked={strictLiteralAsr}
                  aria-label={t.settings.strictLiteralToggleAria}
                  disabled={isUpdatingSettings}
                  onClick={() =>
                    void handleToggleSetting({
                      strictLiteralAsr: !strictLiteralAsr,
                    })
                  }
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer shrink-0 ${
                    strictLiteralAsr
                      ? 'bg-[#00e5ff] text-[#001f24] shadow-[0_0_14px_rgba(0,229,255,0.28)]'
                      : 'bg-[#282933] text-[#bac9cc] border border-[#3b494c] hover:border-[#00e5ff]/60'
                  }`}
                >
                  {strictLiteralAsr ? t.common.on : t.common.off}
                </button>
              </div>
            </div>

            {platform.extension && (
              <div className="echo-settings">
                <StorageMeterCard
                  locale={locale}
                  onLoadEstimate={() => platform.extension!.getStorageEstimate()}
                  onClearCaches={() => platform.extension!.clearCaches()}
                  onClearLocalModels={() => platform.extension!.clearLocalModels()}
                  onGenerateBackup={() => {
                    try {
                      exportAllStudyDataJson(savedVocabulary, practiceHistory, customVideos);
                      setBackupError('');
                    } catch {
                      setBackupError(t.settings.backupGenerateError);
                    }
                  }}
                  onSelectBackupFile={async (file) => {
                    const generation = ++backupGeneration.current;
                    setBackup(null);
                    setBackupError('');
                    setBackupStatus('');
                    try {
                      const preview = await previewStudyBackup(file);
                      if (generation === backupGeneration.current) setBackup(preview);
                    } catch (error) {
                      if (generation === backupGeneration.current) {
                        setBackupError(
                          error instanceof SyntaxError
                            ? t.settings.backupInvalidJson
                            : error instanceof Error
                            ? error.message
                            : t.settings.backupReadError
                        );
                      }
                    }
                  }}
                  backupPreview={backup}
                  onMergeBackup={async () => {
                    if (!backup) return;
                    try {
                      const restored = await platform.storage.importBackup(backup);
                      setSavedVocabulary(restored.vocabulary);
                      setPracticeHistory(restored.history);
                      setCustomVideos(restored.materials);
                      setBackup(null);
                      setBackupError('');
                      setBackupStatus(t.settings.backupMergedIdb);
                    } catch {
                      setBackupError(t.settings.backupSaveError);
                    }
                  }}
                  onCancelBackup={() => {
                    setBackup(null);
                    setBackupError('');
                  }}
                  backupStatus={backupStatus}
                  backupError={backupError}
                />

                <ByokSetupView
                  compact
                  locale={locale}
                  onVerifyAndSaveKey={(key) => platform.extension!.verifyAndSaveApiKey(key)}
                  onDeleteKey={() => platform.extension!.deleteApiKey()}
                  onLoadSettings={() => platform.extension!.getSettingsState()}
                  onSaveModelOverrides={(m) => platform.extension!.saveModelOverrides(m)}
                  onLaunchDemoLesson={(lang) => handleLaunchDemoLesson(lang)}
                  onKeyChanged={loadSystemStatus}
                />
              </div>
            )}
            {settingsError && (
              <p className="echo-error" role="alert">
                {settingsError}
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
