"""Dual-mode shadowing transcription, Phase 1 analysis, and Phase 2 tiered coaching routes."""

from __future__ import annotations

import json
import logging
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from .. import db
from ..agents.shadowing_agent import (
    create_deterministic_shadowing_report,
    evaluate_shadowing_with_agent,
    generate_coaching_and_merge,
    merge_audio_coaching_into_report,
)
from ..config import TEMP_AUDIO_DIR, is_gemini_configured
from ..schemas.shadowing_schemas import ShadowingCoachRequest, ShadowingEvaluateRequest
from ..services.gemini_client import (
    NATIVE_AUDIO_COACHING_MAX_SEC,
    generate_tiered_shadowing_coaching,
    normalize_audio_mime_type,
    normalize_ui_locale,
    transcribe_audio_with_gemini,
)
from ..tools.whisper_tools import (
    analyze_wav_acoustics,
    compare_with_reference_wav,
    convert_to_16khz_mono_wav,
    get_min_duration_sec,
    inspect_wav_header,
    parse_client_acoustics,
    transcribe_audio_with_whisper,
)

logger = logging.getLogger(__name__)
router = APIRouter()


def _guess_audio_ext(upload: UploadFile) -> str:
    filename = (upload.filename or "").lower()
    ctype = (upload.content_type or "").lower()
    if filename.endswith(".wav") or "wav" in ctype:
        return ".wav"
    if filename.endswith(".mp4") or filename.endswith(".m4a") or "mp4" in ctype or "m4a" in ctype:
        return ".mp4"
    if filename.endswith(".ogg") or "ogg" in ctype:
        return ".ogg"
    return ".webm"


def _guess_audio_mime(upload: UploadFile, ext: str) -> str:
    if upload.content_type:
        return normalize_audio_mime_type(upload.content_type)
    return {
        ".wav": "audio/wav",
        ".mp4": "audio/mp4",
        ".m4a": "audio/mp4",
        ".ogg": "audio/ogg",
        ".webm": "audio/webm",
    }.get(ext, "audio/wav")


def _resolve_provider(explicit_provider: str | None = None) -> str:
    if explicit_provider in ("local", "gemini_cloud"):
        return explicit_provider
    settings = db.get_settings()
    return "gemini_cloud" if settings.get("ai_provider") == "gemini_cloud" else "local"


def _empty_invalid_acoustics(error_msg: str) -> dict[str, Any]:
    return {
        "isSilent": True,
        "isValidWav": False,
        "error": error_msg,
        "durationSec": 0.0,
        "rmsDb": -90.0,
        "energyDb": -90.0,
        "pauseCount": 0,
        "silenceRatio": 1.0,
        "voicedFrames": 0,
        "pitchContour": [],
        "f0StdHz": 0.0,
        "f0StdSt": 0.0,
        "f0MedianHz": 0.0,
    }


