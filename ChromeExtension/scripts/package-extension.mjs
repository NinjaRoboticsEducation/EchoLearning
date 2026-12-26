import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist-extension');
const RELEASE_DIR = path.join(ROOT_DIR, 'release');

const FORBIDDEN_PATTERNS = [
  { name: 'fonts.googleapis.com', re: /fonts\.googleapis\.com/i },
  { name: 'youtube.com/iframe_api', re: /youtube\.com\/iframe_api/i },
  { name: 'cdn.jsdelivr.net', re: /cdn\.jsdelivr\.net/i },
  { name: 'unpkg.com', re: /unpkg\.com/i },
  { name: 'aistudio-build', re: /aistudio-build/i },
  { name: 'eval(', re: /\beval\s*\(/ },
  { name: 'new Function(', re: /new\s+Function\s*\(/ },
  { name: 'process.env', re: /\bprocess\.env\b/ },
  { name: 'Buffer.from', re: /\bBuffer\.from\b/ },
];

async function walkFiles(dir) {
  const results = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(full)));
    } else {
      results.push(full);
    }
  }
  return results;
}

async function validateManifest() {
  const manifestPath = path.join(DIST_DIR, 'manifest.json');
  const raw = await fs.readFile(manifestPath, 'utf8');
  const manifest = JSON.parse(raw);

  if (manifest.manifest_version !== 3) {
    throw new Error(`Expected manifest_version 3, got ${manifest.manifest_version}`);
  }
  if (manifest.default_locale !== 'en') {
    throw new Error(`Expected manifest.default_locale "en", got ${manifest.default_locale}`);
  }
  if (manifest.name !== '__MSG_extName__') {
    throw new Error(`Expected manifest.name "__MSG_extName__", got ${manifest.name}`);
  }
  if (manifest.description !== '__MSG_extDesc__') {
    throw new Error(`Expected manifest.description "__MSG_extDesc__", got ${manifest.description}`);
  }
  if (manifest.action?.default_title !== '__MSG_actionTitle__') {
    throw new Error(
      `Expected manifest.action.default_title "__MSG_actionTitle__", got ${manifest.action?.default_title}`
    );
  }
  if (manifest.action?.default_popup) {
    throw new Error('manifest.json action must NOT declare default_popup');
  }
  if (manifest.side_panel?.default_path !== 'sidepanel.html') {
    throw new Error('manifest.json side_panel.default_path must be sidepanel.html');
  }
  const perms = new Set(manifest.permissions || []);
  for (const forbiddenPerm of ['tabs', 'activeTab', '<all_urls>']) {
    if (perms.has(forbiddenPerm)) {
      throw new Error(`Forbidden permission in manifest.json: ${forbiddenPerm}`);
    }
  }
  for (const hp of manifest.host_permissions || []) {
    if (String(hp).startsWith('wss://')) {
      throw new Error(`Invalid wss:// host_permission in manifest.json: ${hp}`);
    }
  }

  const csp = manifest.content_security_policy?.extension_pages || '';
  if (!csp.includes("'wasm-unsafe-eval'") || !csp.includes("script-src 'self'")) {
    throw new Error(
      `manifest.json content_security_policy.extension_pages must declare script-src 'self' 'wasm-unsafe-eval' (got "${csp}")`
    );
  }
  if (csp.includes("'unsafe-eval'")) {
    throw new Error(`Forbidden 'unsafe-eval' in manifest.json CSP: ${csp}`);
  }

  const allowedOptionalHosts = new Set([
    'https://huggingface.co/*',
    'https://*.hf.co/*',
  ]);
  for (const ohp of manifest.optional_host_permissions || []) {
    if (!allowedOptionalHosts.has(String(ohp))) {
      throw new Error(`Unexpected optional_host_permission in manifest.json: ${ohp}`);
    }
  }

  const mainWorldScript = (manifest.content_scripts || []).find(
    (entry) =>
      entry &&
      entry.world === 'MAIN' &&
      Array.isArray(entry.matches) &&
      entry.matches.includes('https://www.youtube.com/*') &&
      Array.isArray(entry.js) &&
      entry.js.includes('content/youtubeMainBridge.js')
  );
  if (!mainWorldScript) {
    throw new Error(
      'manifest.json content_scripts must register content/youtubeMainBridge.js with world: "MAIN" on https://www.youtube.com/*'
    );
  }

  const requiredFiles = [
    'sidepanel.html',
    'mic-setup.html',
    'background.js',
    'content/youtubeMainBridge.js',
    'content/youtubeBridge.js',
    'workers/acoustics.worker.js',
    'workers/furigana.worker.js',
    'workers/localAsr.worker.js',
    'worklets/pcm-capture.worklet.js',
    'furigana/lindera_wasm.js',
    'furigana/lindera_wasm_bg.wasm',
    'ort/ort-wasm-simd-threaded.asyncify.wasm',
    'ort/ort-wasm-simd-threaded.asyncify.mjs',
    'ort/ort-wasm-simd-threaded.jsep.wasm',
    'ort/ort-wasm-simd-threaded.jsep.mjs',
    'ort/ort-wasm-simd-threaded.wasm',
    'ort/ort-wasm-simd-threaded.mjs',
    'icons/icon-16.png',
    'icons/icon-32.png',
    'icons/icon-48.png',
    'icons/icon-128.png',
    '_locales/en/messages.json',
    '_locales/ja/messages.json',
    '_locales/zh_TW/messages.json',
    '_locales/zh_CN/messages.json',
  ];
  for (const rel of requiredFiles) {
    const abs = path.join(DIST_DIR, rel);
    try {
      await fs.access(abs);
    } catch {
      throw new Error(`Missing required MV3 bundle file: dist-extension/${rel}`);
    }
  }

  for (const locale of ['en', 'ja', 'zh_TW', 'zh_CN']) {
    const msgPath = path.join(DIST_DIR, '_locales', locale, 'messages.json');
    const messages = JSON.parse(await fs.readFile(msgPath, 'utf8'));
    const extName = messages.extName?.message;
    const extDesc = messages.extDesc?.message;
    const actionTitle = messages.actionTitle?.message;

    if (typeof extName !== 'string' || extName.length === 0 || extName.length > 75) {
      throw new Error(
        `_locales/${locale}/messages.json extName.message must be 1–75 chars (got ${extName?.length ?? 0})`
      );
    }
    if (typeof extDesc !== 'string' || extDesc.length === 0 || extDesc.length > 132) {
      throw new Error(
        `_locales/${locale}/messages.json extDesc.message must be 1–132 chars for Chrome Web Store (got ${extDesc?.length ?? 0})`
      );
    }
    if (typeof actionTitle !== 'string' || actionTitle.trim().length === 0) {
      throw new Error(
        `_locales/${locale}/messages.json actionTitle.message must be a non-empty string`
      );
    }
  }

  return manifest;
}

