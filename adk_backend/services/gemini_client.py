"""Centralized Google GenAI (google-genai) client for EchoLearning Gemini Cloud mode.

Ports all verified 6-model routing, schemas, timeouts, 4-locale prompts, and
Files API handling from EchoLearning_WebApp/server/gemini.ts.
"""

from __future__ import annotations

import asyncio
import base64
import io
import json
import logging
import random
import re
from collections.abc import Awaitable, Callable
from typing import Any, Literal, TypeVar
from urllib.parse import parse_qs, urlparse

import httpx
from google import genai
from google.genai import types

from ..config import (
    GEMINI_FLASH_LITE_MODEL,
    GEMINI_HYDROGEN_MODEL,
    GEMINI_TRANSCRIBE_MODEL,
    GEMINI_TTS_MODEL,
    get_gemini_api_key,
)
from ..tools.tokenizer_tools import tokenize_sentence

logger = logging.getLogger(__name__)

T = TypeVar("T")
UiLocale = Literal["en", "ja", "zh-Hant", "zh-Hans"]

NATIVE_AUDIO_COACHING_MAX_SEC = 300
INLINE_AUDIO_MAX_BYTES = 10 * 1024 * 1024
DEFAULT_HEADERS = {"User-Agent": "aistudio-build"}

YOUTUBE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
ALLOWED_YOUTUBE_HOSTS = frozenset(
    {
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
        "www.youtu.be",
    }
)
KANJI_RE = re.compile(r"[\u4e00-\u9faf\u3400-\u4dbf]")
HIRAGANA_RE = re.compile(r"[\u3040-\u309f]")
INLINE_FURIGANA_RE = re.compile(
    r"([\u4e00-\u9faf\u3400-\u4dbf々]+)\s*[([（]([ぁ-んァ-ヶー]+)[)\]）]"
)


def normalize_ui_locale(raw: Any = None) -> UiLocale:
    """Normalizes UI locale tags to one of 'en', 'ja', 'zh-Hant', 'zh-Hans'."""
    if not isinstance(raw, str):
        return "en"
    v = raw.strip()
    low = v.lower()
    if v == "ja" or low.startswith("ja"):
        return "ja"
    if v in ("zh-Hant", "zh-TW", "zh-HK") or low in ("zh-hant", "zh-tw", "zh-hk"):
        return "zh-Hant"
    if v in ("zh-Hans", "zh-CN", "zh-SG") or low in ("zh-hans", "zh-cn", "zh-sg"):
        return "zh-Hans"
    return "en"


def describe_output_language(ui_locale: UiLocale) -> str:
    """Returns explicit prompt guidance enforcing the learner's UI output language."""
    if ui_locale == "zh-Hant":
        return (
            "Traditional Chinese (繁體中文 / 台灣常用表達). You MUST write ALL explanations, "
            "meanings, definitions, translations, part-of-speech labels, pronunciation tips, "
            "rhythm/intonation notes, drills, and encouragement strictly in natural Traditional "
            "Chinese (繁體中文). NEVER use Simplified Chinese characters."
        )
    if ui_locale == "zh-Hans":
        return (
            "Simplified Chinese (简体中文). You MUST write ALL explanations, meanings, "
            "definitions, translations, part-of-speech labels, pronunciation tips, "
            "rhythm/intonation notes, drills, and encouragement strictly in natural Simplified "
            "Chinese (简体中文)."
        )
    if ui_locale == "ja":
        return (
            "Japanese (日本語). You MUST write ALL explanations, meanings, definitions, "
            "translations, part-of-speech labels, pronunciation tips, rhythm/intonation notes, "
            "drills, and encouragement strictly in natural Japanese (日本語)."
        )
    return (
        "English. Write ALL explanations, meanings, definitions, translations, "
        "part-of-speech labels, pronunciation tips, rhythm/intonation notes, drills, "
        "and encouragement in clear, natural English."
    )


def clean_asr_repetitions(text: str) -> str:
    """Collapses CJK inter-character spaces and 3+ repeated ASR phrase loops."""
    if not text:
        return ""
    s = text.strip()
    s = re.sub(r"(?<=[\u3040-\u30ff\u4e00-\u9faf])\s+(?=[\u3040-\u30ff\u4e00-\u9faf])", "", s)
    for _ in range(5):
        s = re.sub(r"(.{1,25}?)(?:[、。,\s]*\1){2,}", r"\1", s)
    return re.sub(r"\s{2,}", " ", s).strip()


# ---------------------------------------------------------------------------
# Custom Error Hierarchy
# ---------------------------------------------------------------------------


class GeminiApiError(Exception):
    def __init__(self, message: str, status_code: int = 500) -> None:
        super().__init__(message)
        self.status_code = status_code


class GeminiConfigError(GeminiApiError):
    def __init__(
        self,
        message: str = (
            "Gemini API key is not configured. Open the Gemini API Key prompt on Practice Studio "
            "or set GEMINI_API_KEY in your local environment."
        ),
    ) -> None:
        super().__init__(message, 400)


class GeminiQuotaError(GeminiApiError):
    def __init__(self, message: str) -> None:
        super().__init__(message, 429)


class GeminiYouTubeError(GeminiApiError):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message, status_code)


# ---------------------------------------------------------------------------
# Cached GoogleGenAI Clients (Keyed by current API key, never logging secrets)
# ---------------------------------------------------------------------------

_cached_key = ""
_standard_client: genai.Client | None = None
_v1beta_live_client: genai.Client | None = None
_v1beta_tts_client: genai.Client | None = None


def _require_api_key() -> str:
    global _cached_key, _standard_client, _v1beta_live_client, _v1beta_tts_client
    key = get_gemini_api_key()
    if not key:
        raise GeminiConfigError()
    if key != _cached_key or _standard_client is None:
        _cached_key = key
        _standard_client = genai.Client(
            api_key=key,
            http_options=types.HttpOptions(headers=DEFAULT_HEADERS),
        )
        _v1beta_live_client = genai.Client(
            api_key=key,
            http_options=types.HttpOptions(api_version="v1beta", headers=DEFAULT_HEADERS),
        )
        _v1beta_tts_client = genai.Client(
            api_key=key,
            http_options=types.HttpOptions(api_version="v1beta", headers=DEFAULT_HEADERS),
        )
    return key


def get_ai() -> genai.Client:
    _require_api_key()
    assert _standard_client is not None
    return _standard_client


