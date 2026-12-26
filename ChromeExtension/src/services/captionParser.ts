import type {
  ExtractedCaptionCue,
  ExtractedYouTubeCaptions,
} from '../background/messages';

export interface YouTubeCaptionTrack {
  baseUrl?: string;
  languageCode?: string;
  kind?: string;
  vssId?: string;
  name?: {
    simpleText?: string;
    runs?: Array<{ text?: string }>;
  };
}

export interface YouTubePlayerResponse {
  videoDetails?: {
    videoId?: string;
    title?: string;
    author?: string;
  };
  captions?: {
    playerCaptionsTracklistRenderer?: {
      captionTracks?: YouTubeCaptionTrack[];
    };
  };
}

function decodeHtmlEntities(input: string): string {
  const decodeOnce = (s: string): string =>
    s
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&nbsp;/gi, ' ')
      .replace(/&#(\d+);/g, (_m, dec) => {
        const code = Number(dec);
        return Number.isFinite(code) ? String.fromCodePoint(code) : '';
      })
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : '';
      });

  // Two passes handle YouTube XML's double-escaped entities like &amp;#39;
  return decodeOnce(decodeOnce(input));
}

export function cleanCaptionText(raw: string): string {
  const decoded = decodeHtmlEntities(raw || '');
  const stripped = decoded
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[♪♫♬]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!stripped) return '';
  if (
    /^(?:\[|\()?\s*(?:music|applause|laughter|cheering|silence|sound|sfx|bgm|音楽|拍手|笑い|効果音|無音)\s*(?:\]|\))?$/i.test(
      stripped
    )
  ) {
    return '';
  }
  return stripped;
}

export function parseCaptionJson3(rawText: string): ExtractedCaptionCue[] {
  const trimmed = (rawText || '').trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return [];
  }

  let data: {
    events?: Array<{
      tStartMs?: number;
      dDurationMs?: number;
      segs?: Array<{ utf8?: string }>;
    }>;
  };
  try {
    data = JSON.parse(trimmed) as typeof data;
  } catch {
    return [];
  }

  const events = Array.isArray(data?.events) ? data.events : [];
  const cues: ExtractedCaptionCue[] = [];

  for (const ev of events) {
    if (!ev || !Array.isArray(ev.segs) || ev.segs.length === 0) continue;
    const rawJoined = ev.segs
      .map((seg) => (typeof seg?.utf8 === 'string' ? seg.utf8 : ''))
      .join('');
    const text = cleanCaptionText(rawJoined);
    if (!text) continue;

    const startMs = Number(ev.tStartMs);
    if (!Number.isFinite(startMs)) continue;
    const startSec = Math.max(0, startMs / 1000);
    const durMs = Number(ev.dDurationMs);
    const durSec = Number.isFinite(durMs) && durMs > 50 ? durMs / 1000 : 2.5;
    const endSec = Number((startSec + durSec).toFixed(3));

    cues.push({
      startSec: Number(startSec.toFixed(3)),
      endSec,
      text,
    });
  }

  return cues;
}

