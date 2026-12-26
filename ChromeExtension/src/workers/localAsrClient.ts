import {
  LEGACY_TRANSFORMERS_CACHE_NAME,
  SENSEVOICE_CACHE_NAME,
  SENSEVOICE_URLS,
} from '../services/senseVoiceFrontend';
import type { LanguageCode, TranscribeWordConfidence } from '../types';
import type {
  LocalAsrMode,
  LocalAsrWorkerPayload,
  LocalAsrWorkerRequest,
  LocalAsrWorkerResponse,
} from './localAsr.worker';

export type { LocalAsrMode };

const HF_OPTIONAL_ORIGINS = ['https://huggingface.co/*', 'https://*.hf.co/*'];

interface PendingLocalJob {
  resolve: (res: Extract<LocalAsrWorkerResponse, { ok: true }>) => void;
  reject: (err: Error) => void;
  onProgress?: (progress: number, info?: { file?: string; status?: string }) => void;
}

let workerInstance: Worker | null = null;
let initPromise: Promise<void> | null = null;
let reqCounter = 0;
const pending = new Map<string, PendingLocalJob>();

function getExtensionAssetUrl(relPath: string): string {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(relPath);
  }
  return `/${relPath}`;
}

function getWorker(): Worker {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers are unavailable in this environment.');
  }
  if (workerInstance) return workerInstance;

  const workerUrl = getExtensionAssetUrl('workers/localAsr.worker.js');
  const w = new Worker(workerUrl, { type: 'module' });

  w.onmessage = (event: MessageEvent<LocalAsrWorkerResponse>) => {
    const msg = event.data;
    if (!msg?.id) return;
    const job = pending.get(msg.id);
    if (!job) return;

    if ('type' in msg && msg.type === 'progress') {
      job.onProgress?.(msg.progress, { file: msg.file, status: msg.status });
      return;
    }

    pending.delete(msg.id);
    if ('ok' in msg && msg.ok) {
      job.resolve(msg);
    } else if ('ok' in msg && !msg.ok) {
      job.reject(new Error(msg.error || 'Local ASR worker failed.'));
    }
  };

  w.onerror = (err) => {
    const message = err instanceof ErrorEvent && err.message ? err.message : 'Local ASR worker crashed.';
    for (const [id, job] of pending.entries()) {
      job.reject(new Error(message));
      pending.delete(id);
    }
    w.terminate();
    workerInstance = null;
    initPromise = null;
  };

  workerInstance = w;
  return w;
}

function sendWorkerRequest(
  payload: LocalAsrWorkerPayload,
  options?: {
    transferables?: Transferable[];
    onProgress?: (progress: number, info?: { file?: string; status?: string }) => void;
  }
): Promise<Extract<LocalAsrWorkerResponse, { ok: true }>> {
  const w = getWorker();
  const id = `lasr_${++reqCounter}_${Date.now()}`;
  const req = { ...payload, id } as LocalAsrWorkerRequest;

  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve,
      reject,
      onProgress: options?.onProgress,
    });
    try {
      w.postMessage(req, options?.transferables || []);
    } catch (err) {
      pending.delete(id);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

async function ensureWorkerInitialized(): Promise<void> {
  if (initPromise) return initPromise;
  const wasmBaseUrl = getExtensionAssetUrl('ort/');
  initPromise = sendWorkerRequest({ type: 'init', wasmBaseUrl })
    .then(() => undefined)
    .catch((err) => {
      initPromise = null;
      throw err;
    });
  return initPromise;
}

/**
 * Checks Chrome Cache Storage (`echo-sensevoice-cache`) without spinning up the worker.
 */
export async function checkCacheStatus(_mode: LocalAsrMode = 'hard'): Promise<boolean> {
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

async function measureCacheBytes(cacheName: string): Promise<number> {
  const hasCache = await caches.has(cacheName);
  if (!hasCache) return 0;
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  let totalBytes = 0;
  for (const req of keys) {
    const res = await cache.match(req);
    if (!res) continue;
    const lenHeader = Number(res.headers.get('content-length') || 0);
    if (Number.isFinite(lenHeader) && lenHeader > 0) {
      totalBytes += lenHeader;
    } else {
      const blob = await res.blob().catch(() => null);
      if (blob) totalBytes += blob.size;
    }
  }
  return totalBytes;
}

export async function getLocalModelCacheBytes(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  try {
    const [svBytes, legacyBytes] = await Promise.all([
      measureCacheBytes(SENSEVOICE_CACHE_NAME),
      measureCacheBytes(LEGACY_TRANSFORMERS_CACHE_NAME),
    ]);
    return svBytes + legacyBytes;
  } catch {
    return 0;
  }
}

export async function hasHuggingFaceHostPermission(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.permissions?.contains) {
    return true;
  }
  return new Promise<boolean>((resolve) => {
    try {
      chrome.permissions.contains({ origins: HF_OPTIONAL_ORIGINS }, (granted) => {
        resolve(Boolean(granted));
      });
    } catch {
      resolve(false);
    }
  });
}

/**
 * Must be called synchronously inside a user click gesture so Chrome shows the
 * optional_host_permissions prompt for Hugging Face weights.
 */
export function requestHuggingFaceHostPermission(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.permissions?.request) {
    return Promise.resolve(true);
  }
  return new Promise<boolean>((resolve) => {
    try {
      chrome.permissions.request({ origins: HF_OPTIONAL_ORIGINS }, (granted) => {
        if (chrome.runtime?.lastError) {
          resolve(false);
          return;
        }
        resolve(Boolean(granted));
      });
    } catch {
      resolve(false);
    }
  });
}