def get_live_ai() -> genai.Client:
    _require_api_key()
    assert _v1beta_live_client is not None
    return _v1beta_live_client


def get_tts_ai() -> genai.Client:
    _require_api_key()
    assert _v1beta_tts_client is not None
    return _v1beta_tts_client


def reset_cached_clients() -> None:
    """Resets cached GenAI client instances (useful for tests or key changes)."""
    global _cached_key, _standard_client, _v1beta_live_client, _v1beta_tts_client
    _cached_key = ""
    _standard_client = None
    _v1beta_live_client = None
    _v1beta_tts_client = None


# ---------------------------------------------------------------------------
# Retry & Error Classification Helpers
# ---------------------------------------------------------------------------


def _extract_status_code(err: BaseException) -> int:
    for attr in ("status_code", "code", "status"):
        val = getattr(err, attr, None)
        if isinstance(val, int) and val >= 100:
            return val
    msg = str(err)
    if re.search(r"\b429\b|RESOURCE_EXHAUSTED|quota|rate limit", msg, re.IGNORECASE):
        return 429
    if re.search(r"\b503\b|UNAVAILABLE|overloaded", msg, re.IGNORECASE):
        return 503
    if re.search(r"\b504\b|DEADLINE_EXCEEDED|timeout", msg, re.IGNORECASE):
        return 504
    if re.search(r"\b401\b|\b403\b|API_KEY_INVALID|PERMISSION_DENIED", msg, re.IGNORECASE):
        return 403
    if re.search(r"\b404\b|NOT_FOUND", msg, re.IGNORECASE):
        return 404
    return 0


async def with_gemini_retry(
    operation: Callable[[], Awaitable[T]],
    max_attempts: int = 4,
    base_delay_sec: float = 1.0,
) -> T:
    """Retries transient Gemini 429/503/504 errors with exponential backoff + jitter."""
    last_error: BaseException | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            return await operation()
        except Exception as exc:
            last_error = exc
            status = _extract_status_code(exc)
            retryable = status in (429, 503, 504)
            if not retryable or attempt >= max_attempts:
                break
            wait_sec = min(8.0, base_delay_sec * (2 ** (attempt - 1)) + random.uniform(0.0, 0.25))
            logger.warning(
                "Gemini API transient error (status=%s, attempt=%d/%d); retrying in %.2fs: %s",
                status,
                attempt,
                max_attempts,
                wait_sec,
                str(exc)[:240],
            )
            await asyncio.sleep(wait_sec)

    assert last_error is not None
    if isinstance(last_error, GeminiApiError):
        raise last_error

    status = _extract_status_code(last_error)
    raw_msg = str(last_error) or "Unknown Gemini error"
    logger.warning("Gemini API request failed (status=%s): %s", status, raw_msg[:300])

    if status == 429:
        raise GeminiQuotaError(
            "Gemini API rate limit or daily quota reached (429). Wait a few seconds and try again, "
            "or switch to Local AI Models in the dropdown."
        ) from last_error
    if status in (401, 403):
        raise GeminiApiError(
            "Gemini API authentication failed. Please verify your Gemini API key.",
            403,
        ) from last_error
    if status in (502, 503):
        raise GeminiApiError(
            "Gemini cloud model is temporarily experiencing high demand (503 UNAVAILABLE). "
            "Please wait a moment and try again, or switch to Local AI Models for immediate offline transcription.",
            503,
        ) from last_error
    if status == 504:
        raise GeminiApiError(
            "Gemini cloud request timed out (504). Please retry in a moment or switch to Local AI Models.",
            504,
        ) from last_error
    if re.search(
        r"private\s+video|unlisted|video\s+unavailable|cannot\s+access|age[- ]restricted|video.*not\s+found|invalid\s+youtube|unsupported\s+youtube",
        raw_msg,
        re.IGNORECASE,
    ):
        raise GeminiYouTubeError(
            "This YouTube video appears private, unlisted, age-restricted, or unavailable to Gemini. "
            "Try a public YouTube video.",
            400,
        ) from last_error

    safe_status = status if status >= 400 else 500
    raise GeminiApiError(f"Gemini request failed: {raw_msg}", safe_status) from last_error


# ---------------------------------------------------------------------------
# Strict YouTube URL Validation & oEmbed Metadata
# ---------------------------------------------------------------------------


def extract_youtube_id(input_str: str) -> str | None:
    trimmed = (input_str or "").strip()
    if not trimmed:
        return None
    if YOUTUBE_ID_RE.fullmatch(trimmed):
        return trimmed
    candidate = (
        trimmed
        if trimmed.startswith(("http://", "https://"))
        else f"https://{trimmed}"
    )
    parsed = urlparse(candidate)
    if parsed.scheme not in ("http", "https"):
        return None
    host = (parsed.hostname or "").lower()
    if host not in ALLOWED_YOUTUBE_HOSTS:
        return None
    parts = [p for p in parsed.path.split("/") if p]
    if host in ("youtu.be", "www.youtu.be"):
        return parts[0] if parts and YOUTUBE_ID_RE.fullmatch(parts[0]) else None
    v_vals = parse_qs(parsed.query).get("v", [])
    if v_vals and YOUTUBE_ID_RE.fullmatch(v_vals[0]):
        return v_vals[0]
    if len(parts) >= 2 and parts[0] in ("shorts", "embed", "live", "v"):
        return parts[1] if YOUTUBE_ID_RE.fullmatch(parts[1]) else None
    return None


def canonical_youtube_url(video_id: str) -> str:
    if not YOUTUBE_ID_RE.fullmatch(video_id):
        raise GeminiYouTubeError("Invalid YouTube video ID.")
    return f"https://www.youtube.com/watch?v={video_id}"


async def fetch_youtube_oembed(video_id: str) -> dict[str, str]:
    fallback = {"title": f"YouTube Video ({video_id})", "channel": "YouTube Creator"}
    if not YOUTUBE_ID_RE.fullmatch(video_id):
        return fallback
    try:
        watch_url = canonical_youtube_url(video_id)
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                "https://www.youtube.com/oembed",
                params={"url": watch_url, "format": "json"},
                headers={"User-Agent": "EchoLearning/1.0"},
            )
            if resp.status_code == 200:
                data = resp.json()
                return {
                    "title": (data.get("title") or "").strip() or fallback["title"],
                    "channel": (data.get("author_name") or "").strip() or fallback["channel"],
                }
    except Exception:
        pass
    return fallback


