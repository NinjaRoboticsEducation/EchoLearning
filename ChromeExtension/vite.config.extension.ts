import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

const rootDir = path.resolve(import.meta.dirname);

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [react(), tailwindcss()],
  define: {
    'import.meta.env.VITE_RUNTIME_TARGET': JSON.stringify('extension'),
  },
  resolve: {
    alias: {
      '@': rootDir,
    },
  },
  build: {
    outDir: path.resolve(rootDir, 'dist-extension'),
    emptyOutDir: true,
    sourcemap: false,
    target: 'chrome116',
    rollupOptions: {
      input: {
        sidepanel: path.resolve(rootDir, 'extension-pages/sidepanel.html'),
        'mic-setup': path.resolve(rootDir, 'extension-pages/mic-setup.html'),
        background: path.resolve(rootDir, 'src/background/background.ts'),
        'workers/acoustics.worker': path.resolve(rootDir, 'src/workers/acoustics.worker.ts'),
        'worklets/pcm-capture.worklet': path.resolve(rootDir, 'src/worklets/pcm-capture.worklet.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'background') return 'background.js';
          if (chunkInfo.name === 'workers/acoustics.worker') return 'workers/acoustics.worker.js';
          if (chunkInfo.name === 'worklets/pcm-capture.worklet') return 'worklets/pcm-capture.worklet.js';
          return 'assets/[name]-[hash].js';
        },
        chunkFileNames: 'assets/chunk-[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