export function parseCaptionXml(xmlText: string): ExtractedCaptionCue[] {
  const source = (xmlText || '').trim();
  if (!source || !source.includes('<')) return [];

  const cues: ExtractedCaptionCue[] = [];
  const textTagRe = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
  let match: RegExpExecArray | null;

  while ((match = textTagRe.exec(source)) !== null) {
    const attrs = match[1] || '';
    const inner = (match[2] || '').replace(/<[^>]+>/g, ' ');
    const text = cleanCaptionText(inner);
    if (!text) continue;

    const startMatch = attrs.match(/\bstart=["']([^"']+)["']/i);
    const durMatch = attrs.match(/\bdur=["']([^"']+)["']/i);
    const startSecRaw = startMatch ? Number(startMatch[1]) : 0;
    const durSecRaw = durMatch ? Number(durMatch[1]) : 2.5;
    const startSec = Number.isFinite(startSecRaw) ? Math.max(0, startSecRaw) : 0;
    const durSec = Number.isFinite(durSecRaw) && durSecRaw > 0.05 ? durSecRaw : 2.5;

    cues.push({
      startSec: Number(startSec.toFixed(3)),
      endSec: Number((startSec + durSec).toFixed(3)),
      text,
    });
  }

  if (cues.length > 0) return cues;

  // Fallback for fmt=srv3 (<p t="ms" d="ms">...</p>)
  const pTagRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  while ((match = pTagRe.exec(source)) !== null) {
    const attrs = match[1] || '';
    const inner = (match[2] || '').replace(/<[^>]+>/g, ' ');
    const text = cleanCaptionText(inner);
    if (!text) continue;

    const tMatch = attrs.match(/\bt=["']([^"']+)["']/i);
    const dMatch = attrs.match(/\bd=["']([^"']+)["']/i);
    const startMs = tMatch ? Number(tMatch[1]) : NaN;
    if (!Number.isFinite(startMs)) continue;
    const durMs = dMatch ? Number(dMatch[1]) : 2500;
    const startSec = Math.max(0, startMs / 1000);
    const durSec = Number.isFinite(durMs) && durMs > 50 ? durMs / 1000 : 2.5;

    cues.push({
      startSec: Number(startSec.toFixed(3)),
      endSec: Number((startSec + durSec).toFixed(3)),
      text,
    });
  }

  return cues;
}

function extractBalancedJsonObject(source: string, openBraceIdx: number): unknown | null {
  if (openBraceIdx < 0 || source[openBraceIdx] !== '{') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = openBraceIdx; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(source.slice(openBraceIdx, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function extractPlayerResponseFromText(
  text: string,
  expectedVideoId?: string
): YouTubePlayerResponse | null {
  if (!text) return null;
  const assignRe = /ytInitialPlayerResponse\s*=\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = assignRe.exec(text)) !== null) {
    const braceIdx = match.index + match[0].length - 1;
    const parsed = extractBalancedJsonObject(text, braceIdx) as YouTubePlayerResponse | null;
    if (!parsed || typeof parsed !== 'object') continue;
    const foundId = parsed.videoDetails?.videoId;
    if (expectedVideoId && foundId && foundId !== expectedVideoId) {
      continue;
    }
    return parsed;
  }
  return null;
}

export function extractCaptionTracksFromPlayerResponse(
  playerResponse: YouTubePlayerResponse | null | undefined
): YouTubeCaptionTrack[] {
  const raw = playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  if (!Array.isArray(raw)) return [];
  return raw.filter((t) => Boolean(t && typeof t.baseUrl === 'string' && t.baseUrl.trim()));
}

export function selectBestCaptionTrack(
  tracks: YouTubeCaptionTrack[],
  preferredLanguage: 'en' | 'ja'
): {
  track: YouTubeCaptionTrack;
  baseUrl: string;
  language: 'en' | 'ja';
  isAutoGenerated: boolean;
  trackName?: string;
} | null {
  const validTracks = tracks.filter((t) => t && typeof t.baseUrl === 'string' && t.baseUrl.trim());
  if (validTracks.length === 0) return null;

  let bestTrack = validTracks[0];
  let bestScore = -1;

  for (const track of validTracks) {
    const lang = (track.languageCode || '').toLowerCase();
    const isAsr = track.kind === 'asr' || String(track.vssId || '').startsWith('a.');
    let score = 0;

    if (lang === preferredLanguage) {
      score += 100;
    } else if (lang.startsWith(`${preferredLanguage}-`)) {
      score += 90;
    } else if (lang === 'en' || lang.startsWith('en-') || lang === 'ja' || lang.startsWith('ja-')) {
      score += 20;
    }

    if (!isAsr) {
      score += 40;
    }

    if (score > bestScore) {
      bestScore = score;
      bestTrack = track;
    }
  }

  const chosenLang = (bestTrack.languageCode || '').toLowerCase();
  const resolvedLanguage: 'en' | 'ja' = chosenLang.startsWith('ja')
    ? 'ja'
    : chosenLang.startsWith('en')
    ? 'en'
    : preferredLanguage;
  const isAutoGenerated =
    bestTrack.kind === 'asr' || String(bestTrack.vssId || '').startsWith('a.');
  const trackName =
    bestTrack.name?.simpleText?.trim() ||
    bestTrack.name?.runs
      ?.map((r) => r.text || '')
      .join('')
      .trim() ||
    bestTrack.languageCode ||
    undefined;

  const rawBaseUrl = bestTrack.baseUrl!.trim().replace(/&amp;/g, '&');

  return {
    track: bestTrack,
    baseUrl: rawBaseUrl,
    language: resolvedLanguage,
    isAutoGenerated,
    trackName,
  };
}

export async function fetchCaptionCuesFromBaseUrl(
  baseUrl: string,
  options?: {
    credentials?: RequestCredentials;
    fetchImpl?: typeof fetch;
  }
): Promise<ExtractedCaptionCue[]> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const fetchInit: RequestInit = options?.credentials
    ? { credentials: options.credentials }
    : {};

  const json3Url = new URL(baseUrl, 'https://www.youtube.com');
  json3Url.searchParams.set('fmt', 'json3');

  const json3Res = await fetchFn(json3Url.toString(), fetchInit);
  if (json3Res.ok) {
    const body = await json3Res.text();
    const cues = parseCaptionJson3(body);
    if (cues.length > 0) return cues;
    const xmlFromSameBody = parseCaptionXml(body);
    if (xmlFromSameBody.length > 0) return xmlFromSameBody;
  }

  // Fallback to default XML timedtext format
  const xmlUrl = new URL(baseUrl, 'https://www.youtube.com');
  xmlUrl.searchParams.delete('fmt');
  const xmlRes = await fetchFn(xmlUrl.toString(), fetchInit);
  if (xmlRes.ok) {
    const xmlBody = await xmlRes.text();
    const xmlCues = parseCaptionXml(xmlBody);
    if (xmlCues.length > 0) return xmlCues;
  }

  return [];
}

