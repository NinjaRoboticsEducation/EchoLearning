import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  isMainBridgeRequestMessage,
  isMainBridgeResponseMessage,
  MAIN_BRIDGE_CHANNEL,
} from '../src/content/mainBridgeProtocol.ts';
import { processMainBridgeRequest } from '../src/content/youtubeMainBridge.ts';
import {
  extractCaptionsWithInnertubeFallback,
  isPotGatedCaptionUrl,
} from '../src/services/captionParser.ts';

test('isPotGatedCaptionUrl accurately detects exp=xpe without pot token', () => {
  assert.equal(
    isPotGatedCaptionUrl('https://www.youtube.com/api/timedtext?v=stp5ht7GHac&lang=en&exp=xpe'),
    true
  );
  assert.equal(
    isPotGatedCaptionUrl('https://www.youtube.com/api/timedtext?v=stp5ht7GHac&amp;lang=en&amp;exp=xpe,other'),
    true
  );
  assert.equal(
    isPotGatedCaptionUrl('https://www.youtube.com/api/timedtext?v=stp5ht7GHac&lang=en&exp=xpe&pot=abc123'),
    false
  );
  assert.equal(
    isPotGatedCaptionUrl('https://www.youtube.com/api/timedtext?v=stp5ht7GHac&lang=en'),
    false
  );
});

test('extractCaptionsWithInnertubeFallback skips POT-gated web URLs and calls ANDROID first with credentials omit', async () => {
  const callOrder = [];
  const potGatedPlayerResponse = {
    videoDetails: { videoId: 'stp5ht7GHac', title: 'POT Test', author: 'Host' },
    captions: {
      playerCaptionsTracklistRenderer: {
        captionTracks: [
          {
            baseUrl: 'https://www.youtube.com/api/timedtext?v=stp5ht7GHac&lang=en&exp=xpe',
            languageCode: 'en',
          },
        ],
      },
    },
  };

  const fakeFetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/youtubei/v1/player')) {
      const body = JSON.parse(init.body);
      callOrder.push(`player:${body.context.client.clientName}:${init.credentials}`);
      return new Response(
        JSON.stringify({
          videoDetails: { videoId: 'stp5ht7GHac', title: 'POT Test', author: 'Host' },
          captions: {
            playerCaptionsTracklistRenderer: {
              captionTracks: [
                {
                  baseUrl: 'https://www.youtube.com/api/timedtext?v=stp5ht7GHac&lang=en',
                  languageCode: 'en',
                },
              ],
            },
          },
        }),
        { status: 200 }
      );
    }
    if (u.includes('exp=xpe')) {
      callOrder.push('web_pot_timedtext');
      return new Response('', { status: 200 });
    }
    callOrder.push(`mobile_timedtext:${init.credentials}`);
    return new Response(
      JSON.stringify({
        events: [{ tStartMs: 0, dDurationMs: 2200, segs: [{ utf8: 'Hello from MAIN world.' }] }],
      }),
      { status: 200 }
    );
  };

  const res = await extractCaptionsWithInnertubeFallback({
    videoId: 'stp5ht7GHac',
    preferredLanguage: 'en',
    initialPlayerResponse: potGatedPlayerResponse,
    innertubeApiKey: 'API_KEY_123',
    credentials: 'omit',
    fetchImpl: fakeFetch,
  });

  assert.equal(res.cues.length, 1);
  assert.equal(res.cues[0].text, 'Hello from MAIN world.');
  assert.deepEqual(callOrder, ['player:ANDROID:omit', 'mobile_timedtext:omit']);
});

