import * as ort from 'onnxruntime-web';
import {
  buildSenseVoiceControlIds,
  decodeSenseVoiceCtc,
  extractSenseVoiceFeatures,
  LEGACY_TRANSFORMERS_CACHE_NAME,
  parseAmMvn,
  SENSEVOICE_CACHE_NAME,
  SENSEVOICE_URLS,
  splitPcmByVad,
  type CmvnStats,
} from '../services/senseVoiceFrontend';
import type { LanguageCode, TranscribeWordConfidence } from '../types';

export type LocalAsrMode = 'hard';

export const SENSEVOICE_CACHE_KEY = SENSEVOICE_CACHE_NAME;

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
      skipped?: boolean;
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

export interface DisposableTensor {
  data: Float32Array | Int32Array | BigInt64Array | Uint8Array;
  dims: readonly number[];
  dispose(): void;
}

export interface InferenceSessionLike {
  run(feeds: Record<string, DisposableTensor>): Promise<Record<string, DisposableTensor>>;
  release?: () => Promise<void>;
}

/**
 * Runs a single SenseVoice chunk through `session.run()` with strict `try/finally`
 * tensor disposal so WASM linear memory never leaks across 30–40 min sessions.
 * Directly exported for deterministic 100-chunk disposal stress testing in Node.
 */
export async function runInferenceWithTensorDisposal<T extends DisposableTensor>(params: {
  session: { run(feeds: Record<string, T>): Promise<Record<string, DisposableTensor>> };
  createTensor: {
    float32: (data: Float32Array, dims: readonly number[]) => T;
    int32: (data: Int32Array, dims: readonly number[]) => T;
  };
  pcmChunk: Float32Array;
  language: LanguageCode;
  cmvn: CmvnStats;
  tokens: string[];
}): Promise<{
  text: string;
  wordConfidences: TranscribeWordConfidence[];
  meanConfidence: number | null;
}> {
  const { data: featData, numFrames, featDim } = extractSenseVoiceFeatures(
    params.pcmChunk,
    params.cmvn
  );
  if (numFrames <= 0) {
    return { text: '', wordConfidences: [], meanConfidence: null };
  }

  const controlIds = buildSenseVoiceControlIds(params.language);
  const speechTensor = params.createTensor.float32(featData, [1, numFrames, featDim]);
  const lengthsTensor = params.createTensor.int32(Int32Array.from([numFrames]), [1]);
  const languageTensor = params.createTensor.int32(
    Int32Array.from([controlIds.languageId]),
    [1]
  );
  const textnormTensor = params.createTensor.int32(
    Int32Array.from([controlIds.textnormId]),
    [1]
  );

  let outputs: Record<string, DisposableTensor> | null = null;
  try {
    outputs = await params.session.run({
      speech: speechTensor,
      speech_lengths: lengthsTensor,
      language: languageTensor,
      textnorm: textnormTensor,
    });
    const logitsTensor = outputs.ctc_logits || Object.values(outputs)[0];
    if (!logitsTensor || !(logitsTensor.data instanceof Float32Array)) {
      return { text: '', wordConfidences: [], meanConfidence: null };
    }
    const outFrames = Number(logitsTensor.dims[1] ?? numFrames);
    const vocabSize = Number(logitsTensor.dims[2] ?? params.tokens.length);
    return decodeSenseVoiceCtc({
      logits: logitsTensor.data,
      numFrames: outFrames,
      vocabSize,
      tokens: params.tokens,
      language: params.language,
    });
  } finally {
    speechTensor.dispose();
    lengthsTensor.dispose();
    languageTensor.dispose();
    textnormTensor.dispose();
    if (outputs) {
      for (const outTensor of Object.values(outputs)) {
        outTensor?.dispose?.();
      }
    }
  }
}

let configuredWasmBaseUrl = '';
let activeDevice: 'webgpu' | 'wasm' = 'wasm';
let loadedStatePromise: Promise<{
  session: ort.InferenceSession;
  cmvn: CmvnStats;
  tokens: string[];
  device: 'webgpu' | 'wasm';
}> | null = null;