# ---------------------------------------------------------------------------
# Tokenization Helpers (Inline Furigana + Local MeCab/Deterministic Fallback)
# ---------------------------------------------------------------------------


def tokenize_deterministic(text: str, language: str) -> list[dict[str, Any]]:
    clean = (text or "").strip()
    if not clean:
        return []
    if language == "ja":
        # Prefer local fugashi/MeCab tokenization when available for accurate Furigana
        try:
            tokens = tokenize_sentence(clean, "ja")
            if tokens:
                return tokens
        except Exception:
            pass
        parts = re.findall(
            r"[\u4e00-\u9faf\u3400-\u4dbf々]+|[\u3040-\u309f]+|[\u30a0-\u30ffー]+|[A-Za-z0-9]+|[^\s\u4e00-\u9faf\u3040-\u30ffA-Za-z0-9]+",
            clean,
        )
        return [
            {
                "surface": s,
                "isKanji": bool(KANJI_RE.search(s)),
                "reading": s if HIRAGANA_RE.search(s) else None,
            }
            for s in parts
        ]
    return tokenize_sentence(clean, "en")


def parse_inline_furigana_tokens(furigana_line: str, fallback_text: str) -> list[dict[str, Any]]:
    """Parses inline ruby syntax like `日本語(にほんご)` or `勉強[べんきょう]` into WordTokens."""
    source = (furigana_line or "").strip()
    if not source:
        return tokenize_deterministic(fallback_text, "ja")

    tokens: list[dict[str, Any]] = []
    last_idx = 0
    for match in INLINE_FURIGANA_RE.finditer(source):
        if match.start() > last_idx:
            before = source[last_idx : match.start()]
            tokens.extend(tokenize_deterministic(before, "ja"))
        tokens.append(
            {
                "surface": match.group(1),
                "reading": match.group(2),
                "isKanji": True,
            }
        )
        last_idx = match.end()

    if last_idx < len(source):
        tokens.extend(tokenize_deterministic(source[last_idx:], "ja"))

    return tokens if tokens else tokenize_deterministic(fallback_text, "ja")


# ---------------------------------------------------------------------------
# 1. YouTube Video -> Shadowing Material (gemini-4-hydrogen)
# ---------------------------------------------------------------------------

YOUTUBE_SHADOWING_SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "detected_language": types.Schema(type=types.Type.STRING),
        "level": types.Schema(type=types.Type.STRING),
        "segments": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "start_ms": types.Schema(type=types.Type.INTEGER),
                    "end_ms": types.Schema(type=types.Type.INTEGER),
                    "original_text": types.Schema(type=types.Type.STRING),
                    "furigana": types.Schema(type=types.Type.STRING),
                    "translation": types.Schema(type=types.Type.STRING),
                    "key_vocab": types.Schema(
                        type=types.Type.ARRAY,
                        items=types.Schema(
                            type=types.Type.OBJECT,
                            properties={
                                "term": types.Schema(type=types.Type.STRING),
                                "reading": types.Schema(type=types.Type.STRING),
                                "meaning": types.Schema(type=types.Type.STRING),
                            },
                            required=["term", "meaning"],
                        ),
                    ),
                },
                required=["start_ms", "end_ms", "original_text"],
            ),
        ),
    },
    required=["detected_language", "level", "segments"],
)


