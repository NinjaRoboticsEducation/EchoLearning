import hashlib
import re
from typing import Any

from fastapi import APIRouter, HTTPException

from .. import db
from ..agents.dictionary_agent import lookup_word_with_agent
from ..schemas.dictionary_schemas import DictionaryRequest
from ..services.gemini_client import (
    GeminiApiError,
    lookup_dictionary_with_gemini,
    normalize_ui_locale,
)

router = APIRouter()

# In-memory LRU cache for instant repeat lookups (< 5ms)
_dictionary_cache: dict[str, dict[str, Any]] = {}
PUNCT_STRIP_REGEX = re.compile(r"[.,!?;:\"'()「」『』、。！？—\-/?#%&\\]+")


@router.post("/dictionary/lookup")
async def dictionary_lookup(req: DictionaryRequest):
    """Contextual Dictionary Lookup (4-locale) powered by Local ADK or Gemini Cloud.

    Uses SQLite dictionary_cache + in-memory cache keyed by
    (provider, uiLocale, language, word, sentenceHash).
    """
    raw_word = req.word.strip()
    if not raw_word:
        raise HTTPException(status_code=400, detail="Word is required for lookup.")

    clean_word = PUNCT_STRIP_REGEX.sub("", raw_word).strip()
    if not clean_word:
        raise HTTPException(status_code=400, detail="Word contains only punctuation or unsafe characters.")

    ui_locale = normalize_ui_locale(req.ui_locale or req.uiLocale)
    settings = db.get_settings()
    provider = req.provider or (
        "gemini_cloud" if settings.get("ai_provider") == "gemini_cloud" else "local"
    )

    sentence_norm = req.sentence.strip()
    sentence_hash = hashlib.sha256(sentence_norm.encode()).hexdigest()[:16]
    cache_key = hashlib.sha256(
        f"{provider}:{ui_locale}:{req.language}:{clean_word.lower()}:{sentence_hash}".encode()
    ).hexdigest()

    cached = _dictionary_cache.get(cache_key)
    if cached and not cached.get("isDegraded", False):
        return {**cached, "uiLocale": ui_locale, "cached": True}

    sql_cached = db.get_cached_dictionary(cache_key)
    if sql_cached:
        if len(_dictionary_cache) >= 500:
            _dictionary_cache.pop(next(iter(_dictionary_cache)))
        _dictionary_cache[cache_key] = sql_cached
        return {**sql_cached, "uiLocale": ui_locale, "cached": True}

    try:
        if provider == "gemini_cloud":
            result = await lookup_dictionary_with_gemini(
                word=clean_word,
                sentence=req.sentence,
                language=req.language,
                ui_locale=ui_locale,
            )
        else:
            result = await lookup_word_with_agent(
                word=clean_word,
                sentence=req.sentence,
                language=req.language,
                ui_locale=ui_locale,
            )

        # C11: NEVER cache degraded entries when llama-server fell back or failed
        if not result.get("isDegraded", False) and result.get("source") != "offline_fallback":
            if len(_dictionary_cache) >= 500:
                _dictionary_cache.pop(next(iter(_dictionary_cache)))
            _dictionary_cache[cache_key] = result
            db.set_cached_dictionary(cache_key, req.language, clean_word, sentence_hash, result)
        return result
    except GeminiApiError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Dictionary lookup failed: {exc!s}",
        ) from exc
