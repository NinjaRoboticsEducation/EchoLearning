import base64
import hashlib
import os
import platform
import re
import subprocess
import uuid
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from .. import db
from ..config import TEMP_AUDIO_DIR
from ..services.gemini_client import GeminiApiError, synthesize_pronunciation_wav

router = APIRouter()

CONTROL_CHAR_REGEX = re.compile(r"[\x00-\x1f\x7f]+")


class TtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    language: Literal["en", "ja"] = "en"
    provider: Literal["local", "gemini_cloud"] | None = None


@router.post("/tts/pronounce")
async def pronounce_text(req: TtsRequest):
    """Dual-mode TTS endpoint with SQLite tts_cache.

    Routes 'local' to macOS /usr/bin/say ('Kyoko'/'Samantha') + ffmpeg, and
    'gemini_cloud' to gemini-3.8-flash-lite-tts ('Aoede'/'Kore').
    """
    clean_text = CONTROL_CHAR_REGEX.sub(" ", req.text or "").strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Text is required.")

    settings = db.get_settings()
    provider = req.provider or (
        "gemini_cloud" if settings.get("ai_provider") == "gemini_cloud" else "local"
    )
    cache_key = hashlib.sha256(
        f"tts:{provider}:{req.language}:{clean_text}".encode()
    ).hexdigest()

    cached = db.get_cached_tts(cache_key)
    if cached:
        return {
            "audioBase64": cached["audioBase64"],
            "mimeType": cached["mimeType"],
            "cached": True,
        }

    if provider == "gemini_cloud":
        try:
            generated = await synthesize_pronunciation_wav(clean_text, req.language)
            db.set_cached_tts(
                cache_key,
                req.language,
                clean_text,
                generated["audioBase64"],
                generated["mimeType"],
            )
            return {
                "audioBase64": generated["audioBase64"],
                "mimeType": generated["mimeType"],
                "cached": False,
            }
        except GeminiApiError as exc:
            raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=500,
                detail=f"Gemini TTS synthesis failed: {exc!s}",
            ) from exc

    if platform.system() != "Darwin" or not os.path.exists("/usr/bin/say"):
        raise HTTPException(
            status_code=503,
            detail="Offline macOS TTS synthesizer (/usr/bin/say) is unavailable on this host.",
        )

    file_id = uuid.uuid4().hex[:10]
    aiff_path = TEMP_AUDIO_DIR / f"tts_{file_id}.aiff"
    wav_path = TEMP_AUDIO_DIR / f"tts_{file_id}.wav"
    voice = "Kyoko" if req.language == "ja" else "Samantha"

    try:
        subprocess.run(
            ["/usr/bin/say", "-v", voice, "-o", str(aiff_path), "-f", "-"],
            input=clean_text.encode("utf-8"),
            check=True,
            timeout=15,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(aiff_path),
                "-ar",
                "22050",
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
                str(wav_path),
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=True,
            timeout=15,
        )
        wav_bytes = wav_path.read_bytes()
        if len(wav_bytes) <= 44:
            raise RuntimeError("Synthesized WAV audio was empty.")
        audio_b64 = base64.b64encode(wav_bytes).decode("ascii")
        db.set_cached_tts(cache_key, req.language, clean_text, audio_b64, "audio/wav")
        return {"audioBase64": audio_b64, "mimeType": "audio/wav", "cached": False}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Offline TTS synthesis failed: {exc!s}",
        ) from exc
    finally:
        aiff_path.unlink(missing_ok=True)
        wav_path.unlink(missing_ok=True)
