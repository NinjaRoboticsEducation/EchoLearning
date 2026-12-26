import type { UiLocale } from '../types';

export const UI_LOCALES = ['en', 'ja', 'zh-Hant', 'zh-Hans'] as const satisfies readonly UiLocale[];

export const LOCALE_LABELS: Record<UiLocale, string> = {
  en: 'English',
  ja: '日本語',
  'zh-Hant': '繁體中文',
  'zh-Hans': '简体中文',
};

export interface AppTranslations {
  common: {
    refresh: string;
    close: string;
    cancel: string;
    on: string;
    off: string;
    english: string;
    japanese: string;
    all: string;
    jaBadge: string;
    enBadge: string;
    languageJaFull: string;
    languageEnFull: string;
  };
  nav: {
    skipToContent: string;
    mainNavAria: string;
    interfaceLangAria: string;
    studio: string;
    vocabulary: string;
    history: string;
    settings: string;
    geminiStatusBtn: string;
    apiKeyNeeded: string;
    geminiStatusAria: string;
  };
  geminiModal: {
    title: string;
    serverKeyStatusLabel: string;
    byokKeyStatusLabel: string;
    configuredServer: string;
    verifiedBrowser: string;
    notConfigured: string;
    serverSecurityDesc: string;
    byokSecurityDesc: string;
    modelRoutingTitle: string;
    youtubeAndCoaching: string;
    liveVoiceRec: string;
    dictionaryAndFurigana: string;
  };
  home: {
    title: string;
    descWeb: string;
    descExtension: string;
    urlLabel: string;
    urlPlaceholder: string;
    clearUrlAria: string;
    contentLangAria: string;
    jaContentBtn: string;
    enContentBtn: string;
    thinkingLabel: string;
    thinkingStandard: string;
    thinkingHigh: string;
    serverKeyWarning: string;
    checkingSqlite: string;
    checkingLibrary: string;
    invalidUrlError: string;
    failedGenerateError: string;
    generateBtn: string;
    savedTitle: string;
    linesCount: (count: number) => string;
    deleteMaterialAria: (title: string) => string;
    materialUnavailable: string;
    saveTranscriptError: string;
    saveWordError: string;
    removeWordError: string;
    removeReportError: string;
    attemptProgress: (attempt: number, maxAttempts: number, model: string) => string;
    attemptBusyRetrying: (
      attempt: number,
      maxAttempts: number,
      model: string,
      status: number
    ) => string;
    fallbackSwitchingNotice: (model: string) => string;
    fallbackExtractingCaptions: string;
    fallbackGeneratedBanner: (model: string) => string;
    fallbackNoCaptionsError: (model: string) => string;
    noCaptionsExtractedError: string;
    balancedUnavailableFallback: (model: string) => string;
    youtubeSubtitlesBadge: string;
    subtitleTierLabel: string;
    tierLocal: string;
    tierBalanced: string;
    tierHigh: string;
    tierLocalHint: string;
    tierBalancedHint: string;
    tierHighHint: string;
    noCaptionsHint: string;
    downgradeHighToBalanced: string;
    downgradeBalancedToLocal: string;
    balancedChunkProgress: (done: number, total: number, model: string) => string;
    localProcessingProgress: string;
    enableOfflineTranslator: string;
    offlineTranslatorDownloading: (pct: number) => string;
    offlineTranslatorReady: string;
  };
  activeBanner: {
    detectedTitle: string;
    fallbackVideoTitle: (id: string) => string;
    switchToActive: string;
    generateTranscript: string;
    syncPrompt: string;
    openInYouTube: string;
  };
  studio: {
    segmentsCount: (count: number) => string;
    drawerTabLabel: string;
    drawerOpenAria: string;
    drawerCloseAria: string;
    foldDrawer: string;
    interactiveQaBtn: string;
  };
  player: {
    prevSegment: string;
    nextSegment: string;
    play: string;
    pause: string;
    replay: string;
    loop: string;
    looping: string;
    playbackSpeedAria: string;
    muteVideo: string;
    unmuteVideo: string;
    muteVideoTitle: string;
    waitingForAd: string;
    offlineDemoAudio: string;
    synced: string;
    openInYouTube: string;
    stopRecording: string;
    recordingNow: string;
    simultaneousRecordingNow: string;
    recordingPaused: string;
    listeningToNative: string;
    requestingMic: string;
    finalizingTake: string;
    liveAsrWaiting: string;
    streamingPcm: string;
  };
  reader: {
    title: (count: number) => string;
    furiganaBtn: string;
    translationBtn: string;
    translatingNotice: string;
    translationUnavailableHint: string;
    autoSyncBtn: string;
    resetToActive: string;
    resetToActiveTitle: string;
    selectActiveOnly: string;
    selectAllSegments: string;
    includeSegmentAria: (num: number) => string;
    playingBadge: string;
    loopingBadge: string;
    editTitle: string;
    editingBtn: string;
    editBtn: string;
    loopBtn: string;
    shadowBtn: string;
    transcriptLineLabel: (langLabel: string) => string;
    startSecLabel: string;
    endSecLabel: string;
    emptyTextError: string;
    invalidTimeError: string;
    insertLineBelow: string;
    deleteLine: string;
    cancel: string;
    updating: string;
    saveCorrection: string;
  };
  shadowing: {
    title: string;
    descListenRepeat: string;
    descSimultaneous: string;
    modeListenRepeat: string;
    modeSimultaneous: string;
    simultaneousAdvisoryPrefix: string;
    simultaneousAdvisoryBody: string;
    selectedSentencesTarget: (count: number) => string;
    activeSentenceTarget: string;
    continuousScope: (count: number) => string;
    repTipTitle: (count: number) => string;
    repTipBodyPrefix: string;
    repTipBlindHighlight: string;
    repTipBodySuffix: string;
    dismissRepTipAria: string;
    requestingMic: string;
    listeningToNative: string;
    recordingPaused: string;
    finalizingWav: string;
    recordingSimultaneous: string;
    recordingVoice: string;
    playingSpanHint: (start: string, end: string) => string;
    skipListenRecordNow: string;
    videoEndedHint: string;
    liveGeminiBadge: string;
    streaming16kPcm: string;
    listeningForSpeech: string;
    micSetupBannerText: string;
    enableMicrophone: string;
    micDeniedError: string;
    micUnavailableError: string;
    recordAgain: string;
    recordYourself: string;
    nextSentence: string;
    recordImmediately: string;
    cancel: string;
    finishRecording: string;
    resumeRecording: string;
    pauseRecording: string;
    analyzeFailed: string;
    finalizeFailed: string;
    previewAria: string;
    previewHeading: string;
    liveAsrTag: string;
    audioReadyLabel: (durSec: string, rmsDb: string) => string;
    livePreviewPlaceholder: string;
    finalizingPreview: string;
    emptySpeechWithAudio: string;
    noSpeechDetected: string;
    analyzingResult: string;
    analyzeResult: string;
    playRecordedAudio: string;
    difficultyLabel: string;
    difficultyRegular: string;
    difficultyHard: string;
    difficultyRegularTag: string;
    difficultyHardTag: string;
    difficultyRegularDesc: string;
    difficultyHardDesc: string;
    modelDownloadTitleHard: string;
    modelDownloadDescHard: string;
    downloadAndActivate: string;
    downloadingModelProgress: (pct: number) => string;
    readyOfflineBadge: string;
    hfPermissionDenied: string;
    modelLoadFailed: string;
    localWhisperBadge: string;
    localWhisperPlaceholder: string;
    finalizingLocalWhisper: string;
    warmingUpSenseVoice: string;
    reportDifficultyRegular: string;
    reportDifficultyHard: string;
  };
  vocabulary: {
    filterAria: string;
    searchAria: string;
    listenAria: (word: string) => string;
    listenTitle: string;
    removeAria: (word: string) => string;
    removeTitle: string;
    exampleLabel: string;
    jumpTo: (ts: string) => string;
  };
  history: {
    sessionsLabel: string;
    avgScoreLabel: string;
    filterAria: string;
    modeListenRepeat: string;
    modeSimultaneous: string;
    deleteAria: (title: string) => string;
    deleteTitle: string;
    overall: string;
    content: string;
    pronunciation: string;
    fluency: string;
    prosody: string;
    qaBadge: string;
    qaOnlyMode: string;
  };
  settings: {
    strictLiteralTitle: string;
    strictLiteralDesc: string;
    strictLiteralBadgeOn: string;
    strictLiteralBadgeOff: string;
    strictLiteralToggleAria: string;
    backupFileLabel: string;
    generateBackup: string;
    restoreBackup: string;
    backupReadyCount: (vocab: number, mats: number, reports: number) => string;
    mergeBackup: string;
    backupMergedSqlite: string;
    backupMergedIdb: string;
    backupInvalidJson: string;
    backupReadError: string;
    backupGenerateError: string;
    backupSaveError: string;
    geminiApiLabel: string;
    configured: string;
    keyMissing: string;
    sqliteLabel: string;
    sqliteConnected: string;
    sqliteLocalCache: string;
    tailscaleAccess: string;
    tailscaleWebUi: string;
    tailscaleApiMcp: string;
    tailscaleHostname: string;
    tailscaleNeedSignIn: string;
    tailscaleNotInstalled: string;
    mcpAgents: string;
    copySnippetAria: string;
    updateSettingsError: string;
  };
  storageCard: {
    title: string;
    idbUsage: string;
    measuring: string;
    lessons: string;
    vocab: string;
    history: string;
    audioBlobs: string;
    cacheItems: string;
    localModelsLabel: string;
    clearing: string;
    clearCachesBtn: string;
    clearLocalModelsBtn: string;
    clearingLocalModels: string;
    clearedNotice: string;
    clearedLocalModelsNotice: string;
    backupDescPrefix: string;
    backupDescSuffix: string;
  };
  byok: {
    savedHint: (masked: string) => string;
    verificationFailed: string;
    hideKeyAria: string;
    showKeyAria: string;
    modelYoutube: string;
    modelSubtitleLite: string;
    modelLiveAsr: string;
    modelTranscribe: string;
    modelDictionary: string;
    modelTts: string;
  };
  micSetup: {
    title: string;
    subtitle: string;
    description: string;
    grantedTitle: string;
    grantedBody: string;
    closeTab: string;
    requestingBtn: string;
    allowMicBtn: string;
    deniedTitle: string;
    deniedFallback: string;
    privacyFooter: string;
  };
  qa: {
    tabShadowing: string;
    tabQa: string;
    title: string;
    launcherDesc: string;
    questionCountLabel: string;
    questionsPill: (count: number) => string;
    quotaNote: string;
    startBtn: string;
    generatingMsg: string;
    evaluatingMsg: string;
    replayQuestion: string;
    peekTranscript: string;
    listenContent: string;
    stopListening: string;
    scopeSummary: (start: string, end: string, segCount: number, qCount: number) => string;
    openMicSetup: string;
    permissionDeniedHint: string;
    voiceMode: string;
    typeAnswer: string;
    recordAnswer: string;
    stopAnswer: string;
    transcribing: string;
    liveListeningLabel: string;
    reviewVoiceHint: string;
    voiceTextareaAria: string;
    voicePlaceholder: string;
    textPlaceholder: string;
    nextBtn: string;
    finishBtn: string;
    retakeBtn: string;
    reportTitle: string;
    cloudBadge: string;
    localNanoBadge: string;
    textOnlyNormalizedNote: string;
    pillarComprehension: string;
    pillarAccuracy: string;
    pillarExpression: string;
    pillarFluency: string;
    statusStrong: string;
    statusPartial: string;
    statusMissed: string;
    yourAnswerLabel: string;
    noAnswerRecorded: string;
    modelAnswerLabel: string;
    micDeniedHint: string;
    generateError: string;
    evaluateError: string;
  };
}

