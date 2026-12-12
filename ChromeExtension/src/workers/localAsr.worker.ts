import {
  LogitsProcessor,
  LogitsProcessorList,
  env,
  pipeline,
  type AutomaticSpeechRecognitionOutput,
  type AutomaticSpeechRecognitionPipeline,
} from '@huggingface/transformers';
import type { LanguageCode, TranscribeWordConfidence } from '../types';

export type LocalAsrMode = 'hard';

export const WHISPER_MODEL_ID = 'onnx-community/whisper-base';
export const TRANSFORMERS_CACHE_NAME = 'transformers-cache';

export type LocalAsrWorkerPayload =
  | { type: 'init'; wasmBaseUrl?: string }
  | { type: 'checkCacheStatus'; mode: LocalAsrMode }
  | { type: 'loadModel'; mode: LocalAsrMode; wasmBaseUrl?: string }
  | { type: 'transcribeChunk'; mode: LocalAsrMode; pcm: ArrayBuffer; language: LanguageCode }
  | { type: 'transcribeFinal'; mode: LocalAsrMode; pcm: ArrayBuffer; language: LanguageCode }
  | { type: 'clearLocalModels' };

export type LocalAsrWorkerRequest = LocalAsrWorkerPayload & { id: string };

export type LocalAsrWorkerResponse =
  | {
      id: string;
      type: 'progress';
      mode: LocalAsrMode;
      progress: number;
      file?: string;
      status?: string;
    }
  | {
      id: string;
      ok: true;
      cached?: boolean;
      device?: 'webgpu' | 'wasm';
      text?: string;
      wordConfidences?: TranscribeWordConfidence[];
      meanConfidence?: number | null;
    }
  | {
      id: string;
      ok: false;
      error: string;
    };

let configuredWasmBaseUrl = '';
let whisperPipelinePromise: Promise<AutomaticSpeechRecognitionPipeline> | null = null;
let whisperDevice: 'webgpu' | 'wasm' = 'wasm';

function applyEnvConfig(wasmBaseUrl?: string) {
  if (wasmBaseUrl) {
    configuredWasmBaseUrl = wasmBaseUrl;
  } else if (
    !configuredWasmBaseUrl &&
    typeof chrome !== 'undefined' &&
    chrome.runtime?.getURL
  ) {
    configuredWasmBaseUrl = chrome.runtime.getURL('ort/');
  }

  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  env.useBrowserCache = true;
  env.useWasmCache = false;

  const onnxBackend = env.backends?.onnx;
  if (onnxBackend?.wasm) {
    onnxBackend.wasm.proxy = false;
    if (configuredWasmBaseUrl) {
      onnxBackend.wasm.wasmPaths = configuredWasmBaseUrl;
    }
  }
}

async function detectDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<unknown | null> };
    };
    if (nav && 'gpu' in nav && typeof nav.gpu?.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // Fall back cleanly to WASM
  }
  return 'wasm';
}

function createProgressTracker(requestId: string, mode: LocalAsrMode) {
  const fileTotals = new Map<string, { loaded: number; total: number }>();
  let lastPercent = -1;

  return (info: {
    status?: string;
    file?: string;
    loaded?: number;
    total?: number;
    progress?: number;
  }) => {
    if (!info) return;
    const key = info.file || 'model';
    if (typeof info.loaded === 'number' && typeof info.total === 'number' && info.total > 0) {
      fileTotals.set(key, { loaded: info.loaded, total: info.total });
    } else if (typeof info.progress === 'number') {
      fileTotals.set(key, { loaded: info.progress, total: 100 });
    }

    let sumLoaded = 0;
    let sumTotal = 0;
    for (const entry of fileTotals.values()) {
      sumLoaded += entry.loaded;
      sumTotal += entry.total;
    }

    const rawPct =
      sumTotal > 0
        ? Math.round((sumLoaded / sumTotal) * 100)
        : typeof info.progress === 'number'
        ? Math.round(info.progress)
        : lastPercent >= 0
        ? lastPercent
        : 0;

    const clamped = Math.max(0, Math.min(100, rawPct));
    if (clamped !== lastPercent || info.status === 'ready') {
      lastPercent = clamped;
      self.postMessage({
        id: requestId,
        type: 'progress',
        mode,
        progress: info.status === 'ready' ? 100 : clamped,
        file: info.file,
        status: info.status,
      } satisfies LocalAsrWorkerResponse);
    }
  };
}

