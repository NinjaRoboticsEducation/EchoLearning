export type LanguageCode = 'en' | 'ja';

export type ThinkingLevel = 'medium' | 'high';

export type UiLocale = 'en' | 'ja' | 'zh-Hant' | 'zh-Hans';

// 3-tier subtitle generation mode persisted in chrome.storage.local
export type SubtitleQualityTier = 'local' | 'balanced' | 'high';

// Per-locale cached segment translations keyed by segment.id (keeps segment.translation as legacy fallback)
export type MaterialTranslationsMap = Partial<
  Record<UiLocale, Record<string, string>>
>;

// Post-Shadowing & Studio Interactive Q&A types
export type QaQuestionCount = number;
export type QaItemStatus = 'strong' | 'partial' | 'missed';
export type QaAnswerMode = 'voice' | 'text';
export type HistorySessionKind = 'shadowing' | 'qa_only';

export interface QaQuestionItem {
  id: string;
  index: number;
  topic: string;
  questionText: string;
  expectedKeyPoints: string[];
  sourceSegmentIds?: string[];
  sourceTimestampSec: number;
  sourceEndTimestampSec?: number;
}

export interface QaAnswerTurn {
  questionId: string;
  answerMode: QaAnswerMode;
  rawTranscript: string;
  durationSec?: number;
  pauseCount?: number;
  hesitationRate?: number;
  speechRateValue?: number;
  meanCtcConfidence?: number | null;
  lowConfidenceWords?: string[];
  answeredAt: string;
}

export interface QaQuestionFeedback {
  questionId: string;
  status: QaItemStatus;
  score: number;
  userAnswer: string;
  coveredKeyPoints: string[];
  missedKeyPoints: string[];
  feedback: string;
  modelAnswer: string;
  sourceSegmentIds?: string[];
  sourceTimestampSec: number;
}

export interface QaPillarScores {
  comprehensionRecall: number;       // Weight: 30% (37.5% if confidence N/A)
  accuracyCompleteness: number;      // Weight: 30% (37.5% if confidence N/A)
  expressionGrammarPhrasing: number; // Weight: 20% (25.0% if confidence N/A)
  confidenceFluency: number | null;  // Weight: 20% (null if text-only)
}

export interface QaEvaluationReport {
  id: string;
  videoId: string;
  videoTitle: string;
  language: LanguageCode;
  uiLocale: UiLocale;
  questionCount: QaQuestionCount;
  scopedSegmentIds?: string[];
  sourceTier: 'cloud' | 'local_nano';
  overallScore: number;
  weightsApplied: {
    comprehensionRecall: number;
    accuracyCompleteness: number;
    expressionGrammarPhrasing: number;
    confidenceFluency: number;
  };
  pillars: QaPillarScores;
  summary: string;
  questions: QaQuestionItem[];
  turns: QaAnswerTurn[];
  itemFeedback: QaQuestionFeedback[];
  createdAt: string;
}

export type CaptionSourceType =
  | 'curated_verified'
  | 'youtube_manual'
  | 'youtube_asr'
  | 'ai_generated'
  | 'user_aligned';

export interface WordToken {
  surface: string;
  reading?: string; // Hiragana reading (Furigana) for Japanese Kanji words
  romaji?: string;  // Hepburn Romaji for Japanese tokens
  ipa?: string;     // IPA phonetic hint for English tokens
  lemma?: string;   // Dictionary base form
  pos?: string;     // Part of speech
  isKanji?: boolean;
  meaningHint?: string; // Brief contextual gloss
}

export interface KeyVocabItem {
  term: string;
  reading?: string;
  meaning: string;
}

export interface TranscriptSegment {
  id: string;
  index: number;
  startTime: number; // Seconds
  endTime: number;   // Seconds
  text: string;
  furigana?: string;
  translation?: string;
  keyVocab?: KeyVocabItem[];
  tokens?: WordToken[];
}