export async function extractCaptionsFromPlayerResponse(params: {
  playerResponse: YouTubePlayerResponse;
  videoId: string;
  preferredLanguage: 'en' | 'ja';
  credentials?: RequestCredentials;
  fetchImpl?: typeof fetch;
}): Promise<ExtractedYouTubeCaptions> {
  const tracks = extractCaptionTracksFromPlayerResponse(params.playerResponse);
  const selected = selectBestCaptionTrack(tracks, params.preferredLanguage);
  if (!selected) {
    throw new Error('No YouTube subtitle tracks were found for this video.');
  }

  const cues = await fetchCaptionCuesFromBaseUrl(selected.baseUrl, {
    credentials: params.credentials,
    fetchImpl: params.fetchImpl,
  });
  if (cues.length === 0) {
    throw new Error('YouTube subtitle track returned empty caption cues.');
  }

  const title =
    params.playerResponse.videoDetails?.title?.trim() ||
    `YouTube Video (${params.videoId})`;
  const channel =
    params.playerResponse.videoDetails?.author?.trim() || 'YouTube Creator';

  return {
    videoId: params.videoId,
    title,
    channel,
    language: selected.language,
    isAutoGenerated: selected.isAutoGenerated,
    trackName: selected.trackName,
    cues,
  };
}

export function extractInnertubeApiKeyFromText(text: string): string | null {
  if (!text) return null;
  const match = text.match(/"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/);
  return match?.[1]?.trim() || null;
}

export async function fetchInnertubePlayerResponse(params: {
  videoId: string;
  apiKey: string;
  clientName?: 'ANDROID' | 'IOS';
  credentials?: RequestCredentials;
  fetchImpl?: typeof fetch;
}): Promise<YouTubePlayerResponse | null> {
  const fetchFn = params.fetchImpl ?? fetch;
  const clientName = params.clientName ?? 'ANDROID';
  const clientVersion = clientName === 'IOS' ? '20.10.4' : '20.10.38';
  // Never send Web cookies to mobile InnerTube endpoints; YouTube rejects or POT-gates cookie-bearing ANDROID/IOS calls.
  const credentials: RequestCredentials = params.credentials ?? 'omit';
  const url = `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(params.apiKey)}`;
  const res = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials,
    body: JSON.stringify({
      context: {
        client: {
          clientName,
          clientVersion,
        },
      },
      videoId: params.videoId,
    }),
  });
  if (!res.ok) return null;
  try {
    return (await res.json()) as YouTubePlayerResponse;
  } catch {
    return null;
  }
}