class TokenConfidenceLogitsProcessor extends LogitsProcessor {
  probs: number[] = [];

  _call(_inputIds: bigint[][], logits: { data?: Float32Array; dims?: number[] }) {
    const data = logits?.data;
    if (data && data.length > 0) {
      let maxVal = -Infinity;
      for (let i = 0; i < data.length; i += 1) {
        if (data[i] > maxVal) maxVal = data[i];
      }
      let sumExp = 0;
      for (let i = 0; i < data.length; i += 1) {
        sumExp += Math.exp(data[i] - maxVal);
      }
      const prob = sumExp > 0 ? Math.min(1, Math.max(0, 1 / sumExp)) : 0.85;
      this.probs.push(Number(prob.toFixed(3)));
    }
    return logits;
  }
}

async function checkModelCached(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(TRANSFORMERS_CACHE_NAME);
    const keys = await cache.keys();
    const whisperUrls = keys
      .map((req) => req.url)
      .filter((u) => u.includes(WHISPER_MODEL_ID));
    return (
      whisperUrls.some((u) => u.includes('encoder_model')) &&
      whisperUrls.some((u) => u.includes('decoder_model'))
    );
  } catch {
    return false;
  }
}

async function getWhisperPipeline(
  requestId: string
): Promise<{ pipe: AutomaticSpeechRecognitionPipeline; device: 'webgpu' | 'wasm' }> {
  applyEnvConfig();
  if (whisperPipelinePromise) {
    const pipe = await whisperPipelinePromise;
    return { pipe, device: whisperDevice };
  }

  const preferredDevice = await detectDevice();
  const progress_callback = createProgressTracker(requestId, 'hard');

  const loadWithDevice = async (dev: 'webgpu' | 'wasm') => {
    const pipe = await pipeline('automatic-speech-recognition', WHISPER_MODEL_ID, {
      dtype: 'q8',
      device: dev,
      progress_callback,
    });
    whisperDevice = dev;
    return pipe;
  };

  whisperPipelinePromise = (async () => {
    try {
      return await loadWithDevice(preferredDevice);
    } catch (err) {
      if (preferredDevice === 'webgpu') {
        return await loadWithDevice('wasm');
      }
      throw err;
    }
  })();

  try {
    const pipe = await whisperPipelinePromise;
    return { pipe, device: whisperDevice };
  } catch (err) {
    whisperPipelinePromise = null;
    throw err;
  }
}

function buildWordConfidencesFromOutput(
  output: AutomaticSpeechRecognitionOutput,
  tokenProbs: number[]
): { wordConfidences: TranscribeWordConfidence[]; meanConfidence: number | null } {
  const chunks = Array.isArray(output.chunks) ? output.chunks : [];
  const words: string[] =
    chunks.length > 0
      ? chunks.map((c) => String(c.text || '').trim()).filter(Boolean)
      : String(output.text || '')
          .trim()
          .split(/\s+/)
          .filter(Boolean);

  if (words.length === 0) {
    return { wordConfidences: [], meanConfidence: null };
  }

  const probs = tokenProbs.length > 0 ? tokenProbs : words.map(() => 0.85);
  const wordConfidences: TranscribeWordConfidence[] = words.map((word, idx) => {
    const start = Math.floor((idx * probs.length) / words.length);
    const end = Math.max(start + 1, Math.floor(((idx + 1) * probs.length) / words.length));
    let sum = 0;
    let count = 0;
    for (let p = start; p < end && p < probs.length; p += 1) {
      sum += probs[p];
      count += 1;
    }
    const probability = count > 0 ? Number((sum / count).toFixed(3)) : 0.85;
    return { word, probability };
  });

  const total = wordConfidences.reduce((s, item) => s + (item.probability ?? 0.85), 0);
  const meanConfidence = Number((total / wordConfidences.length).toFixed(3));
  return { wordConfidences, meanConfidence };
}

