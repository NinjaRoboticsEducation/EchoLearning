import {
  normalizeShadowingDifficulty,
  type DictionaryLookupResult,
  type GeminiModelsConfig,
  type LanguageCode,
  type SavedMaterial,
  type SavedVocabularyItem,
  type ShadowingAssessmentReport,
  type ShadowingDifficulty,
  type SubtitleQualityTier,
  type ThinkingLevel,
  type UiLocale,
  type VideoMaterial,
  type WordToken,
} from '../types';
import type { ExtensionSettingsState, StorageEstimateInfo } from '../platform/types';
import { clearLocalModels, getLocalModelCacheBytes } from '../workers/localAsrClient';

export const EXT_DB_NAME = 'echolearning_ext_v1';
export const EXT_DB_VERSION = 2;

export interface ExtModelOverrides extends GeminiModelsConfig {
  subtitleLite: string;
  transcribe: string;
  tts: string;
}

export const DEFAULT_EXT_MODELS: ExtModelOverrides = {
  youtube: 'gemini-4-hydrogen',
  subtitleLite: 'gemini-3.5-flash-lite',
  liveAsr: 'gemini-3.5-transcribe-live',
  coaching: 'gemini-4-hydrogen',
  dictionary: 'gemini-3.1-flash-lite',
  transcribe: 'gemini-3.5-transcribe',
  tts: 'gemini-3.8-flash-lite-tts',
};

const STORAGE_KEYS = {
  apiKey: 'geminiApiKey',
  uiLocale: 'uiLocale',
  youtubeThinkingLevel: 'youtubeThinkingLevel',
  subtitleQualityTier: 'subtitleQualityTier',
  showFurigana: 'showFurigana',
  showTranslation: 'showTranslation',
  strictLiteralAsr: 'strictLiteralAsr',
  shadowingDifficulty: 'shadowingDifficulty',
  models: 'models',
  micPermissionGranted: 'micPermissionGranted',
} as const;

export interface PcmChunkRecord {
  chunkKey: string;
  sessionId: string;
  seq: number;
  sampleRate: number;
  samples: ArrayBuffer;
  byteLength: number;
  createdAt: number;
}

interface DictionaryCacheRecord {
  cacheKey: string;
  language: LanguageCode;
  uiLocale: UiLocale;
  word: string;
  sentenceHash: string;
  result: DictionaryLookupResult;
  updatedAt: string;
}

interface TtsCacheRecord {
  cacheKey: string;
  language: LanguageCode;
  text: string;
  mimeType: string;
  audioBlob: Blob;
  updatedAt: string;
}

interface AudioRecordingRecord {
  recordingId: string;
  mimeType: string;
  audioBlob: Blob;
  createdAt: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function openExtensionDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment.'));
  }

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(EXT_DB_NAME, EXT_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains('materials')) {
        const materials = db.createObjectStore('materials', { keyPath: 'videoId' });
        materials.createIndex('by_updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('vocabulary')) {
        const vocab = db.createObjectStore('vocabulary', { keyPath: 'id' });
        vocab.createIndex('by_videoId', 'videoId', { unique: false });
        vocab.createIndex('by_language', 'language', { unique: false });
        vocab.createIndex('by_createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('history_reports')) {
        const history = db.createObjectStore('history_reports', { keyPath: 'id' });
        history.createIndex('by_videoId', 'videoId', { unique: false });
        history.createIndex('by_createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('dictionary_cache')) {
        const dict = db.createObjectStore('dictionary_cache', { keyPath: 'cacheKey' });
        dict.createIndex('by_updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('tts_cache')) {
        const tts = db.createObjectStore('tts_cache', { keyPath: 'cacheKey' });
        tts.createIndex('by_updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('audio_recordings')) {
        const audio = db.createObjectStore('audio_recordings', { keyPath: 'recordingId' });
        audio.createIndex('by_createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('pcm_chunks')) {
        const pcm = db.createObjectStore('pcm_chunks', { keyPath: 'chunkKey' });
        pcm.createIndex('by_sessionId', 'sessionId', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

function txPromise<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openExtensionDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error(`IndexedDB error on ${storeName}`));
      })
  );
}

function txRun(
  storeNames: string | string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => void
): Promise<void> {
  return openExtensionDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeNames, mode);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
        fn(tx);
      })
  );
}