export async function loadModel(
  mode: LocalAsrMode,
  onProgress?: (progress: number, info?: { file?: string; status?: string }) => void
): Promise<{ device: 'webgpu' | 'wasm' }> {
  await ensureWorkerInitialized();
  const wasmBaseUrl = getExtensionAssetUrl('ort/');
  const res = await sendWorkerRequest(
    { type: 'loadModel', mode, wasmBaseUrl },
    { onProgress }
  );
  return { device: res.device || 'wasm' };
}

export async function transcribeChunk(
  mode: LocalAsrMode,
  pcmFloat32: Float32Array,
  language: LanguageCode
): Promise<{ text: string; skipped?: boolean; device?: 'webgpu' | 'wasm' }> {
  await ensureWorkerInitialized();
  const copy = new Float32Array(pcmFloat32);
  const res = await sendWorkerRequest(
    { type: 'transcribeChunk', mode, pcm: copy.buffer, language },
    { transferables: [copy.buffer] }
  );
  return {
    text: String(res.text || ''),
    skipped: Boolean(res.skipped),
    device: res.device,
  };
}

export async function transcribeFinal(
  mode: LocalAsrMode,
  pcmFloat32: Float32Array,
  language: LanguageCode
): Promise<{
  text: string;
  wordConfidences?: TranscribeWordConfidence[];
  meanConfidence?: number | null;
  device?: 'webgpu' | 'wasm';
}> {
  await ensureWorkerInitialized();
  const copy = new Float32Array(pcmFloat32);
  const res = await sendWorkerRequest(
    { type: 'transcribeFinal', mode, pcm: copy.buffer, language },
    { transferables: [copy.buffer] }
  );
  return {
    text: String(res.text || ''),
    wordConfidences: res.wordConfidences,
    meanConfidence: res.meanConfidence,
    device: res.device,
  };
}

export async function clearLocalModels(): Promise<void> {
  if (workerInstance) {
    try {
      await sendWorkerRequest({ type: 'clearLocalModels' });
    } catch {
      // Fall back to direct cache deletion
    }
  }
  if (typeof caches !== 'undefined') {
    await Promise.all([
      caches.delete(SENSEVOICE_CACHE_NAME).catch(() => false),
      caches.delete(LEGACY_TRANSFORMERS_CACHE_NAME).catch(() => false),
    ]);
  }
}

let prewarmPromise: Promise<boolean> | null = null;

/**
 * Idempotently pre-warms the SenseVoice ONNX session ONLY when the model
 * files are already cached in `echo-sensevoice-cache`. Never triggers a
 * remote Hugging Face download.
 */
export function prewarmLocalAsrModel(): Promise<boolean> {
  if (prewarmPromise) return prewarmPromise;
  prewarmPromise = (async () => {
    const cached = await checkCacheStatus('hard');
    if (!cached) return false;
    await loadModel('hard');
    return true;
  })().catch((err) => {
    console.warn('[EchoLearning SenseVoice] Pre-warm failed:', err);
    return false;
  }).finally(() => {
    prewarmPromise = null;
  });
  return prewarmPromise;
}

export function unloadLocalAsrWorker(): void {
  prewarmPromise = null;
  if (workerInstance) {
    for (const [id, job] of pending.entries()) {
      job.reject(new Error('Local ASR worker unloaded.'));
      pending.delete(id);
    }
    workerInstance.terminate();
    workerInstance = null;
    initPromise = null;
  }
}

/**
 * Terminates the active SenseVoice worker immediately after a session finishes
 * so WASM linear memory is reclaimed by Chrome.
 */
export function recycleLocalAsrWorker(): void {
  unloadLocalAsrWorker();
}