async def _prepare_wav_from_bytes(
    raw_bytes: bytes,
    ext: str,
    client_acoustics: dict[str, Any] | None = None,
    need_wav_for_whisper: bool = True,
) -> tuple[Path, Path, dict[str, Any], bytes | None]:
    """Writes uploaded bytes to temp storage, validates/decodes WAV when needed, and returns acoustics."""
    file_id = uuid.uuid4().hex[:10]
    raw_path = TEMP_AUDIO_DIR / f"upload_{file_id}{ext}"
    wav_path = TEMP_AUDIO_DIR / f"upload_{file_id}_16k.wav"
    raw_path.write_bytes(raw_bytes)

    if not raw_bytes:
        return raw_path, wav_path, _empty_invalid_acoustics("Uploaded audio file is empty."), None

    is_wav_input = ext == ".wav" or raw_bytes[:4] == b"RIFF"
    if is_wav_input:
        hdr = inspect_wav_header(raw_path)
        if not hdr.get("isValidWav"):
            acoustics = analyze_wav_acoustics(raw_path)
            return raw_path, wav_path, acoustics, None
        if hdr.get("nchannels") != 1 or hdr.get("sampwidth") != 2:
            acoustics = analyze_wav_acoustics(raw_path)
            return raw_path, wav_path, acoustics, None
        if hdr.get("framerate") == 16000:
            acoustics = analyze_wav_acoustics(raw_path)
            return raw_path, raw_path, acoustics, raw_bytes

    # Non-WAV upload (e.g., long-form WebM/Opus) with pre-computed client DSP acoustics
    if not is_wav_input and client_acoustics is not None and not need_wav_for_whisper:
        return raw_path, raw_path, client_acoustics, raw_bytes

    try:
        convert_to_16khz_mono_wav(raw_path, wav_path)
        acoustics = analyze_wav_acoustics(wav_path)
        wav_bytes = wav_path.read_bytes() if wav_path.exists() else None
        return raw_path, wav_path, acoustics, wav_bytes
    except Exception as exc:
        if client_acoustics is not None:
            logger.info("Using client_acoustics_json fallback after ffmpeg notice: %s", exc)
            return raw_path, raw_path, client_acoustics, raw_bytes
        logger.warning("Audio conversion failed: %s", exc)
        return raw_path, wav_path, _empty_invalid_acoustics(f"Audio decode failed: {exc}"), None


def _persist_history_report(
    report: dict[str, Any],
    audio_bytes: bytes | None,
    mime_type: str = "audio/wav",
) -> str | None:
    """Persists report and optional audio bytes to SQLite via adk_backend.db if available."""
    save_fn = getattr(db, "save_history_report", None)
    if not callable(save_fn):
        return None
    try:
        saved = save_fn(report, audio_bytes=audio_bytes, mime_type=mime_type)
        if isinstance(saved, dict):
            return saved.get("recordingId") or saved.get("recording_id") or report.get("recordingId")
        if isinstance(saved, str):
            return saved
    except Exception as exc:
        logger.warning("Failed to persist shadowing report to SQLite: %s", exc)
    return report.get("recordingId")


def _parse_segment_ids(raw: str | None) -> list[str]:
    if not raw or not raw.strip():
        return []
    stripped = raw.strip()
    if stripped.startswith("["):
        try:
            parsed = json.loads(stripped)
            if isinstance(parsed, list):
                return [str(x) for x in parsed]
        except Exception:
            pass
    return [s.strip() for s in stripped.split(",") if s.strip()]