// ---------------------------------------------------------------------------
// chrome.storage.local (TRUSTED_CONTEXTS) Wrapper
// ---------------------------------------------------------------------------

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

async function readChromeLocal<T>(keys: string[]): Promise<Record<string, T>> {
  if (hasChromeStorage()) {
    return (await chrome.storage.local.get(keys)) as Record<string, T>;
  }
  const out: Record<string, T> = {};
  if (typeof localStorage !== 'undefined') {
    for (const k of keys) {
      const raw = localStorage.getItem(`echolearning_ext_${k}`);
      if (raw !== null) {
        try {
          out[k] = JSON.parse(raw) as T;
        } catch {
          // Ignore corrupt local fallback
        }
      }
    }
  }
  return out;
}

async function writeChromeLocal(items: Record<string, unknown>): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set(items);
    return;
  }
  if (typeof localStorage !== 'undefined') {
    for (const [k, v] of Object.entries(items)) {
      localStorage.setItem(`echolearning_ext_${k}`, JSON.stringify(v));
    }
  }
}

async function removeChromeLocal(keys: string[]): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.remove(keys);
    return;
  }
  if (typeof localStorage !== 'undefined') {
    for (const k of keys) {
      localStorage.removeItem(`echolearning_ext_${k}`);
    }
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 10) return '••••' + trimmed.slice(-2);
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
}

export async function getGeminiApiKey(): Promise<string> {
  const data = await readChromeLocal<string>([STORAGE_KEYS.apiKey]);
  return typeof data[STORAGE_KEYS.apiKey] === 'string' ? data[STORAGE_KEYS.apiKey].trim() : '';
}

export async function setGeminiApiKey(apiKey: string): Promise<void> {
  const cleaned = apiKey.trim();
  if (!cleaned) {
    await removeChromeLocal([STORAGE_KEYS.apiKey]);
    return;
  }
  await writeChromeLocal({ [STORAGE_KEYS.apiKey]: cleaned });
}

export async function deleteGeminiApiKey(): Promise<void> {
  await removeChromeLocal([STORAGE_KEYS.apiKey]);
}

export function sanitizeModelOverrides(raw?: Partial<ExtModelOverrides> | null): ExtModelOverrides {
  const validRe = /^gemini-[a-z0-9._-]{3,64}$/i;
  const pick = (val: unknown, fallback: string): string => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (validRe.test(trimmed)) return trimmed;
    }
    return fallback;
  };
  return {
    youtube: pick(raw?.youtube, DEFAULT_EXT_MODELS.youtube),
    subtitleLite: pick(raw?.subtitleLite, DEFAULT_EXT_MODELS.subtitleLite),
    liveAsr: pick(raw?.liveAsr, DEFAULT_EXT_MODELS.liveAsr),
    coaching: pick(raw?.coaching, DEFAULT_EXT_MODELS.coaching),
    dictionary: pick(raw?.dictionary, DEFAULT_EXT_MODELS.dictionary),
    transcribe: pick(raw?.transcribe, DEFAULT_EXT_MODELS.transcribe),
    tts: pick(raw?.tts, DEFAULT_EXT_MODELS.tts),
  };
}

