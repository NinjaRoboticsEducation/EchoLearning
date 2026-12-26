import type {
  BackgroundRequest,
  BackgroundResponse,
  YouTubeTabInfo,
} from './messages';

function extractYouTubeVideoIdFromUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.endsWith('youtube.com')) return null;
    if (parsed.pathname === '/watch') {
      const v = parsed.searchParams.get('v');
      return v && /^[A-Za-z0-9_-]{11}$/.test(v) ? v : null;
    }
    const shortsMatch = parsed.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
    if (shortsMatch) return shortsMatch[1];
    const liveMatch = parsed.pathname.match(/^\/live\/([A-Za-z0-9_-]{11})/);
    if (liveMatch) return liveMatch[1];
  } catch {
    return null;
  }
  return null;
}

async function enforceTrustedStorageIsolation(): Promise<void> {
  try {
    if (chrome.storage?.local?.setAccessLevel) {
      await chrome.storage.local.setAccessLevel({
        accessLevel: 'TRUSTED_CONTEXTS',
      });
    }
  } catch (err) {
    console.warn('[EchoLearning] Failed to enforce TRUSTED_CONTEXTS:', err);
  }
}

async function configureSidePanelBehavior(): Promise<void> {
  try {
    if (chrome.sidePanel?.setPanelBehavior) {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    }
  } catch (err) {
    console.warn('[EchoLearning] Failed to set sidePanel behavior:', err);
  }
}

// Enforce TRUSTED_CONTEXTS and Side Panel behavior at top-level startup as well
void enforceTrustedStorageIsolation();
void configureSidePanelBehavior();

chrome.runtime.onInstalled.addListener(() => {
  void enforceTrustedStorageIsolation();
  void configureSidePanelBehavior();
});

chrome.runtime.onStartup.addListener(() => {
  void enforceTrustedStorageIsolation();
  void configureSidePanelBehavior();
});

function toYouTubeTabInfo(tab: chrome.tabs.Tab | undefined): YouTubeTabInfo | null {
  if (!tab || typeof tab.id !== 'number') return null;
  const url = typeof tab.url === 'string' ? tab.url : '';
  if (!url.startsWith('https://www.youtube.com/')) {
    return null;
  }
  return {
    tabId: tab.id,
    url,
    title: typeof tab.title === 'string' ? tab.title : '',
    videoId: extractYouTubeVideoIdFromUrl(url),
  };
}

async function findTargetYouTubeTab(preferredTabId?: number): Promise<YouTubeTabInfo | null> {
  if (typeof preferredTabId === 'number') {
    try {
      const tab = await chrome.tabs.get(preferredTabId);
      const info = toYouTubeTabInfo(tab);
      if (info) return info;
    } catch {
      // Tab may have closed; fall through to active tab query
    }
  }

  const activeTabs = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  for (const tab of activeTabs) {
    const info = toYouTubeTabInfo(tab);
    if (info) return info;
  }

  // Fallback: any open YouTube tab in the current window
  const ytTabs = await chrome.tabs.query({
    url: ['https://www.youtube.com/*'],
    currentWindow: true,
  });
  const activeYt = ytTabs.find((t) => t.active) || ytTabs[0];
  if (activeYt) return toYouTubeTabInfo(activeYt);

  // Secondary fallback: any open YouTube tab across all windows
  const allYtTabs = await chrome.tabs.query({
    url: ['https://www.youtube.com/*'],
  });
  return toYouTubeTabInfo(allYtTabs.find((t) => t.active) || allYtTabs[0]);
}

async function notifySidePanelOfActiveTab(): Promise<void> {
  try {
    const tab = await findTargetYouTubeTab();
    void chrome.runtime
      .sendMessage({
        type: 'YT_EVT_ACTIVE_TAB_INFO',
        tab,
      })
      .catch(() => {
        // Side panel may not be open; ignore
      });
  } catch {
    // Ignore
  }
}

