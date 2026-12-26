import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Keyboard,
  Loader2,
  MessageCircleQuestion,
  Mic,
  Play,
  RotateCcw,
  Settings2,
  Square,
  Volume2,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import { platform } from '../platform';
import { LocalAsrLiveAccumulator } from '../services/localAsrAccumulator';
import {
  computeDynamicQaQuestionCount,
  evaluateQaSession,
  generateQaSession,
  resolveQuestionAudioRange,
  speakQaQuestion,
  summarizeQaAnswerDelivery,
} from '../services/qaService';
import type {
  QaAnswerTurn,
  QaEvaluationReport,
  QaQuestionFeedback,
  QaQuestionItem,
  ShadowingDifficulty,
  TranscriptSegment,
  UiLocale,
  VideoMaterial,
} from '../types';
import {
  cleanRepetitionLoops,
  concatFloat32Arrays,
  downsampleTo16kMono,
  float32ToInt16Bytes,
  float32ToPcm16Wav,
} from '../utils/audio';
import { analyzeWavInWorker } from '../workers/acousticsClient';
import { checkCacheStatus, transcribeChunk, transcribeFinal } from '../workers/localAsrClient';
import { formatTimestamp } from './youtubeTypes';

interface QaSessionViewProps {
  material: VideoMaterial;
  scopedSegments?: TranscriptSegment[];
  locale: UiLocale;
  difficulty?: ShadowingDifficulty;
  existingReport?: QaEvaluationReport | null;
  onReportComplete: (report: QaEvaluationReport) => void | Promise<void>;
  onSeekToTimestamp?: (sec: number) => void;
  onPlaySegmentRange?: (startSec: number, endSec: number, onDone?: () => void) => void;
  onStopSegmentRange?: () => void;
}

type SessionPhase = 'launcher' | 'generating' | 'active' | 'evaluating' | 'report';