async def generate_youtube_shadowing_material(
    video_id: str,
    preferred_language: Literal["en", "ja"] = "ja",
    thinking_level: Literal["medium", "high"] = "medium",
    title: str | None = None,
    channel: str | None = None,
) -> dict[str, Any]:
    """Transcribes YouTube audio directly via gemini-4-hydrogen with MEDIA_RESOLUTION_LOW."""
    watch_url = canonical_youtube_url(video_id)
    ai = get_ai()

    if title and channel:
        meta = {"title": title, "channel": channel}
    else:
        meta = await fetch_youtube_oembed(video_id)

    resolved_thinking = (
        types.ThinkingLevel.HIGH if thinking_level == "high" else types.ThinkingLevel.MEDIUM
    )
    lang_hint = 'Japanese ("ja")' if preferred_language == "ja" else 'English ("en")'
    prompt = "\n".join(
        [
            "You are EchoLearning’s verbatim YouTube audio transcriber for language shadowing.",
            "Listen directly to the video’s audio track and produce accurate, verbatim, timestamped shadowing segments.",
            f"Preferred target language hint: {lang_hint}.",
            "Rules:",
            "1. Transcribe spoken words verbatim in the spoken language. Do NOT summarize or paraphrase.",
            "2. Split into natural 3–10 second shadowing sentences/clauses with accurate monotonic `start_ms` and `end_ms` timestamps.",
            "3. For Japanese audio: populate `furigana` using `漢字(かんじ)` inline ruby notation for every Kanji word (e.g., `日本語(にほんご)を勉強(べんきょう)します。`) and provide a concise English `translation`.",
            "4. For English audio: leave `furigana` as an empty string and provide a brief learner-friendly `translation` or gloss only when idiomatic.",
            "5. Include 1–3 useful `key_vocab` entries per segment where helpful.",
            "6. Cover the spoken dialogue cleanly across the video.",
        ]
    )

    youtube_contents = [
        types.Content(
            role="user",
            parts=[
                types.Part(file_data=types.FileData(file_uri=watch_url)),
                types.Part.from_text(text=prompt),
            ],
        )
    ]

    # Do NOT fall back to gemini-3.1-flash-lite for YouTube audio transcription:
    # Flash Lite hallucinates/truncates long YouTube audio. Surface 503 cleanly instead.
    response = await with_gemini_retry(
        lambda: ai.aio.models.generate_content(
            model=GEMINI_HYDROGEN_MODEL,
            contents=youtube_contents,
            config=types.GenerateContentConfig(
                # NOTE: gemini-4-hydrogen uses default sampling; NEVER pass temperature/top_p/top_k
                media_resolution=types.MediaResolution.MEDIA_RESOLUTION_LOW,
                thinking_config=types.ThinkingConfig(thinking_level=resolved_thinking),
                response_mime_type="application/json",
                response_schema=YOUTUBE_SHADOWING_SCHEMA,
            ),
        )
    )

    raw_text = (response.text or "").strip()
    if not raw_text:
        raise GeminiApiError(
            "Gemini returned an empty transcript for this video. Make sure the video is public and contains audible speech.",
            502,
        )

    try:
        parsed = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise GeminiApiError("Gemini returned malformed transcript JSON. Please retry.", 502) from exc

    raw_segments = parsed.get("segments")
    if not isinstance(raw_segments, list) or len(raw_segments) == 0:
        raise GeminiYouTubeError(
            "No spoken dialogue segments were detected in this YouTube video.",
            422,
        )

    detected_raw = parsed.get("detected_language")
    detected_lang: Literal["en", "ja"] = (
        detected_raw if detected_raw in ("en", "ja") else preferred_language
    )

    segments: list[dict[str, Any]] = []
    for idx, raw_seg in enumerate(raw_segments):
        if not isinstance(raw_seg, dict):
            continue
        raw_original = str(raw_seg.get("original_text") or "").strip()
        if not raw_original:
            continue
        # Strip any accidental inline furigana from original_text (keep furigana in its dedicated field)
        text = INLINE_FURIGANA_RE.sub(r"\1", raw_original).strip() or raw_original
        start_time = round(max(0.0, float(raw_seg.get("start_ms") or 0) / 1000.0), 2)
        end_raw = float(raw_seg.get("end_ms") or 0) / 1000.0
        end_time = round(end_raw if end_raw > start_time + 0.3 else start_time + 4.0, 2)

        raw_furi = raw_seg.get("furigana")
        furigana = (
            raw_furi.strip()
            if detected_lang == "ja" and isinstance(raw_furi, str) and raw_furi.strip()
            else None
        )
        tokens = (
            parse_inline_furigana_tokens(furigana, text)
            if detected_lang == "ja" and furigana
            else tokenize_deterministic(text, detected_lang)
        )

        raw_trans = raw_seg.get("translation")
        translation = raw_trans.strip() if isinstance(raw_trans, str) and raw_trans.strip() else None

        raw_kv = raw_seg.get("key_vocab")
        key_vocab = None
        if isinstance(raw_kv, list):
            cleaned_kv = [
                {
                    "term": str(k["term"]),
                    "reading": str(k["reading"]) if k.get("reading") else None,
                    "meaning": str(k["meaning"]),
                }
                for k in raw_kv
                if isinstance(k, dict) and k.get("term") and k.get("meaning")
            ]
            if cleaned_kv:
                key_vocab = cleaned_kv

        seg_obj: dict[str, Any] = {
            "id": f"seg-{video_id}-{idx}",
            "index": len(segments),
            "startTime": start_time,
            "endTime": end_time,
            "text": text,
            "tokens": tokens,
        }
        if furigana:
            seg_obj["furigana"] = furigana
        if translation:
            seg_obj["translation"] = translation
        if key_vocab:
            seg_obj["keyVocab"] = key_vocab
        segments.append(seg_obj)

    if not segments:
        raise GeminiYouTubeError("Transcript segments were empty after normalization.", 422)

    duration_sec = round(max(10.0, float(segments[-1]["endTime"])), 1)
    default_level = "Intermediate (JLPT N3)" if detected_lang == "ja" else "Intermediate (B1-B2)"

    return {
        "videoId": video_id,
        "title": meta["title"],
        "channel": meta["channel"],
        "language": detected_lang,
        "level": str(parsed.get("level") or "").strip() or default_level,
        "durationSec": duration_sec,
        "captionSource": "ai_generated",
        "captionNote": f"Direct YouTube audio transcription via {GEMINI_HYDROGEN_MODEL} ({thinking_level} thinking) · Cached in SQLite.",
        "segments": segments,
    }


# ---------------------------------------------------------------------------
# 2. Contextual Dictionary Lookup (gemini-3.1-flash-lite)
# ---------------------------------------------------------------------------

DICTIONARY_SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "word": types.Schema(type=types.Type.STRING),
        "lemma": types.Schema(type=types.Type.STRING),
        "reading": types.Schema(type=types.Type.STRING),
        "romaji": types.Schema(type=types.Type.STRING),
        "ipa": types.Schema(type=types.Type.STRING),
        "pitchAccent": types.Schema(type=types.Type.STRING),
        "partOfSpeech": types.Schema(type=types.Type.STRING),
        "contextualMeaning": types.Schema(type=types.Type.STRING),
        "dictionaryDefinitions": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(type=types.Type.STRING),
        ),
        "usageExample": types.Schema(type=types.Type.STRING),
        "usageExampleTranslation": types.Schema(type=types.Type.STRING),
        "pronunciationTip": types.Schema(type=types.Type.STRING),
        "conversationExamples": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "sentence": types.Schema(type=types.Type.STRING),
                    "translation": types.Schema(type=types.Type.STRING),
                },
                required=["sentence", "translation"],
            ),
        ),
    },
    required=[
        "word",
        "lemma",
        "reading",
        "partOfSpeech",
        "contextualMeaning",
        "dictionaryDefinitions",
        "usageExample",
        "usageExampleTranslation",
        "pronunciationTip",
    ],
)


