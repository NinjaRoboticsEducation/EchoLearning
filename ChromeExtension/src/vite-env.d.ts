/// <reference types="vite/client" />
/// <reference types="chrome" />

interface ImportMetaEnv {
  readonly VITE_RUNTIME_TARGET?: 'web' | 'extension';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
