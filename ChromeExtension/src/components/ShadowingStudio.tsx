import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Headphones,
  Info,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import { platform, type LiveAsrSessionHandle } from '../platform';
import {
  DiffToken,
  LanguageCode,
  normalizeShadowingDifficulty,
  ShadowingAssessmentReport,
  ShadowingDifficulty,
  ShadowingMode,
  TranscribePreviewResult,
  TranscribeWordConfidence,
  TranscriptSegment,
  UiLocale,
} from '../types';
import {
  blobToBase64,
  cleanRepetitionLoops,
  ClientPcmAcoustics,
  computeFullPcmAcoustics,
  concatFloat32Arrays,
  downsampleTo16kMono,
  drawWaveformFrame,
  encodeWav16kMono,
  float32ToInt16Bytes,
  float32ToPcm16Wav,
} from '../utils/audio';
import {
  deletePcmChunksBySession,
  getPcmChunksBySession,
  putPcmChunk,
} from '../services/extensionDb';
import { LocalAsrLiveAccumulator } from '../services/localAsrAccumulator';
import {
  checkCacheStatus,
  loadModel,
  prewarmLocalAsrModel,
  recycleLocalAsrWorker,
  requestHuggingFaceHostPermission,
  transcribeChunk,
  transcribeFinal,
} from '../workers/localAsrClient';
import {
  formatTimestamp,
  type RecordingSessionState,
  type RecordingVisualizerState,
  type YouTubePlayerHandle,
} from './youtubeTypes';

export type { RecordingSessionState, RecordingVisualizerState };

export interface TakeSnapshot {
  targetText: string;
  segmentIds: string[];
  segments: TranscriptSegment[];
  targetDurationSec: number;
  mode: ShadowingMode;
  difficulty: ShadowingDifficulty;
  language: LanguageCode;
  startSec: number;
  endSec: number;
}

export interface S05PreviewState {
  sessionState: RecordingSessionState;
  preview: TranscribePreviewResult | null;
  recordedAudioUrl: string | null;
  takeSnapshot: TakeSnapshot | null;
  finalizeError: string | null;
  liveRecognizedText?: string;
  isStreamingChunk?: boolean;
  pendingTranscribeChunks?: number;
  recordingSec?: number;
  difficulty?: ShadowingDifficulty;
}

interface ShadowingStudioProps {
  videoId: string;
  videoTitle: string;
  channel: string;
  language: LanguageCode;
  uiLocale?: UiLocale;
  mode: ShadowingMode;
  difficulty?: ShadowingDifficulty;
  showFurigana?: boolean;
  strictLiteralAsr?: boolean;
  hasGeminiKey?: boolean;
  hideInlineVisualizer?: boolean;
  externalAnalyserRef?: React.MutableRefObject<AnalyserNode | null>;
  allSegments: TranscriptSegment[];
  targetSegments: TranscriptSegment[];
  activeSegment: TranscriptSegment;
  isEvaluating: boolean;
  playerHandleRef: React.MutableRefObject<YouTubePlayerHandle | null>;
  onModeChange: (mode: ShadowingMode) => void;
  onDifficultyChange?: (difficulty: ShadowingDifficulty) => void;
  onClearLoopSegment: () => void;
  onReportGenerated: (report: ShadowingAssessmentReport) => void;
  onPreviewStateChange?: (state: S05PreviewState) => void;
  onVisualizerStateChange?: (state: RecordingVisualizerState) => void;
  onAutoFoldDrawer?: () => void;
  onOpenDrawer?: () => void;
  onBusyStateChange?: (busy: boolean) => void;
  onEvaluationError?: (error: string | null) => void;
  videoEndedCount?: number;
  latestReport?: ShadowingAssessmentReport | null;
  onAdvanceToNextSegment?: () => TranscriptSegment | null;
  onAdvanceToSegmentIndex?: (
    index: number,
    selectSingle?: boolean
  ) => TranscriptSegment | null;
  triggerAnalyzeRef?: React.MutableRefObject<(() => void) | null>;
  triggerRecordAgainRef?: React.MutableRefObject<(() => void) | null>;
  triggerStopRecordingRef?: React.MutableRefObject<(() => void) | null>;
  triggerSkipListenRecordNowRef?: React.MutableRefObject<(() => void) | null>;
  triggerStartListenRepeatRef?: React.MutableRefObject<
    ((segments: TranscriptSegment[]) => void) | null
  >;
}

const MAX_RECORDING_SEC = 3600;
const LIVE_VAD_SILENCE_MS = 650;
const COMPRESSED_UPLOAD_THRESHOLD_BYTES = 12 * 1024 * 1024;
const INLINE_DATA_URL_MAX_BYTES = 4 * 1024 * 1024;

function computeContinuousSpan(
  segs: TranscriptSegment[]
): { startTime: number; endTime: number } {
  if (!segs || segs.length === 0) {
    return { startTime: 0, endTime: 6 };
  }
  const sorted = [...segs].sort(
    (a, b) => a.index - b.index || a.startTime - b.startTime
  );
  const startTime = Math.max(0, sorted[0].startTime);
  const lastEnd = sorted.reduce(
    (maxEnd, seg) => Math.max(maxEnd, seg.endTime),
    sorted[sorted.length - 1].endTime
  );
  return {
    startTime,
    endTime: Math.max(startTime + 0.4, lastEnd),
  };
}

function pickUploadAudio(
  wavBlob: Blob,
  rawBlob: Blob | null
): { blob: Blob; filename: string; isCompressed: boolean } {
  if (wavBlob.size > COMPRESSED_UPLOAD_THRESHOLD_BYTES && rawBlob && rawBlob.size > 0) {
    const mime = (rawBlob.type || '').toLowerCase();
    const filename = mime.includes('mp4')
      ? 'take.mp4'
      : mime.includes('ogg')
      ? 'take.ogg'
      : 'take.webm';
    return { blob: rawBlob, filename, isCompressed: true };
  }
  return { blob: wavBlob, filename: 'take.wav', isCompressed: false };
}

function describeUnexpectedHtmlResponse(
  status: number,
  redirected: boolean,
  rawText: string
): string {
  if (status === 413) {
    return 'Recording upload exceeded the server payload limit. Try a shorter recording or ensure browser Opus compression is enabled.';
  }
  const titleMatch = rawText.match(/<title[^>]*>([^<]+)<\/title>/i);
  const pageTitle = titleMatch ? titleMatch[1].trim() : '';
  if (redirected || /cookie check|sign in|auth/i.test(pageTitle)) {
    return 'Your AI Studio preview session expired during the long recording. Please refresh the page to renew your session and try analyzing again.';
  }
  if (/starting server|warming up/i.test(pageTitle)) {
    return 'The server proxy timed out or was waking up. Your recording is still ready below—click Analyze Result again in a few seconds.';
  }
  return `Shadowing analysis returned an unexpected non-JSON response (HTTP ${status}${
    pageTitle ? ` · ${pageTitle}` : ''
  }). Please click Analyze Result again.`;
}

function extractChunkWordConfidences(data: Record<string, any>): number[] {
  const confs: number[] = [];
  if (Array.isArray(data.wordConfidences)) {
    for (const item of data.wordConfidences) {
      const prob =
        typeof item === 'number'
          ? item
          : typeof item?.probability === 'number'
          ? item.probability
          : null;
      if (prob !== null && Number.isFinite(prob)) {
        confs.push(Math.max(0, Math.min(1, prob)));
      }
    }
  }
  if (
    confs.length === 0 &&
    typeof data.meanConfidence === 'number' &&
    Number.isFinite(data.meanConfidence)
  ) {
    confs.push(Math.max(0, Math.min(1, data.meanConfidence)));
  }
  return confs;
}

function computeMeanConfidence(confs: number[]): number | undefined {
  if (confs.length === 0) return undefined;
  const total = confs.reduce((sum, val) => sum + val, 0);
  return Number((total / confs.length).toFixed(3));
}

function normalizeReportFromAnalyzeApi(
  data: Record<string, any>,
  snapshot: TakeSnapshot,
  videoId: string,
  videoTitle: string,
  channel: string,
  durationSec: number,
  audioDataUrl?: string
): ShadowingAssessmentReport {
  const rawDiff: any[] = Array.isArray(data.wordDiff)
    ? data.wordDiff
    : Array.isArray(data.wordAnalysis)
    ? data.wordAnalysis
    : [];

  const wordDiff: DiffToken[] = rawDiff.map((t) => ({
    word: String(t.word ?? t.surface ?? ''),
    expectedWord: t.expectedWord ?? t.expected ?? undefined,
    reading: t.reading ?? undefined,
    status: t.status || 'correct',
    explanation: t.explanation ?? undefined,
  }));

  const omittedCount = wordDiff.filter((t) => t.status === 'omitted').length;
  const substitutedCount = wordDiff.filter((t) => t.status === 'substituted').length;
  const uncertainSttCount = wordDiff.filter((t) => t.status === 'stt_uncertain').length;

  const contentAccuracy = Number(
    data.dimensions?.contentAccuracy ?? data.accuracyScore ?? 0
  );
  const pronunciation = Number(
    data.dimensions?.pronunciation ?? data.pronunciationScore ?? 0
  );
  const fluency = Number(
    data.dimensions?.fluency ?? data.fluencyScore ?? 0
  );
  const prosody = Number(
    data.dimensions?.prosody ?? data.prosodyScore ?? data.intonationScore ?? 0
  );

  const recordingId: string | undefined = data.recordingId || undefined;
  const speechRateWpm = Number(
    data.speechRateWpm ?? data.metrics?.speechRateValue ?? data.speechRateValue ?? 0
  );
  const f0StdStRaw = data.f0StdSt ?? data.metrics?.f0StdSt;
  const f0StdSt =
    typeof f0StdStRaw === 'number' && Number.isFinite(f0StdStRaw) ? f0StdStRaw : undefined;
  const unplannedPauseRaw = data.unplannedPauseCount ?? data.metrics?.unplannedPauseCount;
  const unplannedPauseCount =
    typeof unplannedPauseRaw === 'number' && Number.isFinite(unplannedPauseRaw)
      ? unplannedPauseRaw
      : undefined;
  const repairCountRaw = data.repairCount ?? data.metrics?.repairCount;
  const repairCount =
    typeof repairCountRaw === 'number' && Number.isFinite(repairCountRaw)
      ? repairCountRaw
      : wordDiff.filter((t) => t.status === 'self_repair').length;
  const isClipped = Boolean(data.isClipped ?? data.metrics?.isClipped ?? false);
  const durationLatencyRaw = data.durationLatencySec ?? data.metrics?.durationLatencySec;
  const durationLatencySec =
    typeof durationLatencyRaw === 'number' && Number.isFinite(durationLatencyRaw)
      ? durationLatencyRaw
      : undefined;
  const articulationRateRaw =
    data.articulationRateValue ?? data.metrics?.articulationRateValue;
  const articulationRateValue =
    typeof articulationRateRaw === 'number' && Number.isFinite(articulationRateRaw)
      ? articulationRateRaw
      : undefined;
  const assessmentStatus =
    typeof data.assessmentStatus === 'string' ? data.assessmentStatus : undefined;

  return {
    id: data.id || `rep-${Date.now()}`,
    videoId,
    videoTitle,
    channel,
    language: snapshot.language,
    segmentIds: snapshot.segmentIds,
    mode: snapshot.mode,
    createdAt: data.createdAt || new Date().toISOString(),
    targetText: snapshot.targetText,
    recognizedTranscript:
      data.recognizedTranscript ?? data.recognizedText ?? '',
    overallScore: Number(data.overallScore ?? 0),
    assessmentStatus,
    f0StdSt,
    unplannedPauseCount,
    repairCount,
    isClipped,
    durationLatencySec,
    articulationRateValue,
    dimensions: {
      contentAccuracy,
      pronunciation,
      fluency,
      prosody,
    },
    metrics: {
      speechRateValue: speechRateWpm,
      speechRateUnit: snapshot.language === 'ja' ? 'Moras/min' : 'WPM',
      targetRateValue: Number(data.metrics?.targetRateValue ?? data.targetRateValue ?? 135),
      durationSec: Number(data.metrics?.durationSec ?? durationSec),
      targetDurationSec: Number(
        data.metrics?.targetDurationSec ?? snapshot.targetDurationSec
      ),
      omittedCount: Number(data.metrics?.omittedCount ?? omittedCount),
      substitutedCount: Number(data.metrics?.substitutedCount ?? substitutedCount),
      uncertainSttCount: Number(data.metrics?.uncertainSttCount ?? uncertainSttCount),
      f0StdSt,
      unplannedPauseCount,
      repairCount,
      isClipped,
      durationLatencySec,
      articulationRateValue,
    },
    scoreExplanation:
      data.scoreExplanation ||
      data.feedback ||
      'Evaluated across lexical accuracy, acoustic pronunciation, fluency, and prosodic rhythm.',
    wordDiff,
    pronunciationFeedback: Array.isArray(data.pronunciationFeedback)
      ? data.pronunciationFeedback
      : Array.isArray(data.intonationTips)
      ? data.intonationTips.map((tip: any) =>
          typeof tip === 'string'
            ? {
                targetWord: 'Intonation',
                readingOrIpa: '',
                category: 'Prosody & Rhythm',
                observedIssue: tip,
                actionableTip: tip,
                severity: 'medium' as const,
              }
            : tip
        )
      : [],
    improvementSuggestions: Array.isArray(data.improvementSuggestions)
      ? data.improvementSuggestions
      : Array.isArray(data.actionableImprovements)
      ? data.actionableImprovements
      : [],
    recommendedRetryText: data.recommendedRetryText,
    audioCoaching: data.audioCoaching || undefined,
    phoneme_issues: Array.isArray(data.phoneme_issues)
      ? data.phoneme_issues
      : Array.isArray(data.audioCoaching?.phoneme_issues)
      ? data.audioCoaching.phoneme_issues
      : undefined,
    rhythm_and_intonation_notes: Array.isArray(data.rhythm_and_intonation_notes)
      ? data.rhythm_and_intonation_notes
      : Array.isArray(data.audioCoaching?.rhythm_and_intonation_notes)
      ? data.audioCoaching.rhythm_and_intonation_notes
      : undefined,
    top_2_actionable_drills: Array.isArray(data.top_2_actionable_drills)
      ? data.top_2_actionable_drills
      : Array.isArray(data.audioCoaching?.top_2_actionable_drills)
      ? data.audioCoaching.top_2_actionable_drills
      : undefined,
    encouragement:
      typeof data.encouragement === 'string'
        ? data.encouragement
        : typeof data.audioCoaching?.encouragement === 'string'
        ? data.audioCoaching.encouragement
        : undefined,
    coachingSource: typeof data.coachingSource === 'string' ? data.coachingSource : undefined,
    coachingStatus:
      data.coachingStatus === 'pending' ||
      data.coachingStatus === 'loading' ||
      data.coachingStatus === 'complete' ||
      data.coachingStatus === 'failed'
        ? data.coachingStatus
        : undefined,
    coachingTier:
      data.coachingTier === 'native_audio' || data.coachingTier === 'telemetry'
        ? data.coachingTier
        : undefined,
    coachingError: typeof data.coachingError === 'string' ? data.coachingError : undefined,
    audioDataUrl,
    audioUrl: undefined,
    recordingId,
    pronunciationScore: pronunciation,
    prosodyScore: prosody,
    accuracyScore: contentAccuracy,
    fluencyScore: fluency,
    pitchContour: Array.isArray(data.pitchContour) ? data.pitchContour : undefined,
    referencePitchContour: Array.isArray(data.referencePitchContour)
      ? data.referencePitchContour
      : undefined,
    energyDb: typeof data.energyDb === 'number' ? data.energyDb : undefined,
    speechRateWpm,
    uiLocale:
      data.uiLocale === 'ja' ||
      data.uiLocale === 'zh-Hant' ||
      data.uiLocale === 'zh-Hans' ||
      data.uiLocale === 'en'
        ? data.uiLocale
        : undefined,
    difficulty: data.difficulty
      ? normalizeShadowingDifficulty(data.difficulty)
      : snapshot.difficulty,
    analysisMethod: data.analysisMethod || 'deterministic_acoustics_gemini_coaching',
  };
}