async function runHygieneScan() {
  const files = await walkFiles(DIST_DIR);
  const violations = [];

  for (const absPath of files) {
    const relPath = path.relative(DIST_DIR, absPath);
    const baseName = path.basename(absPath);

    if (baseName === '.DS_Store' || absPath.endsWith('.map')) {
      violations.push(`Forbidden artifact file: ${relPath}`);
      continue;
    }

    if (!/\.(html|js|mjs|css|json)$/i.test(baseName)) {
      continue;
    }

    const content = await fs.readFile(absPath, 'utf8');
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.re.test(content)) {
        violations.push(`Forbidden pattern "${rule.name}" found in ${relPath}`);
      }
    }
    // Verify no custom User-Agent header exists outside @google/genai's internal SDK constant
    const uaMatches = [...content.matchAll(/User-Agent/g)];
    for (const m of uaMatches) {
      const ctx = content.slice(Math.max(0, m.index - 80), m.index + 80);
      if (!ctx.includes('X-Server-Timeout') && !ctx.includes('x-goog-api-client')) {
        violations.push(`Unexpected "User-Agent" string found in ${relPath}`);
      }
    }
  }

  // Also ensure src/ extension code has zero custom User-Agent references
  const srcFiles = await walkFiles(path.join(ROOT_DIR, 'src'));
  for (const absSrc of srcFiles) {
    if (!/\.(ts|tsx|js|jsx)$/i.test(absSrc)) continue;
    const srcContent = await fs.readFile(absSrc, 'utf8');
    if (/User-Agent/.test(srcContent)) {
      violations.push(
        `Forbidden "User-Agent" found in ${path.relative(ROOT_DIR, absSrc)}`
      );
    }
  }

  if (violations.length > 0) {
    throw new Error(`Static hygiene scan failed:\n- ${violations.join('\n- ')}`);
  }
}

async function createZipArchive(version) {
  await fs.mkdir(RELEASE_DIR, { recursive: true });
  const zipPath = path.join(RELEASE_DIR, `echolearning-extension-v${version}.zip`);
  await fs.rm(zipPath, { force: true });

  execFileSync(
    'python3',
    [
      '-c',
      `
import os, zipfile, sys
dist_dir, zip_path = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for root, dirs, files in os.walk(dist_dir):
        dirs.sort()
        for f in sorted(files):
            if f == '.DS_Store' or f.endswith('.map'):
                continue
            full = os.path.join(root, f)
            arc = os.path.relpath(full, dist_dir)
            zf.write(full, arc)
print('Wrote', zip_path)
`,
      DIST_DIR,
      zipPath,
    ],
    { stdio: 'inherit' }
  );

  const stat = await fs.stat(zipPath);
  console.log(
    `[package:extension] Packaged ${path.relative(ROOT_DIR, zipPath)} (${(stat.size / 1024).toFixed(1)} KB)`
  );
}

async function main() {
  if (!process.argv.includes('--skip-build')) {
    execFileSync('node', [path.join(__dirname, 'build-extension.mjs')], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    });
  }

  const manifest = await validateManifest();
  await runHygieneScan();
  await createZipArchive(manifest.version);
  console.log('[package:extension] Manifest validation + static hygiene scan PASSED.');
}

main().catch((err) => {
  console.error('[package:extension] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