function applyOrtEnv(wasmBaseUrl?: string) {
  if (wasmBaseUrl) {
    configuredWasmBaseUrl = wasmBaseUrl;
  } else if (
    !configuredWasmBaseUrl &&
    typeof chrome !== 'undefined' &&
    chrome.runtime?.getURL
  ) {
    configuredWasmBaseUrl = chrome.runtime.getURL('ort/');
  }

  if (configuredWasmBaseUrl) {
    ort.env.wasm.wasmPaths = configuredWasmBaseUrl;
  }
  ort.env.wasm.proxy = false;
  ort.env.wasm.numThreads = 1;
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

function emitProgress(
  requestId: string,
  progress: number,
  file?: string,
  status?: string
) {
  self.postMessage({
    id: requestId,
    type: 'progress',
    mode: 'hard',
    progress: Math.max(0, Math.min(100, Math.round(progress))),
    file,
    status,
  } satisfies LocalAsrWorkerResponse);
}

async function fetchAndCacheAsset(
  cache: Cache | null,
  url: string,
  fileLabel: string,
  onBytes: (loaded: number, total: number) => void
): Promise<ArrayBuffer> {
  if (cache) {
    const hit = await cache.match(url);
    if (hit) {
      const buf = await hit.arrayBuffer();
      onBytes(buf.byteLength, buf.byteLength);
      return buf;
    }
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download ${fileLabel} (HTTP ${res.status}).`);
  }
  const total = Number(res.headers.get('content-length') || 0);
  if (!res.body) {
    const buf = await res.arrayBuffer();
    if (cache) {
      await cache.put(url, new Response(buf.slice(0), { headers: { 'content-length': String(buf.byteLength) } }));
    }
    onBytes(buf.byteLength, buf.byteLength);
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      onBytes(loaded, total || loaded);
    }
  }
  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  if (cache) {
    await cache.put(
      url,
      new Response(merged.buffer.slice(0), {
        headers: { 'content-length': String(merged.byteLength) },
      })
    );
  }
  return merged.buffer;
}

async function checkSenseVoiceCached(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const has = await caches.has(SENSEVOICE_CACHE_NAME);
    if (!has) return false;
    const cache = await caches.open(SENSEVOICE_CACHE_NAME);
    const [m, c, t] = await Promise.all([
      cache.match(SENSEVOICE_URLS.model),
      cache.match(SENSEVOICE_URLS.cmvn),
      cache.match(SENSEVOICE_URLS.tokens),
    ]);
    return Boolean(m && c && t);
  } catch {
    return false;
  }
}

async function ensureSenseVoiceLoaded(requestId: string) {
  applyOrtEnv();
  if (loadedStatePromise) return loadedStatePromise;

  loadedStatePromise = (async () => {
    const cache =
      typeof caches !== 'undefined' ? await caches.open(SENSEVOICE_CACHE_NAME).catch(() => null) : null;

    // Best-effort purge of legacy Whisper cache once SenseVoice is activated
    if (typeof caches !== 'undefined') {
      void caches.delete(LEGACY_TRANSFORMERS_CACHE_NAME).catch(() => {});
    }

    const fileBytes = new Map<string, { loaded: number; total: number }>();
    const updateTotal = (file: string, status: string) => (loaded: number, total: number) => {
      fileBytes.set(file, { loaded, total: total || loaded || 1 });
      let sumL = 0;
      let sumT = 0;
      for (const entry of fileBytes.values()) {
        sumL += entry.loaded;
        sumT += entry.total;
      }
      const pct = sumT > 0 ? Math.min(96, Math.round((sumL / sumT) * 96)) : 0;
      emitProgress(requestId, pct, file, status);
    };

    const [cmvnBuf, tokensBuf, modelBuf] = await Promise.all([
      fetchAndCacheAsset(cache, SENSEVOICE_URLS.cmvn, 'am.mvn', updateTotal('am.mvn', 'downloading')),
      fetchAndCacheAsset(cache, SENSEVOICE_URLS.tokens, 'tokens.json', updateTotal('tokens.json', 'downloading')),
      fetchAndCacheAsset(cache, SENSEVOICE_URLS.model, 'model_quant.onnx', updateTotal('model_quant.onnx', 'downloading')),
    ]);

    const cmvn = parseAmMvn(new TextDecoder().decode(cmvnBuf));
    const tokens = JSON.parse(new TextDecoder().decode(tokensBuf)) as string[];

    emitProgress(requestId, 98, 'model_quant.onnx', 'initializing');
    const preferred = await detectDevice();
    let session: ort.InferenceSession;
    try {
      session = await ort.InferenceSession.create(new Uint8Array(modelBuf), {
        executionProviders: preferred === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'],
      });
      activeDevice = preferred;
    } catch (err) {
      if (preferred === 'webgpu') {
        console.warn('[EchoLearning SenseVoice] WebGPU init failed; falling back to WASM:', err);
        session = await ort.InferenceSession.create(new Uint8Array(modelBuf), {
          executionProviders: ['wasm'],
        });
        activeDevice = 'wasm';
      } else {
        throw err;
      }
    }

    emitProgress(requestId, 100, 'model_quant.onnx', 'ready');
    return { session, cmvn, tokens, device: activeDevice };
  })().catch((err) => {
    loadedStatePromise = null;
    throw err;
  });

  return loadedStatePromise;
}

const ortTensorFactory = {
  float32: (data: Float32Array, dims: readonly number[]) =>
    new ort.Tensor('float32', data, dims) as unknown as DisposableTensor,
  int32: (data: Int32Array, dims: readonly number[]) =>
    new ort.Tensor('int32', data, dims) as unknown as DisposableTensor,
};

async function runSenseVoice(
  requestId: string,
  pcmFloat32: Float32Array,
  language: LanguageCode,
  isFinal: boolean
) {
  const { session, cmvn, tokens, device } = await ensureSenseVoiceLoaded(requestId);
  const runSession = session as unknown as {
    run(feeds: Record<string, DisposableTensor>): Promise<Record<string, DisposableTensor>>;
  };

  if (!isFinal) {
    const out = await runInferenceWithTensorDisposal({
      session: runSession,
      createTensor: ortTensorFactory,
      pcmChunk: pcmFloat32,
      language,
      cmvn,
      tokens,
    });
    return { device, text: out.text };
  }

  const vadChunks = splitPcmByVad(pcmFloat32, {
    sampleRate: 16000,
    targetChunkSec: 20,
    maxChunkSec: 25,
  });

  const texts: string[] = [];
  const allWordConfs: TranscribeWordConfidence[] = [];

  for (const chunk of vadChunks) {
    const res = await runInferenceWithTensorDisposal({
      session: runSession,
      createTensor: ortTensorFactory,
      pcmChunk: chunk.samples,
      language,
      cmvn,
      tokens,
    });
    if (res.text) texts.push(res.text);
    if (res.wordConfidences.length > 0) allWordConfs.push(...res.wordConfidences);
  }

  const sep = language === 'ja' ? '' : ' ';
  const combinedText = texts.join(sep).trim();
  const meanConfidence =
    allWordConfs.length > 0
      ? Number(
          (
            allWordConfs.reduce((s, w) => s + (w.probability ?? 0), 0) /
            allWordConfs.length
          ).toFixed(3)
        )
      : null;

  return {
    device,
    text: combinedText,
    wordConfidences: allWordConfs,
    meanConfidence,
  };
}

async function clearCachedModels() {
  try {
    if (loadedStatePromise) {
      const state = await loadedStatePromise.catch(() => null);
      await state?.session?.release?.().catch(() => {});
      loadedStatePromise = null;
    }
    if (typeof caches !== 'undefined') {
      await Promise.all([
        caches.delete(SENSEVOICE_CACHE_NAME).catch(() => false),
        caches.delete(LEGACY_TRANSFORMERS_CACHE_NAME).catch(() => false),
      ]);
    }
  } catch {
    // Best-effort cleanup
  }
}

export interface SerializedRunner {
  enqueuePreview<T>(
    previewId: string,
    task: () => Promise<T>
  ): Promise<{ skipped: true } | { skipped: false; value: T }>;
  enqueueFinal<T>(task: () => Promise<T>): Promise<T>;
  getPendingCount(): number;
}

/**
 * Single-flight async serializer ensuring `ort.InferenceSession.run()` is NEVER
 * invoked concurrently. Queued preview jobs are skipped immediately if a newer
 * preview or a final pass has already been enqueued.
 */
export function createSerializedRunner(): SerializedRunner {
  let chain: Promise<void> = Promise.resolve();
  let latestPreviewId: string | null = null;
  let pendingFinalCount = 0;
  let pendingCount = 0;

  return {
    enqueuePreview<T>(
      previewId: string,
      task: () => Promise<T>
    ): Promise<{ skipped: true } | { skipped: false; value: T }> {
      latestPreviewId = previewId;
      pendingCount += 1;
      return new Promise((resolve, reject) => {
        const job = async () => {
          try {
            if (pendingFinalCount > 0 || latestPreviewId !== previewId) {
              resolve({ skipped: true });
              return;
            }
            const value = await task();
            resolve({ skipped: false, value });
          } catch (err) {
            reject(err);
          } finally {
            pendingCount = Math.max(0, pendingCount - 1);
          }
        };
        chain = chain.then(job, job);
      });
    },
    enqueueFinal<T>(task: () => Promise<T>): Promise<T> {
      pendingFinalCount += 1;
      pendingCount += 1;
      return new Promise((resolve, reject) => {
        const job = async () => {
          try {
            const value = await task();
            resolve(value);
          } catch (err) {
            reject(err);
          } finally {
            pendingFinalCount = Math.max(0, pendingFinalCount - 1);
            pendingCount = Math.max(0, pendingCount - 1);
          }
        };
        chain = chain.then(job, job);
      });
    },
    getPendingCount() {
      return pendingCount;
    },
  };
}

const inferenceQueue = createSerializedRunner();

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function') {
self.addEventListener('message', (event: MessageEvent<LocalAsrWorkerRequest>) => {
  const msg = event.data;
  if (!msg || !msg.id) return;

  void (async () => {
    try {
      if (msg.type === 'init') {
        applyOrtEnv(msg.wasmBaseUrl);
        const device = await detectDevice();
        self.postMessage({ id: msg.id, ok: true, device } satisfies LocalAsrWorkerResponse);
        return;
      }

      if (msg.type === 'checkCacheStatus') {
        const cached = await checkSenseVoiceCached();
        self.postMessage({ id: msg.id, ok: true, cached } satisfies LocalAsrWorkerResponse);
        return;
      }

      if (msg.type === 'loadModel') {
        applyOrtEnv(msg.wasmBaseUrl);
        const { device } = await ensureSenseVoiceLoaded(msg.id);
        self.postMessage({ id: msg.id, ok: true, cached: true, device } satisfies LocalAsrWorkerResponse);
        return;
      }

      if (msg.type === 'transcribeChunk') {
        const pcm = new Float32Array(msg.pcm);
        const queued = await inferenceQueue.enqueuePreview(msg.id, () =>
          runSenseVoice(msg.id, pcm, msg.language, false)
        );
        if (queued.skipped) {
          self.postMessage({
            id: msg.id,
            ok: true,
            skipped: true,
            text: '',
          } satisfies LocalAsrWorkerResponse);
        } else {
          self.postMessage({
            id: msg.id,
            ok: true,
            ...queued.value,
          } satisfies LocalAsrWorkerResponse);
        }
        return;
      }

      if (msg.type === 'transcribeFinal') {
        const pcm = new Float32Array(msg.pcm);
        const res = await inferenceQueue.enqueueFinal(() =>
          runSenseVoice(msg.id, pcm, msg.language, true)
        );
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
}