export const ShadowingStudio: React.FC<ShadowingStudioProps> = ({
  videoId,
  videoTitle,
  channel,
  language,
  uiLocale = 'en',
  mode,
  difficulty: controlledDifficulty,
  showFurigana = true,
  strictLiteralAsr = true,
  hasGeminiKey = true,
  hideInlineVisualizer = false,
  externalAnalyserRef,
  allSegments,
  targetSegments,
  activeSegment,
  isEvaluating,
  playerHandleRef,
  onModeChange,
  onDifficultyChange,
  onClearLoopSegment,
  onReportGenerated,
  onPreviewStateChange,
  onVisualizerStateChange,
  onAutoFoldDrawer,
  onOpenDrawer,
  onBusyStateChange,
  onEvaluationError,
  videoEndedCount = 0,
  latestReport,
  onAdvanceToNextSegment,
  onAdvanceToSegmentIndex,
  triggerAnalyzeRef,
  triggerRecordAgainRef,
  triggerStopRecordingRef,
  triggerSkipListenRecordNowRef,
  triggerStartListenRepeatRef,
}) => {
  const t = getTranslations(uiLocale);
  const strictLiteralAsrRef = useRef(strictLiteralAsr);
  strictLiteralAsrRef.current = strictLiteralAsr;
  const hasGeminiKeyRef = useRef(hasGeminiKey);
  hasGeminiKeyRef.current = hasGeminiKey;

  const [internalDifficulty, setInternalDifficulty] = useState<ShadowingDifficulty>(
    controlledDifficulty ? normalizeShadowingDifficulty(controlledDifficulty) : 'regular'
  );
  useEffect(() => {
    if (controlledDifficulty) {
      setInternalDifficulty(normalizeShadowingDifficulty(controlledDifficulty));
    }
  }, [controlledDifficulty]);
  const difficulty: ShadowingDifficulty = controlledDifficulty
    ? normalizeShadowingDifficulty(controlledDifficulty)
    : internalDifficulty;
  const difficultyRef = useRef<ShadowingDifficulty>(difficulty);
  difficultyRef.current = difficulty;

  const [isHardModelCached, setIsHardModelCached] = useState<boolean>(false);
  const [isWarmingLocalModel, setIsWarmingLocalModel] = useState<boolean>(false);
  const [isDownloadingModel, setIsDownloadingModel] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [modelDownloadError, setModelDownloadError] = useState<string | null>(null);

  const refreshModelCacheStatus = async () => {
    const hardCached = await checkCacheStatus('hard');
    setIsHardModelCached(hardCached);
  };

  useEffect(() => {
    void refreshModelCacheStatus();
  }, []);

  // Pre-warm cached SenseVoice ONNX session when Hard Mode is active (never triggers download)
  useEffect(() => {
    if (difficulty !== 'hard' || !isHardModelCached) return;
    let active = true;
    setIsWarmingLocalModel(true);
    void prewarmLocalAsrModel()
      .catch((err) => {
        console.warn('[EchoLearning SenseVoice] Pre-warm warning:', err);
      })
      .finally(() => {
        if (active) setIsWarmingLocalModel(false);
      });
    return () => {
      active = false;
    };
  }, [difficulty, isHardModelCached]);

  const handleSelectDifficulty = (next: ShadowingDifficulty) => {
    if (isBusy || isEvaluating) return;
    setInternalDifficulty(next);
    setModelDownloadError(null);
    onDifficultyChange?.(next);
    if (next === 'hard') {
      void refreshModelCacheStatus();
    }
  };

  const handleDownloadLocalModel = () => {
    if (difficulty !== 'hard') return;
    setModelDownloadError(null);
    setIsDownloadingModel(true);
    setDownloadProgress(0);

    // Must call chrome.permissions.request synchronously inside click gesture
    const permPromise = requestHuggingFaceHostPermission();
    void (async () => {
      try {
        const granted = await permPromise;
        if (!granted) {
          setModelDownloadError(t.shadowing.hfPermissionDenied);
          return;
        }
        await loadModel('hard', (pct) => {
          setDownloadProgress(pct);
        });
        setDownloadProgress(100);
        setIsHardModelCached(true);
      } catch (err: any) {
        setModelDownloadError(err?.message || t.shadowing.modelLoadFailed);
      } finally {
        setIsDownloadingModel(false);
      }
    })();
  };
  const [sessionState, setSessionState] = useState<RecordingSessionState>('idle');
  const sessionStateRef = useRef<RecordingSessionState>('idle');
  const updateSessionState = (next: RecordingSessionState) => {
    sessionStateRef.current = next;
    setSessionState(next);
  };
  const [micError, setMicError] = useState<string | null>(null);
  const [micPermissionState, setMicPermissionState] = useState<'granted' | 'prompt' | 'denied'>('granted');
  const [finalizeError, setFinalizeError] = useState<string | null>(null);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedWavBlob, setRecordedWavBlob] = useState<Blob | null>(null);
  const [previewResult, setPreviewResult] = useState<TranscribePreviewResult | null>(null);
  const [takeSnapshot, setTakeSnapshot] = useState<TakeSnapshot | null>(null);
  const [liveRecognizedText, setLiveRecognizedText] = useState<string>('');
  const [isStreamingChunk, setIsStreamingChunk] = useState<boolean>(false);
  const [pendingTranscribeChunks, setPendingTranscribeChunks] = useState<number>(0);

  const simultaneousStartVideoSecRef = useRef<number>(0);
  const simultaneousMinVideoSecRef = useRef<number | null>(null);
  const simultaneousMaxVideoSecRef = useRef<number | null>(null);
  const [capturedSimultaneousSegments, setCapturedSimultaneousSegments] =
    useState<TranscriptSegment[] | null>(null);
  const [videoEndedDuringRecording, setVideoEndedDuringRecording] = useState(false);
  const videoEndedAtStartRef = useRef<number>(0);
  const videoEndedCountRef = useRef<number>(videoEndedCount);
  videoEndedCountRef.current = videoEndedCount;
  const [consecutiveTakeState, setConsecutiveTakeState] = useState<{
    segmentKey: string;
    count: number;
  }>({ segmentKey: '', count: 0 });
  const [dismissedNudgeKey, setDismissedNudgeKey] = useState<string>('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordedRawBlobRef = useRef<Blob | null>(null);
  const recordedAcousticsRef = useRef<ClientPcmAcoustics | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const prewarmedStreamRef = useRef<MediaStream | null>(null);
  const prewarmedAudioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const startTimeMsRef = useRef<number>(0);
  const recordingSecRef = useRef<number>(0);
  const captureGeneration = useRef(0);
  const activeUrlRef = useRef<string | null>(null);
  const pendingSnapshotRef = useRef<TakeSnapshot | null>(null);

  const pcmChunksRef = useRef<Float32Array[]>([]);
  const pcmSessionIdRef = useRef<string>('');
  const pcmFlushedSeqRef = useRef<number>(0);
  const pcmPendingFlushSamplesRef = useRef<number>(0);
  const pcmPreviewRingRef = useRef<Float32Array[]>([]);
  const pcmTotalSamplesRef = useRef<number>(0);
  const liveSessionRef = useRef<LiveAsrSessionHandle | null>(null);
  const liveAsrTextRef = useRef<string>('');
  const liveAsrErrorRef = useRef<string | null>(null);
  const liveCompleteResolveRef = useRef<((text: string) => void) | null>(null);
  const streamAbortControllersRef = useRef<Set<AbortController>>(new Set());
  const speechRecognitionRef = useRef<any>(null);
  const webSpeechFinalRef = useRef<string>('');
  const webSpeechInterimRef = useRef<string>('');
  const webSpeechLiveRef = useRef<string>('');
  const localChunkIntervalRef = useRef<number | null>(null);
  const localChunkInFlightRef = useRef<boolean>(false);
  const localAccumulatorRef = useRef<LocalAsrLiveAccumulator | null>(null);
  const lastChunkTotalSamplesRef = useRef<number>(0);
  const localWordConfidencesRef = useRef<TranscribeWordConfidence[] | undefined>(undefined);

  const effectiveSegments =
    mode === 'listen_repeat'
      ? targetSegments.length > 0
        ? targetSegments
        : [activeSegment]
      : capturedSimultaneousSegments && capturedSimultaneousSegments.length > 0
      ? capturedSimultaneousSegments
      : targetSegments.length > 1
      ? targetSegments
      : allSegments.length > 0
      ? allSegments.slice(Math.max(0, activeSegment.index))
      : [activeSegment];
  const effectiveSegmentKey = effectiveSegments.map((s) => s.id).join(',');

  const targetText = effectiveSegments
    .map((s) => s.text)
    .join(language === 'ja' ? '' : ' ');
  const span = computeContinuousSpan(effectiveSegments);
  const startSec = span.startTime;
  const endSec = span.endTime;
  const targetDurationSec = Math.max(2, endSec - startSec);

  const isBusy = [
    'permission',
    'listening',
    'recording',
    'paused',
    'finalizing',
    'analyzing',
  ].includes(sessionState);

  useEffect(() => {
    onBusyStateChange?.(isBusy);
  }, [isBusy, onBusyStateChange]);

  useEffect(() => {
    onPreviewStateChange?.({
      sessionState,
      preview: previewResult,
      recordedAudioUrl,
      takeSnapshot,
      finalizeError,
      liveRecognizedText,
      isStreamingChunk,
      pendingTranscribeChunks,
      recordingSec,
      difficulty: pendingSnapshotRef.current?.difficulty || takeSnapshot?.difficulty || difficulty,
    });
  }, [
    sessionState,
    previewResult,
    recordedAudioUrl,
    takeSnapshot,
    finalizeError,
    liveRecognizedText,
    isStreamingChunk,
    pendingTranscribeChunks,
    recordingSec,
    difficulty,
    onPreviewStateChange,
  ]);

  useEffect(() => {
    onVisualizerStateChange?.({
      sessionState,
      mode: pendingSnapshotRef.current?.mode || mode,
      difficulty: pendingSnapshotRef.current?.difficulty || difficulty,
      recordingSec,
      targetDurationSec,
      liveRecognizedText,
      isStreamingChunk,
      videoEndedDuringRecording,
    });
  }, [
    sessionState,
    mode,
    difficulty,
    recordingSec,
    targetDurationSec,
    liveRecognizedText,
    isStreamingChunk,
    videoEndedDuringRecording,
    onVisualizerStateChange,
  ]);

  const computeCombinedLiveText = (): string => {
    const geminiLiveText = liveAsrTextRef.current.trim();
    if (geminiLiveText) return geminiLiveText;
    if (strictLiteralAsrRef.current && hasGeminiKeyRef.current) return '';
    return webSpeechLiveRef.current.trim();
  };

  const closeLiveAsrSocket = () => {
    const session = liveSessionRef.current;
    liveSessionRef.current = null;
    if (liveCompleteResolveRef.current) {
      const resolve = liveCompleteResolveRef.current;
      liveCompleteResolveRef.current = null;
      resolve(liveAsrTextRef.current.trim());
    }
    if (session) {
      try {
        session.close();
      } catch {
        // Ignore
      }
    }
  };

  const openLiveAsrSocket = (lang: LanguageCode, generation: number) => {
    closeLiveAsrSocket();
    try {
      const session = platform.liveAsr.connect(lang, LIVE_VAD_SILENCE_MS, {
        onOpen: () => {
          if (generation !== captureGeneration.current) {
            session.close();
            return;
          }
          setIsStreamingChunk(true);
        },
        onTranscript: (text) => {
          if (generation !== captureGeneration.current) return;
          const full = cleanRepetitionLoops(text);
          if (full) {
            liveAsrTextRef.current = full;
            setLiveRecognizedText(computeCombinedLiveText());
          }
        },
        onComplete: (text) => {
          if (generation !== captureGeneration.current) return;
          const full = cleanRepetitionLoops(text || liveAsrTextRef.current || '');
          if (full) {
            liveAsrTextRef.current = full;
            setLiveRecognizedText(full);
          }
          if (liveCompleteResolveRef.current) {
            const resolve = liveCompleteResolveRef.current;
            liveCompleteResolveRef.current = null;
            resolve(full);
          }
        },
        onStatus: (state, message) => {
          if (generation !== captureGeneration.current) return;
          if (state === 'error' && message) {
            liveAsrErrorRef.current = message;
            setIsStreamingChunk(false);
          } else if (state === 'connected') {
            setIsStreamingChunk(true);
          } else if (state === 'disconnected') {
            setIsStreamingChunk(false);
          }
        },
        onError: () => {
          if (generation === captureGeneration.current) {
            setIsStreamingChunk(false);
          }
        },
        onClose: () => {
          if (liveSessionRef.current === session) {
            liveSessionRef.current = null;
          }
          if (generation === captureGeneration.current) {
            setIsStreamingChunk(false);
          }
          if (liveCompleteResolveRef.current) {
            const resolve = liveCompleteResolveRef.current;
            liveCompleteResolveRef.current = null;
            resolve(liveAsrTextRef.current.trim());
          }
        },
      });
      liveSessionRef.current = session;
    } catch {
      // Fall back gracefully to post-recording Gemini transcription
    }
  };

  const finishLiveAsrSocket = async (): Promise<string> => {
    const session = liveSessionRef.current;
    if (!session || !session.isOpen()) {
      closeLiveAsrSocket();
      return liveAsrTextRef.current.trim();
    }
    try {
      const finalText = await Promise.race([
        session.stop(),
        new Promise<string>((resolve) =>
          window.setTimeout(() => resolve(liveAsrTextRef.current.trim()), 2800)
        ),
      ]);
      closeLiveAsrSocket();
      return finalText;
    } catch {
      closeLiveAsrSocket();
      return liveAsrTextRef.current.trim();
    }
  };

  const revokeActiveAudioUrl = () => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
  };

  const abortPendingTranscriptions = () => {
    closeLiveAsrSocket();
    streamAbortControllersRef.current.forEach((controller) => {
      try {
        controller.abort();
      } catch {
        // Ignore
      }
    });
    streamAbortControllersRef.current.clear();
  };

  const flushPcmBufferToIdb = () => {
    const sid = pcmSessionIdRef.current;
    if (!sid || pcmChunksRef.current.length === 0) return;
    const toFlush = pcmChunksRef.current;
    pcmChunksRef.current = [];
    pcmPendingFlushSamplesRef.current = 0;
    const seq = pcmFlushedSeqRef.current;
    pcmFlushedSeqRef.current += 1;
    const merged = concatFloat32Arrays(toFlush);
    if (merged.length === 0) return;
    const copyBuf = merged.buffer.slice(merged.byteOffset, merged.byteOffset + merged.byteLength) as ArrayBuffer;
    void putPcmChunk({
      sessionId: sid,
      seq,
      sampleRate: 16000,
      samples: copyBuf,
    }).catch(() => {
      // Keep graceful degradation if IndexedDB is unavailable
    });
  };

  const resetStreamingState = () => {
    abortPendingTranscriptions();
    const prevSid = pcmSessionIdRef.current;
    if (prevSid) {
      void deletePcmChunksBySession(prevSid).catch(() => {});
    }
    pcmSessionIdRef.current = `pcm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    pcmFlushedSeqRef.current = 0;
    pcmPendingFlushSamplesRef.current = 0;
    pcmPreviewRingRef.current = [];
    pcmTotalSamplesRef.current = 0;
    pcmChunksRef.current = [];
    liveAsrTextRef.current = '';
    liveAsrErrorRef.current = null;
    webSpeechFinalRef.current = '';
    webSpeechInterimRef.current = '';
    webSpeechLiveRef.current = '';
    localChunkInFlightRef.current = false;
    localAccumulatorRef.current?.reset();
    localAccumulatorRef.current = null;
    lastChunkTotalSamplesRef.current = 0;
    localWordConfidencesRef.current = undefined;
    setLiveRecognizedText('');
    setIsStreamingChunk(false);
    setPendingTranscribeChunks(0);
  };

  const releasePrewarmedResources = () => {
    if (prewarmedStreamRef.current) {
      prewarmedStreamRef.current.getTracks().forEach((t) => t.stop());
      prewarmedStreamRef.current = null;
    }
    if (prewarmedAudioCtxRef.current) {
      prewarmedAudioCtxRef.current.close().catch(() => {});
      prewarmedAudioCtxRef.current = null;
    }
  };

  const consumePrewarmedResources = (): {
    stream: MediaStream;
    audioCtx: AudioContext;
  } | null => {
    const stream = prewarmedStreamRef.current;
    const audioCtx = prewarmedAudioCtxRef.current;
    prewarmedStreamRef.current = null;
    prewarmedAudioCtxRef.current = null;

    const hasLiveTrack = Boolean(
      stream && stream.getAudioTracks().some((t) => t.readyState === 'live')
    );
    if (hasLiveTrack && stream && audioCtx && audioCtx.state !== 'closed') {
      return { stream, audioCtx };
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
    return null;
  };

  const stopAllCaptureResources = () => {
    if (localChunkIntervalRef.current) {
      window.clearInterval(localChunkIntervalRef.current);
      localChunkIntervalRef.current = null;
    }
    localChunkInFlightRef.current = false;
    localAccumulatorRef.current?.reset();
    localAccumulatorRef.current = null;
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.onresult = null;
        speechRecognitionRef.current.onerror = null;
        speechRecognitionRef.current.onend = null;
        speechRecognitionRef.current.stop();
      } catch {
        // Ignore
      }
      speechRecognitionRef.current = null;
    }
    if (workletNodeRef.current) {
      workletNodeRef.current.port.onmessage = null;
      try {
        workletNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      workletNodeRef.current = null;
    }
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.onaudioprocess = null;
      try {
        scriptProcessorRef.current.disconnect();
      } catch {
        // Ignore
      }
      scriptProcessorRef.current = null;
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      silentGainRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    if (externalAnalyserRef) {
      externalAnalyserRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      captureGeneration.current += 1;
      playerHandleRef.current?.cancelSegmentRange({ pauseVideo: false, silent: true });
      abortPendingTranscriptions();
      releasePrewarmedResources();
      stopAllCaptureResources();
      revokeActiveAudioUrl();
      recycleLocalAsrWorker();
    };
  }, []);

  // Draw live waveform AFTER recording state mounts <canvas> (R03)
  useEffect(() => {
    if (hideInlineVisualizer || sessionState !== 'recording') return;
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const renderFrame = () => {
      animFrameRef.current = requestAnimationFrame(renderFrame);
      drawWaveformFrame(canvas, analyser, dataArray, 36);
    };

    renderFrame();
    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [sessionState, hideInlineVisualizer]);

  // Handle YouTube ENDED event during Simultaneous recording (never auto-stops simultaneous mode)
  useEffect(() => {
    if (videoEndedCount <= 0 || videoEndedCount <= videoEndedAtStartRef.current) {
      return;
    }
    const activeMode = pendingSnapshotRef.current?.mode || mode;
    if (
      activeMode === 'simultaneous' &&
      (sessionStateRef.current === 'recording' || sessionStateRef.current === 'paused')
    ) {
      videoEndedAtStartRef.current = videoEndedCount;
      setVideoEndedDuringRecording(true);
    }
  }, [videoEndedCount]);

  // Reset ready/reviewed preview back to idle when checked segments change
  useEffect(() => {
    if (sessionState !== 'ready' && sessionState !== 'reviewed') return;
    const snapshotKey = takeSnapshot?.segmentIds.join(',') || '';
    if (effectiveSegmentKey && snapshotKey && effectiveSegmentKey !== snapshotKey) {
      setCapturedSimultaneousSegments(null);
      setFinalizeError(null);
      setPreviewResult(null);
      setRecordedWavBlob(null);
      recordedRawBlobRef.current = null;
      recordedAcousticsRef.current = null;
      revokeActiveAudioUrl();
      setRecordedAudioUrl(null);
      setTakeSnapshot(null);
      resetStreamingState();
      updateSessionState('idle');
    }
  }, [effectiveSegmentKey, sessionState, takeSnapshot]);

  // Auto-stop recording at 3600s (60-minute) ceiling
  useEffect(() => {
    if (sessionState === 'recording' && recordingSec >= MAX_RECORDING_SEC) {
      handleFinishRecording();
    }
  }, [recordingSec, sessionState]);

  useEffect(() => {
    let permStatus: PermissionStatus | null = null;
    let active = true;
    if (platform.capabilities.runtimeTarget === 'extension' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((res) => {
          if (!active) return;
          permStatus = res;
          setMicPermissionState(res.state);
          res.onchange = () => {
            if (active) setMicPermissionState(res.state);
          };
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      if (permStatus) permStatus.onchange = null;
    };
  }, []);

  const createSnapshot = (segs: TranscriptSegment[], currentMode: ShadowingMode): TakeSnapshot => {
    const { startTime: sStart, endTime: sEnd } = computeContinuousSpan(segs);
    const totalDur = Math.max(2, sEnd - sStart);
    return {
      targetText: segs.map((s) => s.text).join(language === 'ja' ? '' : ' '),
      segmentIds: segs.map((s) => s.id),
      segments: segs,
      targetDurationSec: totalDur,
      mode: currentMode,
      difficulty: difficultyRef.current,
      language,
      startSec: sStart,
      endSec: sEnd,
    };
  };

  const startRecordingTimer = (snapshot: TakeSnapshot, generation: number) => {
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    timerIntervalRef.current = window.setInterval(() => {
      if (generation !== captureGeneration.current) return;
      const elapsed = (Date.now() - startTimeMsRef.current) / 1000;
      recordingSecRef.current = elapsed;
      setRecordingSec(elapsed);

      const activeSnapshot = pendingSnapshotRef.current || snapshot;
      const activeMode = activeSnapshot.mode;
      if (
        activeMode === 'simultaneous' &&
        sessionStateRef.current === 'recording' &&
        elapsed >= 0.75 &&
        playerHandleRef.current
      ) {
        const vidSec = playerHandleRef.current.getCurrentTime();
        if (typeof vidSec === 'number' && Number.isFinite(vidSec) && vidSec >= 0) {
          if (
            simultaneousMinVideoSecRef.current === null ||
            vidSec < simultaneousMinVideoSecRef.current
          ) {
            simultaneousMinVideoSecRef.current = vidSec;
          }
          if (
            simultaneousMaxVideoSecRef.current === null ||
            vidSec > simultaneousMaxVideoSecRef.current
          ) {
            simultaneousMaxVideoSecRef.current = vidSec;
          }
        }
      }
    }, 150);
  };

  const finalizeRecordedAudio = async (
    rawBlob: Blob,
    snapshot: TakeSnapshot,
    generation: number,
    durationFallback: number
  ) => {
    updateSessionState('finalizing');
    setFinalizeError(null);

    try {
      const snapDifficulty = snapshot.difficulty || 'regular';
      // Drain final input_transcription from Gemini Live WebSocket (Regular mode)
      const liveFinalText =
        snapDifficulty === 'regular' ? await finishLiveAsrSocket() : '';
      if (generation !== captureGeneration.current) return;

      recordedRawBlobRef.current = rawBlob && rawBlob.size > 0 ? rawBlob : null;
      recordedAcousticsRef.current = null;

      let fullWavBlob: Blob;
      let fullPcm: Float32Array | null = null;
      let durationSec = durationFallback;
      let rmsDb = -60;
      let isSilent = true;
      let silenceRatio = 1.0;
      let pauseCount = 0;
      let pitchContour: number[] | undefined;

      const activePcmSid = pcmSessionIdRef.current;
      let storedChunks: Array<{ samples: ArrayBuffer }> = [];
      if (activePcmSid && pcmFlushedSeqRef.current > 0) {
        flushPcmBufferToIdb();
        storedChunks = await getPcmChunksBySession(activePcmSid).catch(() => []);
      }

      const pcmParts: Float32Array[] = storedChunks.map(
        (c) => new Float32Array(c.samples)
      );
      if (pcmChunksRef.current.length > 0) {
        pcmParts.push(...pcmChunksRef.current);
      }

      if (pcmParts.length > 0) {
        fullPcm = concatFloat32Arrays(pcmParts);
        if (
          rawBlob.size > 0 &&
          fullPcm.length / 16000 < Math.max(1.5, recordingSecRef.current * 0.75)
        ) {
          try {
            const recovered = await encodeWav16kMono(rawBlob);
            if (generation !== captureGeneration.current) return;
            if (recovered.durationSec > fullPcm.length / 16000) {
              const buf = await recovered.wavBlob.arrayBuffer();
              if (generation !== captureGeneration.current) return;
              if (buf.byteLength > 44) {
                const view = new DataView(buf, 44);
                const sampleCount = Math.floor((buf.byteLength - 44) / 2);
                const recoveredPcm = new Float32Array(sampleCount);
                for (let i = 0; i < sampleCount; i += 1) {
                  recoveredPcm[i] = view.getInt16(i * 2, true) / 32768;
                }
                fullPcm = recoveredPcm;
              }
            }
          } catch {
            // Keep captured PCM if MediaRecorder decoding fails
          }
        }

        const fullAcoustics = computeFullPcmAcoustics(fullPcm, 16000);
        recordedAcousticsRef.current = fullAcoustics;
        fullWavBlob = float32ToPcm16Wav(fullPcm, 16000);
        durationSec =
          fullAcoustics.durationSec > 0 ? fullAcoustics.durationSec : durationFallback;
        rmsDb = fullAcoustics.rmsDb;
        isSilent = fullAcoustics.isSilent;
        silenceRatio = fullAcoustics.silenceRatio;
        pauseCount = fullAcoustics.pauseCount;
        if (fullAcoustics.pitchContour.length > 0) {
          pitchContour = fullAcoustics.pitchContour;
        }
      } else {
        const encoded = await encodeWav16kMono(rawBlob);
        if (generation !== captureGeneration.current) return;
        fullWavBlob = encoded.wavBlob;
        durationSec = encoded.durationSec || durationFallback;
        rmsDb = encoded.rmsDb;
        isSilent = rmsDb < -48;
        silenceRatio = isSilent ? 1.0 : 0.2;
        try {
          const buf = await fullWavBlob.arrayBuffer();
          if (buf.byteLength > 44) {
            const view = new DataView(buf, 44);
            const sampleCount = Math.floor((buf.byteLength - 44) / 2);
            fullPcm = new Float32Array(sampleCount);
            for (let i = 0; i < sampleCount; i += 1) {
              fullPcm[i] = view.getInt16(i * 2, true) / 32768;
            }
          }
        } catch {
          // Ignore WAV read fallback error
        }
      }

      revokeActiveAudioUrl();
      const playbackUrl = URL.createObjectURL(fullWavBlob);
      activeUrlRef.current = playbackUrl;
      setRecordedAudioUrl(playbackUrl);
      setRecordedWavBlob(fullWavBlob);

      let recognizedText = '';
      let asrError: string | undefined;
      let wordConfidences: TranscribeWordConfidence[] = [];
      let meanConfidence: number | undefined;
      localWordConfidencesRef.current = undefined;

      if (snapDifficulty === 'hard') {
        if (!isSilent && fullPcm && fullPcm.length > 0) {
          try {
            const localRes = await transcribeFinal('hard', fullPcm, snapshot.language);
            if (generation !== captureGeneration.current) return;
            recognizedText = cleanRepetitionLoops(String(localRes.text || ''));
            if (Array.isArray(localRes.wordConfidences) && localRes.wordConfidences.length > 0) {
              wordConfidences = localRes.wordConfidences;
              localWordConfidencesRef.current = localRes.wordConfidences;
              const probs = extractChunkWordConfidences({
                wordConfidences: localRes.wordConfidences,
                meanConfidence: localRes.meanConfidence,
              });
              meanConfidence = computeMeanConfidence(probs);
            }
          } catch (err: any) {
            if (generation !== captureGeneration.current) return;
            asrError = err?.message || t.shadowing.modelLoadFailed;
          } finally {
            // Only recycle worker after long sessions (> 120s); short takes reuse the warm session
            // and rely on per-chunk try/finally tensor disposal to avoid repeated cold starts.
            if (durationSec > 120) {
              recycleLocalAsrWorker();
            }
          }
        }
      } else {
        // Regular Mode: Gemini Live ASR + optional Strict Literal pass
        const liveFallbackText = cleanRepetitionLoops(
          liveFinalText || liveAsrTextRef.current.trim()
        );
        recognizedText = liveFallbackText;
        asrError = liveAsrErrorRef.current || undefined;

        const shouldRunLiteralPass =
          !isSilent &&
          hasGeminiKeyRef.current &&
          (strictLiteralAsrRef.current || !recognizedText);

        if (shouldRunLiteralPass) {
          const controller = new AbortController();
          streamAbortControllersRef.current.add(controller);
          const timeoutId = window.setTimeout(() => controller.abort(), 45000);
          try {
            const upload = pickUploadAudio(fullWavBlob, recordedRawBlobRef.current);
            const data = await platform.ai.transcribeAudio({
              audioBlob: upload.blob,
              filename: upload.filename,
              language: snapshot.language,
              targetText: snapshot.targetText,
              durationSec,
              clientAcoustics: recordedAcousticsRef.current || undefined,
              strictLiteral: strictLiteralAsrRef.current,
              signal: controller.signal,
            });
            if (generation !== captureGeneration.current) return;

            const batchText = cleanRepetitionLoops(String(data.recognizedText ?? ''));
            if (batchText) {
              recognizedText = batchText;
              isSilent = Boolean(data.isSilent);
            } else if (!recognizedText) {
              isSilent = Boolean(data.isSilent);
            }
            durationSec = Number(data.durationSec ?? durationSec);
            rmsDb = Number(data.rmsDb ?? rmsDb);
            pauseCount = Number(data.pauseCount ?? pauseCount);
            silenceRatio = Number(data.silenceRatio ?? silenceRatio);
            if (Array.isArray(data.pitchContour) && data.pitchContour.length > 0) {
              pitchContour = data.pitchContour;
            }
            const probs = extractChunkWordConfidences(data);
            wordConfidences = probs.map((p) => ({ probability: p }));
            meanConfidence = computeMeanConfidence(probs);
            if (data.asrError) {
              asrError = String(data.asrError);
            }
          } catch (err: any) {
            if (generation !== captureGeneration.current) return;
            if (!recognizedText) {
              asrError =
                err?.name === 'AbortError'
                  ? 'Gemini speech transcription timed out.'
                  : err?.message || 'Gemini speech transcription failed.';
            }
          } finally {
            window.clearTimeout(timeoutId);
            streamAbortControllersRef.current.delete(controller);
          }
        }

        if (!recognizedText && (!strictLiteralAsrRef.current || !hasGeminiKeyRef.current)) {
          recognizedText = cleanRepetitionLoops(webSpeechLiveRef.current.trim());
        }
      }

      if (recognizedText.length > 0) {
        isSilent = false;
      }

      const preview: TranscribePreviewResult = {
        recognizedText,
        isSilent,
        durationSec,
        rmsDb,
        pauseCount,
        silenceRatio,
        pitchContour,
        wordConfidences: wordConfidences.length > 0 ? wordConfidences : undefined,
        meanConfidence,
        difficulty: snapDifficulty,
        asrError,
        chunkCount: 1,
      };

      setPreviewResult(preview);
      setTakeSnapshot(snapshot);
      updateSessionState('ready');
    } catch (err: any) {
      if (generation !== captureGeneration.current) return;
      setFinalizeError(
        err?.message || t.shadowing.finalizeFailed
      );
      updateSessionState('ready');
    } finally {
      const sidToClean = pcmSessionIdRef.current;
      if (sidToClean) {
        void deletePcmChunksBySession(sidToClean).catch(() => {});
      }
      pcmChunksRef.current = [];
      pcmPreviewRingRef.current = [];
      pcmFlushedSeqRef.current = 0;
      pcmPendingFlushSamplesRef.current = 0;
    }
  };

  const prewarmMicrophone = async (
    generation: number
  ): Promise<{ stream: MediaStream; audioCtx: AudioContext } | null> => {
    releasePrewarmedResources();
    updateSessionState('permission');

    try {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        throw new Error('Microphone API unavailable in this browser context.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (generation !== captureGeneration.current) {
        stream.getTracks().forEach((t) => t.stop());
        return null;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      await audioCtx.resume().catch(() => {});

      if (generation !== captureGeneration.current) {
        stream.getTracks().forEach((t) => t.stop());
        audioCtx.close().catch(() => {});
        return null;
      }

      // Keep mic muted/dormant during model playback so zero YouTube speaker audio is captured
      stream.getAudioTracks().forEach((track) => {
        track.enabled = false;
      });

      prewarmedStreamRef.current = stream;
      prewarmedAudioCtxRef.current = audioCtx;
      return { stream, audioCtx };
    } catch (err: any) {
      if (generation !== captureGeneration.current) return null;
      releasePrewarmedResources();
      updateSessionState('idle');
      setMicError(
        err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
          ? t.shadowing.micDeniedError
          : t.shadowing.micUnavailableError
      );
      onOpenDrawer?.();
      return null;
    }
  };

  const startMicrophoneCapture = async (
    explicitSnapshot?: TakeSnapshot,
    prewarmed?: { stream: MediaStream; audioCtx: AudioContext } | null
  ): Promise<boolean> => {
    setMicError(null);
    setFinalizeError(null);
    setPreviewResult(null);
    setVideoEndedDuringRecording(false);
    videoEndedAtStartRef.current = videoEndedCount;
    onEvaluationError?.(null);
    setRecordingSec(0);
    recordingSecRef.current = 0;
    resetStreamingState();

    const snapshot = explicitSnapshot || createSnapshot(effectiveSegments, mode);
    pendingSnapshotRef.current = snapshot;
    setTakeSnapshot(snapshot);
    if (snapshot.mode === 'simultaneous') {
      simultaneousMinVideoSecRef.current = simultaneousStartVideoSecRef.current;
      simultaneousMaxVideoSecRef.current = simultaneousStartVideoSecRef.current;
    } else {
      simultaneousMinVideoSecRef.current = null;
      simultaneousMaxVideoSecRef.current = null;
    }

    const readyPrewarmed = prewarmed ?? consumePrewarmedResources();
    const generation = ++captureGeneration.current;
    if (!readyPrewarmed) {
      updateSessionState('permission');
    }
    audioChunksRef.current = [];

    try {
      let stream: MediaStream;
      let audioCtx: AudioContext;

      if (readyPrewarmed) {
        stream = readyPrewarmed.stream;
        audioCtx = readyPrewarmed.audioCtx;
        stream.getAudioTracks().forEach((track) => {
          track.enabled = true;
        });
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (generation !== captureGeneration.current) {
          stream.getTracks().forEach((track) => track.stop());
          return false;
        }
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        await audioCtx.resume().catch(() => {});
      }

      if (generation !== captureGeneration.current) {
        stream.getTracks().forEach((track) => track.stop());
        audioCtx.close().catch(() => {});
        return false;
      }

      streamRef.current = stream;
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;
      if (externalAnalyserRef) {
        externalAnalyserRef.current = analyser;
      }

      // Route live ASR by difficulty: Regular -> Gemini Live; Hard -> Accumulating SenseVoice-Small ONNX Worker
      if (snapshot.difficulty === 'regular') {
        openLiveAsrSocket(snapshot.language, generation);
      } else {
        setIsStreamingChunk(true);
        const accumulator = new LocalAsrLiveAccumulator({
          language: snapshot.language,
          transcribeFn: (pcm, lang) => transcribeChunk('hard', pcm, lang),
        });
        localAccumulatorRef.current = accumulator;
        if (localChunkIntervalRef.current) {
          window.clearInterval(localChunkIntervalRef.current);
        }
        localChunkIntervalRef.current = window.setInterval(() => {
          if (
            generation !== captureGeneration.current ||
            sessionStateRef.current !== 'recording' ||
            !localAccumulatorRef.current
          ) {
            return;
          }
          void localAccumulatorRef.current
            .tick()
            .then((accumulatedText) => {
              if (
                accumulatedText &&
                generation === captureGeneration.current &&
                sessionStateRef.current === 'recording'
              ) {
                setLiveRecognizedText(accumulatedText);
              }
            })
            .catch((err) => {
              console.warn('[EchoLearning SenseVoice] Preview chunk skipped:', err);
            });
        }, 1600);
      }

      const handlePcmFrame = (rawChannel: Float32Array) => {
        if (generation !== captureGeneration.current || sessionStateRef.current !== 'recording') {
          return;
        }
        const downsampled = downsampleTo16kMono(rawChannel, audioCtx.sampleRate);
        if (downsampled.length === 0) return;

        pcmChunksRef.current.push(downsampled);
        pcmTotalSamplesRef.current += downsampled.length;
        pcmPendingFlushSamplesRef.current += downsampled.length;

        if (snapshot.difficulty === 'hard' && localAccumulatorRef.current) {
          localAccumulatorRef.current.pushPcm(downsampled);
        }

        // Keep only a bounded ~6s ring buffer in RAM for rolling preview
        pcmPreviewRingRef.current.push(downsampled);
        let ringLen = pcmPreviewRingRef.current.reduce((s, a) => s + a.length, 0);
        const maxRingSamples = 16000 * 6;
        while (ringLen > maxRingSamples && pcmPreviewRingRef.current.length > 1) {
          ringLen -= pcmPreviewRingRef.current.shift()!.length;
        }

        // Flush to IndexedDB pcm_chunks every ~6s (96,000 samples) to bound RAM on 30–40 min sessions
        if (pcmPendingFlushSamplesRef.current >= 16000 * 6) {
          flushPcmBufferToIdb();
        }

        const liveSession = liveSessionRef.current;
        if (liveSession && liveSession.isOpen()) {
          liveSession.sendPcmChunk(float32ToInt16Bytes(downsampled));
        }
      };

      let workletAttached = false;
      if (
        platform.capabilities.runtimeTarget === 'extension' &&
        typeof AudioWorkletNode !== 'undefined' &&
        typeof audioCtx.audioWorklet?.addModule === 'function' &&
        typeof audioCtx.createGain === 'function'
      ) {
        try {
          const workletUrl =
            typeof chrome !== 'undefined' && chrome.runtime?.getURL
              ? chrome.runtime.getURL('worklets/pcm-capture.worklet.js')
              : '/worklets/pcm-capture.worklet.js';
          await audioCtx.audioWorklet.addModule(workletUrl);
          if (generation !== captureGeneration.current) {
            stream.getTracks().forEach((t) => t.stop());
            audioCtx.close().catch(() => {});
            return false;
          }
          const workletNode = new AudioWorkletNode(audioCtx, 'echo-pcm-capture');
          const silentGain = audioCtx.createGain();
          silentGain.gain.value = 0;
          workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
            if (event.data instanceof Float32Array) {
              handlePcmFrame(event.data);
            }
          };
          source.connect(workletNode);
          workletNode.connect(silentGain);
          silentGain.connect(audioCtx.destination);
          workletNodeRef.current = workletNode;
          silentGainRef.current = silentGain;
          workletAttached = true;
        } catch {
          workletAttached = false;
        }
      }

      if (
        !workletAttached &&
        typeof audioCtx.createScriptProcessor === 'function' &&
        typeof audioCtx.createGain === 'function'
      ) {
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        const silentGain = audioCtx.createGain();
        silentGain.gain.value = 0;

        processor.onaudioprocess = (event) => {
          handlePcmFrame(event.inputBuffer.getChannelData(0));
        };

        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(audioCtx.destination);
        scriptProcessorRef.current = processor;
        silentGainRef.current = silentGain;
      }

      if (
        snapshot.difficulty === 'regular' &&
        typeof window !== 'undefined' &&
        (!strictLiteralAsrRef.current || !hasGeminiKeyRef.current)
      ) {
        const SpeechRec =
          (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (SpeechRec) {
          try {
            const rec = new SpeechRec();
            rec.continuous = true;
            rec.interimResults = true;
            rec.lang = snapshot.language === 'ja' ? 'ja-JP' : 'en-US';
            rec.onresult = (event: any) => {
              if (generation !== captureGeneration.current) return;
              const sep = snapshot.language === 'ja' ? '' : ' ';
              let interim = '';
              for (let i = event.resultIndex; i < event.results.length; i += 1) {
                const piece = String(event.results[i]?.[0]?.transcript || '');
                if (event.results[i]?.isFinal) {
                  webSpeechFinalRef.current += piece + sep;
                } else {
                  interim += piece;
                }
              }
              webSpeechInterimRef.current = interim;
              webSpeechLiveRef.current = cleanRepetitionLoops(
                (webSpeechFinalRef.current + interim).trim()
              );
              setLiveRecognizedText(computeCombinedLiveText());
            };
            rec.onerror = () => {
              // Non-fatal; Gemini Live ASR WebSocket remains primary
            };
            rec.onend = () => {
              if (
                generation === captureGeneration.current &&
                sessionStateRef.current === 'recording' &&
                speechRecognitionRef.current
              ) {
                try {
                  speechRecognitionRef.current.start();
                } catch {
                  // Ignore restart race
                }
              }
            };
            rec.start();
            speechRecognitionRef.current = rec;
          } catch {
            // Browser SpeechRecognition unavailable or blocked
          }
        }
      }

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        if (generation !== captureGeneration.current) return;
        const rawBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        const finalSnapshot = pendingSnapshotRef.current || snapshot;
        void finalizeRecordedAudio(
          rawBlob,
          finalSnapshot,
          generation,
          recordingSecRef.current
        );
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      updateSessionState('recording');
      startTimeMsRef.current = Date.now();
      startRecordingTimer(snapshot, generation);

      return true;
    } catch (err: any) {
      if (generation !== captureGeneration.current) return false;
      releasePrewarmedResources();
      stopAllCaptureResources();
      updateSessionState('idle');
      setMicError(
        err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
          ? t.shadowing.micDeniedError
          : t.shadowing.micUnavailableError
      );
      onOpenDrawer?.();
      return false;
    }
  };

  const handleCancelActiveTake = () => {
    captureGeneration.current += 1;
    setVideoEndedDuringRecording(false);
    playerHandleRef.current?.cancelSegmentRange({ pauseVideo: true, silent: true });
    playerHandleRef.current?.pause();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    releasePrewarmedResources();
    stopAllCaptureResources();
    resetStreamingState();
    updateSessionState('idle');
  };

  const startListenRepeatForSegments = async (practiceSegs: TranscriptSegment[]) => {
    const validSegs = practiceSegs.length > 0 ? practiceSegs : [activeSegment];
    if (!validSegs[0]) return;

    // Cancel any active playback/capture before arming a new Listen & Repeat take
    const generation = ++captureGeneration.current;
    playerHandleRef.current?.cancelSegmentRange({ pauseVideo: true, silent: true });
    releasePrewarmedResources();
    stopAllCaptureResources();
    resetStreamingState();
    setMicError(null);
    setFinalizeError(null);
    setPreviewResult(null);
    setRecordedWavBlob(null);
    recordedRawBlobRef.current = null;
    recordedAcousticsRef.current = null;
    revokeActiveAudioUrl();
    setRecordedAudioUrl(null);
    setCapturedSimultaneousSegments(null);
    setVideoEndedDuringRecording(false);
    videoEndedAtStartRef.current = videoEndedCountRef.current;

    const sortedSegs = [...validSegs].sort(
      (a, b) => a.index - b.index || a.startTime - b.startTime
    );
    const firstSeg = sortedSegs[0];
    onAdvanceToSegmentIndex?.(firstSeg.index);

    const snap = createSnapshot(sortedSegs, 'listen_repeat');
    pendingSnapshotRef.current = snap;
    setTakeSnapshot(snap);
    onAutoFoldDrawer?.();

    // Pre-warm microphone & AudioContext inside the user click gesture so auto-recording starts immediately upon video stop
    const prewarmed = await prewarmMicrophone(generation);
    if (!prewarmed || generation !== captureGeneration.current) {
      return;
    }

    if (playerHandleRef.current) {
      onClearLoopSegment();
      updateSessionState('listening');
      playerHandleRef.current.playSegmentRange({
        startSec: snap.startSec,
        endSec: snap.endSec,
        onComplete: () => {
          if (
            generation !== captureGeneration.current ||
            sessionStateRef.current !== 'listening'
          ) {
            return;
          }
          const ready = consumePrewarmedResources();
          void startMicrophoneCapture(snap, ready);
        },
        onCancel: (reason) => {
          if (
            generation !== captureGeneration.current ||
            sessionStateRef.current !== 'listening'
          ) {
            return;
          }
          if (reason === 'manual_pause' || reason === 'cancelled' || reason === 'error') {
            releasePrewarmedResources();
            updateSessionState('idle');
          }
        },
      });
    } else {
      const ready = consumePrewarmedResources();
      await startMicrophoneCapture(snap, ready);
    }
  };

  const handleStartSession = async () => {
    setMicError(null);
    setFinalizeError(null);
    setPreviewResult(null);
    setRecordedWavBlob(null);
    recordedRawBlobRef.current = null;
    recordedAcousticsRef.current = null;
    revokeActiveAudioUrl();
    setRecordedAudioUrl(null);
    setCapturedSimultaneousSegments(null);
    setVideoEndedDuringRecording(false);
    videoEndedAtStartRef.current = videoEndedCountRef.current;

    if (mode === 'listen_repeat') {
      const practiceSegs = targetSegments.length > 0 ? targetSegments : [activeSegment];
      await startListenRepeatForSegments(practiceSegs);
    } else {
      playerHandleRef.current?.cancelSegmentRange({ pauseVideo: false, silent: true });
      releasePrewarmedResources();
      onClearLoopSegment();

      let startAt = activeSegment?.startTime || 0;
      const isSimultaneousEvaluated = Boolean(
        latestReport &&
          !latestReport.isDemo &&
          latestReport.mode === 'simultaneous' &&
          latestReport.segmentIds &&
          latestReport.segmentIds.length > 0
      );

      if (isSimultaneousEvaluated && latestReport) {
        const lastEvaluatedId =
          latestReport.segmentIds[latestReport.segmentIds.length - 1];
        const lastIdx = allSegments.findIndex((s) => s.id === lastEvaluatedId);
        if (lastIdx !== -1 && lastIdx + 1 < allSegments.length) {
          const nextSeg = onAdvanceToSegmentIndex
            ? onAdvanceToSegmentIndex(lastIdx + 1)
            : allSegments[lastIdx + 1];
          if (nextSeg) {
            startAt = nextSeg.startTime;
          }
        }
      } else if (targetSegments.length > 0 && targetSegments.length < allSegments.length) {
        startAt = targetSegments[0].startTime;
      } else if (
        targetSegments.length === allSegments.length &&
        allSegments.length > 0 &&
        activeSegment?.index === 0
      ) {
        startAt = allSegments[0].startTime;
      } else if (playerHandleRef.current) {
        const curTime = playerHandleRef.current.getCurrentTime();
        if (curTime > 0.5 && Math.abs(curTime - (activeSegment?.startTime || 0)) < 3.0) {
          startAt = curTime;
        }
      }

      simultaneousStartVideoSecRef.current = startAt;
      const initialSegs =
        targetSegments.length > 1
          ? targetSegments
          : allSegments.filter((s) => s.endTime > startAt);
      const snap = createSnapshot(
        initialSegs.length > 0 ? initialSegs : [activeSegment],
        'simultaneous'
      );

      onAutoFoldDrawer?.();
      const micStarted = await startMicrophoneCapture(snap);
      if (!micStarted) return;

      if (playerHandleRef.current) {
        const currentVidTime = playerHandleRef.current.getCurrentTime();
        if (Math.abs(currentVidTime - startAt) > 0.5) {
          playerHandleRef.current.seekTo(startAt, true);
        }
        playerHandleRef.current.play();
      }
    }
  };

  const handleNextSentenceSession = async () => {
    const practiceSegs = targetSegments.length > 0 ? targetSegments : [activeSegment];
    const lastSeg = practiceSegs[practiceSegs.length - 1];
    const nextIdx = lastSeg ? lastSeg.index + 1 : activeSegment.index + 1;
    if (nextIdx >= allSegments.length) return;

    const nextSeg =
      (onAdvanceToSegmentIndex ? onAdvanceToSegmentIndex(nextIdx, true) : null) ||
      allSegments[nextIdx];
    if (!nextSeg) return;

    await startListenRepeatForSegments([nextSeg]);
  };

  const handleRecordImmediately = async () => {
    onAutoFoldDrawer?.();
    playerHandleRef.current?.cancelSegmentRange({ pauseVideo: true, silent: true });
    playerHandleRef.current?.pause();
    const snap = pendingSnapshotRef.current || createSnapshot(effectiveSegments, mode);
    const ready = consumePrewarmedResources();
    await startMicrophoneCapture(snap, ready);
  };

  const handlePauseOrResumeRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (sessionState === 'recording' && recorder.state === 'recording') {
      recorder.pause();
      playerHandleRef.current?.pause();
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      updateSessionState('paused');
    } else if (sessionState === 'paused' && recorder.state === 'paused') {
      recorder.resume();
      if (mode === 'simultaneous') {
        playerHandleRef.current?.play();
      }
      startTimeMsRef.current = Date.now() - recordingSecRef.current * 1000;
      updateSessionState('recording');
      const resumeSnapshot =
        pendingSnapshotRef.current || takeSnapshot || createSnapshot(effectiveSegments, mode);
      startRecordingTimer(resumeSnapshot, captureGeneration.current);
    }
  };

  const handleFinishRecording = () => {
    if (sessionState !== 'recording' && sessionState !== 'paused') {
      if (sessionState === 'permission' || sessionState === 'listening') {
        handleCancelActiveTake();
      }
      return;
    }

    const rawCurrentSec = playerHandleRef.current?.getCurrentTime?.() ?? 0;
    const playerDurationSec = playerHandleRef.current?.getDuration?.() ?? 0;
    const stopVideoSec =
      rawCurrentSec > 0
        ? rawCurrentSec
        : simultaneousStartVideoSecRef.current + recordingSecRef.current;
    playerHandleRef.current?.pause();

    if (mode === 'simultaneous' && allSegments.length > 0) {
      const trackedMin = simultaneousMinVideoSecRef.current;
      const trackedMax = simultaneousMaxVideoSecRef.current;
      const startWin =
        trackedMin !== null
          ? Math.min(simultaneousStartVideoSecRef.current, trackedMin)
          : simultaneousStartVideoSecRef.current;
      const effectiveStopSec =
        trackedMax !== null ? Math.max(stopVideoSec, trackedMax) : stopVideoSec;
      const initialSnap = pendingSnapshotRef.current;
      const isExplicitSubset =
        targetSegments.length > 1 && targetSegments.length < allSegments.length;
      const scopePool = isExplicitSubset ? targetSegments : allSegments;
      const scopeLastEnd =
        scopePool[scopePool.length - 1]?.endTime ?? allSegments[allSegments.length - 1].endTime;
      const targetScopeEnd = initialSnap?.endSec ?? scopeLastEnd;
      const reachedEnd =
        videoEndedDuringRecording ||
        (playerDurationSec > 0 && effectiveStopSec >= playerDurationSec - 0.75) ||
        effectiveStopSec >= targetScopeEnd - 0.75;
      const endWin = reachedEnd
        ? Math.max(startWin + 2, effectiveStopSec, targetScopeEnd, scopeLastEnd)
        : Math.max(startWin + 2, effectiveStopSec);

      const covered = scopePool.filter(
        (s) => s.endTime > startWin + 0.3 && s.startTime < endWin + 0.5
      );
      if (covered.length > 0) {
        setCapturedSimultaneousSegments(covered);
        const updatedSnap = createSnapshot(covered, 'simultaneous');
        pendingSnapshotRef.current = updatedSnap;
        setTakeSnapshot(updatedSnap);
      }
    }

    setVideoEndedDuringRecording(false);
    updateSessionState('finalizing');
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      updateSessionState('idle');
    }
    stopAllCaptureResources();
  };

  const handleAnalyzeShadowing = async () => {
    if (!recordedWavBlob || !takeSnapshot || sessionState === 'analyzing') return;
    updateSessionState('analyzing');
    onEvaluationError?.(null);

    try {
      const trueDurationSec =
        previewResult?.durationSec && previewResult.durationSec > 0
          ? previewResult.durationSec
          : Math.max(1, recordingSecRef.current);

      const upload = pickUploadAudio(recordedWavBlob, recordedRawBlobRef.current);
      const data = await platform.ai.analyzeShadowing({
        wavBlob: recordedWavBlob,
        uploadBlob: upload.blob,
        uploadFilename: upload.filename,
        targetText: takeSnapshot.targetText,
        language: takeSnapshot.language,
        uiLocale,
        mode: takeSnapshot.mode,
        videoId,
        videoTitle,
        channel,
        segmentIds: takeSnapshot.segmentIds,
        durationSec: trueDurationSec,
        targetDurationSec: takeSnapshot.targetDurationSec,
        startSec: takeSnapshot.startSec,
        endSec: takeSnapshot.endSec,
        recognizedText: previewResult?.recognizedText,
        meanConfidence:
          typeof previewResult?.meanConfidence === 'number' &&
          Number.isFinite(previewResult.meanConfidence)
            ? previewResult.meanConfidence
            : null,
        difficulty: takeSnapshot.difficulty,
        wordConfidences: localWordConfidencesRef.current,
        clientAcoustics: recordedAcousticsRef.current || undefined,
        deferCoaching: true,
      });

      let inlineAudioUrl: string | undefined = recordedAudioUrl || undefined;
      if (recordedWavBlob.size <= INLINE_DATA_URL_MAX_BYTES) {
        const { dataUrl } = await blobToBase64(recordedWavBlob).catch(() => ({
          dataUrl: recordedAudioUrl || '',
        }));
        inlineAudioUrl = dataUrl || recordedAudioUrl || undefined;
      }

      const report = normalizeReportFromAnalyzeApi(
        data,
        takeSnapshot,
        videoId,
        videoTitle,
        channel,
        trueDurationSec,
        inlineAudioUrl
      );

      const snapKey = takeSnapshot.segmentIds.join(',');
      setConsecutiveTakeState((prev) => ({
        segmentKey: snapKey,
        count: prev.segmentKey === snapKey ? prev.count + 1 : 1,
      }));
      setDismissedNudgeKey('');

      updateSessionState('reviewed');
      onReportGenerated(report);
    } catch (err: any) {
      updateSessionState('ready');
      onEvaluationError?.(
        err?.message || t.shadowing.analyzeFailed
      );
    }
  };

  const handleRecordAgain = () => {
    setCapturedSimultaneousSegments(null);
    setVideoEndedDuringRecording(false);
    setFinalizeError(null);
    setPreviewResult(null);
    setRecordedWavBlob(null);
    recordedRawBlobRef.current = null;
    recordedAcousticsRef.current = null;
    revokeActiveAudioUrl();
    setRecordedAudioUrl(null);
    setTakeSnapshot(null);
    resetStreamingState();
    updateSessionState('idle');
  };

  useEffect(() => {
    if (triggerAnalyzeRef) {
      triggerAnalyzeRef.current = () => {
        void handleAnalyzeShadowing();
      };
    }
    if (triggerRecordAgainRef) {
      triggerRecordAgainRef.current = handleRecordAgain;
    }
    if (triggerStopRecordingRef) {
      triggerStopRecordingRef.current = handleFinishRecording;
    }
    if (triggerSkipListenRecordNowRef) {
      triggerSkipListenRecordNowRef.current = () => {
        void handleRecordImmediately();
      };
    }
    if (triggerStartListenRepeatRef) {
      triggerStartListenRepeatRef.current = (segments: TranscriptSegment[]) => {
        void startListenRepeatForSegments(segments);
      };
    }
  });

  const isLocalModelMode = difficulty === 'hard';
  const isSelectedModelCached = isLocalModelMode ? isHardModelCached : true;

  return (
    <div className="bg-[#1d1f29] border border-[#3b494c] rounded-2xl p-4 sm:p-5 space-y-4 min-w-0 max-w-full">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#3b494c]/70">
        <div className="min-w-0">
          <h2 className="text-sm font-bold font-display text-[#e1e1ef] flex items-center gap-2">
            <Mic className="w-4 h-4 text-[#00e5ff] shrink-0" />
            <span>{t.shadowing.title}</span>
          </h2>
          <p className="text-xs text-[#bac9cc] mt-0.5">
            {mode === 'listen_repeat'
              ? t.shadowing.descListenRepeat
              : t.shadowing.descSimultaneous}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0c0e17] border border-[#3b494c] rounded-full">
          <button
            type="button"
            aria-pressed={mode === 'listen_repeat'}
            disabled={isBusy || isEvaluating}
            onClick={() => {
              playerHandleRef.current?.cancelSegmentRange({ pauseVideo: false, silent: true });
              releasePrewarmedResources();
              setCapturedSimultaneousSegments(null);
              onModeChange('listen_repeat');
              handleRecordAgain();
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'listen_repeat'
                ? 'bg-[#00e5ff] text-[#001f24] shadow-[0_0_14px_rgba(0,229,255,0.22)]'
                : 'text-[#bac9cc] hover:text-[#e1e1ef]'
            }`}
          >
            {t.shadowing.modeListenRepeat}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'simultaneous'}
            disabled={isBusy || isEvaluating}
            onClick={() => {
              playerHandleRef.current?.cancelSegmentRange({ pauseVideo: false, silent: true });
              releasePrewarmedResources();
              onClearLoopSegment();
              setCapturedSimultaneousSegments(null);
              onModeChange('simultaneous');
              handleRecordAgain();
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'simultaneous'
                ? 'bg-[#00e5ff] text-[#001f24] shadow-[0_0_14px_rgba(0,229,255,0.22)]'
                : 'text-[#bac9cc] hover:text-[#e1e1ef]'
            }`}
          >
            {t.shadowing.modeSimultaneous}
          </button>
        </div>
      </div>

      {/* 2-Mode Difficulty Selector (Regular / Hard) */}
      <div className="p-3 bg-[#0c0e17] border border-[#3b494c] rounded-xl space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#bac9cc]">
            {t.shadowing.difficultyLabel}
          </span>
          {isLocalModelMode && isSelectedModelCached && (
            <span
              data-testid="local-model-ready-badge"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#92e700]/15 text-[#c2ff77] border border-[#92e700]/40"
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>{t.shadowing.readyOfflineBadge}</span>
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label={t.shadowing.difficultyLabel}
          data-testid="difficulty-selector"
          className="grid grid-cols-2 gap-1 p-1 bg-[#11131c] border border-[#3b494c] rounded-full"
        >
          {(
            [
              {
                id: 'regular' as const,
                label: t.shadowing.difficultyRegular,
                activeClass:
                  'bg-[#00e5ff] text-[#001f24] shadow-[0_0_12px_rgba(0,229,255,0.28)]',
              },
              {
                id: 'hard' as const,
                label: t.shadowing.difficultyHard,
                activeClass:
                  'bg-[#ffb1c4] text-[#2a0014] shadow-[0_0_12px_rgba(255,177,196,0.28)]',
              },
            ] as const
          ).map((item) => {
            const active = difficulty === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`difficulty-${item.id}`}
                aria-pressed={active}
                disabled={isBusy || isEvaluating}
                onClick={() => handleSelectDifficulty(item.id)}
                className={`px-3 py-1.5 text-xs font-bold rounded-full transition-all truncate cursor-pointer disabled:opacity-50 ${
                  active
                    ? item.activeClass
                    : 'text-[#bac9cc] hover:text-[#e1e1ef]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-[#bac9cc] leading-relaxed">
          <strong
            className={
              difficulty === 'hard' ? 'text-[#ffb1c4]' : 'text-[#00e5ff]'
            }
          >
            {difficulty === 'hard'
              ? t.shadowing.difficultyHardTag
              : t.shadowing.difficultyRegularTag}
          </strong>{' '}
          —{' '}
          {difficulty === 'hard'
            ? t.shadowing.difficultyHardDesc
            : t.shadowing.difficultyRegularDesc}
        </p>

        {isLocalModelMode && !isSelectedModelCached && (
          <div
            data-testid="local-model-download-card"
            className="p-3 bg-[#191b25] border border-[#3b494c] rounded-xl space-y-2"
          >
            <div className="text-xs font-semibold text-[#e1e1ef]">
              {t.shadowing.modelDownloadTitleHard}
            </div>
            <p className="text-[11px] text-[#bac9cc] leading-relaxed">
              {t.shadowing.modelDownloadDescHard}
            </p>

            {isDownloadingModel ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#c3f5ff] font-mono-tabular">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00e5ff]" />
                    <span>{t.shadowing.downloadingModelProgress(downloadProgress)}</span>
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#0c0e17] border border-[#3b494c]/70 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200 bg-[#ffb1c4]"
                    style={{ width: `${Math.max(4, downloadProgress)}%` }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                data-testid="download-local-model-btn"
                onClick={handleDownloadLocalModel}
                disabled={isDownloadingModel || isBusy || isEvaluating}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 bg-[#ffb1c4] hover:bg-[#ffc6d4] text-[#2a0014]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.shadowing.downloadAndActivate}</span>
              </button>
            )}

            {modelDownloadError && (
              <p role="alert" className="text-[11px] text-[#ffb4ab]">
                {modelDownloadError}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Headphone Advisory for Simultaneous Mode */}
      {mode === 'simultaneous' && (
        <div className="px-3.5 py-2.5 bg-[#0c0e17] border border-[#00e5ff]/30 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-[#bac9cc]">
          <div className="flex items-center gap-2 min-w-0">
            <Headphones className="w-4 h-4 text-[#00e5ff] shrink-0" />
            <span>
              <strong className="text-[#e1e1ef]">{t.shadowing.simultaneousAdvisoryPrefix}</strong>{' '}
              {t.shadowing.simultaneousAdvisoryBody}
            </span>
          </div>
          <span className="font-mono-tabular text-[#c3f5ff] shrink-0">
            {formatTimestamp(startSec)} – {formatTimestamp(endSec)}
          </span>
        </div>
      )}

      {/* Target Script Preview Box (with Japanese Furigana <ruby> support — U03) */}
      <div className="p-3.5 bg-[#0c0e17] border border-[#3b494c] rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#bac9cc] mb-1.5">
          <span className="font-semibold text-[#c3f5ff]">
            {mode === 'listen_repeat'
              ? effectiveSegments.length > 1
                ? t.shadowing.selectedSentencesTarget(effectiveSegments.length)
                : t.shadowing.activeSentenceTarget
              : t.shadowing.continuousScope(effectiveSegments.length)}
          </span>
          <span className="font-mono-tabular text-[#00e5ff]">
            {mode === 'listen_repeat'
              ? `${formatTimestamp(startSec)} – ${formatTimestamp(endSec)} · ${targetDurationSec.toFixed(1)}s`
              : `${targetDurationSec.toFixed(1)}s`}
          </span>
        </div>
        <div className="text-sm sm:text-base font-medium text-[#e1e1ef] leading-relaxed max-h-28 overflow-y-auto transcript-scroll break-words">
          {language === 'ja' &&
          showFurigana &&
          (mode === 'simultaneous'
            ? Boolean(activeSegment.tokens && activeSegment.tokens.length > 0)
            : effectiveSegments.some((s) => s.tokens && s.tokens.length > 0)) ? (
            <span className="inline-flex flex-wrap items-baseline gap-x-0.5">
              {(mode === 'simultaneous' ? activeSegment.tokens || [] : effectiveSegments.flatMap((s) => s.tokens && s.tokens.length > 0 ? s.tokens : [{ surface: s.text }])).map((tok, i) => {
                const useRuby =
                  tok.reading &&
                  tok.reading !== tok.surface &&
                  /[\u4e00-\u9faf]/.test(tok.surface);
                return useRuby ? (
                  <ruby key={i} className="mr-0.5">
                    {tok.surface}
                    <rt>{tok.reading}</rt>
                  </ruby>
                ) : (
                  <span key={i}>{tok.surface}</span>
                );
              })}
            </span>
          ) : (
            <span>{mode === 'simultaneous' ? activeSegment.text : targetText}</span>
          )}
        </div>
      </div>

      {/* Non-blocking 5-Repetition Ceiling Nudge */}
      {consecutiveTakeState.segmentKey === effectiveSegmentKey &&
        consecutiveTakeState.count >= 5 &&
        dismissedNudgeKey !== effectiveSegmentKey && (
          <div
            role="status"
            className="p-3.5 bg-[#00e5ff]/10 border border-[#00e5ff]/35 rounded-xl flex items-start justify-between gap-2 text-xs text-[#e1e1ef]"
          >
            <div className="flex items-start gap-2 min-w-0">
              <Info className="w-4 h-4 text-[#00e5ff] shrink-0 mt-0.5" />
              <span>
                <strong className="text-[#c3f5ff]">{t.shadowing.repTipTitle(consecutiveTakeState.count)}</strong>{' '}
                {t.shadowing.repTipBodyPrefix}{' '}
                <strong className="text-[#c2ff77]">{t.shadowing.repTipBlindHighlight}</strong>{' '}
                {t.shadowing.repTipBodySuffix}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedNudgeKey(effectiveSegmentKey)}
              aria-label={t.shadowing.dismissRepTipAria}
              className="text-[#bac9cc] hover:text-[#e1e1ef] p-1 rounded-full hover:bg-[#282933] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      {/* Active Capture / Permission / Listening / Finalizing Status (inline in Web mode; moved to player in Extension mode) */}
      {!hideInlineVisualizer &&
        (sessionState === 'permission' ||
          sessionState === 'listening' ||
          sessionState === 'recording' ||
          sessionState === 'paused' ||
          sessionState === 'finalizing') && (
          <div className="p-3.5 bg-[#00e5ff]/8 border border-[#00e5ff]/35 rounded-xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#e1e1ef]">
                {sessionState === 'permission' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#00e5ff]" />
                    <span>{t.shadowing.requestingMic}</span>
                  </>
                ) : sessionState === 'listening' ? (
                  <>
                    <Volume2 className="w-4 h-4 text-[#00e5ff]" />
                    <span>{t.shadowing.listeningToNative}</span>
                  </>
                ) : sessionState === 'paused' ? (
                  <>
                    <Pause className="w-4 h-4 text-[#ffb1c4]" />
                    <span>{t.shadowing.recordingPaused}</span>
                  </>
                ) : sessionState === 'finalizing' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#00e5ff]" />
                    <span>{t.shadowing.finalizingWav}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-[#ffb1c4] animate-pulse" />
                    <span>
                      {mode === 'simultaneous'
                        ? t.shadowing.recordingSimultaneous
                        : t.shadowing.recordingVoice}
                    </span>
                  </>
                )}
              </div>
              <span className="text-xs font-mono-tabular font-semibold text-[#c3f5ff]">
                {recordingSec.toFixed(1)}s / {targetDurationSec.toFixed(1)}s
              </span>
            </div>

            {sessionState === 'listening' && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs text-[#bac9cc] font-mono-tabular">
                  {t.shadowing.playingSpanHint(
                    formatTimestamp(
                      pendingSnapshotRef.current?.startSec ?? takeSnapshot?.startSec ?? startSec
                    ),
                    formatTimestamp(
                      pendingSnapshotRef.current?.endSec ?? takeSnapshot?.endSec ?? endSec
                    )
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleRecordImmediately}
                  className="px-3.5 py-1.5 text-xs font-bold bg-[#00e5ff] text-[#001f24] rounded-full hover:bg-[#3beeff] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t.shadowing.skipListenRecordNow}
                </button>
              </div>
            )}

            {(sessionState === 'recording' || sessionState === 'paused') &&
              mode === 'simultaneous' &&
              videoEndedDuringRecording && (
                <div
                  role="status"
                  className="px-3 py-2 bg-[#b20055]/25 border border-[#ffb1c4]/40 rounded-xl text-xs text-[#ffc0cf] flex items-center gap-1.5"
                >
                  <Info className="w-3.5 h-3.5 text-[#ffb1c4] shrink-0" />
                  <span>{t.shadowing.videoEndedHint}</span>
                </div>
              )}

            {(sessionState === 'recording' || sessionState === 'paused') && (
              <>
                <canvas
                  ref={canvasRef}
                  width={520}
                  height={46}
                  className="w-full h-11 bg-[#0c0e17] border border-[#3b494c] rounded-xl"
                />
                {(mode === 'simultaneous' || liveRecognizedText || isStreamingChunk) && (
                  <div className="p-3 bg-[#0c0e17] border border-[#3b494c] rounded-xl space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00e5ff]">
                        {difficulty === 'hard'
                          ? t.shadowing.localWhisperBadge
                          : t.shadowing.liveGeminiBadge}
                      </span>
                      {isStreamingChunk && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#92e700]/15 text-[#c2ff77] border border-[#92e700]/40 text-[11px] font-semibold">
                          <span className="w-2 h-2 rounded-full bg-[#c2ff77] animate-pulse" />
                          <span>{t.shadowing.streaming16kPcm}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#e1e1ef] leading-relaxed max-h-20 overflow-y-auto transcript-scroll break-words">
                      {liveRecognizedText ||
                        (difficulty === 'hard'
                          ? isWarmingLocalModel
                            ? t.shadowing.warmingUpSenseVoice
                            : t.shadowing.localWhisperPlaceholder
                          : t.shadowing.listeningForSpeech)}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

      {/* Extension Mic Permission Helper Banner */}
      {platform.extension && micPermissionState !== 'granted' && !micError && (
        <div className="p-3 bg-[#00e5ff]/10 border border-[#00e5ff]/35 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#c3f5ff]">
            {t.shadowing.micSetupBannerText}
          </span>
          <button
            type="button"
            onClick={() => void platform.extension?.openMicSetupTab()}
            className="px-3.5 py-1.5 bg-[#00e5ff] hover:bg-[#3beeff] text-[#001f24] font-bold rounded-full transition-colors cursor-pointer shrink-0"
          >
            {t.shadowing.enableMicrophone}
          </button>
        </div>
      )}

      {/* Microphone Error Banner */}
      {micError && (
        <div role="alert" className="p-3.5 bg-[#b20055]/20 border border-[#ffb1c4]/40 rounded-xl flex items-start gap-2.5 text-xs text-[#ffc0cf]">
          <AlertCircle className="w-4 h-4 text-[#ffb1c4] shrink-0 mt-0.5" />
          <div className="space-y-2">
            <p>{micError}</p>
            {platform.extension && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void platform.extension?.openMicSetupTab()}
                  className="px-3.5 py-1.5 bg-[#282933] hover:bg-[#373943] text-[#c3f5ff] border border-[#00e5ff]/50 font-bold rounded-full transition-colors cursor-pointer"
                >
                  {t.shadowing.enableMicrophone}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Primary Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {sessionState === 'idle' || sessionState === 'ready' || sessionState === 'reviewed' ? (
            <>
              {(() => {
                const practiceSegs =
                  mode === 'listen_repeat'
                    ? effectiveSegments
                    : [activeSegment];
                const lastPracticeSeg =
                  practiceSegs[practiceSegs.length - 1] || activeSegment;
                const hasNextSentence =
                  lastPracticeSeg.index + 1 < allSegments.length;

                return (
                  <>
                    <button
                      type="button"
                      onClick={handleStartSession}
                      disabled={isEvaluating}
                      className="flex items-center gap-2 px-5 py-2.5 bg-[#00e5ff] hover:bg-[#3beeff] text-[#001f24] text-xs font-bold rounded-full shadow-[0_0_20px_rgba(0,229,255,0.28)] active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Mic className="w-4 h-4" />
                      <span>
                        {sessionState === 'ready' || sessionState === 'reviewed'
                          ? t.shadowing.recordAgain
                          : t.shadowing.recordYourself}
                      </span>
                    </button>

                    {mode === 'listen_repeat' &&
                      sessionState === 'reviewed' &&
                      hasNextSentence && (
                        <button
                          type="button"
                          onClick={handleNextSentenceSession}
                          disabled={isEvaluating}
                          className="flex items-center gap-1.5 px-4 py-2.5 bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] hover:border-[#00e5ff]/60 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <span>{t.shadowing.nextSentence}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#00e5ff]" />
                        </button>
                      )}
                  </>
                );
              })()}

              {mode === 'listen_repeat' && sessionState === 'idle' && (
                <button
                  type="button"
                  onClick={handleRecordImmediately}
                  disabled={isEvaluating}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] hover:border-[#00e5ff]/60 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Mic className="w-3.5 h-3.5 text-[#00e5ff]" />
                  <span>{t.shadowing.recordImmediately}</span>
                </button>
              )}
            </>
          ) : sessionState === 'permission' ||
            sessionState === 'listening' ||
            sessionState === 'finalizing' ? (
            <button
              type="button"
              onClick={handleCancelActiveTake}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t.shadowing.cancel}</span>
            </button>
          ) : sessionState === 'recording' || sessionState === 'paused' ? (
            <>
              <button
                type="button"
                onClick={handleFinishRecording}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#b20055] hover:bg-[#cc0062] text-[#ffc0cf] border border-[#ffb1c4]/40 text-xs font-bold rounded-full stitch-glow-coral active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{t.shadowing.finishRecording}</span>
              </button>

              <button
                type="button"
                onClick={handlePauseOrResumeRecording}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {sessionState === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-[#00e5ff]" />
                    <span>{t.shadowing.resumeRecording}</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 text-[#ffb1c4]" />
                    <span>{t.shadowing.pauseRecording}</span>
                  </>
                )}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// S05 Full-Width Gemini Live Speech Preview Card (Rendered below .echo-studio)
// ---------------------------------------------------------------------------

interface RecognizedSpeechPreviewProps {
  state: S05PreviewState;
  locale?: UiLocale;
  onPlayRecordedAudio?: () => void;
  onRecordAgain: () => void;
  onAnalyzeResult: () => void;
}

export const RecognizedSpeechPreview: React.FC<RecognizedSpeechPreviewProps> = ({
  state,
  locale = 'en',
  onRecordAgain,
  onAnalyzeResult,
}) => {
  const t = getTranslations(locale);
  const { sessionState, preview, recordedAudioUrl, finalizeError } = state;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const liveTranscriptRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const el = liveTranscriptRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [state.liveRecognizedText, sessionState]);

  if (
    sessionState !== 'recording' &&
    sessionState !== 'paused' &&
    sessionState !== 'finalizing' &&
    sessionState !== 'ready' &&
    sessionState !== 'analyzing'
  ) {
    return null;
  }

  const isLiveSession = sessionState === 'recording' || sessionState === 'paused';
  const hasSpeech = Boolean(
    preview && !preview.isSilent && preview.recognizedText.trim().length > 0
  );

  return (
    <section
      aria-label={t.shadowing.previewAria}
      className="bg-[#1d1f29] border border-[#3b494c] rounded-2xl p-5 space-y-4 min-w-0 max-w-full"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold font-display text-[#e1e1ef]">
          {t.shadowing.previewHeading}
        </h2>

        {isLiveSession ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold bg-[#00e5ff]/12 text-[#c3f5ff] border border-[#00e5ff]/40">
              {state.isStreamingChunk ? (
                <span className="w-2 h-2 rounded-full bg-[#c2ff77] animate-pulse" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-[#ffb1c4] animate-pulse" />
              )}
              <span className="font-mono-tabular">
                {state.difficulty === 'hard'
                  ? t.shadowing.localWhisperBadge
                  : t.shadowing.liveAsrTag}{' '}
                · {(state.recordingSec ?? 0).toFixed(1)}s
              </span>
            </span>
          </div>
        ) : (
          preview && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold border ${
                  hasSpeech
                    ? 'bg-[#92e700]/15 text-[#c2ff77] border-[#92e700]/40'
                    : 'bg-[#b20055]/25 text-[#ffb1c4] border-[#ffb1c4]/40'
                }`}
              >
                {hasSpeech ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                <span className="font-mono-tabular">
                  {t.shadowing.audioReadyLabel(
                    preview.durationSec.toFixed(1),
                    preview.rmsDb.toFixed(1)
                  )}
                </span>
              </span>
            </div>
          )
        )}
      </div>

      {isLiveSession && (
        <p
          ref={liveTranscriptRef}
          className="text-sm sm:text-base text-[#e1e1ef] leading-relaxed bg-[#0c0e17] border border-[#3b494c] rounded-xl p-4 break-words max-h-48 overflow-y-auto transcript-scroll"
        >
          {state.liveRecognizedText?.trim() ||
            (state.difficulty === 'hard'
              ? t.shadowing.localWhisperPlaceholder
              : t.shadowing.livePreviewPlaceholder)}
        </p>
      )}

      {sessionState === 'finalizing' && (
        <div className="space-y-3 py-2">
          <div className="flex items-center gap-2 text-sm text-[#c3f5ff]">
            <Loader2 className="w-4 h-4 animate-spin text-[#00e5ff]" />
            <span>
              {state.difficulty === 'hard'
                ? t.shadowing.finalizingLocalWhisper
                : t.shadowing.finalizingPreview}
            </span>
          </div>
          {state.liveRecognizedText?.trim() && (
            <p className="text-sm sm:text-base text-[#e1e1ef] leading-relaxed bg-[#0c0e17] border border-[#3b494c] rounded-xl p-4 break-words">
              {state.liveRecognizedText}
            </p>
          )}
        </div>
      )}

      {finalizeError && (
        <div role="alert" className="p-3.5 bg-[#93000a]/30 border border-[#ffb4ab]/40 rounded-xl text-xs text-[#ffb4ab]">
          {finalizeError}
        </div>
      )}

      {preview && !isLiveSession && sessionState !== 'finalizing' && (
        <>
          {!hasSpeech ? (
            <div
              role="status"
              className="p-3.5 bg-[#b20055]/20 border border-[#ffb1c4]/40 rounded-xl flex items-start gap-2.5 text-xs sm:text-sm text-[#ffc0cf]"
            >
              <AlertTriangle className="w-4 h-4 text-[#ffb1c4] shrink-0 mt-0.5" />
              <span>
                {preview.asrError || (!preview.isSilent && preview.rmsDb > -45) || !preview.isSilent
                  ? preview.asrError || t.shadowing.emptySpeechWithAudio
                  : t.shadowing.noSpeechDetected}
              </span>
            </div>
          ) : (
            <p className="text-sm sm:text-base text-[#e1e1ef] leading-relaxed bg-[#0c0e17] border border-[#3b494c] rounded-xl p-4 break-words">
              {preview.recognizedText}
            </p>
          )}
        </>
      )}

      {!isLiveSession && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onAnalyzeResult}
              disabled={
                sessionState !== 'ready' || Boolean(finalizeError)
              }
              className="echo-primary flex items-center gap-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {sessionState === 'analyzing' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.shadowing.analyzingResult}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{t.shadowing.analyzeResult}</span>
                </>
              )}
            </button>

            {recordedAudioUrl && (
              <button
                type="button"
                onClick={() => {
                  if (audioRef.current) {
                    audioRef.current.currentTime = 0;
                    audioRef.current.play().catch(() => {});
                  }
                }}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] hover:border-[#00e5ff]/60 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#00e5ff]" />
                <span>{t.shadowing.playRecordedAudio}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onRecordAgain}
              disabled={sessionState === 'analyzing'}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] hover:border-[#00e5ff]/60 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#bac9cc]" />
              <span>{t.shadowing.recordAgain}</span>
            </button>
          </div>

          {recordedAudioUrl && (
            <audio
              ref={audioRef}
              controls
              src={recordedAudioUrl}
              className="h-9 max-w-[260px]"
            />
          )}
        </div>
      )}
    </section>
  );
};