export const QaSessionView: React.FC<QaSessionViewProps> = ({
  material,
  scopedSegments,
  locale,
  difficulty = 'regular',
  existingReport = null,
  onReportComplete,
  onSeekToTimestamp,
  onPlaySegmentRange,
  onStopSegmentRange,
}) => {
  const t = getTranslations(locale);
  const activeScopedSegments =
    Array.isArray(scopedSegments) && scopedSegments.length > 0
      ? [...scopedSegments].sort((a, b) => a.startTime - b.startTime)
      : [...material.segments].sort((a, b) => a.startTime - b.startTime);
  const scopeStartSec = activeScopedSegments[0]?.startTime ?? 0;
  const scopeEndSec =
    activeScopedSegments[activeScopedSegments.length - 1]?.endTime ??
    Math.max(scopeStartSec + 1, material.durationSec || 1);
  const autoQuestionCount = computeDynamicQaQuestionCount(activeScopedSegments);

  const [phase, setPhase] = useState<SessionPhase>(existingReport ? 'report' : 'launcher');
  const [questions, setQuestions] = useState<QaQuestionItem[]>([]);
  const [activeScopedIds, setActiveScopedIds] = useState<string[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [turns, setTurns] = useState<QaAnswerTurn[]>([]);
  const [report, setReport] = useState<QaEvaluationReport | null>(existingReport);
  const [sourceTier, setSourceTier] = useState<'cloud' | 'local_nano'>('cloud');
  const [spreadWarning, setSpreadWarning] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);

  // Per-question answer controls
  const [inputMode, setInputMode] = useState<'voice' | 'text'>('voice');
  const [typedDraft, setTypedDraft] = useState('');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceTelemetry, setVoiceTelemetry] = useState<Partial<QaAnswerTurn> | null>(null);
  const [isListeningContent, setIsListeningContent] = useState(false);
  const [playingReportQuestionId, setPlayingReportQuestionId] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [qaRecordingSec, setQaRecordingSec] = useState(0);
  const [qaLiveEngine, setQaLiveEngine] = useState<'gemini_live' | 'sensevoice' | 'batch'>('gemini_live');
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});

  // Audio capture refs
  const stopTtsRef = useRef<(() => void) | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletRef = useRef<AudioWorkletNode | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const qaLocalAccumulatorRef = useRef<LocalAsrLiveAccumulator | null>(null);
  const qaLocalIntervalRef = useRef<number | null>(null);
  const qaTimerIntervalRef = useRef<number | null>(null);
  const latestLiveTextRef = useRef<string>('');
  const voiceTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const liveHandleRef = useRef<{
    sendPcmChunk: (b: Uint8Array) => void;
    stop: () => Promise<string>;
    close: () => void;
  } | null>(null);
  const recStartRef = useRef<number>(0);

  const stopContentPlayback = () => {
    setIsListeningContent(false);
    setPlayingReportQuestionId(null);
    onStopSegmentRange?.();
  };

  useEffect(() => {
    if (!isRecording) return;
    const el = voiceTextareaRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [voiceTranscript, isRecording]);

  useEffect(() => {
    if (existingReport) {
      setReport(existingReport);
      setPhase('report');
    }
  }, [existingReport?.id]);

  useEffect(() => {
    return () => {
      stopTtsRef.current?.();
      onStopSegmentRange?.();
      liveHandleRef.current?.close();
      cleanupRecorder();
    };
  }, []);

  const activeQuestion = questions[currentIdx] || null;

  const playCurrentQuestion = async (question: QaQuestionItem) => {
    stopContentPlayback();
    stopTtsRef.current?.();
    setIsSpeaking(true);
    try {
      const res = await speakQaQuestion(question.questionText, material.language);
      stopTtsRef.current = res.stop;
    } finally {
      setTimeout(() => setIsSpeaking(false), 600);
    }
  };

  const handleToggleListenContent = (question: QaQuestionItem) => {
    if (isListeningContent) {
      stopContentPlayback();
      return;
    }
    stopTtsRef.current?.();
    const { startSec, endSec } = resolveQuestionAudioRange(question, activeScopedSegments);
    if (onPlaySegmentRange) {
      setIsListeningContent(true);
      onPlaySegmentRange(startSec, endSec, () => {
        setIsListeningContent(false);
      });
    } else if (onSeekToTimestamp) {
      onSeekToTimestamp(startSec);
    }
  };

  const handleStartSession = async () => {
    setErrorMsg(null);
    setStatusNotice(null);
    setSpreadWarning(null);
    setMicPermissionDenied(false);
    setPhase('generating');
    try {
      const gen = await generateQaSession({
        material,
        scopedSegments: activeScopedSegments,
        uiLocale: locale,
      });
      setQuestions(gen.questions);
      setActiveScopedIds(gen.scopedSegmentIds);
      setTurns([]);
      setCurrentIdx(0);
      setSourceTier(gen.sourceTier);
      setTypedDraft('');
      setVoiceTranscript('');
      setVoiceTelemetry(null);
      setIsListeningContent(false);
      if (gen.downgradeNotice) setStatusNotice(gen.downgradeNotice);
      if (!gen.spreadCheck.ok && gen.spreadCheck.warning) {
        setSpreadWarning(gen.spreadCheck.warning);
      }
      setPhase('active');
      if (gen.questions[0]) {
        void playCurrentQuestion(gen.questions[0]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.qa.generateError);
      setPhase('launcher');
    }
  };

  const handleToggleReportPlayback = (
    fb: QaQuestionFeedback,
    q: QaQuestionItem | undefined,
    reportSegments: TranscriptSegment[]
  ) => {
    if (playingReportQuestionId === fb.questionId) {
      stopContentPlayback();
      return;
    }
    stopTtsRef.current?.();
    setIsListeningContent(false);
    const range = resolveQuestionAudioRange(
      {
        sourceTimestampSec: q?.sourceTimestampSec ?? fb.sourceTimestampSec,
        sourceEndTimestampSec: q?.sourceEndTimestampSec,
        sourceSegmentIds: q?.sourceSegmentIds ?? fb.sourceSegmentIds,
      },
      reportSegments
    );
    if (onPlaySegmentRange) {
      setPlayingReportQuestionId(fb.questionId);
      onPlaySegmentRange(range.startSec, range.endSec, () => {
        setPlayingReportQuestionId((cur) => (cur === fb.questionId ? null : cur));
      });
    } else if (onSeekToTimestamp) {
      onSeekToTimestamp(range.startSec);
    }
  };

  const cleanupRecorder = () => {
    if (qaLocalIntervalRef.current) {
      window.clearInterval(qaLocalIntervalRef.current);
      qaLocalIntervalRef.current = null;
    }
    if (qaTimerIntervalRef.current) {
      window.clearInterval(qaTimerIntervalRef.current);
      qaTimerIntervalRef.current = null;
    }
    qaLocalAccumulatorRef.current?.reset();
    qaLocalAccumulatorRef.current = null;
    if (workletRef.current) {
      workletRef.current.port.onmessage = null;
      try {
        workletRef.current.disconnect();
      } catch {
        // Ignore
      }
      workletRef.current = null;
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
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
  };

  const startVoiceRecording = async () => {
    stopContentPlayback();
    stopTtsRef.current?.();
    setErrorMsg(null);
    setMicPermissionDenied(false);
    pcmChunksRef.current = [];
    latestLiveTextRef.current = '';
    setVoiceTranscript('');
    setVoiceTelemetry(null);
    setQaRecordingSec(0);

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
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      // Use native hardware sample rate and downsample explicitly to 16 kHz mono
      const ctx = new AudioCtx();
      await ctx.resume().catch(() => {});
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      silentGain.connect(ctx.destination);
      silentGainRef.current = silentGain;

      const hardCached =
        difficulty === 'hard' && (await checkCacheStatus('hard').catch(() => false));
      if (hardCached) {
        setQaLiveEngine('sensevoice');
        liveHandleRef.current = null;
        const accumulator = new LocalAsrLiveAccumulator({
          language: material.language,
          transcribeFn: (pcm, lang) => transcribeChunk('hard', pcm, lang),
        });
        qaLocalAccumulatorRef.current = accumulator;
        qaLocalIntervalRef.current = window.setInterval(() => {
          const acc = qaLocalAccumulatorRef.current;
          if (!acc) return;
          void acc
            .tick()
            .then((accumulatedText) => {
              if (accumulatedText && qaLocalAccumulatorRef.current === acc) {
                latestLiveTextRef.current = accumulatedText;
                setVoiceTranscript(accumulatedText);
              }
            })
            .catch(() => {
              // Non-fatal: final SenseVoice pass runs on Stop
            });
        }, 1600);
      } else {
        setQaLiveEngine('gemini_live');
        const handle = platform.liveAsr.connect(material.language, 1200, {
          onTranscript: (text) => {
            const cleaned = cleanRepetitionLoops(text);
            if (cleaned) {
              latestLiveTextRef.current = cleaned;
              setVoiceTranscript(cleaned);
            }
          },
          onError: () => {
            // Non-fatal: batch transcription runs on Stop
          },
        });
        liveHandleRef.current = handle;
      }

      const handlePcmFrame = (rawChannel: Float32Array) => {
        if (!rawChannel || rawChannel.length === 0) return;
        const downsampled = downsampleTo16kMono(rawChannel, ctx.sampleRate);
        if (downsampled.length === 0) return;
        pcmChunksRef.current.push(downsampled);
        if (qaLocalAccumulatorRef.current) {
          qaLocalAccumulatorRef.current.pushPcm(downsampled);
        }
        if (liveHandleRef.current) {
          liveHandleRef.current.sendPcmChunk(float32ToInt16Bytes(downsampled));
        }
      };

      let workletAttached = false;
      if (
        typeof AudioWorkletNode !== 'undefined' &&
        typeof ctx.audioWorklet?.addModule === 'function'
      ) {
        try {
          const workletUrl =
            typeof chrome !== 'undefined' && chrome.runtime?.getURL
              ? chrome.runtime.getURL('worklets/pcm-capture.worklet.js')
              : '/worklets/pcm-capture.worklet.js';
          await ctx.audioWorklet.addModule(workletUrl);
          // Match registerProcessor('echo-pcm-capture', ...) in pcm-capture.worklet.ts
          const node = new AudioWorkletNode(ctx, 'echo-pcm-capture');
          node.port.onmessage = (e: MessageEvent<Float32Array | { samples?: Float32Array }>) => {
            const chunk =
              e.data instanceof Float32Array
                ? e.data
                : e.data?.samples instanceof Float32Array
                ? e.data.samples
                : null;
            if (chunk) handlePcmFrame(chunk);
          };
          source.connect(node);
          node.connect(silentGain);
          workletRef.current = node;
          workletAttached = true;
        } catch (workletErr) {
          console.warn('[EchoLearning Q&A] AudioWorklet attach failed; using ScriptProcessor fallback:', workletErr);
        }
      }

      if (!workletAttached) {
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = (ev) => {
          const inputData = ev.inputBuffer.getChannelData(0);
          handlePcmFrame(new Float32Array(inputData));
        };
        source.connect(processor);
        processor.connect(silentGain);
        scriptProcessorRef.current = processor;
      }

      recStartRef.current = Date.now();
      qaTimerIntervalRef.current = window.setInterval(() => {
        setQaRecordingSec((Date.now() - recStartRef.current) / 1000);
      }, 200);
      setIsRecording(true);
    } catch (err) {
      cleanupRecorder();
      const errName = err instanceof Error ? err.name : '';
      const isPermDenied =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError';
      console.warn('[EchoLearning Q&A] Microphone capture failed:', err);
      setMicPermissionDenied(isPermDenied);
      setInputMode('text');
      setErrorMsg(isPermDenied ? t.qa.permissionDeniedHint : t.qa.micDeniedHint);
    }
  };

  const stopVoiceRecording = async () => {
    setIsRecording(false);
    setIsTranscribing(true);

    if (qaLocalIntervalRef.current) {
      window.clearInterval(qaLocalIntervalRef.current);
      qaLocalIntervalRef.current = null;
    }
    if (qaTimerIntervalRef.current) {
      window.clearInterval(qaTimerIntervalRef.current);
      qaTimerIntervalRef.current = null;
    }

    let liveText = latestLiveTextRef.current.trim();
    if (liveHandleRef.current) {
      try {
        const drained = (await liveHandleRef.current.stop()) || '';
        if (drained.trim()) {
          liveText = cleanRepetitionLoops(drained);
          latestLiveTextRef.current = liveText;
        }
      } catch {
        // Fallback to accumulated live text / batch transcribe below
      }
      liveHandleRef.current = null;
    }

    cleanupRecorder();

    try {
      const merged = concatFloat32Arrays(pcmChunksRef.current);
      pcmChunksRef.current = [];
      const fallbackDur = Math.max(0.2, (Date.now() - recStartRef.current) / 1000);
      if (merged.length < 1600) {
        setVoiceTranscript(liveText);
        setVoiceTelemetry(
          summarizeQaAnswerDelivery({
            rawTranscript: liveText,
            durationSec: fallbackDur,
            pauseCount: 0,
            language: material.language,
          })
        );
        return;
      }

      const wavBlob = float32ToPcm16Wav(merged, 16000);
      const wavBuf = await wavBlob.arrayBuffer();
      const acoustics = await analyzeWavInWorker(wavBuf).catch(() => null);

      let finalText = liveText.trim();
      let wordConfidences: Array<{ word?: string; probability?: number | null }> | undefined;

      if (difficulty === 'hard' && (await checkCacheStatus('hard').catch(() => false))) {
        const localRes = await transcribeFinal('hard', merged, material.language).catch((e) => {
          console.warn('[EchoLearning Q&A] Local SenseVoice transcription failed:', e);
          return null;
        });
        if (localRes?.text) {
          finalText = localRes.text.trim();
          wordConfidences = localRes.wordConfidences;
        }
      }

      if (!finalText) {
        const cloudRes = await platform.ai
          .transcribeAudio({
            audioBlob: wavBlob,
            filename: 'qa-answer.wav',
            language: material.language,
            targetText: '',
            durationSec: acoustics?.durationSec ?? fallbackDur,
            clientAcoustics: acoustics,
            strictLiteral: true,
          })
          .catch(() => null);
        if (cloudRes?.recognizedText) {
          finalText = cloudRes.recognizedText.trim();
        }
      }

      setVoiceTranscript(finalText);
      setVoiceTelemetry(
        summarizeQaAnswerDelivery({
          rawTranscript: finalText,
          durationSec: acoustics?.durationSec ?? fallbackDur,
          pauseCount: acoustics?.pauseCount ?? 0,
          language: material.language,
          wordConfidences,
        })
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleNextOrFinish = async () => {
    if (!activeQuestion) return;
    stopContentPlayback();
    stopTtsRef.current?.();

    const answerText = (inputMode === 'text' ? typedDraft : voiceTranscript).trim();
    const turn: QaAnswerTurn = {
      questionId: activeQuestion.id,
      answerMode: inputMode,
      rawTranscript: answerText,
      ...(inputMode === 'voice' && voiceTelemetry ? voiceTelemetry : {}),
      answeredAt: new Date().toISOString(),
    };

    const nextTurns = [...turns.filter((x) => x.questionId !== activeQuestion.id), turn];
    setTurns(nextTurns);

    if (currentIdx + 1 < questions.length) {
      const nextIdx = currentIdx + 1;
      setCurrentIdx(nextIdx);
      latestLiveTextRef.current = '';
      setTypedDraft('');
      setVoiceTranscript('');
      setVoiceTelemetry(null);
      setQaRecordingSec(0);
      setErrorMsg(null);
      void playCurrentQuestion(questions[nextIdx]);
      return;
    }

    // Batch Call 2: Evaluate all N Q&A pairs in one structured call
    setPhase('evaluating');
    setErrorMsg(null);
    try {
      const finalReport = await evaluateQaSession({
        material,
        questions,
        turns: nextTurns,
        uiLocale: locale,
        scopedSegmentIds: activeScopedIds,
        preferredTier: sourceTier,
      });
      setReport(finalReport);
      setPhase('report');
      await onReportComplete(finalReport);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.qa.evaluateError);
      setPhase('active');
    }
  };

  // --- Launcher ---
  if (phase === 'launcher') {
    return (
      <div className="bg-[#191b25] border border-[#3b494c] rounded-2xl p-4 space-y-3.5 min-w-0">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#00e5ff]/15 border border-[#00e5ff]/40 flex items-center justify-center shrink-0">
            <MessageCircleQuestion className="w-4 h-4 text-[#00e5ff]" />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="font-display text-sm font-bold text-[#e1e1ef]">{t.qa.title}</h3>
            <p className="text-xs text-[#bac9cc] leading-relaxed">{t.qa.launcherDesc}</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div
            data-testid="qa-scope-summary"
            className="px-3 py-2 rounded-xl bg-[#0c0e17] border border-[#3b494c] text-xs text-[#c3f5ff] font-mono-tabular leading-snug"
          >
            {t.qa.scopeSummary(
              formatTimestamp(scopeStartSec),
              formatTimestamp(scopeEndSec),
              activeScopedSegments.length,
              autoQuestionCount
            )}
          </div>
          <p className="text-[11px] text-[#849396]">{t.qa.quotaNote}</p>
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs text-[#ffb4ab] bg-[#93000a]/25 border border-[#ffb4ab]/35 rounded-xl px-3 py-2">
            {errorMsg}
          </p>
        )}

        <button
          type="button"
          onClick={() => void handleStartSession()}
          className="echo-primary w-full text-xs py-2.5 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <MessageCircleQuestion className="w-4 h-4 shrink-0" />
          <span>{t.qa.startBtn}</span>
        </button>
      </div>
    );
  }

  // --- Generating / Evaluating ---
  if (phase === 'generating' || phase === 'evaluating') {
    return (
      <div className="bg-[#191b25] border border-[#3b494c] rounded-2xl p-6 flex flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#00e5ff]" />
        <p className="text-xs font-semibold text-[#c3f5ff]">
          {phase === 'generating' ? t.qa.generatingMsg : t.qa.evaluatingMsg}
        </p>
      </div>
    );
  }

  // --- Active Question Card (Single Focused Card, Zero Vertical Bloat) ---
  if (phase === 'active' && activeQuestion) {
    const progressPct = Math.round(((currentIdx + 1) / questions.length) * 100);
    const hasAnswer = (inputMode === 'text' ? typedDraft : voiceTranscript).trim().length > 0;
    const isLast = currentIdx + 1 === questions.length;

    return (
      <div className="bg-[#191b25] border border-[#00e5ff]/40 rounded-2xl p-4 space-y-3.5 min-w-0">
        {statusNotice && (
          <p role="status" className="text-[11px] text-[#ffb1c4] bg-[#ffb1c4]/10 border border-[#ffb1c4]/30 rounded-lg px-2.5 py-1.5">
            {statusNotice}
          </p>
        )}
        {spreadWarning && (
          <p className="text-[11px] text-[#bac9cc] bg-[#0c0e17] border border-[#3b494c] rounded-lg px-2.5 py-1.5">
            {spreadWarning}
          </p>
        )}

        {/* Progress Header */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-mono-tabular font-bold text-[#00e5ff]">
              Q{currentIdx + 1} / {questions.length}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#282933] text-[#c3f5ff] border border-[#3b494c] truncate">
              {activeQuestion.topic}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#0c0e17] overflow-hidden">
            <div
              className="h-full bg-[#00e5ff] rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Question Text & Audio Controls */}
        <div className="p-3.5 rounded-xl bg-[#0c0e17] border border-[#3b494c] space-y-2.5">
          <p className="text-sm font-medium text-[#e1e1ef] leading-relaxed break-words">
            {activeQuestion.questionText}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void playCurrentQuestion(activeQuestion)}
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#282933] hover:bg-[#373943] text-[#c3f5ff] border border-[#3b494c] flex items-center gap-1 cursor-pointer"
            >
              <Volume2 className={`w-3.5 h-3.5 ${isSpeaking ? 'text-[#c2ff77]' : 'text-[#00e5ff]'}`} />
              <span>{t.qa.replayQuestion}</span>
            </button>
            <button
              type="button"
              data-testid="qa-listen-content-btn"
              aria-pressed={isListeningContent}
              onClick={() => handleToggleListenContent(activeQuestion)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                isListeningContent
                  ? 'bg-[#c2ff77]/20 text-[#c2ff77] border-[#c2ff77]/50'
                  : 'bg-[#282933] hover:bg-[#373943] text-[#bac9cc] border-[#3b494c]'
              }`}
            >
              {isListeningContent ? (
                <Square className="w-3 h-3 fill-current" />
              ) : (
                <Headphones className="w-3.5 h-3.5 text-[#00e5ff]" />
              )}
              <span>{isListeningContent ? t.qa.stopListening : t.qa.listenContent}</span>
            </button>
          </div>
        </div>

        {/* Answer Mode Toggle */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={inputMode === 'voice'}
            disabled={isRecording}
            onClick={() => setInputMode('voice')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
              inputMode === 'voice'
                ? 'bg-[#00e5ff]/20 text-[#c3f5ff] border border-[#00e5ff]/50'
                : 'bg-[#0c0e17] text-[#bac9cc] border border-[#3b494c]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{t.qa.voiceMode}</span>
          </button>
          <button
            type="button"
            aria-pressed={inputMode === 'text'}
            disabled={isRecording}
            onClick={() => setInputMode('text')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
              inputMode === 'text'
                ? 'bg-[#00e5ff]/20 text-[#c3f5ff] border border-[#00e5ff]/50'
                : 'bg-[#0c0e17] text-[#bac9cc] border border-[#3b494c]'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>{t.qa.typeAnswer}</span>
          </button>
        </div>

        {/* Input Panel */}
        {inputMode === 'voice' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isTranscribing}
              onClick={() =>
                isRecording ? void stopVoiceRecording() : void startVoiceRecording()
              }
              className={`w-full py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                isRecording
                  ? 'bg-[#ffb1c4] text-[#0c0e17]'
                  : 'bg-[#00e5ff] text-[#001f24]'
              }`}
            >
              {isTranscribing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.qa.transcribing}</span>
                </>
              ) : isRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{t.qa.stopAnswer}</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>{t.qa.recordAnswer}</span>
                </>
              )}
            </button>
            {isRecording && (
              <div
                data-testid="qa-live-status"
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0c0e17] border border-[#00e5ff]/40 text-[11px]"
              >
                <span className="inline-flex items-center gap-1.5 text-[#c3f5ff] font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[#c2ff77] animate-pulse shrink-0" />
                  <span>{t.qa.liveListeningLabel}</span>
                </span>
                <span className="font-mono-tabular text-[#bac9cc] shrink-0">
                  {qaLiveEngine === 'sensevoice'
                    ? 'SenseVoice'
                    : 'Gemini Live'}{' '}
                  · {qaRecordingSec.toFixed(1)}s
                </span>
              </div>
            )}
            <textarea
              ref={voiceTextareaRef}
              rows={3}
              aria-label={t.qa.voiceTextareaAria}
              data-testid="qa-voice-transcript-input"
              value={voiceTranscript}
              readOnly={isRecording || isTranscribing}
              onChange={(e) => setVoiceTranscript(e.target.value)}
              placeholder={t.qa.voicePlaceholder}
              className="w-full p-2.5 text-xs bg-[#0c0e17] border border-[#3b494c] focus:border-[#00e5ff] rounded-xl text-[#e1e1ef] placeholder:text-[#849396] leading-relaxed break-words outline-none resize-y max-h-40 overflow-y-auto transcript-scroll"
            />
            {!isRecording && !isTranscribing && voiceTranscript.trim().length > 0 && (
              <p className="text-[11px] text-[#849396]">{t.qa.reviewVoiceHint}</p>
            )}
          </div>
        ) : (
          <textarea
            rows={3}
            value={typedDraft}
            onChange={(e) => setTypedDraft(e.target.value)}
            placeholder={t.qa.textPlaceholder}
            className="w-full p-2.5 text-xs bg-[#0c0e17] border border-[#3b494c] focus:border-[#00e5ff] rounded-xl text-[#e1e1ef] placeholder:text-[#849396] outline-none resize-none"
          />
        )}

        {errorMsg && (
          <div
            role="alert"
            className="text-xs text-[#ffb4ab] bg-[#93000a]/25 border border-[#ffb4ab]/35 rounded-xl px-3 py-2 space-y-2"
          >
            <p>{errorMsg}</p>
            {micPermissionDenied && platform.extension && (
              <button
                type="button"
                onClick={() => void platform.extension?.openMicSetupTab()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#282933] hover:bg-[#373943] text-[#c3f5ff] border border-[#00e5ff]/45 cursor-pointer"
              >
                <Settings2 className="w-3 h-3 text-[#00e5ff]" />
                <span>{t.qa.openMicSetup}</span>
              </button>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={isRecording || isTranscribing}
            onClick={() => {
              stopContentPlayback();
              stopTtsRef.current?.();
              setPhase('launcher');
            }}
            className="px-3 py-1.5 rounded-full text-xs text-[#bac9cc] hover:text-[#e1e1ef] bg-[#282933] border border-[#3b494c] cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            disabled={isRecording || isTranscribing}
            onClick={() => void handleNextOrFinish()}
            className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
              hasAnswer
                ? 'bg-[#c2ff77] text-[#1f3700]'
                : 'bg-[#282933] text-[#e1e1ef] border border-[#3b494c]'
            }`}
          >
            {isLast ? t.qa.finishBtn : t.qa.nextBtn}
          </button>
        </div>
      </div>
    );
  }

  // --- Completed Q&A Report ---
  if (phase === 'report' && report) {
    const isTextOnly = report.pillars.confidenceFluency === null;
    const pillarCards = [
      {
        label: t.qa.pillarComprehension,
        score: report.pillars.comprehensionRecall,
        weight: `${Math.round(report.weightsApplied.comprehensionRecall * 1000) / 10}%`,
        color: 'text-[#00e5ff]',
      },
      {
        label: t.qa.pillarAccuracy,
        score: report.pillars.accuracyCompleteness,
        weight: `${Math.round(report.weightsApplied.accuracyCompleteness * 1000) / 10}%`,
        color: 'text-[#c2ff77]',
      },
      {
        label: t.qa.pillarExpression,
        score: report.pillars.expressionGrammarPhrasing,
        weight: `${Math.round(report.weightsApplied.expressionGrammarPhrasing * 1000) / 10}%`,
        color: 'text-[#c3f5ff]',
      },
      {
        label: t.qa.pillarFluency,
        score: report.pillars.confidenceFluency,
        weight: isTextOnly
          ? 'N/A'
          : `${Math.round(report.weightsApplied.confidenceFluency * 1000) / 10}%`,
        color: isTextOnly ? 'text-[#849396]' : 'text-[#ffb1c4]',
      },
    ];

    return (
      <div className="space-y-4 min-w-0">
        {/* Overall Summary Header */}
        <div className="bg-[#191b25] border border-[#3b494c] rounded-2xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00e5ff] block">
                {t.qa.reportTitle}
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold font-display font-mono-tabular text-[#c2ff77]">
                  {Math.round(report.overallScore)}
                </span>
                <span className="text-xs text-[#849396]">/100</span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#282933] border border-[#3b494c] text-[#bac9cc]">
                  {report.sourceTier === 'local_nano' ? t.qa.localNanoBadge : t.qa.cloudBadge}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                stopContentPlayback();
                setReport(null);
                setPhase('launcher');
              }}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#282933] hover:bg-[#373943] text-[#c3f5ff] border border-[#00e5ff]/40 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.qa.retakeBtn}</span>
            </button>
          </div>
          <p className="text-xs text-[#bac9cc] leading-relaxed">{report.summary}</p>
          {isTextOnly && (
            <p className="text-[11px] text-[#849396]">{t.qa.textOnlyNormalizedNote}</p>
          )}
        </div>

        {/* 4-Pillar Score Cards */}
        <div className="grid grid-cols-2 gap-2">
          {pillarCards.map((p) => (
            <div
              key={p.label}
              className="bg-[#0c0e17] border border-[#3b494c] rounded-xl p-3 space-y-1 min-w-0"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-medium text-[#bac9cc] truncate">
                  {p.label}
                </span>
                <span className="text-[10px] font-mono-tabular text-[#849396] shrink-0">
                  {p.weight}
                </span>
              </div>
              <div className={`text-lg font-bold font-mono-tabular ${p.color}`}>
                {p.score === null ? 'N/A' : `${Math.round(p.score)}%`}
              </div>
            </div>
          ))}
        </div>

        {/* Collapsible Q1-QN Review Cards */}
        <div className="space-y-2">
          {(() => {
            const reportSegments =
              report.scopedSegmentIds && report.scopedSegmentIds.length > 0
                ? material.segments.filter((s) => report.scopedSegmentIds!.includes(s.id))
                : material.segments;
            const effectiveReportSegments =
              reportSegments.length > 0 ? reportSegments : material.segments;

            return report.itemFeedback.map((fb, idx) => {
              const q = report.questions.find((item) => item.id === fb.questionId);
              const isOpen = Boolean(expandedCards[fb.questionId] ?? idx === 0);
              const isPlayingThis = playingReportQuestionId === fb.questionId;
              const range = resolveQuestionAudioRange(
                {
                  sourceTimestampSec: q?.sourceTimestampSec ?? fb.sourceTimestampSec,
                  sourceEndTimestampSec: q?.sourceEndTimestampSec,
                  sourceSegmentIds: q?.sourceSegmentIds ?? fb.sourceSegmentIds,
                },
                effectiveReportSegments
              );
              const badgeClass =
                fb.status === 'strong'
                  ? 'bg-[#c2ff77]/15 text-[#c2ff77] border-[#c2ff77]/40'
                  : fb.status === 'partial'
                  ? 'bg-[#00e5ff]/15 text-[#c3f5ff] border-[#00e5ff]/40'
                  : 'bg-[#ffb1c4]/15 text-[#ffb1c4] border-[#ffb1c4]/40';
              const statusLabel =
                fb.status === 'strong'
                  ? t.qa.statusStrong
                  : fb.status === 'partial'
                  ? t.qa.statusPartial
                  : t.qa.statusMissed;

              return (
                <div
                  key={fb.questionId}
                  className="bg-[#191b25] border border-[#3b494c] rounded-xl overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedCards((prev) => ({
                        ...prev,
                        [fb.questionId]: !isOpen,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#1d1f29]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-tabular text-xs font-bold text-[#00e5ff] shrink-0">
                        Q{idx + 1}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badgeClass}`}
                      >
                        {statusLabel}
                      </span>
                      <span className="text-xs text-[#e1e1ef] truncate">
                        {q?.topic || ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-tabular text-xs font-semibold text-[#bac9cc]">
                        {Math.round(fb.score)}%
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#849396]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#849396]" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-3.5 pb-3.5 pt-1 border-t border-[#3b494c]/60 space-y-2 text-xs">
                      {q?.questionText && (
                        <p className="text-[#e1e1ef] font-medium leading-relaxed">
                          {q.questionText}
                        </p>
                      )}

                      {(onPlaySegmentRange || onSeekToTimestamp) && (
                        <button
                          type="button"
                          data-testid={`qa-report-play-btn-${fb.questionId}`}
                          aria-pressed={isPlayingThis}
                          onClick={() =>
                            handleToggleReportPlayback(fb, q, effectiveReportSegments)
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono-tabular font-semibold border cursor-pointer transition-colors ${
                            isPlayingThis
                              ? 'bg-[#c2ff77]/20 text-[#c2ff77] border-[#c2ff77]/50'
                              : 'bg-[#0c0e17] text-[#00e5ff] border-[#00e5ff]/40 hover:bg-[#282933]'
                          }`}
                        >
                          {isPlayingThis ? (
                            <Square className="w-3 h-3 fill-current" />
                          ) : (
                            <Play className="w-3 h-3 fill-current" />
                          )}
                          <span>
                            {formatTimestamp(range.startSec)} – {formatTimestamp(range.endSec)}
                          </span>
                        </button>
                      )}

                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold text-[#849396] block">
                          {t.qa.yourAnswerLabel}
                        </span>
                        <p className="p-2 rounded-lg bg-[#0c0e17] border border-[#3b494c] text-[#e1e1ef] break-words">
                          {fb.userAnswer || t.qa.noAnswerRecorded}
                        </p>
                      </div>

                      <p className="text-[#bac9cc] leading-relaxed">{fb.feedback}</p>

                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold text-[#c2ff77] block">
                          {t.qa.modelAnswerLabel}
                        </span>
                        <p className="p-2 rounded-lg bg-[#c2ff77]/8 border border-[#c2ff77]/25 text-[#e1e1ef] break-words">
                          {fb.modelAnswer}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            });
          })()}
        </div>
      </div>
    );
  }

  return null;
};