async function runWhisper(
  requestId: string,
  pcmFloat32: Float32Array,
  language: LanguageCode,
  isFinal: boolean
) {
  const { pipe, device } = await getWhisperPipeline(requestId);
  const whisperLang = language === 'ja' ? 'japanese' : 'english';

  if (!isFinal) {
    const out = (await pipe(pcmFloat32, {
      language: whisperLang,
      task: 'transcribe',
      return_timestamps: false,
    })) as AutomaticSpeechRecognitionOutput;
    return {
      device,
      text: String(out.text || '').trim(),
    };
  }

  const confProc = new TokenConfidenceLogitsProcessor();
  const procList = new LogitsProcessorList();
  procList.push(confProc);

  let out: AutomaticSpeechRecognitionOutput;
  try {
    out = (await pipe(pcmFloat32, {
      language: whisperLang,
      task: 'transcribe',
      return_timestamps: 'word',
      chunk_length_s: 30,
      stride_length_s: 5,
      logits_processor: procList,
    })) as AutomaticSpeechRecognitionOutput;
  } catch {
    out = (await pipe(pcmFloat32, {
      language: whisperLang,
      task: 'transcribe',
      return_timestamps: false,
      chunk_length_s: 30,
      stride_length_s: 5,
    })) as AutomaticSpeechRecognitionOutput;
  }

  const { wordConfidences, meanConfidence } = buildWordConfidencesFromOutput(
    out,
    confProc.probs
  );

  return {
    device,
    text: String(out.text || '').trim(),
    wordConfidences,
    meanConfidence,
  };
}

async function clearCachedModels() {
  try {
    if (whisperPipelinePromise) {
      const pipe = await whisperPipelinePromise.catch(() => null);
      await pipe?.dispose?.().catch(() => {});
      whisperPipelinePromise = null;
    }
    if (typeof caches !== 'undefined') {
      await caches.delete(TRANSFORMERS_CACHE_NAME);
    }
  } catch {
    // Best-effort cleanup
  }
}

self.addEventListener('message', (event: MessageEvent<LocalAsrWorkerRequest>) => {
  const msg = event.data;
  if (!msg || !msg.id) return;

  void (async () => {
    try {
      if (msg.type === 'init') {
        applyEnvConfig(msg.wasmBaseUrl);
        const device = await detectDevice();
        self.postMessage({ id: msg.id, ok: true, device } satisfies LocalAsrWorkerResponse);
        return;
      }

      if (msg.type === 'checkCacheStatus') {
        const cached = await checkModelCached();
        self.postMessage({ id: msg.id, ok: true, cached } satisfies LocalAsrWorkerResponse);
        return;
      }

      if (msg.type === 'loadModel') {
        applyEnvConfig(msg.wasmBaseUrl);
        const { device } = await getWhisperPipeline(msg.id);
        self.postMessage({ id: msg.id, ok: true, cached: true, device } satisfies LocalAsrWorkerResponse);
        return;
      }

      if (msg.type === 'transcribeChunk') {
        const pcm = new Float32Array(msg.pcm);
        const res = await runWhisper(msg.id, pcm, msg.language, false);
        self.postMessage({ id: msg.id, ok: true, ...res } satisfies LocalAsrWorkerResponse);
        return;
      }

      if (msg.type === 'transcribeFinal') {
        const pcm = new Float32Array(msg.pcm);
        const res = await runWhisper(msg.id, pcm, msg.language, true);
        self.postMessage({ id: msg.id, ok: true, ...res } satisfies LocalAsrWorkerResponse);
        return;
      }

      if (msg.type === 'clearLocalModels') {
        await clearCachedModels();
        self.postMessage({ id: msg.id, ok: true } satisfies LocalAsrWorkerResponse);
        return;
      }

      self.postMessage({
        id: (msg as { id: string }).id,
        ok: false,
        error: 'Unknown local ASR worker message type.',
      } satisfies LocalAsrWorkerResponse);
    } catch (err) {
      self.postMessage({
        id: msg.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      } satisfies LocalAsrWorkerResponse);
    }
  })();
});
