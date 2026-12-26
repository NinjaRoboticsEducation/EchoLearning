import { build as esbuild } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as viteBuild } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist-extension');
const PUBLIC_EXT_DIR = path.join(ROOT_DIR, 'public', 'extension');

const ORT_RUNTIME_FILES = [
  'ort-wasm-simd-threaded.asyncify.mjs',
  'ort-wasm-simd-threaded.asyncify.wasm',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
];

function patchEmvalDynamicExecution(source, filename) {
  const emvalRe =
    /function ([A-Za-z0-9_$]+)\(([A-Za-z0-9_$]+),([A-Za-z0-9_$]+),([A-Za-z0-9_$]+)\)\{var \[([A-Za-z0-9_$]+),\.\.\.([A-Za-z0-9_$]+)\]=([A-Za-z0-9_$]+)\(\2,\3>>>0\);\3=\5\.([A-Za-z0-9_$]+)\.bind\(\5\);var ([A-Za-z0-9_$]+)=\6\.map\([A-Za-z0-9_$]+=>[A-Za-z0-9_$]+\.([A-Za-z0-9_$]+)\.bind\([A-Za-z0-9_$]+\)\);\2--;var [A-Za-z0-9_$]+=\{toValue:([A-Za-z0-9_$]+)\};[\s\S]*?getStringOrSymbol=([A-Za-z0-9_$]+),[\s\S]*?\5\.([A-Za-z0-9_$]+)\|\|\([A-Za-z0-9_$]+\.toReturnWire=\3,[A-Za-z0-9_$]+\.emval_returnValue=([A-Za-z0-9_$]+),[\s\S]*?\4=\(new Function\(Object\.keys\([A-Za-z0-9_$]+\),[A-Za-z0-9_$]+\)\)\(\.\.\.Object\.values\([A-Za-z0-9_$]+\)\);[\s\S]*?return ([A-Za-z0-9_$]+)\(Object\.defineProperty\(\4,"name",\{value:[A-Za-z0-9_$]+\}\)\)\}/;

  const patched = source.replace(
    emvalRe,
    (
      _full,
      fnName,
      a,
      b,
      mode,
      retType,
      argTypes,
      requireArgsFn,
      toWireProp,
      argConvs,
      fromWireProp,
      toValueFn,
      getStrFn,
      isVoidProp,
      returnValFn,
      regFn
    ) =>
      `function ${fnName}(${a},${b},${mode}){var [${retType},...${argTypes}]=${requireArgsFn}(${a},${b}>>>0);${b}=${retType}.${toWireProp}.bind(${retType});var ${argConvs}=${argTypes}.map(x=>x.${fromWireProp}.bind(x));var fn=function(handle,methodName,destructorsRef,args){var list=${argConvs}.map((conv,p)=>conv(args+(p?8*p:0)));var res;if(${mode}===0){res=${toValueFn}(handle)(...list);}else if(${mode}===1){var target=${toValueFn}(handle);res=target[${getStrFn}(methodName)](...list);}else if(${mode}===2){var Ctor=${toValueFn}(handle);res=new Ctor(...list);}var ret=${retType}.${isVoidProp}?res:${returnValFn}(${b},destructorsRef,res);return ret;};return ${regFn}(Object.defineProperty(fn,"name",{value:\`methodCaller<(\${${argTypes}.map(x=>x.name)}) => \${${retType}.name}>\`}))}`
  );

  if (/new\s+Function\s*\(/.test(patched)) {
    throw new Error(`Unexpected "new Function(" remained after patching ${filename}`);
  }
  return patched;
}

function sanitizeLocalAsrWorkerBundle(source) {
  let out = source;
  // Never fall back to jsdelivr CDN in MV3 extension bundles
  out = out.replace(
    /`https:\/\/cdn\.jsdelivr\.net\/npm\/onnxruntime-web@\$\{[^}]+\}\/dist\/`/g,
    '(typeof chrome!=="undefined"&&chrome.runtime?.getURL?chrome.runtime.getURL("ort/"):"/ort/")'
  );
  // Strip dead Node-only User-Agent header & process.env references
  out = out.replace(/[A-Za-z0-9_$]+\.set\("User-Agent",[^)]+\)/g, 'void 0');
  out = out.replace(/\bprocess\.env\b/g, '(void 0)');
  return out;
}

async function copyRecursive(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '.DS_Store') continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyRecursive(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function moveHtmlEntry(name) {
  const srcHtml = path.join(DIST_DIR, 'extension-pages', `${name}.html`);
  const destHtml = path.join(DIST_DIR, `${name}.html`);
  const raw = await fs.readFile(srcHtml, 'utf8');
  const rewritten = raw
    .replaceAll('../assets/', './assets/')
    .replaceAll('"/assets/', '"./assets/');
  await fs.writeFile(destHtml, rewritten, 'utf8');
}

async function main() {
  console.log('[build:extension] Running Vite 8 multi-entry build...');
  process.env.VITE_RUNTIME_TARGET = 'extension';
  await viteBuild({
    configFile: path.join(ROOT_DIR, 'vite.config.extension.ts'),
  });

  // Move HTML pages from dist-extension/extension-pages/*.html -> dist-extension/*.html
  for (const page of ['sidepanel', 'mic-setup']) {
    await moveHtmlEntry(page);
  }
  await fs.rm(path.join(DIST_DIR, 'extension-pages'), { recursive: true, force: true });

  // Build self-contained static scripts (classic IIFE for content script & isolated worker/worklet/background)
  console.log('[build:extension] Bundling classic IIFE content script & standalone static workers...');
  await esbuild({
    entryPoints: [path.join(ROOT_DIR, 'src/content/youtubeMainBridge.ts')],
    outfile: path.join(DIST_DIR, 'content/youtubeMainBridge.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'chrome116',
    minify: true,
    sourcemap: false,
  });

  await esbuild({
    entryPoints: [path.join(ROOT_DIR, 'src/content/youtubeBridge.ts')],
    outfile: path.join(DIST_DIR, 'content/youtubeBridge.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'chrome116',
    minify: true,
    sourcemap: false,
  });

  await esbuild({
    entryPoints: [path.join(ROOT_DIR, 'src/workers/acoustics.worker.ts')],
    outfile: path.join(DIST_DIR, 'workers/acoustics.worker.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'chrome116',
    minify: true,
    sourcemap: false,
  });

  await esbuild({
    entryPoints: [path.join(ROOT_DIR, 'src/worklets/pcm-capture.worklet.ts')],
    outfile: path.join(DIST_DIR, 'worklets/pcm-capture.worklet.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome116',
    minify: true,
    sourcemap: false,
  });

  await esbuild({
    entryPoints: [path.join(ROOT_DIR, 'src/background/background.ts')],
    outfile: path.join(DIST_DIR, 'background.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome116',
    minify: true,
    sourcemap: false,
  });

  // Build standalone static Local ASR Web Worker (Transformers.js + ONNX Runtime Web)
  console.log('[build:extension] Bundling standalone Local ASR worker (workers/localAsr.worker.js)...');
  const localAsrOut = path.join(DIST_DIR, 'workers/localAsr.worker.js');
  await esbuild({
    entryPoints: [path.join(ROOT_DIR, 'src/workers/localAsr.worker.ts')],
    outfile: localAsrOut,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    conditions: ['onnxruntime-web-use-extern-wasm', 'browser', 'import'],
    target: 'chrome116',
    minify: true,
    sourcemap: false,
    define: {
      'process.env.TESTING_REMOTELY': 'undefined',
      'process.env.HF_TOKEN': 'undefined',
      'process.env.HF_ACCESS_TOKEN': 'undefined',
    },
  });
  const rawLocalAsr = await fs.readFile(localAsrOut, 'utf8');
  await fs.writeFile(localAsrOut, sanitizeLocalAsrWorkerBundle(rawLocalAsr), 'utf8');

  // Build standalone static Furigana Web Worker (bundled Lindera IPADIC WASM)
  console.log('[build:extension] Bundling standalone Furigana worker (workers/furigana.worker.js)...');
  await esbuild({
    entryPoints: [path.join(ROOT_DIR, 'src/workers/furigana.worker.ts')],
    outfile: path.join(DIST_DIR, 'workers/furigana.worker.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome116',
    minify: true,
    sourcemap: false,
  });

  // Copy bundled lindera-wasm-web-ipadic runtime & WASM dictionary into dist-extension/furigana/
  console.log('[build:extension] Copying Lindera IPADIC WASM files into dist-extension/furigana/...');
  const furiganaSrcDir = path.join(ROOT_DIR, 'node_modules/lindera-wasm-web-ipadic');
  const furiganaDestDir = path.join(DIST_DIR, 'furigana');
  await fs.mkdir(furiganaDestDir, { recursive: true });
  for (const filename of ['lindera_wasm.js', 'lindera_wasm_bg.wasm']) {
    await fs.copyFile(
      path.join(furiganaSrcDir, filename),
      path.join(furiganaDestDir, filename)
    );
  }

  // Copy local ONNX Runtime Web WASM/MJS runtime files into dist-extension/ort/
  console.log('[build:extension] Copying local ONNX Runtime Web files into dist-extension/ort/...');
  const ortSrcDir = path.join(ROOT_DIR, 'node_modules/onnxruntime-web/dist');
  const ortDestDir = path.join(DIST_DIR, 'ort');
  await fs.mkdir(ortDestDir, { recursive: true });
  for (const filename of ORT_RUNTIME_FILES) {
    const srcPath = path.join(ortSrcDir, filename);
    const destPath = path.join(ortDestDir, filename);
    if (filename.endsWith('.mjs')) {
      const mjsRaw = await fs.readFile(srcPath, 'utf8');
      await fs.writeFile(destPath, patchEmvalDynamicExecution(mjsRaw, filename), 'utf8');
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }

  // Copy manifest.json, icons/, and _locales/
  console.log('[build:extension] Copying manifest.json, icons, and _locales...');
  await fs.copyFile(
    path.join(PUBLIC_EXT_DIR, 'manifest.json'),
    path.join(DIST_DIR, 'manifest.json')
  );
  await copyRecursive(
    path.join(PUBLIC_EXT_DIR, 'icons'),
    path.join(DIST_DIR, 'icons')
  );
  await copyRecursive(
    path.join(PUBLIC_EXT_DIR, '_locales'),
    path.join(DIST_DIR, '_locales')
  );

  console.log('[build:extension] Done -> dist-extension/');
}

main().catch((err) => {
  console.error('[build:extension] Failed:', err);
  process.exit(1);
});
