import type { FuriganaResult } from '../services/furiganaUtils';
import { escapeHtml } from '../services/furiganaUtils';
import { tokenizeDeterministic } from '../services/geminiClient';

interface PendingCall {
  resolve: (val: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let workerInstance: Worker | null = null;
let nextReqId = 1;
const pending = new Map<number, PendingCall>();

function resolveWorkerUrl(): string {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL('workers/furigana.worker.js');
  }
  return '/workers/furigana.worker.js';
}

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;

  try {
    const worker = new Worker(resolveWorkerUrl(), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
      const msg = event.data;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.ok) {
        entry.resolve(msg.result);
      } else {
        entry.reject(new Error(msg.error || 'Furigana worker error'));
      }
    };
    worker.onerror = (err) => {
      const error = new Error(err.message || 'Furigana worker failed');
      for (const [id, entry] of pending.entries()) {
        clearTimeout(entry.timer);
        entry.reject(error);
        pending.delete(id);
      }
      worker.terminate();
      workerInstance = null;
    };
    workerInstance = worker;
    return worker;
  } catch {
    return null;
  }
}

function sendWorkerRequest<T>(
  payload: Record<string, unknown>,
  timeoutMs = 15_000
): Promise<T> {
  const worker = getWorker();
  if (!worker) {
    return Promise.reject(new Error('Web Worker unavailable for offline Furigana.'));
  }
  const id = nextReqId++;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Furigana worker timed out.'));
    }, timeoutMs);
    pending.set(id, {
      resolve: (v) => resolve(v as T),
      reject,
      timer,
    });
    worker.postMessage({ id, ...payload });
  });
}

function fallbackResult(text: string): FuriganaResult {
  return {
    text,
    furigana: text,
    rubyHtml: escapeHtml(text),
    tokens: tokenizeDeterministic(text, 'ja'),
  };
}

export async function generateFuriganaLocal(text: string): Promise<FuriganaResult> {
  const clean = (text || '').trim();
  if (!clean) return fallbackResult('');
  try {
    return await sendWorkerRequest<FuriganaResult>({ type: 'tokenize', text: clean });
  } catch {
    return fallbackResult(clean);
  }
}

export async function generateFuriganaBatchLocal(texts: string[]): Promise<FuriganaResult[]> {
  if (!texts || texts.length === 0) return [];
  try {
    return await sendWorkerRequest<FuriganaResult[]>(
      { type: 'tokenize_batch', texts },
      30_000
    );
  } catch {
    return texts.map((t) => fallbackResult(t));
  }
}

export function disposeFuriganaWorker(): void {
  if (!workerInstance) return;
  workerInstance.terminate();
  workerInstance = null;
  for (const [id, entry] of pending.entries()) {
    clearTimeout(entry.timer);
    entry.reject(new Error('Furigana worker disposed.'));
    pending.delete(id);
  }
}