test('processMainBridgeRequest validates inputs and handles PING, CHECK_CAPTIONS, and EXTRACT_CAPTIONS', async () => {
  // Protocol guards
  assert.equal(
    isMainBridgeRequestMessage({
      channel: MAIN_BRIDGE_CHANNEL,
      direction: 'TO_MAIN',
      requestId: 'r1',
      payload: { type: 'PING' },
    }),
    true
  );
  assert.equal(
    isMainBridgeRequestMessage({
      channel: 'WRONG',
      direction: 'TO_MAIN',
      requestId: 'r1',
      payload: { type: 'PING' },
    }),
    false
  );
  assert.equal(
    isMainBridgeResponseMessage({
      channel: MAIN_BRIDGE_CHANNEL,
      direction: 'FROM_MAIN',
      requestId: 'r1',
      payload: { ok: true, pong: true },
    }),
    true
  );

  // PING
  const ping = await processMainBridgeRequest({ type: 'PING' });
  assert.deepEqual(ping, { ok: true, pong: true });

  // Validation failures
  const badVid = await processMainBridgeRequest({ type: 'CHECK_CAPTIONS', videoId: 'bad!' });
  assert.equal(badVid.ok, false);
  const badLang = await processMainBridgeRequest({
    type: 'EXTRACT_CAPTIONS',
    videoId: 'stp5ht7GHac',
    preferredLanguage: 'fr',
  });
  assert.equal(badLang.ok, false);

  // CHECK_CAPTIONS
  const check = await processMainBridgeRequest(
    { type: 'CHECK_CAPTIONS', videoId: 'stp5ht7GHac' },
    {
      getLivePlayerResponse: () => ({
        videoDetails: { videoId: 'stp5ht7GHac' },
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              { baseUrl: 'https://www.youtube.com/api/timedtext?v=stp5ht7GHac&lang=en', languageCode: 'en' },
              { baseUrl: 'https://www.youtube.com/api/timedtext?v=stp5ht7GHac&lang=ja&kind=asr', languageCode: 'ja', kind: 'asr' },
            ],
          },
        },
      }),
    }
  );
  assert.deepEqual(check, {
    ok: true,
    hasCaptions: true,
    languages: ['en', 'ja'],
    isAutoGenerated: false,
  });

  // EXTRACT_CAPTIONS via mocked page-origin fetchImpl
  const extracted = await processMainBridgeRequest(
    { type: 'EXTRACT_CAPTIONS', videoId: '5PRNGE_txQ4', preferredLanguage: 'ja' },
    {
      getInnertubeApiKey: () => 'PAGE_KEY',
      fetchImpl: async (url) => {
        if (String(url).includes('/youtubei/v1/player')) {
          return new Response(
            JSON.stringify({
              videoDetails: { videoId: '5PRNGE_txQ4', title: 'JA Video', author: 'Creator' },
              captions: {
                playerCaptionsTracklistRenderer: {
                  captionTracks: [
                    {
                      baseUrl: 'https://www.youtube.com/api/timedtext?v=5PRNGE_txQ4&lang=ja&kind=asr',
                      languageCode: 'ja',
                      kind: 'asr',
                    },
                  ],
                },
              },
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            events: [{ tStartMs: 0, dDurationMs: 2500, segs: [{ utf8: 'メインワールド成功！' }] }],
          }),
          { status: 200 }
        );
      },
    }
  );
  assert.equal(extracted.ok, true);
  assert.equal(extracted.captions.cues[0].text, 'メインワールド成功！');
});

test('manifest registers world MAIN content script and background handles reloadIfStale & isReceivingEndMissing', () => {
  const manifest = JSON.parse(fs.readFileSync(path.resolve('public/extension/manifest.json'), 'utf8'));
  const mainEntry = manifest.content_scripts.find((c) => c.world === 'MAIN');
  assert.ok(mainEntry, 'Expected world: MAIN content_script entry');
  assert.deepEqual(mainEntry.js, ['content/youtubeMainBridge.js']);
  assert.equal(mainEntry.run_at, 'document_start');
  assert.deepEqual(mainEntry.matches, ['https://www.youtube.com/*']);

  // Permissions & CSP invariants must remain unchanged
  assert.deepEqual(manifest.permissions, ['sidePanel', 'storage', 'unlimitedStorage']);
  assert.equal(
    manifest.content_security_policy.extension_pages,
    "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"
  );

  const bgSrc = fs.readFileSync(path.resolve('src/background/background.ts'), 'utf8');
  assert.ok(bgSrc.includes('reloadIfStale'));
  assert.ok(bgSrc.includes('chrome.tabs.reload'));
  assert.ok(bgSrc.includes('isReceivingEndMissing'));
});