@router.post("/shadowing/transcribe")
async def transcribe_shadowing_preview(
    audio: UploadFile = File(...),
    language: str = Form("en"),
    target_text: str | None = Form(None),
    duration_sec: float | None = Form(None),
    client_acoustics_json: str | None = Form(None),
    provider: str | None = Form(None),
):
    """Dual-mode post-recording ASR preview endpoint (Local whisper-server or Gemini 3.5 Transcribe)."""
    clean_lang = "ja" if language == "ja" else "en"
    active_provider = _resolve_provider(provider)
    raw_path: Path | None = None
    eval_wav: Path | None = None

    try:
        ext = _guess_audio_ext(audio)
        raw_mime = _guess_audio_mime(audio, ext)
        raw_bytes = await audio.read()
        client_acoustics = parse_client_acoustics(client_acoustics_json, float(duration_sec or 0.0))

        raw_path, eval_wav, acoustics, _ = await _prepare_wav_from_bytes(
            raw_bytes=raw_bytes,
            ext=ext,
            client_acoustics=client_acoustics,
            need_wav_for_whisper=(active_provider == "local"),
        )

        recognized_text = ""
        whisper_online = False
        whisper_words: list[dict[str, Any]] = []
        mean_confidence: float | None = None
        asr_error: str | None = None

        if acoustics.get("isValidWav") and not acoustics.get("isSilent"):
            if active_provider == "gemini_cloud":
                try:
                    recognized_text = await transcribe_audio_with_gemini(
                        audio_bytes=raw_bytes,
                        language=clean_lang,
                        mime_type=raw_mime,
                    )
                except Exception as exc:
                    asr_error = str(exc)
            elif eval_wav.exists():
                w_res = await transcribe_audio_with_whisper(eval_wav, language=clean_lang)
                recognized_text = (w_res.get("text") or "").strip()
                whisper_online = bool(w_res.get("whisperOnline", False))
                whisper_words = w_res.get("words") or []
                mean_confidence = w_res.get("meanConfidence")
                asr_error = w_res.get("error")

        resp: dict[str, Any] = {
            "recognizedText": recognized_text,
            "isSilent": False if recognized_text else bool(acoustics.get("isSilent", True)),
            "isValidWav": bool(acoustics.get("isValidWav", False)),
            "durationSec": float(acoustics.get("durationSec", 0.0)),
            "rmsDb": float(acoustics.get("rmsDb", -90.0)),
            "pauseCount": int(acoustics.get("pauseCount", 0)),
            "silenceRatio": float(acoustics.get("silenceRatio", 1.0)),
            "voicedFrames": int(acoustics.get("voicedFrames", 0)),
            "pitchContour": acoustics.get("pitchContour", []),
            "f0StdHz": float(acoustics.get("f0StdHz", 0.0)),
            "f0StdSt": float(acoustics.get("f0StdSt", 0.0)),
            "whisperOnline": whisper_online,
            "wordConfidences": whisper_words,
            "meanConfidence": mean_confidence,
        }
        if acoustics.get("error"):
            resp["error"] = acoustics["error"]
        elif asr_error:
            if active_provider == "gemini_cloud":
                resp["asrError"] = asr_error
            else:
                resp["whisperError"] = asr_error
        return resp
    finally:
        if raw_path is not None:
            raw_path.unlink(missing_ok=True)
        if eval_wav is not None and eval_wav != raw_path:
            eval_wav.unlink(missing_ok=True)