export async function getExtensionSettings(): Promise<ExtensionSettingsState> {
  const data = await readChromeLocal<unknown>([
    STORAGE_KEYS.apiKey,
    STORAGE_KEYS.uiLocale,
    STORAGE_KEYS.youtubeThinkingLevel,
    STORAGE_KEYS.subtitleQualityTier,
    STORAGE_KEYS.showFurigana,
    STORAGE_KEYS.showTranslation,
    STORAGE_KEYS.strictLiteralAsr,
    STORAGE_KEYS.shadowingDifficulty,
    STORAGE_KEYS.models,
    STORAGE_KEYS.micPermissionGranted,
  ]);
  const rawKeyVal = data[STORAGE_KEYS.apiKey];
  const rawKey = typeof rawKeyVal === 'string' ? rawKeyVal.trim() : '';
  const uiLocaleRaw = data[STORAGE_KEYS.uiLocale];
  const uiLocale: UiLocale =
    uiLocaleRaw === 'ja' || uiLocaleRaw === 'zh-Hant' || uiLocaleRaw === 'zh-Hans'
      ? uiLocaleRaw
      : 'en';
  // Enforce medium thinking strictly (migrating any legacy 'high' preference)
  const youtubeThinkingLevel: ThinkingLevel = 'medium';
  const tierRaw = data[STORAGE_KEYS.subtitleQualityTier];
  const subtitleQualityTier: SubtitleQualityTier =
    tierRaw === 'local' || tierRaw === 'high' || tierRaw === 'balanced'
      ? tierRaw
      : 'balanced';
  const showFurigana =
    typeof data[STORAGE_KEYS.showFurigana] === 'boolean'
      ? (data[STORAGE_KEYS.showFurigana] as boolean)
      : true;
  const showTranslation =
    typeof data[STORAGE_KEYS.showTranslation] === 'boolean'
      ? (data[STORAGE_KEYS.showTranslation] as boolean)
      : true;
  const strictLiteralAsr =
    typeof data[STORAGE_KEYS.strictLiteralAsr] === 'boolean'
      ? (data[STORAGE_KEYS.strictLiteralAsr] as boolean)
      : true;
  const diffRaw = data[STORAGE_KEYS.shadowingDifficulty];
  const shadowingDifficulty: ShadowingDifficulty =
    normalizeShadowingDifficulty(diffRaw);
  const models = sanitizeModelOverrides(
    (data[STORAGE_KEYS.models] as Partial<ExtModelOverrides> | undefined) ?? null
  );
  const micPermissionGranted = Boolean(data[STORAGE_KEYS.micPermissionGranted]);

  return {
    hasApiKey: rawKey.length > 0,
    maskedKeyHint: rawKey ? maskApiKey(rawKey) : undefined,
    uiLocale,
    youtubeThinkingLevel,
    subtitleQualityTier,
    showFurigana,
    showTranslation,
    strictLiteralAsr,
    shadowingDifficulty,
    models,
    micPermissionGranted,
  };
}

export async function updateExtensionSettings(patch: {
  uiLocale?: UiLocale;
  youtubeThinkingLevel?: ThinkingLevel;
  subtitleQualityTier?: SubtitleQualityTier;
  showFurigana?: boolean;
  showTranslation?: boolean;
  strictLiteralAsr?: boolean;
  shadowingDifficulty?: ShadowingDifficulty;
  models?: Partial<ExtModelOverrides>;
  micPermissionGranted?: boolean;
}): Promise<ExtensionSettingsState> {
  const current = await getExtensionSettings();
  const nextWrite: Record<string, unknown> = {};
  if (patch.uiLocale) nextWrite[STORAGE_KEYS.uiLocale] = patch.uiLocale;
  if (patch.youtubeThinkingLevel) {
    nextWrite[STORAGE_KEYS.youtubeThinkingLevel] = 'medium';
  }
  if (
    patch.subtitleQualityTier === 'local' ||
    patch.subtitleQualityTier === 'balanced' ||
    patch.subtitleQualityTier === 'high'
  ) {
    nextWrite[STORAGE_KEYS.subtitleQualityTier] = patch.subtitleQualityTier;
  }
  if (typeof patch.showFurigana === 'boolean') {
    nextWrite[STORAGE_KEYS.showFurigana] = patch.showFurigana;
  }
  if (typeof patch.showTranslation === 'boolean') {
    nextWrite[STORAGE_KEYS.showTranslation] = patch.showTranslation;
  }
  if (typeof patch.strictLiteralAsr === 'boolean') {
    nextWrite[STORAGE_KEYS.strictLiteralAsr] = patch.strictLiteralAsr;
  }
  const rawDiff: unknown = patch.shadowingDifficulty;
  if (
    rawDiff === 'regular' ||
    rawDiff === 'hard' ||
    rawDiff === 'easy' ||
    rawDiff === 'medium'
  ) {
    nextWrite[STORAGE_KEYS.shadowingDifficulty] = normalizeShadowingDifficulty(rawDiff);
  }
  if (patch.models) {
    nextWrite[STORAGE_KEYS.models] = sanitizeModelOverrides({
      ...current.models,
      ...patch.models,
    });
  }
  if (typeof patch.micPermissionGranted === 'boolean') {
    nextWrite[STORAGE_KEYS.micPermissionGranted] = patch.micPermissionGranted;
  }
  if (Object.keys(nextWrite).length > 0) {
    await writeChromeLocal(nextWrite);
  }
  return getExtensionSettings();
}

// ---------------------------------------------------------------------------
// Materials CRUD
// ---------------------------------------------------------------------------