export const TRANSLATIONS: Record<UiLocale, AppTranslations> = {
  en: {
    common: {
      refresh: 'Refresh',
      close: 'Close',
      cancel: 'Cancel',
      on: 'ON',
      off: 'OFF',
      english: 'English',
      japanese: 'Japanese',
      all: 'All',
      jaBadge: 'JA 日本語',
      enBadge: 'EN',
      languageJaFull: 'Japanese (日本語)',
      languageEnFull: 'English (EN)',
    },
    nav: {
      skipToContent: 'Skip to content',
      mainNavAria: 'Main navigation',
      interfaceLangAria: 'Interface language',
      studio: 'Practice Studio',
      vocabulary: 'Vocabulary',
      history: 'History',
      settings: 'Settings',
      geminiStatusBtn: 'Gemini Cloud',
      apiKeyNeeded: 'API Key Needed',
      geminiStatusAria: 'Gemini Cloud API status',
    },
    geminiModal: {
      title: 'Google AI Studio Gemini Configuration',
      serverKeyStatusLabel: 'Server API Key Status',
      byokKeyStatusLabel: 'BYOK API Key Status',
      configuredServer: 'Configured (Server Environment)',
      verifiedBrowser: 'Verified (Trusted Browser Storage)',
      notConfigured: 'Not Configured',
      serverSecurityDesc:
        'For security, API keys are loaded strictly server-side from GEMINI_API_KEY (or GOOGLE_API_KEY) via Google AI Studio Settings > Secrets or your local .env file, and are never entered in or exposed to the browser.',
      byokSecurityDesc:
        'Your Google Gemini API key is isolated strictly inside Chrome TRUSTED_CONTEXTS storage and connects directly to Google Gemini—never through any EchoLearning server.',
      modelRoutingTitle: 'Active Gemini Cloud Model Routing',
      youtubeAndCoaching: 'YouTube & Audio Coaching',
      liveVoiceRec: 'Live Voice Recognition',
      dictionaryAndFurigana: 'Dictionary & Furigana',
    },
    home: {
      title: 'Input the YouTube Link',
      descWeb:
        'Paste any public English or Japanese YouTube video link below and click Generate Learning Transcript. EchoLearning transcribes audio directly with Gemini, prepares Japanese Furigana, caches lessons in SQLite, and delivers real-time shadowing coaching.',
      descExtension:
        'Paste a YouTube link below or open a YouTube video in Chrome and click Generate Learning Transcript. Transcripts, Furigana, and acoustic scores run directly in your browser using your own Gemini API key.',
      urlLabel: 'YouTube link',
      urlPlaceholder: 'https://youtu.be/...',
      clearUrlAria: 'Clear URL',
      contentLangAria: 'Content language',
      jaContentBtn: 'Japanese Content (日本語)',
      enContentBtn: 'English Content',
      thinkingLabel: 'Analysis Depth:',
      thinkingStandard: 'Standard (gemini-4-hydrogen · Medium Thinking)',
      thinkingHigh: 'Deep Japanese / Complex Audio (gemini-4-hydrogen · High Thinking)',
      serverKeyWarning:
        'Server GEMINI_API_KEY is not configured. Add GEMINI_API_KEY under Google AI Studio Settings > Secrets (or .env locally) before importing new videos.',
      checkingSqlite: 'Checking SQLite cache & preparing Gemini YouTube analysis...',
      checkingLibrary: 'Checking local library & preparing Gemini YouTube analysis...',
      invalidUrlError:
        'Please enter a valid YouTube video URL (e.g., https://www.youtube.com/watch?v=...) or 11-character video ID.',
      failedGenerateError: 'Failed to generate transcript from YouTube video.',
      generateBtn: 'Generate Learning Transcript',
      savedTitle: 'Saved Shadowing Materials (Generate Now, Practice Later)',
      linesCount: (count) => `${count} lines`,
      deleteMaterialAria: (title) => `Delete saved material ${title}`,
      materialUnavailable: 'The original material is unavailable. You can still review this report.',
      saveTranscriptError: 'The transcript change could not be saved.',
      saveWordError: 'The word could not be saved.',
      removeWordError: 'The word could not be removed. Try again.',
      removeReportError: 'The report could not be removed. Try again.',
      attemptProgress: (attempt, maxAttempts, model) =>
        `Attempt ${attempt}/${maxAttempts} — Transcribing with ${model}...`,
      attemptBusyRetrying: (attempt, maxAttempts, model, status) =>
        `Attempt ${attempt}/${maxAttempts} — ${model} is busy (HTTP ${status}), retrying...`,
      fallbackSwitchingNotice: (model) =>
        `The ${model} model is currently unavailable after 4 attempts. Switching to script-generated YouTube subtitles...`,
      fallbackExtractingCaptions: 'Extracting script-generated YouTube subtitles...',
      fallbackGeneratedBanner: (model) =>
        `Generated using script-generated YouTube subtitles because ${model} was temporarily unavailable.`,
      fallbackNoCaptionsError: (model) =>
        `${model} is temporarily unavailable and no YouTube subtitles could be extracted for this video. Please try again shortly.`,
      noCaptionsExtractedError:
        'No YouTube subtitles could be extracted for this video. Try High Accuracy mode or open the video in a YouTube tab first.',
      balancedUnavailableFallback: (model) =>
        `${model} was temporarily unavailable after 4 attempts — switched to YouTube Subtitle (local offline).`,
      youtubeSubtitlesBadge: 'YouTube Subtitles',
      subtitleTierLabel: 'Subtitle Quality',
      tierLocal: 'Local',
      tierBalanced: 'Balanced',
      tierHigh: 'High Accuracy',
      tierLocalHint: '0 Gemini calls · YouTube captions + offline Furigana',
      tierBalancedHint: 'Default · Paragraph-window cleanup via gemini-3.5-flash-lite',
      tierHighHint: 'Full-video multimodal scan via gemini-4-hydrogen (medium thinking)',
      noCaptionsHint:
        'No YouTube captions detected for this video. High Accuracy mode is recommended.',
      downgradeHighToBalanced:
        'Quota reached on High Accuracy — stepped down to Balanced mode.',
      downgradeBalancedToLocal: 'Offline Mode · Quota Reached',
      balancedChunkProgress: (done, total, model) =>
        `Refining captions chunk ${done}/${total} with ${model}...`,
      localProcessingProgress: 'Processing captions locally (0 Gemini calls)...',
      enableOfflineTranslator: 'Enable Offline Translator',
      offlineTranslatorDownloading: (pct) => `Downloading translator pack (${pct}%)...`,
      offlineTranslatorReady: 'Offline translator enabled.',
    },
    activeBanner: {
      detectedTitle: 'Active YouTube Tab Detected',
      fallbackVideoTitle: (id) => `YouTube Video (${id})`,
      switchToActive: 'Switch to Active Video',
      generateTranscript: 'Generate Learning Transcript',
      syncPrompt: 'Open this lesson’s video in YouTube to sync playback.',
      openInYouTube: 'Open Video in YouTube',
    },
    studio: {
      segmentsCount: (count) => `${count} segments`,
      drawerTabLabel: 'AI Shadowing Practice',
      drawerOpenAria: 'Open AI Shadowing Practice drawer',
      drawerCloseAria: 'Fold AI Shadowing Practice drawer',
      foldDrawer: 'Fold',
      interactiveQaBtn: 'Interactive Q&A',
    },
    player: {
      prevSegment: 'Previous segment',
      nextSegment: 'Next segment',
      play: 'Play',
      pause: 'Pause',
      replay: 'Replay',
      loop: 'Loop',
      looping: 'Looping',
      playbackSpeedAria: 'Playback speed',
      muteVideo: 'Mute Video',
      unmuteVideo: 'Unmute Video',
      muteVideoTitle: 'Mute Video (For Quiet Shadowing)',
      waitingForAd: 'Waiting for YouTube ad...',
      offlineDemoAudio: 'Offline Demo Audio',
      synced: 'Synced',
      openInYouTube: 'Open Video in YouTube',
      stopRecording: 'Stop',
      recordingNow: 'Recording Your Voice (Gemini Live ASR)',
      simultaneousRecordingNow: 'Simultaneously Recording (Gemini Live ASR)',
      recordingPaused: 'Recording Paused',
      listeningToNative: 'Listening to Native Speaker',
      requestingMic: 'Requesting microphone...',
      finalizingTake: 'Finalizing transcript & audio...',
      liveAsrWaiting: 'Listening for speech...',
      streamingPcm: '16 kHz PCM',
    },
    reader: {
      title: (count) => `Transcript Reader (${count})`,
      furiganaBtn: '振り仮名 Furigana',
      translationBtn: 'Translation',
      translatingNotice: 'Translating...',
      translationUnavailableHint: 'No offline translation pack available yet.',
      autoSyncBtn: 'Auto-Sync',
      resetToActive: 'Reset to Active',
      resetToActiveTitle: 'Reset selection to only the currently active segment',
      selectActiveOnly: 'Select Active Only',
      selectAllSegments: 'Select All Segments',
      includeSegmentAria: (num) => `Include segment ${num} in continuous shadowing range`,
      playingBadge: 'Playing',
      loopingBadge: 'Looping',
      editTitle: 'Edit or correct this transcript line',
      editingBtn: 'Editing',
      editBtn: 'Edit',
      loopBtn: 'Loop',
      shadowBtn: 'Shadow',
      transcriptLineLabel: (langLabel) => `Transcript Line (${langLabel})`,
      startSecLabel: 'Start (s)',
      endSecLabel: 'End (s)',
      emptyTextError: 'Transcript text cannot be empty.',
      invalidTimeError: 'End time must be greater than start time (and both >= 0).',
      insertLineBelow: 'Insert Line Below',
      deleteLine: 'Delete Line',
      cancel: 'Cancel',
      updating: 'Updating...',
      saveCorrection: 'Save Correction',
    },
    shadowing: {
      title: 'AI Shadowing Practice',
      descListenRepeat: 'Listen to the segment, auto-pause, then record your repetition.',
      descSimultaneous:
        'Video plays continuously without pausing. Wear headphones so your mic captures only your voice.',
      modeListenRepeat: 'Listen and repeat',
      modeSimultaneous: 'Simultaneous',
      simultaneousAdvisoryPrefix: 'Continuous Simultaneous Mode:',
      simultaneousAdvisoryBody: 'Wear headphones so your mic captures only your voice.',
      selectedSentencesTarget: (count) => `Selected Sentences Target (${count} sentences)`,
      activeSentenceTarget: 'Active Sentence Target',
      continuousScope: (count) => `Continuous Scope (${count} Segments)`,
      repTipTitle: (count) => `Tip (${count} takes on this selection):`,
      repTipBodyPrefix: 'Pronunciation gains often plateau after 4–5 repetitions on the same clip. Try',
      repTipBlindHighlight: 'blind shadowing',
      repTipBodySuffix: '(look away from the transcript) or advance to the next sentences!',
      dismissRepTipAria: 'Dismiss repetition tip',
      requestingMic: 'Requesting microphone access...',
      listeningToNative: 'Listening to Native Speaker (mic starts at pause)',
      recordingPaused: 'Recording Paused',
      finalizingWav: 'Finalizing 16 kHz WAV & syncing Gemini Live transcript...',
      recordingSimultaneous: 'Simultaneously Recording (Gemini Live ASR)',
      recordingVoice: 'Recording Your Voice (Gemini Live ASR)',
      playingSpanHint: (start, end) =>
        `Playing ${start} – ${end} · mic starts automatically when video stops`,
      skipListenRecordNow: 'Skip Listen & Record Now',
      videoEndedHint: 'Video ended — finish speaking and click Finish Recording',
      liveGeminiBadge: 'Live Gemini Recognition',
      streaming16kPcm: 'Streaming 16 kHz PCM',
      listeningForSpeech: 'Listening for speech...',
      micSetupBannerText:
        'Allow microphone access once in a Chrome tab for reliable Side Panel recording.',
      enableMicrophone: 'Enable Microphone',
      micDeniedError:
        'Microphone access was denied. Please allow microphone permissions in your browser address bar or Chrome Mic Setup tab.',
      micUnavailableError:
        'No microphone was detected or audio capture failed. Check your microphone connection and try again.',
      recordAgain: 'Record Again',
      recordYourself: 'Record Yourself',
      nextSentence: 'Next Sentence',
      recordImmediately: 'Record Immediately',
      cancel: 'Cancel',
      finishRecording: 'Finish Recording',
      resumeRecording: 'Resume Recording',
      pauseRecording: 'Pause Recording',
      analyzeFailed: 'Failed to analyze shadowing performance.',
      finalizeFailed: 'Could not finalize or transcribe recorded audio.',
      previewAria: 'AI Recognized Speech Preview',
      previewHeading: 'AI Recognized Speech:',
      liveAsrTag: 'Gemini Live ASR',
      audioReadyLabel: (durSec, rmsDb) => `Audio Ready · ${durSec}s · ${rmsDb} dBFS`,
      livePreviewPlaceholder: 'Listening and transcribing your speech in real time with Gemini Live...',
      finalizingPreview: 'Finalizing your recording and Gemini Live transcript...',
      emptySpeechWithAudio:
        'Audio was recorded clearly, but speech recognition returned empty text — you can still click Analyze Shadowing Result or Record Again.',
      noSpeechDetected:
        'No clear speech detected in recording — please check your microphone or record again.',
      analyzingResult: 'Analyzing Shadowing Result...',
      analyzeResult: 'Analyze Shadowing Result',
      playRecordedAudio: 'Play Recorded Audio',
      difficultyLabel: 'Difficulty Mode',
      difficultyRegular: 'Regular',
      difficultyHard: 'Hard',
      difficultyRegularTag: 'Live AI · Supportive',
      difficultyHardTag: 'SenseVoice INT8 · Honest',
      difficultyRegularDesc:
        'Gemini Live streams captions in real time and smooths minor slips for fluency (with optional Strict Literal pass).',
      difficultyHardDesc:
        'Local SenseVoice-Small (INT8) runs privately in Chrome (WebGPU/WASM) with literal woitn decoding and CTC word confidence.',
      modelDownloadTitleHard: 'One-Time SenseVoice-Small Download (~230 MB)',
      modelDownloadDescHard:
        'Runs 100% privately in your browser via WebGPU/WASM and works offline after caching.',
      downloadAndActivate: 'Download & Activate',
      downloadingModelProgress: (pct) => `Downloading local AI model… ${pct}%`,
      readyOfflineBadge: 'Ready Offline',
      hfPermissionDenied: 'Permission to download model weights from Hugging Face was declined.',
      modelLoadFailed: 'Failed to download or initialize local AI model.',
      localWhisperBadge: 'SenseVoice-Small (Offline)',
      localWhisperPlaceholder: 'Transcribing locally in Chrome (~1.8s)...',
      finalizingLocalWhisper: 'Running SenseVoice CTC pass with word confidences...',
      warmingUpSenseVoice: 'Warming up SenseVoice...',
      reportDifficultyRegular: 'Regular · Gemini Live',
      reportDifficultyHard: 'Hard · SenseVoice INT8',
    },
    vocabulary: {
      filterAria: 'Filter vocabulary by language',
      searchAria: 'Search saved vocabulary',
      listenAria: (word) => `Listen to ${word}`,
      listenTitle: 'Listen to pronunciation',
      removeAria: (word) => `Remove ${word} from Vault`,
      removeTitle: 'Remove from Vault',
      exampleLabel: 'Example',
      jumpTo: (ts) => `Jump to ${ts}`,
    },
    history: {
      sessionsLabel: 'Sessions',
      avgScoreLabel: 'Avg Score',
      filterAria: 'Filter history by language',
      modeListenRepeat: 'Listen-Then-Repeat',
      modeSimultaneous: 'Simultaneous',
      deleteAria: (title) => `Delete report for ${title}`,
      deleteTitle: 'Delete session report',
      overall: 'Overall',
      content: 'Content',
      pronunciation: 'Pronunc.',
      fluency: 'Fluency',
      prosody: 'Prosody',
      qaBadge: 'Q&A',
      qaOnlyMode: 'Interactive Q&A',
    },
    settings: {
      strictLiteralTitle: 'Strict Literal Recognition',
      strictLiteralDesc:
        'Keeps real-time Live ASR while speaking, then runs a zero-autocorrection literal audio pass for honest shadowing scoring.',
      strictLiteralBadgeOn: 'Literal Pass Active',
      strictLiteralBadgeOff: 'Live Stream Only',
      strictLiteralToggleAria: 'Toggle Strict Literal Recognition',
      backupFileLabel: 'Backup JSON',
      generateBackup: 'Generate backup',
      restoreBackup: 'Restore backup',
      backupReadyCount: (vocab, mats, reports) =>
        `${vocab} words, ${mats} materials, ${reports} reports ready to merge.`,
      mergeBackup: 'Merge backup',
      backupMergedSqlite: 'Backup merged into local SQLite vault.',
      backupMergedIdb: 'Backup merged into local IndexedDB library.',
      backupInvalidJson: 'Choose a valid JSON backup.',
      backupReadError: 'Unable to read the backup.',
      backupGenerateError: 'The backup could not be generated.',
      backupSaveError: 'The backup could not be saved.',
      geminiApiLabel: 'Gemini API:',
      configured: 'Configured',
      keyMissing: 'Key Missing',
      sqliteLabel: 'SQLite:',
      sqliteConnected: 'Connected',
      sqliteLocalCache: 'Local Cache',
      tailscaleAccess: 'Tailscale access',
      tailscaleWebUi: 'Web UI:',
      tailscaleApiMcp: 'API & MCP:',
      tailscaleHostname: 'Hostname:',
      tailscaleNeedSignIn: 'Tailscale installed — sign in / start Tailscale to view your 100.x.y.z IP.',
      tailscaleNotInstalled:
        'Tailscale CLI not detected on this Mac. Install Tailscale for private mobile access.',
      mcpAgents: 'MCP agents',
      copySnippetAria: 'Copy MCP snippet',
      updateSettingsError: 'Could not update system settings.',
    },
    storageCard: {
      title: 'Local Browser Storage & Backup',
      idbUsage: 'IndexedDB Usage',
      measuring: 'Measuring...',
      lessons: 'Lessons:',
      vocab: 'Vocab:',
      history: 'History:',
      audioBlobs: 'Audio Blobs:',
      cacheItems: 'Cache Items:',
      localModelsLabel: 'Local AI Models:',
      clearing: 'Clearing...',
      clearCachesBtn: 'Clear TTS & Dictionary Cache',
      clearLocalModelsBtn: 'Clear Local AI Models',
      clearingLocalModels: 'Clearing Local AI Models...',
      clearedNotice: 'Cleared TTS & dictionary caches (lessons, vocabulary, and history preserved).',
      clearedLocalModelsNotice: 'Cleared cached local SenseVoice / legacy ONNX models.',
      backupDescPrefix: 'Export or restore your lessons, vocabulary, and practice reports as a',
      backupDescSuffix: 'JSON backup (100% compatible with the EchoLearning Web App).',
    },
    byok: {
      savedHint: (masked) => `Saved (${masked})`,
      verificationFailed: 'Key verification failed.',
      hideKeyAria: 'Hide API key',
      showKeyAria: 'Show API key',
      modelYoutube: 'Transcript & Coaching',
      modelSubtitleLite: 'Balanced Subtitles & Q&A',
      modelLiveAsr: 'Live Streaming ASR',
      modelTranscribe: 'Batch Transcription',
      modelDictionary: 'Dictionary Lookup',
      modelTts: 'Pronunciation TTS',
    },
    micSetup: {
      title: 'Enable Microphone for EchoLearning',
      subtitle: 'One-time Chrome Side Panel permission setup',
      description:
        'Chrome sometimes hides microphone permission popups inside the Side Panel. Granting access once in this tab unlocks voice recording for your EchoLearning Side Panel.',
      grantedTitle: 'Microphone access granted!',
      grantedBody: 'You can return to the EchoLearning Side Panel and start shadowing.',
      closeTab: 'Close Tab',
      requestingBtn: 'Waiting for Chrome permission...',
      allowMicBtn: 'Allow Microphone',
      deniedTitle: 'Permission blocked or dismissed',
      deniedFallback:
        'Click the site-settings icon in Chrome’s address bar, set Microphone to Allow, and try again.',
      privacyFooter:
        'Audio is captured only while you press Record and stays on-device unless you use your own Gemini API key for transcription/coaching.',
    },
    qa: {
      tabShadowing: 'Shadowing Report',
      tabQa: 'Q&A Report',
      title: 'Interactive Q&A',
      launcherDesc:
        'Check your comprehension across the full video with topic-spanning questions answered by voice or text.',
      questionCountLabel: 'Number of questions',
      questionsPill: (count) => `${count} Qs`,
      quotaNote: 'Uses ≤ 2 Gemini text calls (or 0 with offline Gemini Nano).',
      startBtn: 'Start Interactive Q&A',
      generatingMsg: 'Building topic-spanning questions...',
      evaluatingMsg: 'Evaluating all answers...',
      replayQuestion: 'Replay Question',
      peekTranscript: 'Peek at Transcript',
      listenContent: 'Listen to the content',
      stopListening: 'Stop listening',
      scopeSummary: (start, end, segCount, qCount) =>
        `Scope: ${start} – ${end} (${segCount} ${segCount === 1 ? 'sentence' : 'sentences'}) · ${qCount} ${qCount === 1 ? 'question' : 'questions'}`,
      openMicSetup: 'Open Mic Setup',
      permissionDeniedHint:
        'Microphone permission is blocked. Open Mic Setup to allow access, or switch to Type Answer.',
      voiceMode: 'Voice',
      typeAnswer: 'Type Answer',
      recordAnswer: 'Record Answer',
      stopAnswer: 'Stop Recording',
      transcribing: 'Transcribing...',
      liveListeningLabel: 'Live transcribing...',
      reviewVoiceHint: 'Review or edit your recognized answer below before continuing.',
      voiceTextareaAria: 'Recognized voice answer',
      voicePlaceholder: 'Press Record and answer in your own words.',
      textPlaceholder: 'Type your answer here...',
      nextBtn: 'Next',
      finishBtn: 'Finish & Evaluate',
      retakeBtn: 'Retake Q&A',
      reportTitle: 'Q&A Evaluation Report',
      cloudBadge: 'Cloud Lite',
      localNanoBadge: 'Local Nano',
      textOnlyNormalizedNote:
        'Text-only session: Confidence & Fluency marked N/A and remaining weights re-normalized to 100%.',
      pillarComprehension: 'Comprehension',
      pillarAccuracy: 'Accuracy',
      pillarExpression: 'Expression',
      pillarFluency: 'Fluency',
      statusStrong: 'Strong',
      statusPartial: 'Partial',
      statusMissed: 'Missed',
      yourAnswerLabel: 'Your Answer',
      noAnswerRecorded: '(No answer recorded)',
      modelAnswerLabel: 'Model Answer',
      micDeniedHint: 'Microphone unavailable. Switched to Type Answer mode.',
      generateError: 'Failed to generate Q&A questions.',
      evaluateError: 'Failed to evaluate Q&A answers.',
    },
  },

  ja: {
    common: {
      refresh: '更新',
      close: '閉じる',
      cancel: 'キャンセル',
      on: 'オン',
      off: 'オフ',
      english: '英語',
      japanese: '日本語',
      all: 'すべて',
      jaBadge: 'JA 日本語',
      enBadge: 'EN 英語',
      languageJaFull: '日本語 (JA)',
      languageEnFull: '英語 (EN)',
    },
    nav: {
      skipToContent: 'メインコンテンツへ移動',
      mainNavAria: 'メインナビゲーション',
      interfaceLangAria: '表示言語',
      studio: '練習スタジオ',
      vocabulary: '単語帳',
      history: '履歴',
      settings: '設定',
      geminiStatusBtn: 'Gemini 状態',
      apiKeyNeeded: 'API キー未設定',
      geminiStatusAria: 'Gemini Cloud API の設定状態',
    },
    geminiModal: {
      title: 'Google AI Studio Gemini 設定状況',
      serverKeyStatusLabel: 'サーバー API キー状態',
      byokKeyStatusLabel: 'BYOK API キー状態',
      configuredServer: '設定済み（サーバー環境）',
      verifiedBrowser: '検証済み（Chrome 安全ストレージ）',
      notConfigured: '未設定',
      serverSecurityDesc:
        'セキュリティのため、API キーはサーバー側の環境変数 GEMINI_API_KEY（または GOOGLE_API_KEY）やローカル .env ファイルから読み込まれ、ブラウザへは一切公開されません。',
      byokSecurityDesc:
        'Google Gemini API キーは Chrome の TRUSTED_CONTEXTS ストレージ内に厳重に隔離保存され、EchoLearning サーバーを経由せず Google Gemini へ直接接続します。',
      modelRoutingTitle: '使用中の Gemini Cloud モデル',
      youtubeAndCoaching: 'YouTube 解析・発音指導',
      liveVoiceRec: 'リアルタイム音声認識',
      dictionaryAndFurigana: '辞書・振り仮名生成',
    },
    home: {
      title: 'YouTube リンクを入力',
      descWeb:
        '英語または日本語の YouTube 動画リンクを貼り付けて「練習用字幕を作成」を押してください。Gemini による音声文字起こし、振り仮名生成、SQLite 保存、リアルタイム発音指導を利用できます。',
      descExtension:
        '下に YouTube リンクを貼り付けるか、Chrome で YouTube 動画を開いて「練習用字幕を作成」を押してください。ご自身の Gemini API キーを使い、ブラウザ内で直接字幕・振り仮名・音響評価を実行します。',
      urlLabel: 'YouTube リンク',
      urlPlaceholder: 'https://youtu.be/...',
      clearUrlAria: 'URL をクリア',
      contentLangAria: '動画の言語',
      jaContentBtn: '日本語コンテンツ',
      enContentBtn: '英語コンテンツ',
      thinkingLabel: '解析レベル:',
      thinkingStandard: '標準 (gemini-4-hydrogen · 中程度思考)',
      thinkingHigh: '高精度・難解な音声 (gemini-4-hydrogen · 高思考)',
      serverKeyWarning:
        'サーバー側の GEMINI_API_KEY が未設定です。新しい動画を読み込む前に、環境設定または .env にキーを設定してください。',
      checkingSqlite: 'SQLite キャッシュを確認し、Gemini YouTube 解析を準備中…',
      checkingLibrary: 'ローカルライブラリを確認し、Gemini YouTube 解析を準備中…',
      invalidUrlError:
        '有効な YouTube 動画 URL（例: https://www.youtube.com/watch?v=...）または 11 文字の動画 ID を入力してください。',
      failedGenerateError: 'YouTube 動画から練習用字幕を作成できませんでした。',
      generateBtn: '練習用字幕を作成',
      savedTitle: '保存済み教材ライブラリ（後で練習）',
      linesCount: (count) => `${count} 文`,
      deleteMaterialAria: (title) => `保存済み教材「${title}」を削除`,
      materialUnavailable: '元の教材データは見つかりませんが、この診断レポートは引き続き閲覧できます。',
      saveTranscriptError: '字幕の変更を保存できませんでした。',
      saveWordError: '単語を保存できませんでした。',
      removeWordError: '単語を削除できませんでした。もう一度お試しください。',
      removeReportError: 'レポートを削除できませんでした。もう一度お試しください。',
      attemptProgress: (attempt, maxAttempts, model) =>
        `試行 ${attempt}/${maxAttempts} — ${model} で文字起こし中…`,
      attemptBusyRetrying: (attempt, maxAttempts, model, status) =>
        `試行 ${attempt}/${maxAttempts} — ${model} が混雑しています（HTTP ${status}）。再試行中…`,
      fallbackSwitchingNotice: (model) =>
        `${model} モデルが 4 回の試行後も利用できないため、スクリプト抽出の YouTube 字幕へ切り替えています…`,
      fallbackExtractingCaptions: 'YouTube 字幕データを取得・整形しています…',
      fallbackGeneratedBanner: (model) =>
        `${model} が一時的に利用できなかったため、スクリプトで取得した YouTube 字幕を使用して作成しました。`,
      fallbackNoCaptionsError: (model) =>
        `${model} が一時的に利用できず、この動画の YouTube 字幕も取得できませんでした。しばらくしてからもう一度お試しください。`,
      noCaptionsExtractedError:
        'この動画から YouTube 字幕を取得できませんでした。「高精度」モードを試すか、YouTube タブで動画を開いてください。',
      balancedUnavailableFallback: (model) =>
        `${model} が 4 回の試行後も混雑していたため、YouTube 字幕（ローカルオフライン）に切り替えました。`,
      youtubeSubtitlesBadge: 'YouTube 字幕',
      subtitleTierLabel: '字幕生成モード',
      tierLocal: 'ローカル',
      tierBalanced: 'バランス',
      tierHigh: '高精度',
      tierLocalHint: 'Gemini API 0 回・YouTube 字幕＋オフライン振り仮名',
      tierBalancedHint: '標準・gemini-3.5-flash-lite による段落単位補正',
      tierHighHint: 'gemini-4-hydrogen による動画全体の音声解析（中程度思考）',
      noCaptionsHint:
        'この動画には利用可能な YouTube 字幕が見つかりませんでした。「高精度」モードをおすすめします。',
      downgradeHighToBalanced:
        '高精度枠の上限に達したため、「バランス」モードに切り替えました。',
      downgradeBalancedToLocal: 'オフラインモード · クォータ上限',
      balancedChunkProgress: (done, total, model) =>
        `${model} で字幕チャンク ${done}/${total} を補正中…`,
      localProcessingProgress: '字幕をローカルで処理中（Gemini 通信 0 回）…',
      enableOfflineTranslator: 'オフライン翻訳を有効化',
      offlineTranslatorDownloading: (pct) => `翻訳パックをダウンロード中 (${pct}%)…`,
      offlineTranslatorReady: 'オフライン翻訳を有効にしました。',
    },
    activeBanner: {
      detectedTitle: '開いている YouTube タブを検出',
      fallbackVideoTitle: (id) => `YouTube 動画 (${id})`,
      switchToActive: 'この動画に切り替える',
      generateTranscript: '練習用字幕を作成',
      syncPrompt: '再生を同期するには、この教材の動画を YouTube で開いてください。',
      openInYouTube: 'YouTube で動画を開く',
    },
    studio: {
      segmentsCount: (count) => `${count} セグメント`,
      drawerTabLabel: 'AI シャドーイング練習',
      drawerOpenAria: 'AI シャドーイング練習パネルを開く',
      drawerCloseAria: 'AI シャドーイング練習パネルを閉じる',
      foldDrawer: '閉じる',
      interactiveQaBtn: '理解度 Q&A',
    },
    player: {
      prevSegment: '前のセグメント',
      nextSegment: '次のセグメント',
      play: '再生',
      pause: '一時停止',
      replay: 'リプレイ',
      loop: 'ループ',
      looping: 'ループ中',
      playbackSpeedAria: '再生速度',
      muteVideo: 'ミュート解除',
      unmuteVideo: '動画をミュート',
      muteVideoTitle: '動画をミュート（静かなシャドーイング用）',
      waitingForAd: 'YouTube 広告の終了を待機中…',
      offlineDemoAudio: 'オフラインデモ音声',
      synced: '同期中',
      openInYouTube: 'YouTube で動画を開く',
      stopRecording: '停止',
      recordingNow: '録音中（Gemini Live ASR）',
      simultaneousRecordingNow: '同時シャドーイング録音中（Gemini Live ASR）',
      recordingPaused: '録音一時停止中',
      listeningToNative: 'お手本音声を再生中',
      requestingMic: 'マイク権限を確認中…',
      finalizingTake: '音声と認識結果を確定中…',
      liveAsrWaiting: '発話を待機中…',
      streamingPcm: '16 kHz PCM',
    },
    reader: {
      title: (count) => `字幕リーダー (${count})`,
      furiganaBtn: '振り仮名',
      translationBtn: '翻訳',
      translatingNotice: '翻訳中…',
      translationUnavailableHint: 'オフライン翻訳パックはまだ利用できません。',
      autoSyncBtn: '自動追従',
      resetToActive: '再生行のみに戻す',
      resetToActiveTitle: '選択範囲を現在再生中の1文のみに戻す',
      selectActiveOnly: '現在の文のみ選択',
      selectAllSegments: 'すべての文を選択',
      includeSegmentAria: (num) => `第 ${num} 文を連続練習範囲に含める`,
      playingBadge: '再生中',
      loopingBadge: 'ループ中',
      editTitle: 'この字幕行を編集・修正',
      editingBtn: '編集中',
      editBtn: '編集',
      loopBtn: 'ループ',
      shadowBtn: '練習',
      transcriptLineLabel: (langLabel) => `字幕テキスト（${langLabel}）`,
      startSecLabel: '開始 (秒)',
      endSecLabel: '終了 (秒)',
      emptyTextError: '字幕テキストは空にできません。',
      invalidTimeError: '終了時間は開始時間より大きくし、両方 0 以上にしてください。',
      insertLineBelow: '下に行を追加',
      deleteLine: 'この行を削除',
      cancel: 'キャンセル',
      updating: '更新中…',
      saveCorrection: '修正を保存',
    },
    shadowing: {
      title: 'AI シャドーイング練習',
      descListenRepeat: 'お手本を聴いて自動一時停止したあと、自分の声を録音します。',
      descSimultaneous:
        '動画を一時停止せず連続再生します。マイクにお手本が入らないようイヤホンをご使用ください。',
      modeListenRepeat: 'リッスン＆リピート',
      modeSimultaneous: '同時シャドーイング',
      simultaneousAdvisoryPrefix: '連続同時モード：',
      simultaneousAdvisoryBody: '自分の声だけを明瞭に録音するためイヤホンを着用してください。',
      selectedSentencesTarget: (count) => `選択中の練習範囲（${count} 文）`,
      activeSentenceTarget: '現在の練習文',
      continuousScope: (count) => `連続範囲（${count} セグメント）`,
      repTipTitle: (count) => `ヒント（この範囲で ${count} 回練習済み）：`,
      repTipBodyPrefix: '同じ箇所を 4〜5 回繰り返すと効果が頭打ちになることがあります。',
      repTipBlindHighlight: 'ブラインド・シャドーイング',
      repTipBodySuffix: '（字幕を見ずに発話）や次の文へ進むのもおすすめです。',
      dismissRepTipAria: 'ヒントを閉じる',
      requestingMic: 'マイクへのアクセスを要求中…',
      listeningToNative: 'お手本音声を再生中（停止後に自動で録音開始）',
      recordingPaused: '録音を一時停止中',
      finalizingWav: '16 kHz WAV 生成と Gemini Live 認識を確定中…',
      recordingSimultaneous: '同時録音中（Gemini Live ASR）',
      recordingVoice: '音声を録音中（Gemini Live ASR）',
      playingSpanHint: (start, end) =>
        `${start} – ${end} を再生中 · 再生終了後に自動でマイク録音が開始します`,
      skipListenRecordNow: '再生をスキップして今すぐ録音',
      videoEndedHint: '動画が終了しました — 発話を終えたら「録音完了」を押してください',
      liveGeminiBadge: 'Gemini リアルタイム認識',
      streaming16kPcm: '16 kHz PCM 送信中',
      listeningForSpeech: '発話を聞き取っています…',
      micSetupBannerText:
        'サイドパネルで安定して録音するため、一度 Chrome タブでマイク許可を有効にしてください。',
      enableMicrophone: 'マイクを有効にする',
      micDeniedError:
        'マイクへのアクセスが拒否されました。ブラウザのアドレスバーまたはマイク設定タブからアクセスを許可してください。',
      micUnavailableError:
        'マイクが検出されないか録音を開始できませんでした。マイクの接続を確認してもう一度お試しください。',
      recordAgain: 'もう一度録音',
      recordYourself: '録音を開始',
      nextSentence: '次の文へ',
      recordImmediately: 'すぐ録音する',
      cancel: 'キャンセル',
      finishRecording: '録音完了',
      resumeRecording: '録音再開',
      pauseRecording: '一時停止',
      analyzeFailed: 'シャドーイング評価の解析に失敗しました。',
      finalizeFailed: '録音データの確定または文字起こしに失敗しました。',
      previewAria: 'AI 音声認識プレビュー',
      previewHeading: 'AI 音声認識結果：',
      liveAsrTag: 'Gemini Live ASR',
      audioReadyLabel: (durSec, rmsDb) => `録音完了 · ${durSec}秒 · ${rmsDb} dBFS`,
      livePreviewPlaceholder: 'Gemini Live で発話をリアルタイム文字起こししています…',
      finalizingPreview: '録音音声と文字起こし結果を確定しています…',
      emptySpeechWithAudio:
        '音声は録音されましたが、認識テキストが空でした。このまま「結果を分析する」か「もう一度録音」を選べます。',
      noSpeechDetected:
        '明瞭な音声が検出されませんでした。マイクを確認してもう一度録音してください。',
      analyzingResult: '発音・韻律を分析中…',
      analyzeResult: '結果を分析する',
      playRecordedAudio: '自分の録音を再生',
      difficultyLabel: '難易度モード',
      difficultyRegular: 'レギュラー',
      difficultyHard: 'ハード',
      difficultyRegularTag: 'Live AI · サポート',
      difficultyHardTag: 'SenseVoice INT8 · 正直',
      difficultyRegularDesc:
        'Gemini Live がリアルタイム字幕を表示し、軽い言い淀みを補いながら流暢さを育てます（厳格文字起こしパス対応）。',
      difficultyHardDesc:
        'ローカル SenseVoice-Small (INT8) が Chrome 内で動作し、woitn 原文デコードと CTC 語句信頼度を返します。',
      modelDownloadTitleHard: '初回 SenseVoice-Small ダウンロード（約 230 MB）',
      modelDownloadDescHard:
        'ブラウザ内で WebGPU/WASM により 100% 完結し、キャッシュ後はオフラインで動作します。',
      downloadAndActivate: 'ダウンロードして有効化',
      downloadingModelProgress: (pct) => `ローカル AI モデルをダウンロード中… ${pct}%`,
      readyOfflineBadge: 'オフライン対応済み',
      hfPermissionDenied: 'Hugging Face からのモデル取得権限が許可されませんでした。',
      modelLoadFailed: 'ローカル AI モデルの読み込みに失敗しました。',
      localWhisperBadge: 'SenseVoice-Small（オフライン）',
      localWhisperPlaceholder: 'Chrome 内で約1.8秒ごとにローカル文字起こし中…',
      finalizingLocalWhisper: 'SenseVoice CTC 解析（語句信頼度付き）を実行中…',
      warmingUpSenseVoice: 'SenseVoice を準備中…',
      reportDifficultyRegular: 'レギュラー · Gemini Live',
      reportDifficultyHard: 'ハード · SenseVoice INT8',
    },
    vocabulary: {
      filterAria: '言語で単語を絞り込む',
      searchAria: '保存した単語を検索',
      listenAria: (word) => `「${word}」の発音を聞く`,
      listenTitle: '発音を聞く',
      removeAria: (word) => `「${word}」を単語帳から削除`,
      removeTitle: '単語帳から削除',
      exampleLabel: '例文',
      jumpTo: (ts) => `${ts} へ移動`,
    },
    history: {
      sessionsLabel: '練習回数',
      avgScoreLabel: '平均スコア',
      filterAria: '言語で履歴を絞り込む',
      modeListenRepeat: 'リッスン＆リピート',
      modeSimultaneous: '同時シャドーイング',
      deleteAria: (title) => `「${title}」のレポートを削除`,
      deleteTitle: 'セッション履歴を削除',
      overall: '総合',
      content: '内容',
      pronunciation: '発音',
      fluency: '流暢さ',
      prosody: '韻律',
      qaBadge: 'Q&A',
      qaOnlyMode: '理解度 Q&A',
    },
    settings: {
      strictLiteralTitle: '厳密リテラル音声認識',
      strictLiteralDesc:
        '録音中はリアルタイム Live ASR を表示し、停止後に自動補正なしの厳密音声パス（temperature 0）で再認識して正直な発音評価を行います。',
      strictLiteralBadgeOn: '厳密チェック有効',
      strictLiteralBadgeOff: 'ライブ認識のみ',
      strictLiteralToggleAria: '厳密リテラル音声認識を切り替え',
      backupFileLabel: 'バックアップ JSON',
      generateBackup: 'バックアップ作成',
      restoreBackup: 'バックアップ復元',
      backupReadyCount: (vocab, mats, reports) =>
        `単語 ${vocab} 件・教材 ${mats} 件・履歴 ${reports} 件を結合できます。`,
      mergeBackup: 'データを結合',
      backupMergedSqlite: 'バックアップをローカル SQLite に結合しました。',
      backupMergedIdb: 'バックアップをローカル IndexedDB に結合しました。',
      backupInvalidJson: '有効な JSON バックアップファイルを選択してください。',
      backupReadError: 'バックアップファイルを読み込めませんでした。',
      backupGenerateError: 'バックアップを作成できませんでした。',
      backupSaveError: 'バックアップを保存できませんでした。',
      geminiApiLabel: 'Gemini API:',
      configured: '設定済み',
      keyMissing: 'キー未設定',
      sqliteLabel: 'SQLite:',
      sqliteConnected: '接続済み',
      sqliteLocalCache: 'ローカルキャッシュ',
      tailscaleAccess: 'Tailscale リモートアクセス',
      tailscaleWebUi: 'Web UI:',
      tailscaleApiMcp: 'API & MCP:',
      tailscaleHostname: 'ホスト名:',
      tailscaleNeedSignIn: 'Tailscale は導入済みです — ログイン／起動すると 100.x.y.z の IP が表示されます。',
      tailscaleNotInstalled:
        'この Mac で Tailscale CLI が検出されませんでした。モバイル連携には Tailscale をインストールしてください。',
      mcpAgents: 'MCP エージェント連携',
      copySnippetAria: 'MCP 設定をコピー',
      updateSettingsError: 'システム設定を更新できませんでした。',
    },
    storageCard: {
      title: 'ローカルストレージ＆バックアップ',
      idbUsage: 'IndexedDB 使用量',
      measuring: '計測中…',
      lessons: '教材:',
      vocab: '単語:',
      history: '履歴:',
      audioBlobs: '録音音声:',
      cacheItems: 'キャッシュ:',
      localModelsLabel: 'ローカル AI モデル:',
      clearing: '削除中…',
      clearCachesBtn: 'TTS・辞書キャッシュを削除',
      clearLocalModelsBtn: 'ローカル AI モデルを削除',
      clearingLocalModels: 'ローカル AI モデルを削除中…',
      clearedNotice: 'TTS・辞書キャッシュを削除しました（教材・単語帳・履歴は保持されます）。',
      clearedLocalModelsNotice: 'キャッシュ済みローカル SenseVoice・旧モデルを削除しました。',
      backupDescPrefix: '教材・単語帳・診断履歴を',
      backupDescSuffix: '形式の JSON で書き出し／復元できます（Web アプリと 100% 互換）。',
    },
    byok: {
      savedHint: (masked) => `保存済み (${masked})`,
      verificationFailed: 'API キーの検証に失敗しました。',
      hideKeyAria: 'API キーを隠す',
      showKeyAria: 'API キーを表示',
      modelYoutube: '字幕生成・音声コーチング',
      modelSubtitleLite: 'バランス字幕・Q&A',
      modelLiveAsr: 'リアルタイム音声認識',
      modelTranscribe: '高精度バッチ文字起こし',
      modelDictionary: '辞書検索',
      modelTts: 'お手本発音 TTS',
    },
    micSetup: {
      title: 'EchoLearning のマイクを有効にする',
      subtitle: 'Chrome サイドパネル用の初回マイク権限設定',
      description:
        'Chrome ではサイドパネル内のマイク許可ポップアップが非表示になる場合があります。このタブで一度許可すると、サイドパネルからの音声録音が利用できるようになります。',
      grantedTitle: 'マイクへのアクセスが許可されました！',
      grantedBody: 'EchoLearning サイドパネルに戻ってシャドーイング練習を始められます。',
      closeTab: 'タブを閉じる',
      requestingBtn: 'Chrome の許可応答を待機中…',
      allowMicBtn: 'マイクを許可する',
      deniedTitle: '許可がブロックまたはキャンセルされました',
      deniedFallback:
        'Chrome のアドレスバー左のアイコンから「マイク」を「許可」に変更し、もう一度お試しください。',
      privacyFooter:
        '音声は録音ボタンを押している間だけ取得され、文字起こしや指導にご自身の Gemini API キーを使用する場合を除き端末外へ送信されません。',
    },
    qa: {
      tabShadowing: 'シャドーイング評価',
      tabQa: 'Q&A 評価',
      title: '対話型 Q&A',
      launcherDesc:
        '動画全体のトピックから出題される質問に、音声またはテキストで答えて理解度を確認できます。',
      questionCountLabel: '出題数',
      questionsPill: (count) => `${count} 問`,
      quotaNote: 'Gemini テキスト通信は最大 2 回（オフライン Nano 時は 0 回）。',
      startBtn: '対話型 Q&A を開始',
      generatingMsg: '動画全体のトピックから質問を作成中…',
      evaluatingMsg: 'すべての回答を一括採点中…',
      replayQuestion: '質問をもう一度聞く',
      peekTranscript: '字幕を確認',
      listenContent: '元の音声を聴く',
      stopListening: '再生を停止',
      scopeSummary: (start, end, segCount, qCount) =>
        `範囲: ${start} – ${end}（${segCount} 文） · ${qCount} 問`,
      openMicSetup: 'マイク設定を開く',
      permissionDeniedHint:
        'マイク権限がブロックされています。「マイク設定を開く」から許可するか、テキスト入力をご利用ください。',
      voiceMode: '音声',
      typeAnswer: 'テキスト入力',
      recordAnswer: '回答を録音',
      stopAnswer: '録音停止',
      transcribing: '文字起こし中…',
      liveListeningLabel: 'リアルタイム文字起こし中…',
      reviewVoiceHint: '送信前に認識された回答を確認・修正できます。',
      voiceTextareaAria: '音声認識された回答',
      voicePlaceholder: '録音ボタンを押して自分の言葉で答えてください。',
      textPlaceholder: 'ここに回答を入力…',
      nextBtn: '次へ',
      finishBtn: '完了して採点',
      retakeBtn: 'もう一度挑戦',
      reportTitle: 'Q&A 理解度レポート',
      cloudBadge: 'クラウド軽量',
      localNanoBadge: 'ローカル Nano',
      textOnlyNormalizedNote:
        'テキスト回答のみのため「自信・流暢さ」は N/A とし、残りの配点を 100% に再配分しました。',
      pillarComprehension: '理解・想起',
      pillarAccuracy: '正確・網羅',
      pillarExpression: '表現・文法',
      pillarFluency: '自信・流暢さ',
      statusStrong: '良好',
      statusPartial: '一部達成',
      statusMissed: '要復習',
      yourAnswerLabel: 'あなたの回答',
      noAnswerRecorded: '（回答なし）',
      modelAnswerLabel: '模範解答',
      micDeniedHint: 'マイクが利用できないため、テキスト入力に切り替えました。',
      generateError: 'Q&A 質問の作成に失敗しました。',
      evaluateError: 'Q&A 回答の採点に失敗しました。',
    },
  },

  'zh-Hant': {
    common: {
      refresh: '重新整理',
      close: '關閉',
      cancel: '取消',
      on: '開啟',
      off: '關閉',
      english: '英文',
      japanese: '日文',
      all: '全部',
      jaBadge: 'JA 日語',
      enBadge: 'EN 英語',
      languageJaFull: '日語 (日本語)',
      languageEnFull: '英語 (EN)',
    },
    nav: {
      skipToContent: '跳至主要內容',
      mainNavAria: '主導覽列',
      interfaceLangAria: '介面語言',
      studio: '練習室',
      vocabulary: '詞彙',
      history: '歷史紀錄',
      settings: '設定',
      geminiStatusBtn: 'Gemini 狀態',
      apiKeyNeeded: '需要 API 金鑰',
      geminiStatusAria: 'Gemini 雲端 API 設定狀態',
    },
    geminiModal: {
      title: 'Google AI Studio Gemini 設定狀態',
      serverKeyStatusLabel: '伺服器 API 金鑰狀態',
      byokKeyStatusLabel: 'BYOK API 金鑰狀態',
      configuredServer: '已設定（伺服器環境）',
      verifiedBrowser: '已驗證（瀏覽器受信任空間）',
      notConfigured: '尚未設定',
      serverSecurityDesc:
        '為確保安全性，API 金鑰僅會從伺服器端環境變數 GEMINI_API_KEY（或 GOOGLE_API_KEY）與本機 .env 檔案載入，絕不會在瀏覽器中輸入或外洩。',
      byokSecurityDesc:
        '您的 Google Gemini API 金鑰僅安全隔離儲存於 Chrome TRUSTED_CONTEXTS 空間，並直接連線至 Google Gemini，絕不經過任何 EchoLearning 伺服器。',
      modelRoutingTitle: '使用中的 Gemini 雲端模型設定',
      youtubeAndCoaching: 'YouTube 解析與發音指導',
      liveVoiceRec: '即時語音辨識',
      dictionaryAndFurigana: '即時詞典與假名標註',
    },
    home: {
      title: '輸入 YouTube 連結',
      descWeb:
        '在下方貼上公開的英文或日文 YouTube 影片連結並點擊「產生練習逐字稿」。EchoLearning 會直接使用 Gemini 轉錄音訊、產生日文假名、儲存至本機資料庫並提供即時跟讀指導。',
      descExtension:
        '在下方貼上 YouTube 連結，或在 Chrome 中開啟 YouTube 影片並點擊「產生練習逐字稿」。逐字稿、日文假名與聲學評分都會直接使用您自己的 Gemini API 金鑰在瀏覽器內執行。',
      urlLabel: 'YouTube 連結',
      urlPlaceholder: 'https://youtu.be/...',
      clearUrlAria: '清除連結',
      contentLangAria: '影片內容語言',
      jaContentBtn: '日文內容 (日本語)',
      enContentBtn: '英文內容 (English)',
      thinkingLabel: '分析深度：',
      thinkingStandard: '標準模式 (gemini-4-hydrogen · 中等思考)',
      thinkingHigh: '深度日語／複雜音訊 (gemini-4-hydrogen · 高深度思考)',
      serverKeyWarning:
        '伺服器端尚未設定 GEMINI_API_KEY。請先在 Google AI Studio 設定或本機 .env 檔案補上金鑰再匯入新影片。',
      checkingSqlite: '正在檢查本機資料庫並準備 Gemini YouTube 解析…',
      checkingLibrary: '正在檢查本機教材庫並準備 Gemini YouTube 解析…',
      invalidUrlError:
        '請輸入有效的 YouTube 影片網址（例如：https://www.youtube.com/watch?v=...）或 11 碼影片 ID。',
      failedGenerateError: '無法從該 YouTube 影片產生逐字稿。',
      generateBtn: '產生練習逐字稿',
      savedTitle: '已儲存的跟讀教材（隨時練習）',
      linesCount: (count) => `${count} 句`,
      deleteMaterialAria: (title) => `刪除已儲存教材「${title}」`,
      materialUnavailable: '找不到原始教材資料，但您仍可檢視這份評估報告。',
      saveTranscriptError: '無法儲存逐字稿的修改內容。',
      saveWordError: '無法收藏這個單字。',
      removeWordError: '無法移除單字，請再試一次。',
      removeReportError: '無法刪除報告，請再試一次。',
      attemptProgress: (attempt, maxAttempts, model) =>
        `第 ${attempt}/${maxAttempts} 次嘗試 — 正在使用 ${model} 轉錄語音…`,
      attemptBusyRetrying: (attempt, maxAttempts, model, status) =>
        `第 ${attempt}/${maxAttempts} 次嘗試 — ${model} 目前忙碌中（HTTP ${status}），正在重試…`,
      fallbackSwitchingNotice: (model) =>
        `${model} 模型在嘗試 4 次後仍暫時無法使用，正在改用腳本擷取的 YouTube 字幕…`,
      fallbackExtractingCaptions: '正在擷取並整理 YouTube 字幕…',
      fallbackGeneratedBanner: (model) =>
        `由於 ${model} 暫時無法使用，此教材已改用腳本擷取的 YouTube 字幕產生。`,
      fallbackNoCaptionsError: (model) =>
        `${model} 暫時無法使用，且此影片沒有可用的 YouTube 字幕。請稍後再試。`,
      noCaptionsExtractedError:
        '無法從此影片擷取 YouTube 字幕。請改用「高準確度」模式，或先在 YouTube 分頁開啟此影片。',
      balancedUnavailableFallback: (model) =>
        `${model} 在重試 4 次後仍暫時忙碌中，已自動切換為 YouTube 字幕（本機離線）。`,
      youtubeSubtitlesBadge: 'YouTube 字幕',
      subtitleTierLabel: '字幕品質模式',
      tierLocal: '本機離線',
      tierBalanced: '平衡',
      tierHigh: '高準確度',
      tierLocalHint: '0 次 Gemini 呼叫 · YouTube 字幕與離線假名',
      tierBalancedHint: '預設 · 使用 gemini-3.5-flash-lite 段落修正',
      tierHighHint: '使用 gemini-4-hydrogen 進行完整影片多模態解析（中等思考）',
      noCaptionsHint:
        '未偵測到此影片的 YouTube 字幕，建議改用「高準確度」模式產生逐字稿。',
      downgradeHighToBalanced:
        '「高準確度」額度已達上限，已自動切換為「平衡」模式。',
      downgradeBalancedToLocal: '離線模式 · 額度已達上限',
      balancedChunkProgress: (done, total, model) =>
        `正在使用 ${model} 校對第 ${done}/${total} 段字幕…`,
      localProcessingProgress: '正在本機處理字幕（0 次 Gemini 呼叫）…',
      enableOfflineTranslator: '啟用離線翻譯',
      offlineTranslatorDownloading: (pct) => `正在下載翻譯套件（${pct}%）…`,
      offlineTranslatorReady: '離線翻譯已啟用。',
    },
    activeBanner: {
      detectedTitle: '偵測到目前開啟的 YouTube 分頁',
      fallbackVideoTitle: (id) => `YouTube 影片 (${id})`,
      switchToActive: '切換至此影片',
      generateTranscript: '產生練習逐字稿',
      syncPrompt: '在 YouTube 開啟此課程影片即可同步播放。',
      openInYouTube: '在 YouTube 中開啟影片',
    },
    studio: {
      segmentsCount: (count) => `${count} 個片段`,
      drawerTabLabel: 'AI 跟讀練習',
      drawerOpenAria: '展開 AI 跟讀練習抽屜',
      drawerCloseAria: '收合 AI 跟讀練習抽屜',
      foldDrawer: '收合',
      interactiveQaBtn: '互動問答',
    },
    player: {
      prevSegment: '上一段落',
      nextSegment: '下一段落',
      play: '播放',
      pause: '暫停',
      replay: '重播段落',
      loop: '循環',
      looping: '循環中',
      playbackSpeedAria: '播放倍速',
      muteVideo: '取消靜音',
      unmuteVideo: '將影片靜音',
      muteVideoTitle: '將影片靜音（方便安靜跟讀）',
      waitingForAd: '等待 YouTube 廣告播放完畢…',
      offlineDemoAudio: '離線示範音訊',
      synced: '已同步',
      openInYouTube: '在 YouTube 開啟影片',
      stopRecording: '停止',
      recordingNow: '正在錄音（Gemini 即時辨識）',
      simultaneousRecordingNow: '同步跟讀錄音中（Gemini 即時辨識）',
      recordingPaused: '錄音已暫停',
      listeningToNative: '正在聆聽原音片段',
      requestingMic: '正在要求麥克風權限…',
      finalizingTake: '正在整理音訊與嚴密辨識結果…',
      liveAsrWaiting: '正在聆聽您的語音…',
      streamingPcm: '16 kHz PCM',
    },
    reader: {
      title: (count) => `逐字稿閱讀器 (${count})`,
      furiganaBtn: '日文假名',
      translationBtn: '翻譯',
      translatingNotice: '翻譯中…',
      translationUnavailableHint: '目前尚未有可用的離線翻譯套件。',
      autoSyncBtn: '自動捲動同步',
      resetToActive: '僅保留目前段落',
      resetToActiveTitle: '將練習範圍重設為目前播放的單一句子',
      selectActiveOnly: '僅選取目前這句',
      selectAllSegments: '全選所有段落',
      includeSegmentAria: (num) => `將第 ${num} 句納入連續跟讀範圍`,
      playingBadge: '播放中',
      loopingBadge: '循環中',
      editTitle: '編輯或修正這行逐字稿',
      editingBtn: '編輯中',
      editBtn: '編輯',
      loopBtn: '循環',
      shadowBtn: '跟讀',
      transcriptLineLabel: (langLabel) => `逐字稿內容（${langLabel}）`,
      startSecLabel: '開始 (秒)',
      endSecLabel: '結束 (秒)',
      emptyTextError: '逐字稿文字不可為空。',
      invalidTimeError: '結束時間必須大於開始時間（且兩者皆須大於等於 0）。',
      insertLineBelow: '在下方插入新句',
      deleteLine: '刪除此句',
      cancel: '取消',
      updating: '更新中…',
      saveCorrection: '儲存修正',
    },
    shadowing: {
      title: 'AI 跟讀練習',
      descListenRepeat: '先聆聽原音片段並在自動暫停後錄製複誦。',
      descSimultaneous: '影片會持續播放不中斷，請配戴耳機以避免麥克風收到原片聲音。',
      modeListenRepeat: '聽完複誦',
      modeSimultaneous: '同步跟讀',
      simultaneousAdvisoryPrefix: '連續同步模式：',
      simultaneousAdvisoryBody: '請戴上耳機，確保麥克風只收錄您的聲音。',
      selectedSentencesTarget: (count) => `已選練習目標（${count} 句）`,
      activeSentenceTarget: '目前練習目標句',
      continuousScope: (count) => `連續範圍（${count} 個段落）`,
      repTipTitle: (count) => `練習提示（此片段已練 ${count} 次）：`,
      repTipBodyPrefix: '同一段重複 4–5 次後進步幅度通常會趨緩。建議試試',
      repTipBlindHighlight: '盲聽跟讀',
      repTipBodySuffix: '（不看逐字稿直接跟唸），或往下一句前進！',
      dismissRepTipAria: '關閉重複練習提示',
      requestingMic: '正在取得麥克風權限…',
      listeningToNative: '正在播放原音示範（停止後自動開始錄音）',
      recordingPaused: '錄音已暫停',
      finalizingWav: '正在產生 16 kHz WAV 並進行嚴密語音轉錄…',
      recordingSimultaneous: '同步跟讀錄音中（Gemini 即時辨識）',
      recordingVoice: '正在錄製您的語音（Gemini 即時辨識）',
      playingSpanHint: (start, end) =>
        `正在播放 ${start} – ${end} · 影片暫停後會自動開始錄音`,
      skipListenRecordNow: '跳過聆聽，立即錄音',
      videoEndedHint: '影片已播放完畢 — 唸完後請點擊「完成錄音」',
      liveGeminiBadge: 'Gemini 即時語音辨識',
      streaming16kPcm: '16 kHz PCM 串流中',
      listeningForSpeech: '正在聆聽語音…',
      micSetupBannerText: '請先在 Chrome 分頁中授權一次麥克風，以確保側邊欄穩定錄音。',
      enableMicrophone: '啟用麥克風',
      micDeniedError: '麥克風權限遭到拒絕。請在瀏覽器網址列或麥克風設定分頁允許麥克風存取。',
      micUnavailableError: '找不到麥克風或無法啟動錄音。請檢查麥克風連線後再試一次。',
      recordAgain: '重新錄音',
      recordYourself: '開始錄音',
      nextSentence: '練習下一句',
      recordImmediately: '立即直接錄音',
      cancel: '取消',
      finishRecording: '完成錄音',
      resumeRecording: '繼續錄音',
      pauseRecording: '暫停錄音',
      analyzeFailed: '分析跟讀表現時發生錯誤。',
      finalizeFailed: '無法整理錄音檔案或完成語音辨識。',
      previewAria: 'AI 語音辨識預覽',
      previewHeading: 'AI 辨識到的語音內容：',
      liveAsrTag: 'Gemini 即時辨識',
      audioReadyLabel: (durSec, rmsDb) => `音訊已就緒 · ${durSec}秒 · ${rmsDb} dBFS`,
      livePreviewPlaceholder: '正在透過 Gemini Live 即時聆聽並轉錄您的發音…',
      finalizingPreview: '正在整理您的錄音與語音轉錄結果…',
      emptySpeechWithAudio:
        '已成功錄製清晰音訊，但語音辨識傳回空白文字——您仍可點擊「分析跟讀結果」或「重新錄音」。',
      noSpeechDetected: '錄音中未偵測到清晰人聲，請檢查麥克風後重新錄製。',
      analyzingResult: '正在分析跟讀表現…',
      analyzeResult: '分析跟讀結果',
      playRecordedAudio: '播放錄音',
      difficultyLabel: '練習難度模式',
      difficultyRegular: '一般',
      difficultyHard: '困難',
      difficultyRegularTag: '雲端即時 AI · 溫和',
      difficultyHardTag: 'SenseVoice INT8 · 誠實',
      difficultyRegularDesc:
        '使用 Gemini Live 即時顯示字幕並包容輕微口誤（支援嚴格逐字校正），培養說話流暢度。',
      difficultyHardDesc:
        '於 Chrome 內透過 WebGPU/WASM 本機執行 SenseVoice-Small (INT8)，採 woitn 逐字解碼並回傳 CTC 信心度。',
      modelDownloadTitleHard: '首次下載 SenseVoice-Small 模型（約 230 MB）',
      modelDownloadDescHard: '於瀏覽器本地 100% 私密執行，快取後即可離線使用。',
      downloadAndActivate: '下載並啟用',
      downloadingModelProgress: (pct) => `正在下載本地 AI 模型… ${pct}%`,
      readyOfflineBadge: '可離線使用',
      hfPermissionDenied: '未授予從 Hugging Face 下載模型權重的權限。',
      modelLoadFailed: '本地 AI 模型下載或初始化失敗。',
      localWhisperBadge: 'SenseVoice-Small（離線）',
      localWhisperPlaceholder: '正在 Chrome 內約每 1.8 秒本機轉錄中…',
      finalizingLocalWhisper: '正在執行 SenseVoice CTC 辨識與信心度計算…',
      warmingUpSenseVoice: '正在暖機 SenseVoice…',
      reportDifficultyRegular: '一般 · Gemini Live',
      reportDifficultyHard: '困難 · SenseVoice INT8',
    },
    vocabulary: {
      filterAria: '依語言篩選詞彙',
      searchAria: '搜尋已儲存的詞彙',
      listenAria: (word) => `聆聽「${word}」發音`,
      listenTitle: '聆聽示範發音',
      removeAria: (word) => `從詞彙庫移除「${word}」`,
      removeTitle: '從詞彙庫移除',
      exampleLabel: '語境例句',
      jumpTo: (ts) => `跳至 ${ts}`,
    },
    history: {
      sessionsLabel: '練習次數',
      avgScoreLabel: '平均分數',
      filterAria: '依語言篩選歷史紀錄',
      modeListenRepeat: '聽完複誦',
      modeSimultaneous: '同步跟讀',
      deleteAria: (title) => `刪除「${title}」的報告`,
      deleteTitle: '刪除練習報告',
      overall: '總分',
      content: '內容',
      pronunciation: '發音',
      fluency: '流暢',
      prosody: '語調',
      qaBadge: 'Q&A',
      qaOnlyMode: '互動問答',
    },
    settings: {
      strictLiteralTitle: '嚴格逐字辨識模式（不自動修正）',
      strictLiteralDesc:
        '說話時保留即時語音辨識串流，停止錄音後再執行零自動美化補正的逐字音訊辨識，確保跟讀評分誠實客觀。',
      strictLiteralBadgeOn: '嚴格逐字校正已啟用',
      strictLiteralBadgeOff: '僅即時串流辨識',
      strictLiteralToggleAria: '切換嚴格逐字辨識模式',
      backupFileLabel: '備份 JSON 檔案',
      generateBackup: '匯出備份',
      restoreBackup: '還原備份',
      backupReadyCount: (vocab, mats, reports) =>
        `準備匯入 ${vocab} 個詞彙、${mats} 份教材、${reports} 筆練習報告。`,
      mergeBackup: '合併匯入備份',
      backupMergedSqlite: '備份已成功合併至本機 SQLite 資料庫。',
      backupMergedIdb: '備份已成功合併至本機 IndexedDB 資料庫。',
      backupInvalidJson: '請選擇有效的 JSON 備份檔案。',
      backupReadError: '無法讀取該備份檔案。',
      backupGenerateError: '無法產生備份檔案。',
      backupSaveError: '無法儲存備份資料。',
      geminiApiLabel: 'Gemini API：',
      configured: '已設定',
      keyMissing: '缺少金鑰',
      sqliteLabel: 'SQLite：',
      sqliteConnected: '已連線',
      sqliteLocalCache: '本機快取',
      tailscaleAccess: 'Tailscale 遠端存取',
      tailscaleWebUi: '網頁介面：',
      tailscaleApiMcp: 'API 與 MCP：',
      tailscaleHostname: '主機名稱：',
      tailscaleNeedSignIn: '已偵測到 Tailscale — 請登入並啟動以檢視 100.x.y.z 位址。',
      tailscaleNotInstalled: '此 Mac 尚未安裝 Tailscale CLI，安裝後即可透過私人網路用手機連線。',
      mcpAgents: 'MCP 代理介面',
      copySnippetAria: '複製 MCP 設定片段',
      updateSettingsError: '無法更新系統設定。',
    },
    storageCard: {
      title: '本機瀏覽器儲存空間與備份',
      idbUsage: 'IndexedDB 已使用容量',
      measuring: '計算中…',
      lessons: '課程教材：',
      vocab: '收藏詞彙：',
      history: '練習報告：',
      audioBlobs: '錄音音檔：',
      cacheItems: '快取項目：',
      localModelsLabel: '本地 AI 模型：',
      clearing: '清除中…',
      clearCachesBtn: '清除語音與詞典快取',
      clearLocalModelsBtn: '清除本地 AI 模型',
      clearingLocalModels: '正在清除本地 AI 模型…',
      clearedNotice: '已清除 TTS 語音與詞典快取（課程、詞彙與練習紀錄皆完整保留）。',
      clearedLocalModelsNotice: '已清除快取的本機 SenseVoice 與舊版 ONNX 模型。',
      backupDescPrefix: '將您的課程、詞彙與練習報告匯出或還原為',
      backupDescSuffix: '格式 JSON 備份檔（與 EchoLearning 網頁版 100% 相容）。',
    },
    byok: {
      savedHint: (masked) => `已儲存 (${masked})`,
      verificationFailed: '金鑰驗證失敗。',
      hideKeyAria: '隱藏 API 金鑰',
      showKeyAria: '顯示 API 金鑰',
      modelYoutube: '逐字稿與發音指導',
      modelSubtitleLite: '平衡字幕與 Q&A',
      modelLiveAsr: '即時串流語音辨識',
      modelTranscribe: '離線精準音訊轉錄',
      modelDictionary: '即時詞典查詢',
      modelTts: '示範發音 TTS',
    },
    micSetup: {
      title: '為 EchoLearning 啟用麥克風',
      subtitle: 'Chrome 側邊欄一次性麥克風權限設定',
      description:
        'Chrome 有時會隱藏側邊欄內的麥克風權限提示視窗。在此分頁授權一次後，即可在 EchoLearning 側邊欄順暢進行跟讀錄音。',
      grantedTitle: '已成功取得麥克風權限！',
      grantedBody: '您現在可以回到 EchoLearning 側邊欄開始跟讀練習。',
      closeTab: '關閉此分頁',
      requestingBtn: '正在等待 Chrome 權限確認…',
      allowMicBtn: '允許使用麥克風',
      deniedTitle: '權限遭封鎖或已關閉',
      deniedFallback:
        '請點擊 Chrome 網址列左側的網站設定圖示，將「麥克風」設為「允許」後再試一次。',
      privacyFooter:
        '僅在您按下錄音時擷取音訊；除非使用您自己的 Gemini API 金鑰進行轉錄或指導，否則資料不會離開本機裝置。',
    },
    qa: {
      tabShadowing: '跟讀報告',
      tabQa: '問答報告',
      title: '互動問答',
      launcherDesc:
        '透過涵蓋整部影片主題的提問，使用語音或文字回答來檢驗理解程度。',
      questionCountLabel: '題目數量',
      questionsPill: (count) => `${count} 題`,
      quotaNote: '最多使用 2 次 Gemini 文字呼叫（離線 Nano 模式為 0 次）。',
      startBtn: '開始互動問答',
      generatingMsg: '正在依據整部影片主題建立問題…',
      evaluatingMsg: '正在一次評估所有回答…',
      replayQuestion: '重播問題',
      peekTranscript: '查看逐字稿提示',
      listenContent: '聆聽原音內容',
      stopListening: '停止播放',
      scopeSummary: (start, end, segCount, qCount) =>
        `範圍：${start} – ${end}（${segCount} 句） · ${qCount} 題`,
      openMicSetup: '開啟麥克風設定',
      permissionDeniedHint:
        '麥克風權限遭封鎖。請開啟麥克風設定允許存取，或改用文字作答。',
      voiceMode: '語音',
      typeAnswer: '文字作答',
      recordAnswer: '錄製回答',
      stopAnswer: '停止錄音',
      transcribing: '辨識中…',
      liveListeningLabel: '即時語音辨識中…',
      reviewVoiceHint: '送出前可先檢視或修改辨識出的回答內容。',
      voiceTextareaAria: '語音辨識回答內容',
      voicePlaceholder: '按下錄音，用自己的話回答問題。',
      textPlaceholder: '在此輸入您的回答…',
      nextBtn: '下一題',
      finishBtn: '完成並評分',
      retakeBtn: '重新測驗',
      reportTitle: 'Q&A 理解度報告',
      cloudBadge: '雲端輕量',
      localNanoBadge: '本機 Nano',
      textOnlyNormalizedNote:
        '純文字作答：「自信與流暢度」標記為 N/A，其餘權重已自動重新正規化為 100%。',
      pillarComprehension: '理解與記憶',
      pillarAccuracy: '準確與完整',
      pillarExpression: '表達與文法',
      pillarFluency: '自信與流暢',
      statusStrong: '優異',
      statusPartial: '部分掌握',
      statusMissed: '待加強',
      yourAnswerLabel: '您的回答',
      noAnswerRecorded: '（未作答）',
      modelAnswerLabel: '參考解答',
      micDeniedHint: '無法使用麥克風，已自動切換為文字作答模式。',
      generateError: '無法產生問答題目。',
      evaluateError: '無法評估問答內容。',
    },
  },

  'zh-Hans': {
    common: {
      refresh: '刷新',
      close: '关闭',
      cancel: '取消',
      on: '开启',
      off: '关闭',
      english: '英文',
      japanese: '日文',
      all: '全部',
      jaBadge: 'JA 日语',
      enBadge: 'EN 英语',
      languageJaFull: '日语 (日本語)',
      languageEnFull: '英语 (EN)',
    },
    nav: {
      skipToContent: '跳至主要内容',
      mainNavAria: '主导航栏',
      interfaceLangAria: '界面语言',
      studio: '练习室',
      vocabulary: '词汇',
      history: '历史记录',
      settings: '设置',
      geminiStatusBtn: 'Gemini 状态',
      apiKeyNeeded: '需要 API 密钥',
      geminiStatusAria: 'Gemini 云端 API 配置状态',
    },
    geminiModal: {
      title: 'Google AI Studio Gemini 配置状态',
      serverKeyStatusLabel: '服务器 API 密钥状态',
      byokKeyStatusLabel: 'BYOK API 密钥状态',
      configuredServer: '已配置（服务器环境）',
      verifiedBrowser: '已验证（浏览器受信任存储）',
      notConfigured: '未配置',
      serverSecurityDesc:
        '为确保安全，API 密钥仅在服务器端从环境变量 GEMINI_API_KEY（或 GOOGLE_API_KEY）及本地 .env 文件加载，绝不在浏览器中输入或暴露。',
      byokSecurityDesc:
        '您的 Google Gemini API 密钥仅安全隔离保存在 Chrome TRUSTED_CONTEXTS 存储中，并直接连接至 Google Gemini，绝不经过任何 EchoLearning 服务器。',
      modelRoutingTitle: '当前使用的 Gemini 云端模型',
      youtubeAndCoaching: 'YouTube 解析与发音指导',
      liveVoiceRec: '实时语音识别',
      dictionaryAndFurigana: '实时词典与假名注音',
    },
    home: {
      title: '输入 YouTube 链接',
      descWeb:
        '在下方粘贴公开的英文或日文 YouTube 视频链接并点击“生成练习字幕”。EchoLearning 会直接通过 Gemini 转录音频、生成日文假名注音、缓存至本地数据库并提供实时跟读教练指导。',
      descExtension:
        '在下方粘贴 YouTube 链接，或在 Chrome 中打开 YouTube 视频并点击“生成练习字幕”。字幕、假名注音与声学评分均使用您自己的 Gemini API 密钥在浏览器内直接运行。',
      urlLabel: 'YouTube 链接',
      urlPlaceholder: 'https://youtu.be/...',
      clearUrlAria: '清空链接',
      contentLangAria: '视频内容语言',
      jaContentBtn: '日文内容 (日本語)',
      enContentBtn: '英文内容 (English)',
      thinkingLabel: '分析深度：',
      thinkingStandard: '标准模式 (gemini-4-hydrogen · 中等思考)',
      thinkingHigh: '深度日语／复杂音频 (gemini-4-hydrogen · 高深度思考)',
      serverKeyWarning:
        '服务器端尚未配置 GEMINI_API_KEY。请先在 Google AI Studio 设置或本地 .env 文件中添加密钥后再导入新视频。',
      checkingSqlite: '正在检查本地数据库并准备 Gemini YouTube 解析…',
      checkingLibrary: '正在检查本地教材库并准备 Gemini YouTube 解析…',
      invalidUrlError:
        '请输入有效的 YouTube 视频链接（例如：https://www.youtube.com/watch?v=...）或 11 位视频 ID。',
      failedGenerateError: '无法从该 YouTube 视频生成字幕。',
      generateBtn: '生成练习字幕',
      savedTitle: '已保存的跟读教材（随时练习）',
      linesCount: (count) => `${count} 句`,
      deleteMaterialAria: (title) => `删除已保存教材“${title}”`,
      materialUnavailable: '找不到原始教材数据，但您仍可查看这份评估报告。',
      saveTranscriptError: '无法保存字幕修改内容。',
      saveWordError: '无法收藏该单词。',
      removeWordError: '无法移除单词，请重试。',
      removeReportError: '无法删除报告，请重试。',
      attemptProgress: (attempt, maxAttempts, model) =>
        `第 ${attempt}/${maxAttempts} 次尝试 — 正在使用 ${model} 转录音频…`,
      attemptBusyRetrying: (attempt, maxAttempts, model, status) =>
        `第 ${attempt}/${maxAttempts} 次尝试 — ${model} 当前繁忙（HTTP ${status}），正在重试…`,
      fallbackSwitchingNotice: (model) =>
        `${model} 模型在尝试 4 次后仍暂时不可用，正在切换为脚本提取的 YouTube 字幕…`,
      fallbackExtractingCaptions: '正在提取并整理 YouTube 字幕…',
      fallbackGeneratedBanner: (model) =>
        `由于 ${model} 暂时不可用，此教材已改用脚本提取的 YouTube 字幕生成。`,
      fallbackNoCaptionsError: (model) =>
        `${model} 暂时不可用，且该视频未找到可用的 YouTube 字幕。请稍后重试。`,
      noCaptionsExtractedError:
        '无法从该视频提取 YouTube 字幕。请尝试“高准确度”模式，或先在 YouTube 标签页打开该视频。',
      balancedUnavailableFallback: (model) =>
        `${model} 在重试 4 次后仍暂时繁忙，已自动切换为 YouTube 字幕（本地离线）。`,
      youtubeSubtitlesBadge: 'YouTube 字幕',
      subtitleTierLabel: '字幕质量模式',
      tierLocal: '本地离线',
      tierBalanced: '平衡',
      tierHigh: '高准确度',
      tierLocalHint: '0 次 Gemini 调用 · YouTube 字幕与离线假名',
      tierBalancedHint: '默认 · 使用 gemini-3.5-flash-lite 段落校对',
      tierHighHint: '使用 gemini-4-hydrogen 进行完整视频多模态解析（中等思考）',
      noCaptionsHint:
        '未检测到该视频的 YouTube 字幕，建议切换为“高准确度”模式生成字幕。',
      downgradeHighToBalanced:
        '“高准确度”额度已达上限，已自动切换为“平衡”模式。',
      downgradeBalancedToLocal: '离线模式 · 额度已达上限',
      balancedChunkProgress: (done, total, model) =>
        `正在使用 ${model} 校对第 ${done}/${total} 段字幕…`,
      localProcessingProgress: '正在本地处理字幕（0 次 Gemini 调用）…',
      enableOfflineTranslator: '启用离线翻译',
      offlineTranslatorDownloading: (pct) => `正在下载翻译包（${pct}%）…`,
      offlineTranslatorReady: '离线翻译已启用。',
    },
    activeBanner: {
      detectedTitle: '检测到当前打开的 YouTube 标签页',
      fallbackVideoTitle: (id) => `YouTube 视频 (${id})`,
      switchToActive: '切换到此视频',
      generateTranscript: '生成练习字幕',
      syncPrompt: '在 YouTube 中打开此课程视频即可同步播放。',
      openInYouTube: '在 YouTube 中打开视频',
    },
    studio: {
      segmentsCount: (count) => `${count} 个片段`,
      drawerTabLabel: 'AI 跟读练习',
      drawerOpenAria: '展开 AI 跟读练习抽屉',
      drawerCloseAria: '收起 AI 跟读练习抽屉',
      foldDrawer: '收起',
      interactiveQaBtn: '互动问答',
    },
    player: {
      prevSegment: '上一段',
      nextSegment: '下一段',
      play: '播放',
      pause: '暂停',
      replay: '重播段落',
      loop: '循环',
      looping: '循环中',
      playbackSpeedAria: '播放倍速',
      muteVideo: '取消静音',
      unmuteVideo: '静音视频',
      muteVideoTitle: '静音视频（方便安静跟读）',
      waitingForAd: '等待 YouTube 广告结束…',
      offlineDemoAudio: '离线演示音频',
      synced: '已同步',
      openInYouTube: '在 YouTube 打开视频',
      stopRecording: '停止',
      recordingNow: '正在录音（Gemini 实时识别）',
      simultaneousRecordingNow: '同步跟读录音中（Gemini 实时识别）',
      recordingPaused: '录音已暂停',
      listeningToNative: '正在播放原音片段',
      requestingMic: '正在请求麦克风权限…',
      finalizingTake: '正在整理音频与严格识别结果…',
      liveAsrWaiting: '正在聆听您的语音…',
      streamingPcm: '16 kHz PCM',
    },
    reader: {
      title: (count) => `字幕阅读器 (${count})`,
      furiganaBtn: '日文假名',
      translationBtn: '翻译',
      translatingNotice: '翻译中…',
      translationUnavailableHint: '当前暂无可用的离线翻译包。',
      autoSyncBtn: '自动滚动同步',
      resetToActive: '仅保留当前段落',
      resetToActiveTitle: '将练习范围重置为当前播放的单句',
      selectActiveOnly: '仅选中当前句',
      selectAllSegments: '全选所有段落',
      includeSegmentAria: (num) => `将第 ${num} 句纳入连续跟读范围`,
      playingBadge: '播放中',
      loopingBadge: '循环中',
      editTitle: '编辑或修正这一行字幕',
      editingBtn: '编辑中',
      editBtn: '编辑',
      loopBtn: '循环',
      shadowBtn: '跟读',
      transcriptLineLabel: (langLabel) => `字幕文本（${langLabel}）`,
      startSecLabel: '开始 (秒)',
      endSecLabel: '结束 (秒)',
      emptyTextError: '字幕文本不能为空。',
      invalidTimeError: '结束时间必须大于开始时间（且两者均需大于等于 0）。',
      insertLineBelow: '在下方插入新句',
      deleteLine: '删除此句',
      cancel: '取消',
      updating: '更新中…',
      saveCorrection: '保存修正',
    },
    shadowing: {
      title: 'AI 跟读练习',
      descListenRepeat: '先聆听原音片段并在自动暂停后录制复诵。',
      descSimultaneous: '视频会持续播放不中断，请佩戴耳机以免麦克风收录到原片声音。',
      modeListenRepeat: '听完复诵',
      modeSimultaneous: '同步跟读',
      simultaneousAdvisoryPrefix: '连续同步模式：',
      simultaneousAdvisoryBody: '请戴上耳机，确保麦克风只收录您的声音。',
      selectedSentencesTarget: (count) => `已选练习目标（${count} 句）`,
      activeSentenceTarget: '当前练习目标句',
      continuousScope: (count) => `连续范围（${count} 个片段）`,
      repTipTitle: (count) => `练习提示（此片段已练 ${count} 次）：`,
      repTipBodyPrefix: '同一段重复 4–5 次后提升幅度往往会放缓。建议试试',
      repTipBlindHighlight: '盲听跟读',
      repTipBodySuffix: '（不看字幕直接跟读），或继续练习下一句！',
      dismissRepTipAria: '关闭重复练习提示',
      requestingMic: '正在获取麦克风权限…',
      listeningToNative: '正在播放原音示范（停止后自动开始录音）',
      recordingPaused: '录音已暂停',
      finalizingWav: '正在生成 16 kHz WAV 并执行严格语音转录…',
      recordingSimultaneous: '同步跟读录音中（Gemini 实时识别）',
      recordingVoice: '正在录制您的语音（Gemini 实时识别）',
      playingSpanHint: (start, end) =>
        `正在播放 ${start} – ${end} · 视频暂停后会自动开始录音`,
      skipListenRecordNow: '跳过聆听，立即录音',
      videoEndedHint: '视频已播放完毕 — 读完后请点击“完成录音”',
      liveGeminiBadge: 'Gemini 实时语音识别',
      streaming16kPcm: '16 kHz PCM 推流中',
      listeningForSpeech: '正在聆听语音…',
      micSetupBannerText: '请先在 Chrome 标签页中授权一次麦克风，以确保侧边栏稳定录音。',
      enableMicrophone: '启用麦克风',
      micDeniedError: '麦克风权限被拒绝。请在浏览器地址栏或麦克风设置标签页允许麦克风访问。',
      micUnavailableError: '未检测到麦克风或无法启动录音。请检查麦克风连接后再试一次。',
      recordAgain: '重新录音',
      recordYourself: '开始录音',
      nextSentence: '练习下一句',
      recordImmediately: '立即直接录音',
      cancel: '取消',
      finishRecording: '完成录音',
      resumeRecording: '继续录音',
      pauseRecording: '暂停录音',
      analyzeFailed: '分析跟读表现时出错。',
      finalizeFailed: '无法处理录音文件或完成语音识别。',
      previewAria: 'AI 语音识别预览',
      previewHeading: 'AI 识别到的语音内容：',
      liveAsrTag: 'Gemini 实时识别',
      audioReadyLabel: (durSec, rmsDb) => `音频已就绪 · ${durSec}秒 · ${rmsDb} dBFS`,
      livePreviewPlaceholder: '正在通过 Gemini Live 实时聆听并转录您的发音…',
      finalizingPreview: '正在整理您的录音与语音转录结果…',
      emptySpeechWithAudio:
        '已成功录制清晰音频，但语音识别返回了空文本——您仍可点击“分析跟读结果”或“重新录音”。',
      noSpeechDetected: '录音中未检测到清晰人声，请检查麦克风后重新录制。',
      analyzingResult: '正在分析跟读表现…',
      analyzeResult: '分析跟读结果',
      playRecordedAudio: '播放录音',
      difficultyLabel: '练习难度模式',
      difficultyRegular: '普通',
      difficultyHard: '困难',
      difficultyRegularTag: '云端实时 AI · 温和',
      difficultyHardTag: 'SenseVoice INT8 · 诚实',
      difficultyRegularDesc:
        '使用 Gemini Live 实时显示字幕并包容轻微口误（支持严格逐字校正），培养说话流畅度。',
      difficultyHardDesc:
        '在 Chrome 内通过 WebGPU/WASM 本地运行 SenseVoice-Small (INT8)，采用 woitn 逐字解码并返回 CTC 置信度。',
      modelDownloadTitleHard: '首次下载 SenseVoice-Small 模型（约 230 MB）',
      modelDownloadDescHard: '在浏览器本地 100% 私密运行，缓存后即可离线使用。',
      downloadAndActivate: '下载并启用',
      downloadingModelProgress: (pct) => `正在下载本地 AI 模型… ${pct}%`,
      readyOfflineBadge: '可离线使用',
      hfPermissionDenied: '未授予从 Hugging Face 下载模型权重的权限。',
      modelLoadFailed: '本地 AI 模型下载或初始化失败。',
      localWhisperBadge: 'SenseVoice-Small（离线）',
      localWhisperPlaceholder: '正在 Chrome 内约每 1.8 秒本地转录中…',
      finalizingLocalWhisper: '正在运行 SenseVoice CTC 识别与置信度计算…',
      warmingUpSenseVoice: '正在预热 SenseVoice…',
      reportDifficultyRegular: '普通 · Gemini Live',
      reportDifficultyHard: '困难 · SenseVoice INT8',
    },
    vocabulary: {
      filterAria: '按语言筛选词汇',
      searchAria: '搜索已保存的词汇',
      listenAria: (word) => `聆听“${word}”发音`,
      listenTitle: '聆听示范发音',
      removeAria: (word) => `从词汇库移除“${word}”`,
      removeTitle: '从词汇库移除',
      exampleLabel: '语境例句',
      jumpTo: (ts) => `跳至 ${ts}`,
    },
    history: {
      sessionsLabel: '练习次数',
      avgScoreLabel: '平均分数',
      filterAria: '按语言筛选历史记录',
      modeListenRepeat: '听完复诵',
      modeSimultaneous: '同步跟读',
      deleteAria: (title) => `删除“${title}”的报告`,
      deleteTitle: '删除练习报告',
      overall: '总分',
      content: '内容',
      pronunciation: '发音',
      fluency: '流畅',
      prosody: '语调',
      qaBadge: 'Q&A',
      qaOnlyMode: '互动问答',
    },
    settings: {
      strictLiteralTitle: '严格逐字识别模式（不自动纠错）',
      strictLiteralDesc:
        '说话时保持实时语音识别流，停止录音后再运行零自动纠错的逐字音频识别，确保跟读评分客观真实。',
      strictLiteralBadgeOn: '严格逐字校验已启用',
      strictLiteralBadgeOff: '仅实时流识别',
      strictLiteralToggleAria: '切换严格逐字识别模式',
      backupFileLabel: '备份 JSON 文件',
      generateBackup: '导出备份',
      restoreBackup: '恢复备份',
      backupReadyCount: (vocab, mats, reports) =>
        `准备导入 ${vocab} 个词汇、${mats} 份教材、${reports} 条练习报告。`,
      mergeBackup: '合并导入备份',
      backupMergedSqlite: '备份已成功合并到本地 SQLite 数据库。',
      backupMergedIdb: '备份已成功合并到本地 IndexedDB 数据库。',
      backupInvalidJson: '请选择有效的 JSON 备份文件。',
      backupReadError: '无法读取该备份文件。',
      backupGenerateError: '无法生成备份文件。',
      backupSaveError: '无法保存备份数据。',
      geminiApiLabel: 'Gemini API：',
      configured: '已配置',
      keyMissing: '缺少密钥',
      sqliteLabel: 'SQLite：',
      sqliteConnected: '已连接',
      sqliteLocalCache: '本地缓存',
      tailscaleAccess: 'Tailscale 远程访问',
      tailscaleWebUi: '网页界面：',
      tailscaleApiMcp: 'API 与 MCP：',
      tailscaleHostname: '主机名：',
      tailscaleNeedSignIn: '已检测到 Tailscale — 请登录并启动以查看 100.x.y.z 地址。',
      tailscaleNotInstalled: '此 Mac 尚未安装 Tailscale CLI，安装后可通过私人网络用手机访问。',
      mcpAgents: 'MCP 代理接口',
      copySnippetAria: '复制 MCP 配置片段',
      updateSettingsError: '无法更新系统设置。',
    },
    storageCard: {
      title: '本地浏览器存储与备份',
      idbUsage: 'IndexedDB 已用空间',
      measuring: '计算中…',
      lessons: '课程教材：',
      vocab: '收藏词汇：',
      history: '练习报告：',
      audioBlobs: '录音文件：',
      cacheItems: '缓存条目：',
      localModelsLabel: '本地 AI 模型：',
      clearing: '清理中…',
      clearCachesBtn: '清除语音与词典缓存',
      clearLocalModelsBtn: '清除本地 AI 模型',
      clearingLocalModels: '正在清除本地 AI 模型…',
      clearedNotice: '已清除 TTS 语音与词典缓存（课程、词汇与练习记录均完整保留）。',
      clearedLocalModelsNotice: '已清除缓存的本地 SenseVoice 与旧版 ONNX 模型。',
      backupDescPrefix: '将您的课程、词汇与练习报告导出或恢复为',
      backupDescSuffix: '格式 JSON 备份文件（与 EchoLearning 网页版 100% 兼容）。',
    },
    byok: {
      savedHint: (masked) => `已保存 (${masked})`,
      verificationFailed: '密钥验证失败。',
      hideKeyAria: '隐藏 API 密钥',
      showKeyAria: '显示 API 密钥',
      modelYoutube: '字幕与发音指导',
      modelSubtitleLite: '平衡字幕与 Q&A',
      modelLiveAsr: '实时流式语音识别',
      modelTranscribe: '高精度音频转录',
      modelDictionary: '词典查询',
      modelTts: '示范发音 TTS',
    },
    micSetup: {
      title: '为 EchoLearning 启用麦克风',
      subtitle: 'Chrome 侧边栏一次性麦克风权限配置',
      description:
        'Chrome 有时会隐藏侧边栏内的麦克风权限弹窗。在此标签页授权一次后，即可在 EchoLearning 侧边栏顺畅进行跟读录音。',
      grantedTitle: '已成功授予麦克风权限！',
      grantedBody: '您现在可以返回 EchoLearning 侧边栏开始跟读练习。',
      closeTab: '关闭此标签页',
      requestingBtn: '正在等待 Chrome 权限确认…',
      allowMicBtn: '允许使用麦克风',
      deniedTitle: '权限被阻止或已关闭',
      deniedFallback:
        '请点击 Chrome 地址栏左侧的网站设置图标，将“麦克风”设为“允许”后再试一次。',
      privacyFooter:
        '仅在您按下录音时采集音频；除非使用您自己的 Gemini API 密钥进行转录或指导，否则数据不会离开本地设备。',
    },
    qa: {
      tabShadowing: '跟读报告',
      tabQa: '问答报告',
      title: '互动问答',
      launcherDesc:
        '通过涵盖整部视频主题的提问，使用语音或文字回答来检验理解程度。',
      questionCountLabel: '题目数量',
      questionsPill: (count) => `${count} 题`,
      quotaNote: '最多使用 2 次 Gemini 文本调用（离线 Nano 模式为 0 次）。',
      startBtn: '开始互动问答',
      generatingMsg: '正在根据整部视频主题生成问题…',
      evaluatingMsg: '正在统一评估所有回答…',
      replayQuestion: '重播问题',
      peekTranscript: '查看字幕提示',
      listenContent: '聆听原音内容',
      stopListening: '停止播放',
      scopeSummary: (start, end, segCount, qCount) =>
        `范围：${start} – ${end}（${segCount} 句） · ${qCount} 题`,
      openMicSetup: '打开麦克风设置',
      permissionDeniedHint:
        '麦克风权限已被阻止。请打开麦克风设置允许访问，或切换为文字作答。',
      voiceMode: '语音',
      typeAnswer: '文字作答',
      recordAnswer: '录制回答',
      stopAnswer: '停止录音',
      transcribing: '识别中…',
      liveListeningLabel: '实时语音识别中…',
      reviewVoiceHint: '提交前可先查看或修改识别出的回答内容。',
      voiceTextareaAria: '语音识别回答内容',
      voicePlaceholder: '按下录音，用自己的话回答问题。',
      textPlaceholder: '在此输入您的回答…',
      nextBtn: '下一题',
      finishBtn: '完成并评分',
      retakeBtn: '重新测验',
      reportTitle: 'Q&A 理解度报告',
      cloudBadge: '云端轻量',
      localNanoBadge: '本地 Nano',
      textOnlyNormalizedNote:
        '纯文字作答：“自信与流畅度”标记为 N/A，其余权重已自动重新归一化为 100%。',
      pillarComprehension: '理解与回忆',
      pillarAccuracy: '准确与完整',
      pillarExpression: '表达与语法',
      pillarFluency: '自信与流畅',
      statusStrong: '优秀',
      statusPartial: '部分掌握',
      statusMissed: '待加强',
      yourAnswerLabel: '您的回答',
      noAnswerRecorded: '（未作答）',
      modelAnswerLabel: '参考答案',
      micDeniedHint: '无法使用麦克风，已自动切换为文字作答模式。',
      generateError: '无法生成问答题目。',
      evaluateError: '无法评估问答内容。',
    },
  },
};

export function getTranslations(locale: UiLocale = 'en'): AppTranslations {
  return TRANSLATIONS[locale] || TRANSLATIONS.en;
}