chrome.tabs.onActivated.addListener(() => {
  void notifySidePanelOfActiveTab();
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (tab.active && (changeInfo.url || changeInfo.status === 'complete' || changeInfo.title)) {
    void notifySidePanelOfActiveTab();
  }
});

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  // Attach sender tabId to content script events so the Side Panel can filter/route cleanly
  if (
    typeof message === 'object' &&
    message !== null &&
    'type' in message &&
    typeof (message as { type: unknown }).type === 'string'
  ) {
    const msgType = (message as { type: string }).type;

    if (msgType.startsWith('YT_EVT_') && sender.tab?.id !== undefined) {
      // Events from content script are already delivered to runtime listeners (including Side Panel),
      // and we return false so we don't hold the channel open.
      return false;
    }

    if (msgType === 'BG_GET_ACTIVE_YOUTUBE_TAB') {
      void findTargetYouTubeTab()
        .then((tab) => sendResponse({ ok: true, tab } satisfies BackgroundResponse))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          } satisfies BackgroundResponse)
        );
      return true;
    }

    if (msgType === 'BG_OPEN_YOUTUBE_VIDEO') {
      const req = message as Extract<BackgroundRequest, { type: 'BG_OPEN_YOUTUBE_VIDEO' }>;
      void (async () => {
        const targetUrl = new URL('https://www.youtube.com/watch');
        targetUrl.searchParams.set('v', req.videoId);
        if (typeof req.startSec === 'number' && req.startSec > 0) {
          targetUrl.searchParams.set('t', `${Math.floor(req.startSec)}s`);
        }

        // 1. If a tab in the current window (or any window) already has this exact videoId, focus it and seek if requested
        const existingTabs = await chrome.tabs.query({
          url: ['https://www.youtube.com/*'],
        });
        const matchingTab = existingTabs.find(
          (t) => extractYouTubeVideoIdFromUrl(t.url) === req.videoId
        );
        if (matchingTab && typeof matchingTab.id === 'number') {
          await chrome.tabs.update(matchingTab.id, { active: true });
          if (typeof matchingTab.windowId === 'number') {
            await chrome.windows.update(matchingTab.windowId, { focused: true });
          }
          if (req.reloadIfStale) {
            try {
              await chrome.tabs.sendMessage(matchingTab.id, { type: 'YT_CMD_GET_STATE' });
            } catch {
              await chrome.tabs.reload(matchingTab.id);
              sendResponse({ ok: true, tabId: matchingTab.id } satisfies BackgroundResponse);
              return;
            }
          }
          if (typeof req.startSec === 'number' && req.startSec > 0) {
            void chrome.tabs
              .sendMessage(matchingTab.id, {
                type: 'YT_CMD_SEEK',
                seconds: req.startSec,
                allowSeekAhead: true,
              })
              .catch(() => {});
          }
          sendResponse({ ok: true, tabId: matchingTab.id } satisfies BackgroundResponse);
          return;
        }

        // 2. Otherwise redirect the currently active left-side browser tab in the current window to the YouTube video
        const activeTabs = await chrome.tabs.query({
          active: true,
          lastFocusedWindow: true,
        });
        const activeTab = activeTabs[0];
        const activeUrl = activeTab?.url || '';
        const isInternalTab =
          activeUrl.startsWith('chrome://') ||
          activeUrl.startsWith('chrome-extension://') ||
          activeUrl.startsWith('edge://') ||
          activeUrl.startsWith('about:');

        if (activeTab && typeof activeTab.id === 'number' && !isInternalTab) {
          const updated = await chrome.tabs.update(activeTab.id, {
            url: targetUrl.toString(),
            active: true,
          });
          sendResponse({ ok: true, tabId: updated?.id ?? activeTab.id } satisfies BackgroundResponse);
          return;
        }

        // 3. Fallback: open a new tab if active tab is an internal browser page or unavailable
        const created = await chrome.tabs.create({ url: targetUrl.toString() });
        sendResponse({ ok: true, tabId: created.id ?? -1 } satisfies BackgroundResponse);
      })().catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        const isReceivingEndMissing = /Receiving end does not exist|Could not establish connection/i.test(msg);
        sendResponse({
          ok: false,
          error: msg,
          ...(isReceivingEndMissing ? { isReceivingEndMissing: true } : {}),
        } satisfies BackgroundResponse);
      });
      return true;
    }

    if (msgType === 'BG_OPEN_MIC_SETUP') {
      void chrome.tabs
        .create({ url: chrome.runtime.getURL('mic-setup.html') })
        .then((created) =>
          sendResponse({ ok: true, tabId: created.id ?? -1 } satisfies BackgroundResponse)
        )
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          } satisfies BackgroundResponse)
        );
      return true;
    }

    if (msgType === 'BG_RELAY_TO_YOUTUBE_TAB') {
      const req = message as Extract<BackgroundRequest, { type: 'BG_RELAY_TO_YOUTUBE_TAB' }>;
      void (async () => {
        let target: YouTubeTabInfo | null = null;
        const cmd = req.command;
        const preferredVideoId =
          req.videoId ||
          (cmd.type === 'YT_CMD_GET_CAPTIONS' || cmd.type === 'YT_CMD_CHECK_CAPTIONS'
            ? cmd.videoId
            : undefined);
        if (preferredVideoId && typeof req.tabId !== 'number') {
          const allYtTabs = await chrome.tabs.query({ url: ['https://www.youtube.com/*'] });
          const exactTab = allYtTabs.find(
            (t) => extractYouTubeVideoIdFromUrl(t.url) === preferredVideoId
          );
          target = toYouTubeTabInfo(exactTab);
        }
        if (!target) {
          target = await findTargetYouTubeTab(req.tabId);
        }
        if (!target) {
          sendResponse({
            ok: false,
            error: 'No active YouTube tab found.',
          } satisfies BackgroundResponse);
          return;
        }
        const bridgeResponse = await chrome.tabs.sendMessage(target.tabId, req.command);
        sendResponse({ ok: true, bridgeResponse } satisfies BackgroundResponse);
      })().catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        const isReceivingEndMissing = /Receiving end does not exist|Could not establish connection/i.test(msg);
        sendResponse({
          ok: false,
          error: msg,
          ...(isReceivingEndMissing ? { isReceivingEndMissing: true } : {}),
        } satisfies BackgroundResponse);
      });
      return true;
    }
  }

  return false;
});
