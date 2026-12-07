"""FastAPI WebSocket Live ASR proxy bridging 16 kHz PCM16 frames to Gemini Live API."""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
from google.genai import types

from ..config import GEMINI_LIVE_MODEL, is_gemini_configured
from .gemini_client import clean_asr_repetitions, get_live_ai

logger = logging.getLogger(__name__)

MAX_SESSION_ROLLOVERS = 8


def build_live_config(language: str, silence_ms: int) -> types.LiveConnectConfig:
    """Builds the Gemini LiveConnectConfig for gemini-3.5-transcribe-live or fallback audio model."""
    is_transcribe_model = "transcribe" in GEMINI_LIVE_MODEL.lower()
    clamped_silence = max(250, min(2000, silence_ms if silence_ms > 0 else 650))

    if is_transcribe_model:
        return types.LiveConnectConfig(
            response_modalities=[types.Modality.TEXT],
            input_audio_transcription=types.AudioTranscriptionConfig(
                language_codes=["ja-JP" if language == "ja" else "en-US"],
            ),
            realtime_input_config=types.RealtimeInputConfig(
                automatic_activity_detection=types.AutomaticActivityDetection(
                    silence_duration_ms=clamped_silence,
                ),
            ),
        )

    return types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        input_audio_transcription=types.AudioTranscriptionConfig(),
        system_instruction=(
            "You are a silent speech recognition listener during a language shadowing drill. "
            "Do not speak or interrupt the learner."
        ),
        realtime_input_config=types.RealtimeInputConfig(
            automatic_activity_detection=types.AutomaticActivityDetection(
                silence_duration_ms=clamped_silence,
            ),
        ),
    )


async def _safe_send_json(websocket: WebSocket, payload: dict[str, Any]) -> None:
    try:
        await websocket.send_json(payload)
    except Exception:
        pass


