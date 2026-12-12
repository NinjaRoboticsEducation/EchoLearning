import type {
  DictionaryLookupResult,
  GeminiModelsConfig,
  LanguageCode,
  SavedMaterial,
  SavedVocabularyItem,
  ShadowingAssessmentReport,
  ShadowingDifficulty,
  ShadowingMode,
  SystemStatus,
  ThinkingLevel,
  TranscribePreviewResult,
  TranscribeWordConfidence,
  TranscriptSegment,
  UiLocale,
  VideoMaterial,
  WordToken,
} from '../types';
import type { YouTubeTabInfo } from '../background/messages';

export type RuntimeTarget = 'web' | 'extension';

export interface PlatformCapabilities {
  runtimeTarget: RuntimeTarget;
  hasLocalServer: boolean;
  hasTailscale: boolean;
  hasMcp: boolean;
  requiresByok: boolean;
  supportsActiveTabDetection: boolean;
}

export interface LiveAsrCallbacks {
  onOpen?: () => void;
  onTranscript?: (text: string) => void;
  onComplete?: (text: string) => void;
  onStatus?: (state: 'connected' | 'disconnected' | 'error', message?: string) => void;
  onClose?: () => void;
  onError?: (err: Error) => void;
}

export interface LiveAsrSessionHandle {
  sendPcmChunk: (pcm16Bytes: Uint8Array) => void;
  stop: () => Promise<string>;
  close: () => void;
  isOpen: () => boolean;
}

export interface TranscriptFetchRequest {
  urlOrId: string;
  preferredLanguage: LanguageCode;
  thinkingLevel: ThinkingLevel;
  uiLocale?: UiLocale;
  onProgress?: (progress: {
    message: string;
    progress?: number;
    title?: string;
    partialVideo?: VideoMaterial;
    fallbackNotice?: string;
  }) => void;
}

export interface DictionaryLookupRequest {
  word: string;
  sentence: string;
  language: LanguageCode;
  uiLocale: UiLocale;
  signal?: AbortSignal;
}

export interface TtsPronounceResult {
  audioBase64: string;
  mimeType: string;
  cached?: boolean;
}

export interface ShadowingAnalyzeRequest {
  wavBlob: Blob | null;
  uploadBlob?: Blob;
  uploadFilename?: string;
  targetText: string;
  language: LanguageCode;
  uiLocale: UiLocale;
  mode: ShadowingMode;
  videoId: string;
  videoTitle: string;
  channel?: string;
  segmentIds: string[];
  durationSec: number;
  targetDurationSec: number;
  startSec: number;
  endSec: number;
  recognizedText?: string;
  meanConfidence?: number | null;
  difficulty?: ShadowingDifficulty;
  wordConfidences?: Array<TranscribeWordConfidence | number>;
  clientAcoustics?: unknown;
  deferCoaching?: boolean;
}

export interface ShadowingCoachRequest {
  report: ShadowingAssessmentReport;
  uiLocale: UiLocale;
  signal?: AbortSignal;
}

export interface ShadowingEvaluateRequest {
  targetText: string;
  language: LanguageCode;
  uiLocale: UiLocale;
  mode: ShadowingMode;
  webSpeechTranscript: string;
  durationSec: number;
  targetDurationSec: number;
  audioBase64?: string;
}

export interface StorageEstimateInfo {
  usageBytes: number;
  quotaBytes: number;
  materialsCount: number;
  vocabularyCount: number;
  historyCount: number;
  audioCount: number;
  cacheCount: number;
  localModelBytes?: number;
}

export interface ExtensionSettingsState {
  hasApiKey: boolean;
  maskedKeyHint?: string;
  uiLocale: UiLocale;
  youtubeThinkingLevel: ThinkingLevel;
  strictLiteralAsr: boolean;
  shadowingDifficulty: ShadowingDifficulty;
  models: GeminiModelsConfig & { tts: string; transcribe: string };
  micPermissionGranted: boolean;
}

