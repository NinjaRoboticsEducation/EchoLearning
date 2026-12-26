import {
  formatLinderaTokens,
  type FuriganaResult,
  type LinderaRawToken,
} from '../services/furiganaUtils';

interface WorkerRequest {
  id: number;
  type: 'tokenize' | 'tokenize_batch' | 'ping';
  text?: string;
  texts?: string[];
  wasmUrl?: string;
  jsUrl?: string;
}

interface WorkerResponse {
  id: number;
  ok: boolean;
  result?: FuriganaResult | FuriganaResult[];
  error?: string;
}

interface LinderaModule {
  default: (moduleOrPath?: { module_or_path: string | URL }) => Promise<unknown>;
  TokenizerBuilder: new () => {
    setDictionary(uri: string): void;
    setMode(mode: string): void;
    build(): {
      tokenize(text: string): LinderaRawToken[];
    };
  };
}

let tokenizerPromise: Promise<{ tokenize(text: string): LinderaRawToken[] }> | null = null;

function resolveExtensionAssetUrl(relativePath: string): string {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(relativePath);
  }
  return new URL(`../${relativePath}`, self.location.href).toString();
}

async function ensureTokenizer(jsUrlOverride?: string, wasmUrlOverride?: string) {
  if (tokenizerPromise) return tokenizerPromise;
  tokenizerPromise = (async () => {
    const jsUrl = jsUrlOverride || resolveExtensionAssetUrl('furigana/lindera_wasm.js');
    const wasmUrl = wasmUrlOverride || resolveExtensionAssetUrl('furigana/lindera_wasm_bg.wasm');

    const mod = (await import(/* @vite-ignore */ jsUrl)) as unknown as LinderaModule;
    await mod.default({ module_or_path: wasmUrl });

    const builder = new mod.TokenizerBuilder();
    builder.setDictionary('embedded://ipadic');
    builder.setMode('normal');
    return builder.build();
  })().catch((err) => {
    tokenizerPromise = null;
    throw err;
  });
  return tokenizerPromise;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg || typeof msg.id !== 'number') return;

  const reply = (payload: WorkerResponse) => {
    (self as unknown as { postMessage: (data: WorkerResponse) => void }).postMessage(payload);
  };

  try {
    if (msg.type === 'ping') {
      await ensureTokenizer(msg.jsUrl, msg.wasmUrl);
      reply({ id: msg.id, ok: true });
      return;
    }

    const tokenizer = await ensureTokenizer(msg.jsUrl, msg.wasmUrl);

    if (msg.type === 'tokenize') {
      const text = typeof msg.text === 'string' ? msg.text : '';
      const raw = text ? tokenizer.tokenize(text) : [];
      reply({
        id: msg.id,
        ok: true,
        result: formatLinderaTokens(text, Array.isArray(raw) ? raw : []),
      });
      return;
    }

    if (msg.type === 'tokenize_batch') {
      const texts = Array.isArray(msg.texts) ? msg.texts : [];
      const results = texts.map((text) => {
        const clean = typeof text === 'string' ? text : '';
        const raw = clean ? tokenizer.tokenize(clean) : [];
        return formatLinderaTokens(clean, Array.isArray(raw) ? raw : []);
      });
      reply({
        id: msg.id,
        ok: true,
        result: results,
      });
      return;
    }

    reply({ id: msg.id, ok: false, error: `Unknown furigana worker command: ${msg.type}` });
  } catch (err) {
    reply({
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