async def handle_live_asr_websocket(websocket: WebSocket) -> None:
    """Handles WS /api/shadowing/live with 8x auto-rollover and interim-text commit."""
    await websocket.accept()

    lang_param = (websocket.query_params.get("language") or "en").strip().lower()
    language = "ja" if lang_param == "ja" else "en"
    try:
        silence_ms = int(websocket.query_params.get("silence_ms") or "650")
    except ValueError:
        silence_ms = 650

    if not is_gemini_configured():
        await _safe_send_json(
            websocket,
            {
                "type": "status",
                "state": "error",
                "message": (
                    "Gemini API key is not configured. Live ASR is unavailable; "
                    "add your key via the Gemini API Key prompt."
                ),
            },
        )
        with contextlib.suppress(Exception):
            await websocket.close(code=1011, reason="Gemini API key not configured")
        return

    closed = False
    stopping = False
    rollover_count = 0
    committed_text = ""
    latest_interim = ""
    pending_frames: list[bytes] = []
    live_session: Any = None
    finalized = False

    def join_transcript(committed: str, interim: str) -> str:
        sep = "" if language == "ja" else " "
        pieces = [p for p in (committed.strip(), interim.strip()) if p]
        return clean_asr_repetitions(sep.join(pieces))

    def append_committed(piece: str) -> None:
        nonlocal committed_text
        trimmed = piece.strip()
        if not trimmed:
            return
        sep = "" if (language == "ja" or not committed_text or committed_text.endswith(" ")) else " "
        committed_text = f"{committed_text}{sep}{trimmed}"

    def commit_interim() -> None:
        nonlocal latest_interim
        if latest_interim:
            append_committed(latest_interim)
            latest_interim = ""

    async def finalize_and_close() -> None:
        nonlocal finalized, closed
        if finalized:
            return
        finalized = True
        closed = True
        commit_interim()
        final_text = join_transcript(committed_text, "")
        await _safe_send_json(
            websocket,
            {
                "type": "complete",
                "text": final_text,
                "model": GEMINI_LIVE_MODEL,
            },
        )
        with contextlib.suppress(Exception):
            await websocket.close(code=1000, reason="complete")

    async def upstream_loop() -> None:
        nonlocal live_session, rollover_count, latest_interim, closed
        config = build_live_config(language, silence_ms)

        while not closed:
            try:
                live_ai = get_live_ai()
                async with live_ai.aio.live.connect(
                    model=GEMINI_LIVE_MODEL,
                    config=config,
                ) as session:
                    live_session = session
                    await _safe_send_json(
                        websocket,
                        {
                            "type": "status",
                            "state": "connected",
                            "model": GEMINI_LIVE_MODEL,
                        },
                    )

                    if pending_frames:
                        buffered = pending_frames[:]
                        pending_frames.clear()
                        for frame in buffered:
                            await session.send_realtime_input(
                                audio=types.Blob(data=frame, mime_type="audio/pcm;rate=16000")
                            )

                    while not closed:
                        yielded_any = False
                        saw_turn_complete = False
                        async for msg in session.receive():
                            yielded_any = True
                            if closed:
                                break
                            sc = getattr(msg, "server_content", None)
                            if not sc:
                                continue

                            input_tr = getattr(sc, "input_transcription", None)
                            interim_tr = getattr(sc, "interim_input_transcription", None)
                            turn_complete = bool(getattr(sc, "turn_complete", False))
                            if turn_complete:
                                saw_turn_complete = True

                            input_text = getattr(input_tr, "text", None) if input_tr else None
                            interim_text = (
                                getattr(interim_tr, "text", None) if interim_tr else None
                            )

                            if input_text:
                                append_committed(input_text)
                                latest_interim = ""
                                full = join_transcript(committed_text, "")
                                await _safe_send_json(
                                    websocket,
                                    {
                                        "type": "transcript",
                                        "delta": input_text,
                                        "text": full,
                                        "isFinal": True,
                                    },
                                )
                            elif interim_text:
                                latest_interim = interim_text
                                full = join_transcript(committed_text, latest_interim)
                                await _safe_send_json(
                                    websocket,
                                    {
                                        "type": "transcript",
                                        "delta": latest_interim,
                                        "text": full,
                                        "isFinal": False,
                                    },
                                )

                            if stopping and turn_complete:
                                await finalize_and_close()
                                return

                        if not yielded_any or not saw_turn_complete:
                            break
                        if stopping:
                            await finalize_and_close()
                            return

                live_session = None
                commit_interim()

                if stopping:
                    await finalize_and_close()
                    return

                if rollover_count < MAX_SESSION_ROLLOVERS and not closed:
                    rollover_count += 1
                    await asyncio.sleep(0.4)
                    continue

                await _safe_send_json(
                    websocket,
                    {
                        "type": "status",
                        "state": "disconnected",
                        "model": GEMINI_LIVE_MODEL,
                    },
                )
                return
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                live_session = None
                commit_interim()
                if closed:
                    return
                if stopping:
                    await finalize_and_close()
                    return
                if rollover_count < MAX_SESSION_ROLLOVERS and rollover_count > 0:
                    rollover_count += 1
                    await asyncio.sleep(0.4)
                    continue

                detail = str(exc) or "Could not open Gemini Live voice recognition session."
                if rollover_count == 0:
                    await _safe_send_json(
                        websocket,
                        {
                            "type": "status",
                            "state": "error",
                            "message": detail,
                        },
                    )
                    with contextlib.suppress(Exception):
                        await websocket.close(code=1011, reason="Gemini Live connection failed")
                    closed = True
                    return

                await _safe_send_json(
                    websocket,
                    {
                        "type": "status",
                        "state": "error",
                        "message": detail,
                    },
                )
                return

    async def _stop_watchdog() -> None:
        await asyncio.sleep(0.9)
        if not finalized:
            await finalize_and_close()

    async def client_receive_loop() -> None:
        nonlocal stopping, closed
        stop_watchdog_task: asyncio.Task[None] | None = None
        try:
            while not closed:
                message = await websocket.receive()
                msg_type = message.get("type")
                if msg_type == "websocket.disconnect":
                    closed = True
                    break

                raw_bytes = message.get("bytes")
                if raw_bytes:
                    if live_session is not None:
                        try:
                            await live_session.send_realtime_input(
                                audio=types.Blob(data=raw_bytes, mime_type="audio/pcm;rate=16000")
                            )
                        except Exception:
                            if len(pending_frames) < 60:
                                pending_frames.append(raw_bytes)
                    elif len(pending_frames) < 60:
                        pending_frames.append(raw_bytes)
                    continue

                raw_text = message.get("text")
                if raw_text:
                    try:
                        parsed = json.loads(raw_text)
                    except json.JSONDecodeError:
                        continue
                    if isinstance(parsed, dict) and parsed.get("type") == "stop":
                        stopping = True
                        if live_session is not None:
                            with contextlib.suppress(Exception):
                                await live_session.send_realtime_input(audio_stream_end=True)
                        if stop_watchdog_task is None:
                            stop_watchdog_task = asyncio.create_task(_stop_watchdog())
        except WebSocketDisconnect:
            closed = True
        except Exception:
            closed = True
        finally:
            if stop_watchdog_task is not None and not stop_watchdog_task.done():
                stop_watchdog_task.cancel()

    upstream_task = asyncio.create_task(upstream_loop())
    client_task = asyncio.create_task(client_receive_loop())
    try:
        done, pending = await asyncio.wait(
            {upstream_task, client_task},
            return_when=asyncio.FIRST_COMPLETED,
        )
        for task in pending:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await task
        for task in done:
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await task
    finally:
        closed = True