async def lookup_dictionary_with_gemini(
    word: str,
    sentence: str,
    language: Literal["en", "ja"],
    ui_locale: UiLocale = "en",
) -> dict[str, Any]:
    """Queries gemini-3.1-flash-lite for a 4-locale contextual dictionary entry."""
    locale = normalize_ui_locale(ui_locale)
    ai = get_ai()
    target_label = "Japanese (ja)" if language == "ja" else "English (en)"
    target_lang_name = "Japanese" if language == "ja" else "English"

    prompt = "\n".join(
        [
            "You are EchoLearning’s contextual bilingual dictionary for English and Japanese language learners.",
            f"Target word: {word}",
            f"Studied target language: {target_label}",
            f"Source sentence context: {sentence or '(no sentence context)'}",
            f"Learner UI / explanation output language: {describe_output_language(locale)}",
            "Instructions:",
            f"- Keep `word`, `lemma`, `reading`, `romaji`, `ipa`, `usageExample`, and each `conversationExamples[].sentence` strictly in the studied target language ({target_lang_name}).",
            f"- Write `partOfSpeech`, `contextualMeaning`, `dictionaryDefinitions`, `usageExampleTranslation`, each `conversationExamples[].translation`, and `pronunciationTip` strictly in the learner's UI language ({locale}).",
            "- Explain `contextualMeaning` specifically as used in the source sentence.",
            "- Provide 2–3 clear `dictionaryDefinitions`.",
            '- For Japanese target words: set `reading` to accurate Hiragana (Furigana), `romaji` to Hepburn Romaji, `pitchAccent` to standard Tokyo pitch accent (e.g. "Heiban [0] (平板型)" or "Nakadaka [2]"), and `ipa` optional.',
            '- For English target words: set `ipa` to General American IPA (e.g. "/ˈʃædoʊɪŋ/"), `reading` to syllable stress guide (e.g. "SHA-dow-ing"), `pitchAccent` to primary stress pattern, and `romaji` to empty string.',
            "- Provide a practical `pronunciationTip` focused on articulation, linking, or mora/stress timing.",
            "- Provide 1–2 short `conversationExamples` with natural translations in the learner’s UI language.",
        ]
    )

    response = await with_gemini_retry(
        lambda: ai.aio.models.generate_content(
            model=GEMINI_FLASH_LITE_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=DICTIONARY_SCHEMA,
            ),
        )
    )

    parsed = json.loads(response.text or "{}")
    default_pos = {
        "en": "expression",
        "ja": "表現",
        "zh-Hant": "用語",
        "zh-Hans": "用语",
    }
    raw_conv = parsed.get("conversationExamples")
    conv_examples = (
        [
            {
                "sentence": str(item.get("sentence") or ""),
                "translation": str(item.get("translation") or ""),
            }
            for item in raw_conv
            if isinstance(item, dict) and item.get("sentence")
        ]
        if isinstance(raw_conv, list)
        else []
    )
    raw_defs = parsed.get("dictionaryDefinitions")
    defs = [str(d) for d in raw_defs] if isinstance(raw_defs, list) else []

    return {
        "word": str(parsed.get("word") or word),
        "lemma": str(parsed.get("lemma") or word),
        "language": language,
        "uiLocale": locale,
        "reading": str(parsed.get("reading") or ""),
        "romaji": str(parsed["romaji"]) if parsed.get("romaji") else None,
        "ipa": str(parsed["ipa"]) if parsed.get("ipa") else None,
        "pitchAccent": str(parsed["pitchAccent"]) if parsed.get("pitchAccent") else None,
        "partOfSpeech": str(parsed.get("partOfSpeech") or default_pos[locale]),
        "contextualMeaning": str(parsed.get("contextualMeaning") or ""),
        "dictionaryDefinitions": defs,
        "usageExample": str(parsed.get("usageExample") or sentence or word),
        "usageExampleTranslation": str(parsed.get("usageExampleTranslation") or ""),
        "pronunciationTip": str(parsed.get("pronunciationTip") or ""),
        "conversationExamples": conv_examples,
        "isDegraded": False,
        "source": f"gemini:{GEMINI_FLASH_LITE_MODEL}",
        "cached": False,
    }


# ---------------------------------------------------------------------------
# Audio Part Helper (Inline <= 10 MB, Gemini Files API > 10 MB with cleanup)
# ---------------------------------------------------------------------------


def normalize_audio_mime_type(mime_type: str | None) -> str:
    lower = (mime_type or "audio/wav").lower().split(";")[0].strip()
    if lower in (
        "audio/wav",
        "audio/x-wav",
        "audio/webm",
        "audio/mp4",
        "audio/m4a",
        "audio/ogg",
        "audio/mpeg",
    ):
        return "audio/wav" if lower == "audio/x-wav" else lower
    return "audio/wav"


async def with_gemini_audio_part(
    audio_bytes: bytes,
    raw_mime_type: str | None,
    run: Callable[[types.Part], Awaitable[T]],
) -> T:
    """Builds an inline Part for <=10 MB audio or uploads via Gemini Files API for >10 MB."""
    mime_type = normalize_audio_mime_type(raw_mime_type)
    if len(audio_bytes) <= INLINE_AUDIO_MAX_BYTES:
        return await run(types.Part.from_bytes(data=audio_bytes, mime_type=mime_type))

    ai = get_ai()
    uploaded = await with_gemini_retry(
        lambda: ai.aio.files.upload(
            file=io.BytesIO(audio_bytes),
            config=types.UploadFileConfig(mime_type=mime_type),
        )
    )
    try:
        if not getattr(uploaded, "uri", None):
            raise GeminiApiError("Gemini Files API upload did not return a file URI.", 500)
        return await run(types.Part.from_uri(file_uri=uploaded.uri, mime_type=mime_type))
    finally:
        if getattr(uploaded, "name", None):
            try:
                await ai.aio.files.delete(name=uploaded.name)
            except Exception:
                pass


# ---------------------------------------------------------------------------
# 3. Post-Recording Batch Audio Transcription (gemini-3.5-transcribe)
# ---------------------------------------------------------------------------


async def transcribe_audio_with_gemini(
    audio_bytes: bytes,
    language: Literal["en", "ja"],
    mime_type: str = "audio/wav",
) -> str:
    """Transcribes audio verbatim with gemini-3.5-transcribe (60s timeout)."""
    ai = get_ai()
    lang_label = "Japanese" if language == "ja" else "English"
    prompt = (
        f"Transcribe the spoken {lang_label} speech in this audio verbatim. "
        "Return ONLY the exact spoken words with natural punctuation—no commentary, "
        "no translation, and if there is only silence or noise return an empty string."
    )

    async def _call(audio_part: types.Part):
        return await with_gemini_retry(
            lambda: ai.aio.models.generate_content(
                model=GEMINI_TRANSCRIBE_MODEL,
                contents=[
                    types.Content(
                        role="user",
                        parts=[audio_part, types.Part.from_text(text=prompt)],
                    )
                ],
            ),
            max_attempts=2,
            base_delay_sec=0.6,
        )

    try:
        response = await asyncio.wait_for(
            with_gemini_audio_part(audio_bytes, mime_type, _call),
            timeout=60.0,
        )
    except TimeoutError as exc:
        raise GeminiApiError("Audio transcription timed out after 60s.", 500) from exc

    return clean_asr_repetitions((response.text or "").strip())


# ---------------------------------------------------------------------------
# 4. Tiered Shadowing Pronunciation Coaching
#    - <= 300s: Native audio coaching via gemini-4-hydrogen (ThinkingLevel.MEDIUM, 60s cap)
#    - > 300s or fallback: Telemetry & hotspot coaching via gemini-3.1-flash-lite (25s cap)
# ---------------------------------------------------------------------------