export async function getAllExtMaterials(): Promise<SavedMaterial[]> {
  const rows = await txPromise<SavedMaterial[]>('materials', 'readonly', (store) => store.getAll());
  return rows.sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  );
}

export async function getExtMaterialById(videoId: string): Promise<SavedMaterial | null> {
  const row = await txPromise<SavedMaterial | undefined>('materials', 'readonly', (store) =>
    store.get(videoId)
  );
  return row ?? null;
}

export async function upsertExtMaterial(video: VideoMaterial | SavedMaterial): Promise<SavedMaterial[]> {
  const material: SavedMaterial = {
    ...video,
    updatedAt: (video as SavedMaterial).updatedAt || new Date().toISOString(),
  };
  await txPromise('materials', 'readwrite', (store) => store.put(material));
  return getAllExtMaterials();
}

export async function updateExtMaterialSegment(
  videoId: string,
  segmentId: string,
  payload: { text: string; tokens?: WordToken[]; startTime?: number; endTime?: number }
): Promise<boolean> {
  const existing = await getExtMaterialById(videoId);
  if (!existing) return false;
  let found = false;
  const segments = existing.segments.map((seg) => {
    if (seg.id !== segmentId) return seg;
    found = true;
    return {
      ...seg,
      text: payload.text,
      tokens: payload.tokens ?? seg.tokens,
      startTime: typeof payload.startTime === 'number' ? payload.startTime : seg.startTime,
      endTime: typeof payload.endTime === 'number' ? payload.endTime : seg.endTime,
    };
  });
  if (!found) return false;
  await upsertExtMaterial({
    ...existing,
    segments,
    updatedAt: new Date().toISOString(),
  });
  return true;
}

export async function deleteExtMaterial(videoId: string): Promise<SavedMaterial[]> {
  await txPromise('materials', 'readwrite', (store) => store.delete(videoId));
  return getAllExtMaterials();
}

// ---------------------------------------------------------------------------
// Vocabulary CRUD
// ---------------------------------------------------------------------------

function vocabDedupeKey(item: SavedVocabularyItem): string {
  return JSON.stringify([item.language, item.word.normalize('NFC').toLowerCase()]);
}

export async function getAllExtVocabulary(): Promise<SavedVocabularyItem[]> {
  const rows = await txPromise<SavedVocabularyItem[]>('vocabulary', 'readonly', (store) =>
    store.getAll()
  );
  return rows.sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
}

export async function upsertExtVocabularyItem(
  item: SavedVocabularyItem
): Promise<SavedVocabularyItem[]> {
  const all = await getAllExtVocabulary();
  const key = vocabDedupeKey(item);
  const duplicates = all.filter((existing) => existing.id !== item.id && vocabDedupeKey(existing) === key);
  await txRun('vocabulary', 'readwrite', (tx) => {
    const store = tx.objectStore('vocabulary');
    for (const dup of duplicates) {
      store.delete(dup.id);
    }
    store.put(item);
  });
  return getAllExtVocabulary();
}

export async function deleteExtVocabularyItem(id: string): Promise<SavedVocabularyItem[]> {
  await txPromise('vocabulary', 'readwrite', (store) => store.delete(id));
  return getAllExtVocabulary();
}

// ---------------------------------------------------------------------------
// History & Audio Recordings CRUD
// ---------------------------------------------------------------------------

export async function getAllExtHistory(): Promise<ShadowingAssessmentReport[]> {
  const rows = await txPromise<ShadowingAssessmentReport[]>('history_reports', 'readonly', (store) =>
    store.getAll()
  );
  return rows.sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
}

export async function upsertExtHistoryReport(
  report: ShadowingAssessmentReport
): Promise<ShadowingAssessmentReport[]> {
  const { audioDataUrl: _stripInline, ...cleanReport } = report;
  await txPromise('history_reports', 'readwrite', (store) => store.put(cleanReport));
  return getAllExtHistory();
}

export async function deleteExtHistoryReport(id: string): Promise<ShadowingAssessmentReport[]> {
  const existing = await txPromise<ShadowingAssessmentReport | undefined>(
    'history_reports',
    'readonly',
    (store) => store.get(id)
  );
  await txRun(['history_reports', 'audio_recordings'], 'readwrite', (tx) => {
    tx.objectStore('history_reports').delete(id);
    if (existing?.recordingId) {
      tx.objectStore('audio_recordings').delete(existing.recordingId);
    }
  });
  return getAllExtHistory();
}