@router.post("/shadowing/analyze")
async def analyze_shadowing_take(
    target_text: str = Form(...),
    language: str = Form("en"),
    mode: str = Form("listen_repeat"),
    recognized_text: str | None = Form(None),
    mean_confidence: float | None = Form(default=None),
    video_id: str | None = Form(None),
    video_title: str | None = Form(None),
    segment_ids: str | None = Form(None),
    duration_sec: float | None = Form(None),
    target_duration_sec: float | None = Form(None),
    audio_start_sec: float | None = Form(None),
    audio_end_sec: float | None = Form(None),
    start_sec: float | None = Form(None),
    end_sec: float | None = Form(None),
    ui_locale: str = Form("en"),
    uiLocale: str | None = Form(None),
    defer_coaching: bool = Form(False),
    deferCoaching: bool | None = Form(None),
    client_acoustics_json: str | None = Form(None),
    provider: str | None = Form(None),
    audio: UploadFile | None = File(None),
):
    """Phase 1 deterministic acoustic + alignment analysis (with optional defer_coaching=true)."""
    clean_target = (target_text or "").strip()
    if not clean_target:
        raise HTTPException(status_code=400, detail="target_text is required.")

    clean_lang = "ja" if language == "ja" else "en"
    clean_mode = "simultaneous" if mode == "simultaneous" else "listen_repeat"
    locale = normalize_ui_locale(uiLocale or ui_locale)
    defer = bool(deferCoaching if deferCoaching is not None else defer_coaching)
    active_provider = _resolve_provider(provider)
    eff_target_dur = float(target_duration_sec or 4.0)
    clamped_mean_conf: float | None = (
        max(0.0, min(1.0, float(mean_confidence)))
        if isinstance(mean_confidence, (int, float))
        else None
    )

    raw_path: Path | None = None
    eval_wav: Path | None = None
    raw_bytes: bytes | None = None
    raw_mime = "audio/wav"
    persisted_recording_id: str | None = None
    whisper_info: dict[str, Any] = {
        "text": "",
        "words": [],
        "meanConfidence": clamped_mean_conf,
    }
    spoken = (recognized_text or "").strip()

    try:
        if audio is not None:
            ext = _guess_audio_ext(audio)
            raw_mime = _guess_audio_mime(audio, ext)
            raw_bytes = await audio.read()
            has_audio = len(raw_bytes) > 44
            client_acoustics = parse_client_acoustics(
                client_acoustics_json, float(duration_sec or 0.0)
            )

            # Persist raw recording FIRST so learner take is never lost even if AI fails/times out
            if has_audio:
                try:
                    rec_meta = db.save_recording_only(
                        raw_bytes,
                        language=clean_lang,
                        video_id=video_id,
                        duration_sec=float(duration_sec or 0.0),
                        mime_type=raw_mime,
                    )
                    persisted_recording_id = str(rec_meta["recordingId"])
                except Exception as rec_exc:
                    logger.warning("Early recording persistence notice: %s", rec_exc)

            need_wav_for_whisper = active_provider == "local" and not spoken
            raw_path, eval_wav, acoustics, _ = await _prepare_wav_from_bytes(
                raw_bytes=raw_bytes,
                ext=ext,
                client_acoustics=client_acoustics,
                need_wav_for_whisper=need_wav_for_whisper,
            )
            eff_dur = float(acoustics.get("durationSec") or duration_sec or 0.0)
            min_dur = get_min_duration_sec(clean_target, clean_lang)

            if (
                acoustics.get("isValidWav")
                and not acoustics.get("isSilent")
                and eff_dur >= min_dur
                and int(acoustics.get("voicedFrames", 0)) >= 5
                and not spoken
            ):
                if active_provider == "gemini_cloud":
                    if is_gemini_configured():
                        try:
                            spoken = await transcribe_audio_with_gemini(
                                audio_bytes=raw_bytes,
                                language=clean_lang,
                                mime_type=raw_mime,
                            )
                        except Exception as g_exc:
                            logger.info("Gemini batch ASR fallback skipped: %s", g_exc)
                elif eval_wav.exists():
                    whisper_info = await transcribe_audio_with_whisper(eval_wav, language=clean_lang)
                    spoken = (whisper_info.get("text") or "").strip()
                    if whisper_info.get("meanConfidence") is None and clamped_mean_conf is not None:
                        whisper_info["meanConfidence"] = clamped_mean_conf

            eff_start_sec = audio_start_sec if audio_start_sec is not None else start_sec
            eff_end_sec = audio_end_sec if audio_end_sec is not None else end_sec
            ref_cmp = (
                compare_with_reference_wav(
                    learner_acoustics=acoustics,
                    video_id=video_id,
                    start_sec=eff_start_sec,
                    end_sec=eff_end_sec,
                )
                if acoustics.get("isValidWav") and not acoustics.get("isSilent")
                else {"hasReference": False, "referencePitchContour": []}
            )

            det_report = create_deterministic_shadowing_report(
                target_text=clean_target,
                spoken_text=spoken,
                language=clean_lang,
                mode=clean_mode,
                duration_sec=eff_dur,
                target_duration_sec=eff_target_dur,
                acoustics=acoustics,
                whisper_info=whisper_info,
                ref_comparison=ref_cmp,
                simulated_take=False,
                ui_locale=locale,
            )
        else:
            has_audio = False
            eff_dur = float(duration_sec or eff_target_dur or 3.0)
            acoustics = parse_client_acoustics(client_acoustics_json, eff_dur) or {
                "isSilent": not bool(spoken),
                "isValidWav": True,
                "durationSec": eff_dur,
                "rmsDb": -20.0 if spoken else -90.0,
                "energyDb": -20.0 if spoken else -90.0,
                "energyDynamicRangeDb": 8.0,
                "pauseCount": 0,
                "silenceRatio": 0.15 if spoken else 1.0,
                "voicedFrames": 25 if spoken else 0,
                "f0StdHz": 18.0 if spoken else 0.0,
                "f0StdSt": 2.4 if spoken else 0.0,
                "pitchContour": [],
            }
            det_report = create_deterministic_shadowing_report(
                target_text=clean_target,
                spoken_text=spoken,
                language=clean_lang,
                mode=clean_mode,
                duration_sec=eff_dur,
                target_duration_sec=eff_target_dur,
                acoustics=acoustics,
                whisper_info=whisper_info,
                simulated_take=bool(spoken),
                ui_locale=locale,
            )

        effective_dur = float(det_report.get("durationSec") or eff_dur or 0.0)
        if active_provider == "local":
            coaching_tier = "local_llm"
        elif effective_dur <= NATIVE_AUDIO_COACHING_MAX_SEC and has_audio:
            coaching_tier = "native_audio"
        else:
            coaching_tier = "telemetry"

        hard_gate = bool(det_report.get("hardGateTriggered", False))
        can_run_ai = (not hard_gate) and (
            active_provider == "local" or is_gemini_configured()
        )

        if defer:
            final_report = dict(det_report)
            final_report["coachingTier"] = coaching_tier
            final_report["coachingStatus"] = "pending" if can_run_ai else "complete"
            final_report["analysisMethod"] = (
                "deterministic_acoustics_pending_coaching"
                if can_run_ai
                else "deterministic_acoustics_only"
            )
        elif active_provider == "gemini_cloud" and can_run_ai:
            try:
                tiered = await generate_tiered_shadowing_coaching(
                    det_report=det_report,
                    audio_bytes=raw_bytes if has_audio else None,
                    audio_mime_type=raw_mime,
                    language=clean_lang,
                    mode=clean_mode,
                    duration_sec=effective_dur,
                    ui_locale=locale,
                )
                final_report = merge_audio_coaching_into_report(
                    det_report,
                    tiered["coaching"],
                    tiered["modelName"],
                    tiered["coachingSourcePrefix"],
                    tiered["categoryLabel"],
                )
                final_report["coachingStatus"] = "complete"
                final_report["coachingTier"] = tiered["tier"]
                final_report["analysisMethod"] = tiered["analysisMethod"]
                if tiered.get("fallbackNotice"):
                    final_report["coachingError"] = tiered["fallbackNotice"]
            except Exception as coach_exc:
                final_report = dict(det_report)
                final_report["coachingStatus"] = "failed"
                final_report["coachingTier"] = coaching_tier
                final_report["coachingError"] = str(coach_exc) or "AI coaching unavailable."
                final_report["analysisMethod"] = "deterministic_acoustics_only"
        elif active_provider == "local":
            final_report = await generate_coaching_and_merge(
                det_report,
                language=clean_lang,
                mode=clean_mode,
                ui_locale=locale,
            )
            final_report["coachingTier"] = "local_llm"
            final_report["coachingStatus"] = "complete"
            final_report["analysisMethod"] = (
                "deterministic_acoustics_local_llm"
                if final_report.get("coachingSource") == "adk_agent"
                else "deterministic_acoustics_only"
            )
        else:
            final_report = dict(det_report)
            final_report["coachingTier"] = coaching_tier
            final_report["coachingStatus"] = "complete"
            final_report["analysisMethod"] = "deterministic_acoustics_only"

        report_id = f"rep_{uuid.uuid4().hex[:12]}"
        created_at = datetime.now(UTC).isoformat()
        final_report["id"] = report_id
        final_report["videoId"] = video_id or ""
        final_report["videoTitle"] = video_title or ""
        final_report["segmentIds"] = _parse_segment_ids(segment_ids)
        final_report["language"] = clean_lang
        final_report["mode"] = clean_mode
        final_report["uiLocale"] = locale
        final_report["createdAt"] = created_at

        if persisted_recording_id:
            final_report["recordingId"] = persisted_recording_id
            final_report["audioUrl"] = f"/api/audio/{persisted_recording_id}"
            _persist_history_report(final_report, audio_bytes=None, mime_type=raw_mime)
        else:
            recording_id = _persist_history_report(final_report, audio_bytes=None, mime_type=raw_mime)
            if recording_id:
                final_report["recordingId"] = recording_id
                final_report["audioUrl"] = f"/api/audio/{recording_id}"
            else:
                final_report.setdefault("recordingId", None)

        return final_report
    finally:
        if raw_path is not None:
            raw_path.unlink(missing_ok=True)
        if eval_wav is not None and eval_wav != raw_path:
            eval_wav.unlink(missing_ok=True)