AUDIO_COACHING_SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "phoneme_issues": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "word": types.Schema(type=types.Type.STRING),
                    "phoneme_or_mora": types.Schema(type=types.Type.STRING),
                    "observed_issue": types.Schema(type=types.Type.STRING),
                    "how_to_fix": types.Schema(type=types.Type.STRING),
                    "severity": types.Schema(type=types.Type.STRING),
                },
                required=["word", "phoneme_or_mora", "observed_issue", "how_to_fix", "severity"],
            ),
        ),
        "rhythm_and_intonation_notes": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(type=types.Type.STRING),
        ),
        "top_2_actionable_drills": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(type=types.Type.STRING),
        ),
        "encouragement": types.Schema(type=types.Type.STRING),
    },
    required=[
        "phoneme_issues",
        "rhythm_and_intonation_notes",
        "top_2_actionable_drills",
        "encouragement",
    ],
)


def _parse_coaching_response(raw_text: str, ui_locale: UiLocale = "en") -> dict[str, Any]:
    try:
        parsed = json.loads(raw_text or "{}")
    except json.JSONDecodeError:
        parsed = {}
    if not isinstance(parsed, dict):
        parsed = {}

    raw_issues = parsed.get("phoneme_issues")
    issues: list[dict[str, Any]] = []
    if isinstance(raw_issues, list):
        for item in raw_issues:
            if not isinstance(item, dict) or not isinstance(item.get("word"), str):
                continue
            sev = item.get("severity")
            issues.append(
                {
                    "word": str(item["word"]),
                    "phoneme_or_mora": str(item.get("phoneme_or_mora") or ""),
                    "observed_issue": str(item.get("observed_issue") or ""),
                    "how_to_fix": str(item.get("how_to_fix") or ""),
                    "severity": sev if sev in ("low", "medium", "high") else "medium",
                }
            )
            if len(issues) >= 5:
                break

    default_enc = {
        "en": "Great take—keep practicing the drills above to lock in natural rhythm.",
        "ja": "素晴らしい録音です！上の重点ドリルを続けて自然なリズムを定着させましょう。",
        "zh-Hant": "很棒的練習！持續進行上方的重點訓練，就能穩定掌握自然語調與節奏。",
        "zh-Hans": "很棒的练习！持续进行上方的重点训练，就能稳定掌握自然语调与节奏。",
    }
    raw_notes = parsed.get("rhythm_and_intonation_notes")
    notes = [str(x) for x in raw_notes[:4]] if isinstance(raw_notes, list) else []
    raw_drills = parsed.get("top_2_actionable_drills")
    drills = [str(x) for x in raw_drills[:2]] if isinstance(raw_drills, list) else []
    enc = str(parsed.get("encouragement") or "").strip() or default_enc[ui_locale]

    return {
        "phoneme_issues": issues,
        "rhythm_and_intonation_notes": notes,
        "top_2_actionable_drills": drills,
        "encouragement": enc,
    }


def _summarize_word_diff_hotspots(det_report: dict[str, Any]) -> str:
    priority = det_report.get("priorityTokens")
    diff = det_report.get("wordDiff")
    source: list[dict[str, Any]] = []
    if isinstance(priority, list) and priority:
        source = [x for x in priority if isinstance(x, dict)]
    elif isinstance(diff, list):
        source = [
            x
            for x in diff
            if isinstance(x, dict) and x.get("status") in ("omitted", "substituted")
        ]

    items: list[str] = []
    for tok in source[:18]:
        status = str(tok.get("status") or "discrepancy")
        expected = str(tok.get("expectedWord") or tok.get("word") or "").strip()
        spoken = str(tok.get("word") or "").strip()
        if status == "substituted" and expected and spoken and expected != spoken:
            items.append(f"{expected} -> {spoken} (substituted)")
        else:
            items.append(f"{expected or spoken} ({status})")
    return "; ".join(items) if items else "None (high lexical match)"


async def generate_native_audio_coaching(
    det_report: dict[str, Any],
    audio_bytes: bytes,
    audio_mime_type: str | None,
    language: Literal["en", "ja"],
    mode: Literal["listen_repeat", "simultaneous"],
    ui_locale: UiLocale = "en",
) -> dict[str, Any]:
    """Generates native-audio shadowing coaching via gemini-4-hydrogen (60s cap)."""
    locale = normalize_ui_locale(ui_locale)
    ai = get_ai()

    dims = det_report.get("dimensions") if isinstance(det_report.get("dimensions"), dict) else {}
    metrics = det_report.get("metrics") if isinstance(det_report.get("metrics"), dict) else {}
    raw_target = str(det_report.get("targetText") or "")
    raw_rec = str(det_report.get("recognizedTranscript") or det_report.get("recognizedText") or "")
    target_sample = (
        f"{raw_target[:1600]} ... {raw_target[-800:]}" if len(raw_target) > 2600 else raw_target
    )
    rec_sample = f"{raw_rec[:1600]} ... {raw_rec[-800:]}" if len(raw_rec) > 2600 else raw_rec

    rate_val = det_report.get("speechRateValue") or metrics.get("speechRateValue") or 0
    rate_unit = (
        det_report.get("speechRateUnit")
        or metrics.get("speechRateUnit")
        or ("Moras/min" if language == "ja" else "WPM")
    )
    target_rate = det_report.get("targetRateValue") or metrics.get("targetRateValue") or 0
    f0_std_st = det_report.get("f0StdSt") or metrics.get("f0StdSt") or 0
    pauses = det_report.get("unplannedPauseCount") or metrics.get("unplannedPauseCount") or 0

    lang_specific_rule = (
        "- Inspect audible Japanese pitch accent drops (高低アクセント), long vowels (長音), geminate stops (促音 っ), flap /r/, and mora evenness."
        if language == "ja"
        else "- Inspect audible English vowel reduction, consonant clusters, final stops, word stress, linking, and phrase-final intonation."
    )

    prompt = "\n".join(
        [
            "You are an expert English/Japanese shadowing pronunciation coach listening directly to the learner’s raw audio recording.",
            "Numeric scores were already computed deterministically—DO NOT invent or contradict numeric scores. Focus purely on specific audible phonetic, mora/stress, rhythm, and intonation coaching.",
            f"Studied target language: {'Japanese' if language == 'ja' else 'English'}",
            f"Coaching feedback output language: {describe_output_language(locale)}",
            f"Mode: {mode}",
            f"Target text: {target_sample}",
            f"Recognized transcript: {rec_sample}",
            (
                f"Deterministic telemetry: overall={det_report.get('overallScore')}%, "
                f"accuracy={dims.get('contentAccuracy')}%, pronunciation={dims.get('pronunciation')}%, "
                f"fluency={dims.get('fluency')}%, prosody={dims.get('prosody')}%, "
                f"speechRate={rate_val} {rate_unit} (target {target_rate}), "
                f"F0_std={f0_std_st} ST, unplannedPauses={pauses}."
            ),
            "Instructions:",
            "- Keep each `phoneme_issues[].word` as the exact target-language word from the target text and `phoneme_or_mora` as its phonetic/IPA/Hiragana cue.",
            f"- Write `observed_issue`, `how_to_fix`, `rhythm_and_intonation_notes`, `top_2_actionable_drills`, and `encouragement` strictly in the coaching feedback output language ({locale}). Keep `severity` strictly one of \"low\", \"medium\", or \"high\".",
            lang_specific_rule,
            "- Return up to 4 specific `phoneme_issues` anchored to actual words in the target text.",
            "- Return 2–3 concise `rhythm_and_intonation_notes`.",
            "- Return exactly 2 concrete `top_2_actionable_drills` the learner can run immediately.",
            "- Return one warm, specific 1–2 sentence `encouragement`.",
        ]
    )

    async def _call(audio_part: types.Part):
        return await with_gemini_retry(
            lambda: ai.aio.models.generate_content(
                model=GEMINI_HYDROGEN_MODEL,
                contents=[
                    types.Content(
                        role="user",
                        parts=[audio_part, types.Part.from_text(text=prompt)],
                    )
                ],
                config=types.GenerateContentConfig(
                    # NOTE: gemini-4-hydrogen uses default sampling; NEVER pass temperature/top_p/top_k
                    thinking_config=types.ThinkingConfig(
                        thinking_level=types.ThinkingLevel.MEDIUM
                    ),
                    response_mime_type="application/json",
                    response_schema=AUDIO_COACHING_SCHEMA,
                ),
            ),
            max_attempts=2,
            base_delay_sec=0.7,
        )

    try:
        response = await asyncio.wait_for(
            with_gemini_audio_part(audio_bytes, audio_mime_type, _call),
            timeout=60.0,
        )
    except TimeoutError as exc:
        raise GeminiApiError("Native audio coaching timed out after 60s.", 500) from exc

    return _parse_coaching_response(response.text or "{}", locale)