export async function saveExtAudioRecording(
  recordingId: string,
  audioBlob: Blob,
  mimeType = 'audio/wav'
): Promise<void> {
  const record: AudioRecordingRecord = {
    recordingId,
    mimeType,
    audioBlob,
    createdAt: new Date().toISOString(),
  };
  await txPromise('audio_recordings', 'readwrite', (store) => store.put(record));
}

export async function getExtAudioRecordingBlob(recordingId: string): Promise<Blob | null> {
  const rec = await txPromise<AudioRecordingRecord | undefined>(
    'audio_recordings',
    'readonly',
    (store) => store.get(recordingId)
  );
  return rec?.audioBlob ?? null;
}

// ---------------------------------------------------------------------------
// Streaming PCM Chunks CRUD (IndexedDB v2 pcm_chunks store)
// ---------------------------------------------------------------------------

export async function putPcmChunk(record: {
  sessionId: string;
  seq: number;
  sampleRate?: number;
  samples: ArrayBuffer;
  createdAt?: number;
}): Promise<void> {
  const chunk: PcmChunkRecord = {
    chunkKey: `${record.sessionId}:${record.seq}`,
    sessionId: record.sessionId,
    seq: record.seq,
    sampleRate: record.sampleRate ?? 16000,
    samples: record.samples,
    byteLength: record.samples.byteLength,
    createdAt: record.createdAt ?? Date.now(),
  };
  await txPromise('pcm_chunks', 'readwrite', (store) => store.put(chunk));
}