export interface EchoPlatform {
  capabilities: PlatformCapabilities;
  healthCheck(): Promise<{ ok: boolean; mode: RuntimeTarget; keyConfigured: boolean }>;
  getSystemStatus(): Promise<SystemStatus>;
  updateSystemSettings(patch: Record<string, unknown>): Promise<SystemStatus>;
  storage: {
    getMaterials(): Promise<SavedMaterial[]>;
    getMaterialById(videoId: string): Promise<SavedMaterial | null>;
    saveMaterial(video: VideoMaterial): Promise<SavedMaterial[]>;
    updateMaterialSegment(
      videoId: string,
      segmentId: string,
      payload: { text: string; tokens?: WordToken[]; startTime?: number; endTime?: number }
    ): Promise<boolean>;
    deleteMaterial(videoId: string): Promise<SavedMaterial[]>;
    getVocabulary(): Promise<SavedVocabularyItem[]>;
    saveVocabularyItem(item: SavedVocabularyItem): Promise<SavedVocabularyItem[]>;
    removeVocabularyItem(id: string): Promise<SavedVocabularyItem[]>;
    getHistory(): Promise<ShadowingAssessmentReport[]>;
    savePracticeReport(report: ShadowingAssessmentReport): Promise<ShadowingAssessmentReport[]>;
    deletePracticeReport(id: string): Promise<ShadowingAssessmentReport[]>;
    getAudioUrl(recordingId: string): Promise<string | null>;
    importBackup(backup: {
      vocabulary: SavedVocabularyItem[];
      history: ShadowingAssessmentReport[];
      materials: SavedMaterial[];
    }): Promise<{
      vocabulary: SavedVocabularyItem[];
      history: ShadowingAssessmentReport[];
      materials: SavedMaterial[];
    }>;
  };
  ai: {
    fetchTranscript(req: TranscriptFetchRequest): Promise<VideoMaterial>;
    retokenizeSegment(text: string, language: LanguageCode): Promise<WordToken[]>;
    lookupDictionary(req: DictionaryLookupRequest): Promise<DictionaryLookupResult>;
    pronounceTts(text: string, language: LanguageCode): Promise<TtsPronounceResult>;
    transcribeAudio(params: {
      audioBlob: Blob;
      filename: string;
      language: LanguageCode;
      targetText: string;
      durationSec: number;
      clientAcoustics?: unknown;
      strictLiteral?: boolean;
      signal?: AbortSignal;
    }): Promise<TranscribePreviewResult>;
    analyzeShadowing(req: ShadowingAnalyzeRequest): Promise<Record<string, unknown>>;
    coachShadowing(req: ShadowingCoachRequest): Promise<Record<string, unknown>>;
    evaluateShadowing(req: ShadowingEvaluateRequest): Promise<Record<string, unknown>>;
  };
  liveAsr: {
    connect(language: LanguageCode, silenceMs: number, callbacks: LiveAsrCallbacks): LiveAsrSessionHandle;
  };
  extension?: {
    getActiveYouTubeTab(): Promise<YouTubeTabInfo | null>;
    openYouTubeVideo(videoId: string, startSec?: number): Promise<void>;
    openMicSetupTab(): Promise<void>;
    getSettingsState(): Promise<ExtensionSettingsState>;
    verifyAndSaveApiKey(apiKey: string): Promise<{ ok: true; maskedHint: string } | { ok: false; code?: number; error: string }>;
    deleteApiKey(): Promise<void>;
    saveModelOverrides(models: Partial<ExtensionSettingsState['models']>): Promise<ExtensionSettingsState>;
    loadDemoLesson(): Promise<SavedMaterial>;
    getStorageEstimate(): Promise<StorageEstimateInfo>;
    clearCaches(): Promise<void>;
    clearLocalModels(): Promise<void>;
    setShadowingDifficulty(difficulty: ShadowingDifficulty): Promise<ExtensionSettingsState>;
  };
}