async def generate_telemetry_coaching(
    det_report: dict[str, Any],
    language: Literal["en", "ja"],
    mode: Literal["listen_repeat", "simultaneous"],
    ui_locale: UiLocale = "en",
) -> dict[str, Any]:
    """Generates DSP telemetry + hotspot coaching via gemini-3.1-flash-lite (25s cap)."""
    locale = normalize_ui_locale(ui_locale)
    ai = get_ai()

    dims = det_report.get("dimensions") if isinstance(det_report.get("dimensions"), dict) else {}
    metrics = det_report.get("metrics") if isinstance(det_report.get("metrics"), dict) else {}
    raw_target = str(det_report.get("targetText") or "")
    raw_rec = str(det_report.get("recognizedTranscript") or det_report.get("recognizedText") or "")
    target_sample = (
        f"{raw_target[:1400]} ... {raw_target[-800:]}" if len(raw_target) > 2400 else raw_target
    )
    rec_sample = f"{raw_rec[:1400]} ... {raw_rec[-800:]}" if len(raw_rec) > 2400 else raw_rec

    rate_val = det_report.get("speechRateValue") or metrics.get("speechRateValue") or 0
    rate_unit = (
        det_report.get("speechRateUnit")
        or metrics.get("speechRateUnit")
        or ("Moras/min" if language == "ja" else "WPM")
    )
    target_rate = det_report.get("targetRateValue") or metrics.get("targetRateValue") or 0
    f0_std_st = det_report.get("f0StdSt") or metrics.get("f0StdSt") or 0
    pauses = det_report.get("unplannedPauseCount") or metrics.get("unplannedPauseCount") or 0
    duration_sec = det_report.get("durationSec") or metrics.get("durationSec") or 0
    omitted_count = metrics.get("omittedCount") or 0
    substituted_count = metrics.get("substitutedCount") or 0
    is_clipped = bool(det_report.get("isClipped") or metrics.get("isClipped"))
    hotspots = _summarize_word_diff_hotspots(det_report)

    lang_specific_rule = (
        "- Anchor up to 4 `phoneme_issues` to actual omitted/substituted words above, noting their Hiragana reading, pitch accent/mora timing, long vowels (長音), or geminates (促音)."
        if language == "ja"
        else "- Anchor up to 4 `phoneme_issues` to actual omitted/substituted words above, noting IPA/stress, consonant clusters, linking, or vowel reduction."
    )

    prompt = "\n".join(
        [
            "You are an expert English/Japanese shadowing coach reviewing a long shadowing session via acoustic DSP telemetry and word-by-word ASR alignment.",
            "Numeric scores were already computed deterministically—DO NOT invent or contradict numeric scores. Base every piece of feedback strictly on the observed word-diff discrepancies and acoustic metrics below.",
            f"Studied target language: {'Japanese' if language == 'ja' else 'English'}",
            f"Coaching feedback output language: {describe_output_language(locale)}",
            f"Mode: {mode}",
            f"Recording duration: {duration_sec}s",
            (
                f"Deterministic scores: overall={det_report.get('overallScore')}%, "
                f"accuracy={dims.get('contentAccuracy')}%, pronunciation={dims.get('pronunciation')}%, "
                f"fluency={dims.get('fluency')}%, prosody={dims.get('prosody')}%."
            ),
            (
                f"Acoustic DSP telemetry: speechRate={rate_val} {rate_unit} (target {target_rate}), "
                f"F0_pitch_variation={f0_std_st} ST, unplannedPauses={pauses}, "
                f"omitted={omitted_count}, substituted={substituted_count}, clipped={is_clipped}."
            ),
            f"Top word-diff discrepancies: {hotspots}",
            f"Target transcript excerpt: {target_sample}",
            f"Recognized speech excerpt: {rec_sample}",
            "Instructions:",
            "- Keep each `phoneme_issues[].word` as the exact target-language word from the target text and `phoneme_or_mora` as its phonetic/IPA/Hiragana cue.",
            f"- Write `observed_issue`, `how_to_fix`, `rhythm_and_intonation_notes`, `top_2_actionable_drills`, and `encouragement` strictly in the coaching feedback output language ({locale}). Keep `severity` strictly one of \"low\", \"medium\", or \"high\".",
            lang_specific_rule,
            "- Return 2–3 concise `rhythm_and_intonation_notes` referencing the measured pace, pauses, and pitch variation.",
            "- Return exactly 2 concrete `top_2_actionable_drills` tailored for this session.",
            "- Return one warm, specific 1–2 sentence `encouragement`.",
        ]
    )

    try:
        response = await asyncio.wait_for(
            with_gemini_retry(
                lambda: ai.aio.models.generate_content(
                    model=GEMINI_FLASH_LITE_MODEL,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=AUDIO_COACHING_SCHEMA,
                    ),
                ),
                max_attempts=2,
                base_delay_sec=0.6,
            ),
            timeout=25.0,
        )
    except TimeoutError as exc:
        raise GeminiApiError("Telemetry shadowing coaching timed out after 25s.", 500) from exc

    return _parse_coaching_response(response.text or "{}", locale)