/**
 * Detects YouTube Web POT-gated timedtext URLs (`exp=xpe` without a `pot=` token),
 * which return HTTP 200 with 0 bytes in browser fetches.
 */
export function isPotGatedCaptionUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.replace(/&amp;/g, '&'), 'https://www.youtube.com');
    const exp = parsed.searchParams.get('exp') || '';
    const hasXpe = exp.split(',').includes('xpe') || parsed.searchParams.get('exp') === 'xpe';
    const hasPot = Boolean(parsed.searchParams.get('pot'));
    return hasXpe && !hasPot;
  } catch {
    return /\bexp=[^&#]*xpe/i.test(rawUrl) && !/[?&]pot=/i.test(rawUrl);
  }
}

export async function extractCaptionsWithInnertubeFallback(params: {
  videoId: string;
  preferredLanguage: 'en' | 'ja';
  initialPlayerResponse?: YouTubePlayerResponse | null;
  innertubeApiKey?: string | null;
  htmlText?: string | null;
  credentials?: RequestCredentials;
  fetchImpl?: typeof fetch;
}): Promise<ExtractedYouTubeCaptions> {
  let lastError: unknown = null;

  const apiKey =
    params.innertubeApiKey?.trim() ||
    (params.htmlText ? extractInnertubeApiKeyFromText(params.htmlText) : null);

  const tryInitial = async (): Promise<ExtractedYouTubeCaptions | null> => {
    if (!params.initialPlayerResponse) return null;
    try {
      return await extractCaptionsFromPlayerResponse({
        playerResponse: params.initialPlayerResponse,
        videoId: params.videoId,
        preferredLanguage: params.preferredLanguage,
        credentials: params.credentials,
        fetchImpl: params.fetchImpl,
      });
    } catch (err) {
      lastError = err;
      return null;
    }
  };

  const tryMobileInnertube = async (): Promise<ExtractedYouTubeCaptions | null> => {
    if (!apiKey) return null;
    for (const clientName of ['ANDROID', 'IOS'] as const) {
      try {
        const mobileResponse = await fetchInnertubePlayerResponse({
          videoId: params.videoId,
          apiKey,
          clientName,
          credentials: 'omit',
          fetchImpl: params.fetchImpl,
        });
        if (!mobileResponse) continue;
        return await extractCaptionsFromPlayerResponse({
          playerResponse: mobileResponse,
          videoId: params.videoId,
          preferredLanguage: params.preferredLanguage,
          credentials: 'omit',
          fetchImpl: params.fetchImpl,
        });
      } catch (err) {
        lastError = err;
      }
    }
    return null;
  };

  // Detect POT-gated Web caption URL (`&exp=xpe` without `&pot=`) to skip wasted 0-byte roundtrips.
  const initialSelected = params.initialPlayerResponse
    ? selectBestCaptionTrack(
        extractCaptionTracksFromPlayerResponse(params.initialPlayerResponse),
        params.preferredLanguage
      )
    : null;
  const preferMobileFirst = Boolean(
    apiKey && initialSelected && isPotGatedCaptionUrl(initialSelected.baseUrl)
  );

  if (preferMobileFirst) {
    const mobileCaptions = await tryMobileInnertube();
    if (mobileCaptions) return mobileCaptions;
    const webCaptions = await tryInitial();
    if (webCaptions) return webCaptions;
  } else {
    const webCaptions = await tryInitial();
    if (webCaptions) return webCaptions;
    const mobileCaptions = await tryMobileInnertube();
    if (mobileCaptions) return mobileCaptions;
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('No YouTube subtitle tracks could be extracted for this video.');
}