export interface VideoMaterial {
  videoId: string;
  title: string;
  channel: string;
  language: LanguageCode;
  level: string;
  durationSec: number;
  captionSource: CaptionSourceType;
  captionNote: string;
  description?: string;
  translations?: MaterialTranslationsMap;
  segments: TranscriptSegment[];
}

export interface SavedMaterial extends VideoMaterial {
  updatedAt?: string;
  source?: string;
}

export interface UninstallStatusInfo {
  scriptPath: string;
  components: {
    venvPresent: boolean;
    nodeModulesPresent: boolean;
    dataPresent: boolean;
  };
  commands: {
    interactive: string;
    dryRun: string;
    keepData: string;
    fullReset: string;
  };
}

export interface GeminiModelsConfig {
  youtube: string;
  liveAsr: string;
  coaching: string;
  dictionary: string;
}

export interface SystemStatus {
  geminiConfigured: boolean;
  models: GeminiModelsConfig;
  youtubeThinkingLevel: ThinkingLevel;
  strictLiteralAsr?: boolean;
  shadowingDifficulty?: ShadowingDifficulty;
  sqliteReady?: boolean;
  tailscale: {
    installed: boolean;
    running: boolean;
    ip: string;
    hostname: string;
    enabled?: boolean;
  };
  mcp: {
    stdioCommand: string;
    httpEndpoint: string;
    httpEnabled: boolean;
    stdioEnabled: boolean;
  };
  counts?: {
    materials: number;
    vocabulary: number;
    history: number;
  };
  uninstall?: UninstallStatusInfo;
}

export interface DictionaryLookupResult {
  word: string;
  lemma: string;
  language: LanguageCode;
  uiLocale?: UiLocale;
  reading: string;       // Hiragana for JA, or phonetic spelling for EN
  romaji?: string;       // Romaji for JA
  ipa?: string;          // IPA for EN (or phonetic JA)
  pitchAccent?: string;  // e.g. "Heiban [0] (平板型)" or stress pattern for EN
  partOfSpeech: string;
  contextualMeaning: string;
  dictionaryDefinitions: string[];
  usageExample: string;
  usageExampleTranslation: string;
  pronunciationTip: string;
  conversationExamples?: Array<{ sentence: string; translation: string }>;
  isDegraded?: boolean;
  source?: string;
  cached?: boolean;
  rateLimitedNotice?: string;
}

export type DictionaryEntry = DictionaryLookupResult;

export type DiffTokenStatus =
  | 'correct'
  | 'omitted'
  | 'substituted'
  | 'inserted'
  | 'stt_uncertain'
  | 'self_repair';

export interface DiffToken {
  word: string;
  expectedWord?: string;
  reading?: string;
  status: DiffTokenStatus;
  explanation?: string;
}

export interface PhonemeFeedbackItem {
  targetWord: string;
  readingOrIpa: string;
  category: string; // e.g., "Consonant Articulation", "Vowel Length (長音)", "Pitch & Stress"
  observedIssue: string;
  actionableTip: string;
  severity: 'high' | 'medium' | 'low';
}

export interface AudioPhonemeIssue {
  word: string;
  phoneme_or_mora: string;
  observed_issue: string;
  how_to_fix: string;
  severity: 'high' | 'medium' | 'low';
}

export interface AudioCoachingFeedback {
  phoneme_issues: AudioPhonemeIssue[];
  rhythm_and_intonation_notes: string[];
  top_2_actionable_drills: string[];
  encouragement: string;
}

export type ShadowingMode = 'listen_repeat' | 'simultaneous';

export type ShadowingDifficulty = 'regular' | 'hard';

/**
 * Normalizes persisted or legacy shadowing difficulty values (`'easy'` -> `'regular'`, `'medium'` -> `'hard'`).
 */
export function normalizeShadowingDifficulty(raw: unknown): ShadowingDifficulty {
  if (raw === 'hard' || raw === 'medium') return 'hard';
  return 'regular';
}