async def generate_tiered_shadowing_coaching(
    det_report: dict[str, Any],
    audio_bytes: bytes | None,
    audio_mime_type: str | None,
    language: Literal["en", "ja"],
    mode: Literal["listen_repeat", "simultaneous"],
    duration_sec: float,
    ui_locale: UiLocale = "en",
) -> dict[str, Any]:
    """Routes <= 300s audio to native audio coaching (with auto-fallback) and > 300s to telemetry."""
    locale = normalize_ui_locale(ui_locale)
    eligible_for_native = (
        duration_sec <= NATIVE_AUDIO_COACHING_MAX_SEC
        and audio_bytes is not None
        and len(audio_bytes) > 44
    )

    labels = {
        "en": {
            "nativeCategory": "Native Audio Pronunciation",
            "telemetryCategory": "Telemetry & Lexical Coaching",
            "fallback": lambda msg: (
                f"Native audio model was busy ({msg}); generated fast telemetry coaching instead."
            ),
        },
        "ja": {
            "nativeCategory": "音声直接リスニング発音指導",
            "telemetryCategory": "音響データ・語彙コーチング",
            "fallback": lambda msg: (
                f"音声解析モデルが混雑していたため（{msg}）、高速な音響データ指導に切り替えました。"
            ),
        },
        "zh-Hant": {
            "nativeCategory": "原生音訊發音指導",
            "telemetryCategory": "聲學指標與字詞指導",
            "fallback": lambda msg: (
                f"原生音訊分析模型忙碌中（{msg}），已自動切換為快速聲學指標指導。"
            ),
        },
        "zh-Hans": {
            "nativeCategory": "原生音频发音指导",
            "telemetryCategory": "声学指标与字词指导",
            "fallback": lambda msg: (
                f"原生音频分析模型繁忙（{msg}），已自动切换为快速声学指标指导。"
            ),
        },
    }[locale]

    if eligible_for_native and audio_bytes is not None:
        try:
            coaching = await generate_native_audio_coaching(
                det_report=det_report,
                audio_bytes=audio_bytes,
                audio_mime_type=audio_mime_type,
                language=language,
                mode=mode,
                ui_locale=locale,
            )
            return {
                "coaching": coaching,
                "modelName": GEMINI_HYDROGEN_MODEL,
                "coachingSourcePrefix": "gemini_native_audio",
                "categoryLabel": labels["nativeCategory"],
                "analysisMethod": "deterministic_acoustics_gemini_coaching",
                "tier": "native_audio",
            }
        except Exception as native_exc:
            native_msg = str(native_exc) or "Native audio coaching unavailable."
            fallback_coaching = await generate_telemetry_coaching(
                det_report=det_report,
                language=language,
                mode=mode,
                ui_locale=locale,
            )
            return {
                "coaching": fallback_coaching,
                "modelName": GEMINI_FLASH_LITE_MODEL,
                "coachingSourcePrefix": "gemini_telemetry_fallback",
                "categoryLabel": labels["telemetryCategory"],
                "analysisMethod": "deterministic_acoustics_telemetry_coaching",
                "tier": "telemetry",
                "fallbackNotice": labels["fallback"](native_msg),
            }

    coaching = await generate_telemetry_coaching(
        det_report=det_report,
        language=language,
        mode=mode,
        ui_locale=locale,
    )
    return {
        "coaching": coaching,
        "modelName": GEMINI_FLASH_LITE_MODEL,
        "coachingSourcePrefix": "gemini_telemetry",
        "categoryLabel": labels["telemetryCategory"],
        "analysisMethod": "deterministic_acoustics_telemetry_coaching",
        "tier": "telemetry",
    }


# ---------------------------------------------------------------------------
# 5. Reference Pronunciation Audio TTS (gemini-3.8-flash-lite-tts on v1beta)
# ---------------------------------------------------------------------------


async def synthesize_pronunciation_wav(
    text: str,
    language: Literal["en", "ja"],
) -> dict[str, str]:
    """Synthesizes pronunciation audio via gemini-3.8-flash-lite-tts on v1beta."""
    tts_ai = get_tts_ai()
    voice_name = "Aoede" if language == "ja" else "Kore"

    response = await with_gemini_retry(
        lambda: tts_ai.aio.models.generate_content(
            model=GEMINI_TTS_MODEL,
            contents=[types.Content(role="user", parts=[types.Part.from_text(text=text)])],
            config=types.GenerateContentConfig(
                response_modalities=["AUDIO"],
                speech_config=types.SpeechConfig(
                    voice_config=types.VoiceConfig(
                        prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice_name)
                    )
                ),
            ),
        )
    )

    candidates = getattr(response, "candidates", None) or []
    if candidates:
        content = getattr(candidates[0], "content", None)
        parts = getattr(content, "parts", None) or []
        for part in parts:
            inline_data = getattr(part, "inline_data", None)
            raw_data = getattr(inline_data, "data", None) if inline_data else None
            if raw_data:
                if isinstance(raw_data, (bytes, bytearray)):
                    b64_data = base64.b64encode(bytes(raw_data)).decode("ascii")
                else:
                    b64_data = str(raw_data)
                mime_type = getattr(inline_data, "mime_type", None) or "audio/wav"
                return {
                    "audioBase64": b64_data,
                    "mimeType": str(mime_type),
                }

    raise GeminiApiError("Gemini TTS did not return audio data.", 502)