export async function getPcmChunksBySession(sessionId: string): Promise<PcmChunkRecord[]> {
  const db = await openExtensionDb();
  return new Promise<PcmChunkRecord[]>((resolve, reject) => {
    const tx = db.transaction('pcm_chunks', 'readonly');
    const store = tx.objectStore('pcm_chunks');
    const idx = store.index('by_sessionId');
    const req = idx.getAll(IDBKeyRange.only(sessionId));
    req.onsuccess = () => {
      const rows = (req.result || []) as PcmChunkRecord[];
      rows.sort((a, b) => a.seq - b.seq);
      resolve(rows);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read pcm_chunks by session'));
  });
}

export async function deletePcmChunksBySession(sessionId: string): Promise<number> {
  const db = await openExtensionDb();
  return new Promise<number>((resolve, reject) => {
    let deleted = 0;
    const tx = db.transaction('pcm_chunks', 'readwrite');
    const store = tx.objectStore('pcm_chunks');
    const idx = store.index('by_sessionId');
    const req = idx.openCursor(IDBKeyRange.only(sessionId));
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        cursor.delete();
        deleted += 1;
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve(deleted);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete pcm_chunks by session'));
  });
}

export async function purgeStalePcmChunks(
  maxAgeMs = 24 * 60 * 60 * 1000
): Promise<number> {
  const cutoff = Date.now() - Math.max(0, maxAgeMs);
  const db = await openExtensionDb();
  return new Promise<number>((resolve, reject) => {
    let deleted = 0;
    const tx = db.transaction('pcm_chunks', 'readwrite');
    const store = tx.objectStore('pcm_chunks');
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const rec = cursor.value as Partial<PcmChunkRecord>;
        if (typeof rec.createdAt !== 'number' || rec.createdAt < cutoff) {
          cursor.delete();
          deleted += 1;
        }
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve(deleted);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to purge stale pcm_chunks'));
  });
}

// ---------------------------------------------------------------------------
// Dictionary & TTS Caches
// ---------------------------------------------------------------------------

export async function getExtCachedDictionary(
  cacheKey: string
): Promise<DictionaryLookupResult | null> {
  const rec = await txPromise<DictionaryCacheRecord | undefined>(
    'dictionary_cache',
    'readonly',
    (store) => store.get(cacheKey)
  );
  return rec?.result ?? null;
}

export async function setExtCachedDictionary(params: {
  cacheKey: string;
  language: LanguageCode;
  uiLocale: UiLocale;
  word: string;
  sentenceHash: string;
  result: DictionaryLookupResult;
}): Promise<void> {
  const rec: DictionaryCacheRecord = {
    ...params,
    updatedAt: new Date().toISOString(),
  };
  await txPromise('dictionary_cache', 'readwrite', (store) => store.put(rec));
}

export async function getExtCachedTts(
  cacheKey: string
): Promise<{ audioBlob: Blob; mimeType: string } | null> {
  const rec = await txPromise<TtsCacheRecord | undefined>('tts_cache', 'readonly', (store) =>
    store.get(cacheKey)
  );
  if (!rec?.audioBlob) return null;
  return { audioBlob: rec.audioBlob, mimeType: rec.mimeType || 'audio/wav' };
}

export async function setExtCachedTts(params: {
  cacheKey: string;
  language: LanguageCode;
  text: string;
  mimeType: string;
  audioBlob: Blob;
}): Promise<void> {
  const rec: TtsCacheRecord = {
    ...params,
    updatedAt: new Date().toISOString(),
  };
  await txPromise('tts_cache', 'readwrite', (store) => store.put(rec));
}

export async function clearExtCaches(): Promise<void> {
  await txRun(['dictionary_cache', 'tts_cache'], 'readwrite', (tx) => {
    tx.objectStore('dictionary_cache').clear();
    tx.objectStore('tts_cache').clear();
  });
}

export async function clearExtLocalModels(): Promise<void> {
  await clearLocalModels();
}

// ---------------------------------------------------------------------------
// Backup Import (schemaVersion: 2 compatibility) & Storage Quota
// ---------------------------------------------------------------------------

export async function importExtStudyBackup(backup: {
  vocabulary: SavedVocabularyItem[];
  history: ShadowingAssessmentReport[];
  materials: SavedMaterial[];
}): Promise<{
  vocabulary: SavedVocabularyItem[];
  history: ShadowingAssessmentReport[];
  materials: SavedMaterial[];
}> {
  const [curVocab, curHist, curMats] = await Promise.all([
    getAllExtVocabulary(),
    getAllExtHistory(),
    getAllExtMaterials(),
  ]);

  const seenVocab = new Set(curVocab.map(vocabDedupeKey));
  const seenHist = new Set(curHist.map((r) => r.id));
  const seenMats = new Set(curMats.map((m) => m.videoId));

  await txRun(['vocabulary', 'history_reports', 'materials'], 'readwrite', (tx) => {
    const vStore = tx.objectStore('vocabulary');
    for (const item of backup.vocabulary) {
      const k = vocabDedupeKey(item);
      if (!seenVocab.has(k)) {
        seenVocab.add(k);
        vStore.put(item);
      }
    }

    const hStore = tx.objectStore('history_reports');
    for (const rep of backup.history) {
      if (!seenHist.has(rep.id)) {
        seenHist.add(rep.id);
        const { audioDataUrl: _strip, ...clean } = rep;
        hStore.put(clean);
      }
    }

    const mStore = tx.objectStore('materials');
    for (const mat of backup.materials) {
      if (!seenMats.has(mat.videoId)) {
        seenMats.add(mat.videoId);
        mStore.put({
          ...mat,
          updatedAt: mat.updatedAt || new Date().toISOString(),
        });
      }
    }
  });

  const [vocabulary, history, materials] = await Promise.all([
    getAllExtVocabulary(),
    getAllExtHistory(),
    getAllExtMaterials(),
  ]);
  return { vocabulary, history, materials };
}

export async function getExtStorageEstimate(): Promise<StorageEstimateInfo> {
  const [
    estimate,
    localModelBytes,
    materialsCount,
    vocabularyCount,
    historyCount,
    audioCount,
    dictCount,
    ttsCount,
  ] = await Promise.all([
    typeof navigator !== 'undefined' && navigator.storage?.estimate
      ? navigator.storage.estimate().catch(() => ({ usage: 0, quota: 0 }))
      : Promise.resolve({ usage: 0, quota: 0 }),
    getLocalModelCacheBytes(),
    txPromise<number>('materials', 'readonly', (s) => s.count()),
    txPromise<number>('vocabulary', 'readonly', (s) => s.count()),
    txPromise<number>('history_reports', 'readonly', (s) => s.count()),
    txPromise<number>('audio_recordings', 'readonly', (s) => s.count()),
    txPromise<number>('dictionary_cache', 'readonly', (s) => s.count()),
    txPromise<number>('tts_cache', 'readonly', (s) => s.count()),
  ]);

  return {
    usageBytes: Number(estimate.usage || 0),
    quotaBytes: Number(estimate.quota || 0),
    materialsCount,
    vocabularyCount,
    historyCount,
    audioCount,
    cacheCount: dictCount + ttsCount,
    localModelBytes,
  };
}