@router.post("/shadowing/coach")
async def coach_shadowing_take(req: ShadowingCoachRequest):
    """Phase 2 non-blocking AI coaching endpoint (Local Qwen3.5 ADK or Gemini 5-min tiered)."""
    base_report = req.report
    if not isinstance(base_report, dict) or not base_report:
        raise HTTPException(status_code=400, detail="report payload is required.")

    locale = normalize_ui_locale(req.ui_locale or req.uiLocale or base_report.get("uiLocale"))
    active_provider = _resolve_provider(req.provider)
    language: Any = req.language or ("ja" if base_report.get("language") == "ja" else "en")
    mode: Any = req.mode or (
        "simultaneous" if base_report.get("mode") == "simultaneous" else "listen_repeat"
    )
    metrics_obj = (
        base_report.get("metrics") if isinstance(base_report.get("metrics"), dict) else {}
    )
    duration_sec = float(
        req.durationSec
        or base_report.get("durationSec")
        or metrics_obj.get("durationSec")
        or 0.0
    )
    recording_id = str(req.recordingId or base_report.get("recordingId") or "").strip()
    report_id = str(base_report.get("id") or "").strip()

    if active_provider == "gemini_cloud":
        if not is_gemini_configured():
            no_key_msg = {
                "en": "Gemini API key is not configured. Showing deterministic acoustic coaching.",
                "ja": "Gemini APIキーが未設定のため、音響データに基づく基本指導を表示しています。",
                "zh-Hant": "尚未設定 Gemini API 金鑰，目前顯示聲學基礎分析指導。",
                "zh-Hans": "尚未设置 Gemini API 密钥，目前显示声学基础分析指导。",
            }[locale]
            return {
                "coachingStatus": "failed",
                "coachingError": no_key_msg,
                "uiLocale": locale,
            }

        audio_bytes: bytes | None = None
        audio_mime = "audio/wav"
        if duration_sec <= NATIVE_AUDIO_COACHING_MAX_SEC and recording_id:
            info = db.get_recording_info(recording_id)
            if info:
                rec_path = Path(info["filePath"])
                if rec_path.is_file():
                    try:
                        audio_bytes = rec_path.read_bytes()
                        audio_mime = info["mimeType"]
                    except OSError:
                        audio_bytes = None

        try:
            tiered = await generate_tiered_shadowing_coaching(
                det_report=base_report,
                audio_bytes=audio_bytes,
                audio_mime_type=audio_mime,
                language=language,
                mode=mode,
                duration_sec=duration_sec,
                ui_locale=locale,
            )
            merged = merge_audio_coaching_into_report(
                base_report,
                tiered["coaching"],
                tiered["modelName"],
                tiered["coachingSourcePrefix"],
                tiered["categoryLabel"],
            )
            merged["uiLocale"] = locale
            merged["coachingStatus"] = "complete"
            merged["coachingTier"] = tiered["tier"]
            merged["analysisMethod"] = tiered["analysisMethod"]
            if tiered.get("fallbackNotice"):
                merged["coachingError"] = tiered["fallbackNotice"]
            else:
                merged["coachingError"] = None

            if report_id:
                db.update_history_report_coaching(report_id, merged)

            return {
                "uiLocale": locale,
                "coachingStatus": "complete",
                "coachingTier": tiered["tier"],
                "coachingSource": merged.get("coachingSource"),
                "coachingError": tiered.get("fallbackNotice"),
                "analysisMethod": tiered["analysisMethod"],
                "audioCoaching": merged.get("audioCoaching"),
                "phoneme_issues": merged.get("phoneme_issues"),
                "rhythm_and_intonation_notes": merged.get("rhythm_and_intonation_notes"),
                "top_2_actionable_drills": merged.get("top_2_actionable_drills"),
                "encouragement": merged.get("encouragement"),
                "pronunciationFeedback": merged.get("pronunciationFeedback"),
                "intonationTips": merged.get("intonationTips"),
                "improvementSuggestions": merged.get("improvementSuggestions"),
                "actionableImprovements": merged.get("actionableImprovements"),
                "feedback": merged.get("feedback"),
                "scoreExplanation": merged.get("scoreExplanation"),
            }
        except Exception as coach_exc:
            return {
                "uiLocale": locale,
                "coachingStatus": "failed",
                "coachingTier": (
                    "native_audio"
                    if duration_sec <= NATIVE_AUDIO_COACHING_MAX_SEC
                    else "telemetry"
                ),
                "coachingError": str(coach_exc) or "AI pronunciation coaching unavailable.",
                "analysisMethod": "deterministic_acoustics_only",
            }

    # Local Qwen3.5 ADK Phase 2 Coaching
    merged_local = await generate_coaching_and_merge(
        base_report,
        language=language,
        mode=mode,
        ui_locale=locale,
    )
    merged_local["uiLocale"] = locale
    merged_local["coachingStatus"] = "complete"
    merged_local["coachingTier"] = "local_llm"
    merged_local["analysisMethod"] = (
        "deterministic_acoustics_local_llm"
        if merged_local.get("coachingSource") == "adk_agent"
        else "deterministic_acoustics_only"
    )
    merged_local["coachingError"] = None

    if report_id:
        db.update_history_report_coaching(report_id, merged_local)

    return {
        "uiLocale": locale,
        "coachingStatus": "complete",
        "coachingTier": "local_llm",
        "coachingSource": merged_local.get("coachingSource"),
        "coachingError": None,
        "analysisMethod": merged_local["analysisMethod"],
        "audioCoaching": merged_local.get("audioCoaching"),
        "phoneme_issues": merged_local.get("phoneme_issues"),
        "rhythm_and_intonation_notes": merged_local.get("rhythm_and_intonation_notes"),
        "top_2_actionable_drills": merged_local.get("top_2_actionable_drills"),
        "encouragement": merged_local.get("encouragement"),
        "pronunciationFeedback": merged_local.get("pronunciationFeedback"),
        "intonationTips": merged_local.get("intonationTips"),
        "improvementSuggestions": merged_local.get("improvementSuggestions"),
        "actionableImprovements": merged_local.get("actionableImprovements"),
        "feedback": merged_local.get("feedback"),
        "scoreExplanation": merged_local.get("scoreExplanation"),
    }


@router.post("/shadowing/evaluate")
async def evaluate_shadowing(req: ShadowingEvaluateRequest):
    """Evaluates shadowing attempt (JSON payload endpoint for backward compatibility)."""
    clean_target = req.targetText.strip()
    if not clean_target:
        raise HTTPException(
            status_code=400,
            detail="Target transcript text is required.",
        )

    try:
        locale = normalize_ui_locale(req.uiLocale)
        report = await evaluate_shadowing_with_agent(
            target_text=clean_target,
            language=req.language,
            mode=req.mode,
            duration_sec=req.durationSec,
            target_duration_sec=req.targetDurationSec,
            audio_base64=req.audioBase64,
            mime_type=req.mimeType,
            web_speech_transcript=req.webSpeechTranscript,
            ui_locale=locale,
        )

        # Enforce strict hard-gate on invalid/silent audio when audioBase64 was provided
        if (
            req.audioBase64
            and report.get("hardGateTriggered")
            and not (report.get("recognizedTranscript") or "").strip()
        ):
            return report

        return report
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Shadowing evaluate error: %s", exc)
        raise HTTPException(
            status_code=500,
            detail="The assessment service could not process this take.",
        ) from exc