export interface TranscribeWordConfidence {
  word?: string;
  probability?: number | null;
}

export interface TranscribePreviewResult {
  recognizedText: string;
  isSilent: boolean;
  durationSec: number;
  rmsDb: number;
  pauseCount: number;
  silenceRatio: number;
  pitchContour?: number[];
  f0StdSt?: number;
  wordConfidences?: Array<TranscribeWordConfidence | number>;
  meanConfidence?: number | null;
  difficulty?: ShadowingDifficulty;
  asrError?: string;
  chunkCount?: number;
}

export type AssessmentStatus =
  | 'scored'
  | 'no_speech'
  | 'too_short'
  | 'decode_error'
  | 'low_audio_quality'
  | 'hallucination_filtered';

export interface ShadowingAssessmentReport {
  id: string;
  videoId: string;
  videoTitle: string;
  channel?: string;
  language: LanguageCode;
  uiLocale?: UiLocale;
  segmentIds: string[];
  mode: ShadowingMode;
  createdAt: string;
  targetText: string;
  recognizedTranscript: string;
  overallScore: number;
  assessmentStatus?: AssessmentStatus | string;
  f0StdSt?: number | null;
  unplannedPauseCount?: number | null;
  repairCount?: number | null;
  isClipped?: boolean;
  durationLatencySec?: number | null;
  articulationRateValue?: number | null;
  dimensions: {
    contentAccuracy: number; // Objective lexical match (0-100)
    pronunciation: number;   // Acoustic & phonetic articulation score (0-100)
    fluency: number;         // Pacing, pause continuity & smoothness (0-100)
    prosody: number;         // Rhythm, stress timing / mora timing & intonation (0-100)
  };
  metrics: {
    speechRateValue: number;
    speechRateUnit: 'WPM' | 'Moras/min';
    targetRateValue: number;
    durationSec: number;
    targetDurationSec: number;
    omittedCount: number;
    substitutedCount: number;
    uncertainSttCount: number;
    f0StdSt?: number | null;
    unplannedPauseCount?: number | null;
    repairCount?: number | null;
    isClipped?: boolean;
    durationLatencySec?: number | null;
    articulationRateValue?: number | null;
  };
  scoreExplanation: string;
  wordDiff: DiffToken[];
  pronunciationFeedback: PhonemeFeedbackItem[];
  improvementSuggestions: string[];
  recommendedRetryText?: string;
  audioCoaching?: AudioCoachingFeedback;
  phoneme_issues?: AudioPhonemeIssue[];
  rhythm_and_intonation_notes?: string[];
  top_2_actionable_drills?: string[];
  encouragement?: string;
  coachingSource?: string;
  coachingStatus?: 'pending' | 'loading' | 'complete' | 'failed';
  coachingTier?: 'native_audio' | 'telemetry';
  coachingError?: string;
  audioDataUrl?: string;
  audioUrl?: string;
  recordingId?: string;
  pronunciationScore?: number;
  prosodyScore?: number;
  accuracyScore?: number;
  fluencyScore?: number;
  pitchContour?: number[];
  referencePitchContour?: number[];
  energyDb?: number;
  speechRateWpm?: number;
  isDemo?: boolean;
  difficulty?: ShadowingDifficulty;
  analysisMethod?: string;
  sessionKind?: HistorySessionKind;
  qaReport?: QaEvaluationReport;
}

export type ShadowingResult = ShadowingAssessmentReport;

export interface SavedVocabularyItem {
  id: string;
  word: string;
  lemma: string;
  language: LanguageCode;
  reading: string;
  romaji?: string;
  ipa?: string;
  pitchAccent?: string;
  partOfSpeech: string;
  contextualMeaning: string;
  dictionaryDefinitions: string[];
  sourceSentence: string;
  videoId: string;
  videoTitle: string;
  timestampSec: number;
  createdAt: string;
}
