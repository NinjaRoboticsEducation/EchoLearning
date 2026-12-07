"""Comprehensive offline tests for dual-mode AI integration, Gemini key security,

SQLite migrations/caches, WebSocket Live ASR, two-phase tiered shadowing,
4-locale localization, and banded DP alignment.
"""

from __future__ import annotations

import base64
import io
import json
import sqlite3
import stat
import wave
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from adk_backend import config, db
from adk_backend.agents import shadowing_agent
from adk_backend.main import app
from adk_backend.routes import dictionary_routes, shadowing_routes, transcript_routes, tts_routes
from adk_backend.services import gemini_client, live_asr
from adk_backend.tools import whisper_tools


def _make_voiced_wav(duration_sec: float = 1.6, sample_rate: int = 16000) -> bytes:
    """Synthesizes a deterministic 16kHz mono PCM WAV with 180 Hz voiced sine wave."""
    import math
    from array import array

    n_frames = int(duration_sec * sample_rate)
    samples = array(
        "h",
        [
            int(12000 * math.sin(2.0 * math.pi * 180.0 * (i / sample_rate)))
            for i in range(n_frames)
        ],
    )
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(samples.tobytes())
    return buf.getvalue()


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Isolates SQLite DB, audio dir, data dir (.gemini_api_key), and caches per test."""
    data_dir = tmp_path / "data"
    audio_dir = data_dir / "audio"
    db_path = data_dir / "echolearning.sqlite3"
    data_dir.mkdir(parents=True, exist_ok=True)
    audio_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("ECHOLEARNING_DATA_DIR", str(data_dir))
    monkeypatch.setenv("ECHOLEARNING_AUDIO_DIR", str(audio_dir))
    monkeypatch.setenv("ECHOLEARNING_DB_PATH", str(db_path))
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    dictionary_routes._dictionary_cache.clear()
    gemini_client.reset_cached_clients()
    db.init_db(db_path)
    return data_dir


# ---------------------------------------------------------------------------
# Phase 1: DB Migrations, Multi-Format Audio, and Gemini Key Security
# ---------------------------------------------------------------------------


def test_idempotent_sqlite_migration_preserves_legacy_rows(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    """Upgrading a legacy DB adds new columns/tables without losing existing rows."""
    data_dir = tmp_path / "legacy_data"
    data_dir.mkdir(parents=True, exist_ok=True)
    legacy_db = data_dir / "legacy.sqlite3"

    conn = sqlite3.connect(str(legacy_db))
    conn.executescript(
        """
        CREATE TABLE materials (
            video_id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            channel TEXT NOT NULL DEFAULT '',
            language TEXT NOT NULL DEFAULT 'en',
            level TEXT NOT NULL DEFAULT 'Intermediate',
            duration_sec REAL NOT NULL DEFAULT 0.0,
            caption_source TEXT NOT NULL DEFAULT 'youtube_manual',
            caption_note TEXT NOT NULL DEFAULT '',
            description TEXT,
            source TEXT NOT NULL DEFAULT 'youtube',
            revision INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE material_segments (
            id TEXT NOT NULL,
            video_id TEXT NOT NULL,
            seg_index INTEGER NOT NULL,
            start_time REAL NOT NULL DEFAULT 0.0,
            end_time REAL NOT NULL DEFAULT 0.0,
            text TEXT NOT NULL,
            translation TEXT,
            tokens_json TEXT,
            PRIMARY KEY (video_id, id)
        );
        CREATE TABLE history_reports (
            id TEXT PRIMARY KEY,
            video_id TEXT,
            video_title TEXT,
            language TEXT NOT NULL DEFAULT 'en',
            mode TEXT NOT NULL DEFAULT 'listen_repeat',
            created_at TEXT NOT NULL,
            overall_score REAL NOT NULL DEFAULT 0.0,
            recording_id TEXT,
            is_demo INTEGER NOT NULL DEFAULT 0,
            report_json TEXT NOT NULL
        );
        INSERT INTO materials (video_id, title, language, created_at, updated_at)
        VALUES ('vid12345678', 'Legacy Lesson', 'ja', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z');
        INSERT INTO material_segments (id, video_id, seg_index, start_time, end_time, text)
        VALUES ('seg-0', 'vid12345678', 0, 0.0, 3.0, '日本語の練習');
        INSERT INTO history_reports (id, video_id, overall_score, report_json, created_at)
        VALUES ('rep_legacy', 'vid12345678', 88.5, '{"id":"rep_legacy","overallScore":88.5}', '2026-01-01T00:00:00Z');
        """
    )
    conn.commit()
    conn.close()

    monkeypatch.setenv("ECHOLEARNING_DATA_DIR", str(data_dir))
    monkeypatch.setenv("ECHOLEARNING_AUDIO_DIR", str(data_dir / "audio"))
    monkeypatch.setenv("ECHOLEARNING_DB_PATH", str(legacy_db))

    db.init_db(legacy_db)
    # Re-run to verify idempotency
    db.init_db(legacy_db)

    mat = db.get_material("vid12345678")
    assert mat is not None
    assert mat["title"] == "Legacy Lesson"
    assert mat["segments"][0]["text"] == "日本語の練習"

    rep = db.get_history_report("rep_legacy")
    assert rep is not None
    assert rep["overallScore"] == 88.5

    with db.db_session(legacy_db) as check_conn:
        seg_cols = {
            r["name"] for r in check_conn.execute("PRAGMA table_info(material_segments)").fetchall()
        }
        hist_cols = {
            r["name"] for r in check_conn.execute("PRAGMA table_info(history_reports)").fetchall()
        }
        tables = {
            r["name"]
            for r in check_conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        }

    assert {"furigana", "key_vocab_json"} <= seg_cols
    assert "audio_coaching_json" in hist_cols
    assert {"dictionary_cache", "tts_cache"} <= tables


def test_multiformat_recording_lookup_and_audio_endpoint(isolated_env: Path):
    """get_recording_info and GET /api/audio/{id} resolve .wav/.webm/.mp4/.m4a/.ogg safely."""
    client = TestClient(app)
    for mime, expected_mime in [
        ("audio/wav", "audio/wav"),
        ("audio/webm", "audio/webm"),
        ("audio/mp4", "audio/mp4"),
        ("audio/m4a", "audio/mp4"),
        ("audio/ogg", "audio/ogg"),
    ]:
        meta = db.save_recording_only(b"OggS" + b"\x00" * 64, language="en", mime_type=mime)
        rec_id = meta["recordingId"]
        info = db.get_recording_info(rec_id)
        assert info is not None
        assert info["mimeType"] == expected_mime
        assert Path(info["filePath"]).is_file()

        resp = client.get(f"/api/audio/{rec_id}")
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith(expected_mime)

    assert db.get_recording_info("../etc/passwd") is None


def test_gemini_key_persistence_0600_masking_and_localhost_guard(
    isolated_env: Path, monkeypatch: pytest.MonkeyPatch
):
    """Verifies atomic 0600 key storage, env fallback, masking, and 403 remote guard."""
    client = TestClient(app)

    # Default state: local provider, no key
    status = client.get("/api/system/status").json()
    assert status["activeProvider"] == "local"
    assert status["geminiConfigured"] is False
    assert status["geminiKeyMask"] is None
    assert status["geminiKeySource"] == "none"
    assert status["youtubeThinkingLevel"] == "medium"
    assert status["geminiModels"]["youtube"] == "gemini-4-hydrogen"
    assert status["geminiModels"]["liveAsr"] == "gemini-3.5-transcribe-live"

    health = client.get("/api/health").json()
    assert health["activeProvider"] == "local"
    assert health["geminiConfigured"] is False
    assert health["geminiModels"]["tts"] == "gemini-3.8-flash-lite-tts"

    # Env key fallback
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaEnvFallbackKey1234567890")
    st_env = client.get("/api/system/status").json()
    assert st_env["geminiConfigured"] is True
    assert st_env["geminiKeySource"] == "env"
    assert st_env["geminiKeyMask"] == "AIza••••7890"

    # Remote / Tailscale requests MUST be blocked with 403 on key write & delete
    r_remote_post = client.post(
        "/api/system/gemini-key",
        json={"apiKey": "AIzaRemoteHackerAttempt12345"},
        headers={"X-Forwarded-For": "100.100.100.5"},
    )
    assert r_remote_post.status_code == 403

    r_remote_host = client.post(
        "/api/system/gemini-key",
        json={"apiKey": "AIzaRemoteHackerAttempt12345"},
        headers={"Host": "my-mac.tailnet.ts.net:3000"},
    )
    assert r_remote_host.status_code == 403

    r_remote_del = client.delete(
        "/api/system/gemini-key",
        headers={"Origin": "http://100.124.136.6:5173"},
    )
    assert r_remote_del.status_code == 403

    # Local save + activateCloud writes 0600 file and overrides env
    r_save = client.post(
        "/api/system/gemini-key",
        json={"apiKey": "AIzaSavedLocalUserKey987654", "activateCloud": True},
    )
    assert r_save.status_code == 200
    saved_st = r_save.json()
    assert saved_st["geminiConfigured"] is True
    assert saved_st["geminiKeySource"] == "saved"
    assert saved_st["geminiKeyMask"] == "AIza••••7654"
    assert saved_st["activeProvider"] == "gemini_cloud"

    key_file = config.get_gemini_key_path()
    assert key_file.is_file()
    assert stat.S_IMODE(key_file.stat().st_mode) == 0o600
    assert key_file.read_text(encoding="utf-8").strip() == "AIzaSavedLocalUserKey987654"

    # Raw key never leaks in status or health
    assert "AIzaSavedLocalUserKey987654" not in json.dumps(saved_st)
    assert "AIzaSavedLocalUserKey987654" not in json.dumps(client.get("/api/health").json())

    # Clear saved key -> falls back to env, or if env unset switches back to local
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    r_del = client.delete("/api/system/gemini-key")
    assert r_del.status_code == 200
    cleared_st = r_del.json()
    assert cleared_st["geminiConfigured"] is False
    assert cleared_st["geminiKeySource"] == "none"
    assert cleared_st["activeProvider"] == "local"
    assert not key_file.exists()


# ---------------------------------------------------------------------------
# Phase 2: Dual-Mode Routing, 4-Locale Cache Isolation, TTS Cache, WS Live ASR
# ---------------------------------------------------------------------------


def test_transcript_fetch_dual_mode_and_sqlite_cache(
    isolated_env: Path, monkeypatch: pytest.MonkeyPatch
):
    """YouTube transcript fetch checks SQLite cache first and routes between Local and Gemini."""
    client = TestClient(app)
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaTestKeyForTranscript12345")

    gemini_calls = {"n": 0}

    async def fake_gemini_yt(
        video_id: str,
        preferred_language: str = "ja",
        thinking_level: str = "medium",
        title: str | None = None,
        channel: str | None = None,
    ) -> dict[str, Any]:
        gemini_calls["n"] += 1
        return {
            "videoId": video_id,
            "title": title or "Gemini Test Video",
            "channel": channel or "Test Channel",
            "language": "ja",
            "level": "Intermediate (JLPT N3)",
            "durationSec": 12.0,
            "captionSource": "ai_generated",
            "captionNote": f"Direct YouTube via {thinking_level}",
            "segments": [
                {
                    "id": f"seg-{video_id}-0",
                    "index": 0,
                    "startTime": 0.0,
                    "endTime": 4.5,
                    "text": "日本語を勉強します。",
                    "furigana": "日本語(にほんご)を勉強(べんきょう)します。",
                    "translation": "I study Japanese.",
                    "keyVocab": [{"term": "勉強", "reading": "べんきょう", "meaning": "study"}],
                    "tokens": [{"surface": "日本語", "reading": "にほんご", "isKanji": True}],
                }
            ],
        }

    async def fake_oembed(video_id: str) -> dict[str, str]:
        return {"title": "Oembed Title", "channel": "Oembed Channel"}

    monkeypatch.setattr(transcript_routes, "generate_youtube_shadowing_material", fake_gemini_yt)
    monkeypatch.setattr(transcript_routes, "fetch_youtube_oembed", fake_oembed)

    # Switch to gemini_cloud + high thinking
    client.post(
        "/api/system/settings",
        json={"aiProvider": "gemini_cloud", "youtubeThinkingLevel": "high"},
    )

    r1 = client.post(
        "/api/transcript/fetch",
        json={"urlOrId": "https://youtu.be/abcdefghijk", "preferredLanguage": "ja", "stream": True},
    )
    assert r1.status_code == 200
    events = [json.loads(line) for line in r1.text.strip().splitlines() if line.strip()]
    complete_ev = next(ev for ev in events if ev["type"] == "complete")
    assert complete_ev["cached"] is False
    assert complete_ev["video"]["segments"][0]["furigana"] == "日本語(にほんご)を勉強(べんきょう)します。"
    assert complete_ev["video"]["segments"][0]["keyVocab"][0]["term"] == "勉強"
    assert gemini_calls["n"] == 1

    # Second fetch hits SQLite cache-first without calling Gemini again
    r2 = client.post(
        "/api/transcript/fetch",
        json={"urlOrId": "abcdefghijk", "preferredLanguage": "ja", "stream": False},
    )
    assert r2.status_code == 200
    assert r2.json()["cached"] is True
    assert gemini_calls["n"] == 1

    # Uncached video in local mode uses local generate_transcript_stream
    client.post("/api/system/settings", json={"aiProvider": "local"})
    local_called = {"n": 0}

    async def fake_local_stream(video_id: str, preferred_lang: str | None):
        local_called["n"] += 1
        yield json.dumps(
            {
                "type": "complete",
                "video": {
                    "videoId": video_id,
                    "title": "Local Video",
                    "channel": "Local",
                    "language": "en",
                    "level": "Beginner",
                    "durationSec": 10.0,
                    "captionSource": "youtube_manual",
                    "captionNote": "Local captions",
                    "segments": [
                        {
                            "id": "s0",
                            "index": 0,
                            "startTime": 0.0,
                            "endTime": 3.0,
                            "text": "Hello world.",
                            "tokens": [{"surface": "Hello"}],
                        }
                    ],
                },
            }
        ) + "\n"

    monkeypatch.setattr(transcript_routes, "generate_transcript_stream", fake_local_stream)
    r3 = client.post(
        "/api/transcript/fetch",
        json={"urlOrId": "zyxwvutsrqp", "preferredLanguage": "en", "stream": False},
    )
    assert r3.status_code == 200
    assert local_called["n"] == 1
    assert r3.json()["video"]["title"] == "Local Video"


def test_dictionary_4locale_cache_isolation_and_dual_mode(
    isolated_env: Path, monkeypatch: pytest.MonkeyPatch
):
    """Dictionary SQLite cache isolates (provider, uiLocale, language, word, sentenceHash)."""
    client = TestClient(app)
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaTestKeyForDict123456789")

    gemini_calls: list[str] = []
    local_calls: list[str] = []

    async def fake_gemini_dict(
        word: str, sentence: str, language: str, ui_locale: str = "en"
    ) -> dict[str, Any]:
        gemini_calls.append(ui_locale)
        return {
            "word": word,
            "lemma": word,
            "language": language,
            "uiLocale": ui_locale,
            "reading": "ri-ZIL-yuhnt",
            "partOfSpeech": f"adj-{ui_locale}",
            "contextualMeaning": f"meaning-in-{ui_locale}",
            "dictionaryDefinitions": [f"def-{ui_locale}"],
            "usageExample": sentence,
            "usageExampleTranslation": f"trans-{ui_locale}",
            "pronunciationTip": f"tip-{ui_locale}",
            "conversationExamples": [],
            "isDegraded": False,
            "source": "gemini:gemini-3.1-flash-lite",
            "cached": False,
        }

    async def fake_local_dict(
        word: str, sentence: str, language: str, ui_locale: str = "en"
    ) -> dict[str, Any]:
        local_calls.append(ui_locale)
        return {
            "word": word,
            "lemma": word,
            "language": language,
            "uiLocale": ui_locale,
            "reading": "ri-ZIL-yuhnt",
            "partOfSpeech": "Adjective",
            "contextualMeaning": f"local-meaning-{ui_locale}",
            "dictionaryDefinitions": ["local-def"],
            "usageExample": sentence,
            "usageExampleTranslation": f"local-trans-{ui_locale}",
            "pronunciationTip": f"local-tip-{ui_locale}",
            "conversationExamples": [],
            "isDegraded": False,
            "source": "adk_agent",
        }

    monkeypatch.setattr(dictionary_routes, "lookup_dictionary_with_gemini", fake_gemini_dict)
    monkeypatch.setattr(dictionary_routes, "lookup_word_with_agent", fake_local_dict)

    # 1. Local mode in zh-Hant
    res_local = client.post(
        "/api/dictionary/lookup",
        json={
            "word": "resilient",
            "sentence": "Stay resilient.",
            "language": "en",
            "uiLocale": "zh-Hant",
        },
    )
    assert res_local.status_code == 200
    assert res_local.json()["contextualMeaning"] == "local-meaning-zh-Hant"
    assert local_calls == ["zh-Hant"]

    # 2. Switch to Gemini Cloud in zh-Hant -> must NOT reuse local cache
    client.post("/api/system/settings", json={"aiProvider": "gemini_cloud"})
    res_cloud_tw = client.post(
        "/api/dictionary/lookup",
        json={
            "word": "resilient",
            "sentence": "Stay resilient.",
            "language": "en",
            "uiLocale": "zh-Hant",
        },
    )
    assert res_cloud_tw.status_code == 200
    assert res_cloud_tw.json()["contextualMeaning"] == "meaning-in-zh-Hant"
    assert gemini_calls == ["zh-Hant"]

    # 3. Switch UI locale to ja -> must NOT serve zh-Hant cache
    res_cloud_ja = client.post(
        "/api/dictionary/lookup",
        json={
            "word": "resilient",
            "sentence": "Stay resilient.",
            "language": "en",
            "uiLocale": "ja",
        },
    )
    assert res_cloud_ja.status_code == 200
    assert res_cloud_ja.json()["contextualMeaning"] == "meaning-in-ja"
    assert gemini_calls == ["zh-Hant", "ja"]

    # 4. Clear in-memory cache and re-query ja -> served from SQLite dictionary_cache!
    dictionary_routes._dictionary_cache.clear()
    res_cloud_ja_cached = client.post(
        "/api/dictionary/lookup",
        json={
            "word": "resilient",
            "sentence": "Stay resilient.",
            "language": "en",
            "uiLocale": "ja",
        },
    )
    assert res_cloud_ja_cached.status_code == 200
    assert res_cloud_ja_cached.json()["cached"] is True
    assert res_cloud_ja_cached.json()["contextualMeaning"] == "meaning-in-ja"
    assert gemini_calls == ["zh-Hant", "ja"]


def test_tts_sqlite_cache_and_dual_mode(isolated_env: Path, monkeypatch: pytest.MonkeyPatch):
    """TTS routes by provider and caches audio per (provider, language, text)."""
    client = TestClient(app)
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaTestKeyForTts1234567890")
    cloud_calls = {"n": 0}

    async def fake_gemini_tts(text: str, language: str) -> dict[str, str]:
        cloud_calls["n"] += 1
        wav = _make_voiced_wav(0.5)
        return {"audioBase64": base64.b64encode(wav).decode("ascii"), "mimeType": "audio/wav"}

    monkeypatch.setattr(tts_routes, "synthesize_pronunciation_wav", fake_gemini_tts)
    client.post("/api/system/settings", json={"aiProvider": "gemini_cloud"})

    r1 = client.post("/api/tts/pronounce", json={"text": "shadowing", "language": "en"})
    assert r1.status_code == 200
    assert r1.json()["cached"] is False
    assert cloud_calls["n"] == 1

    r2 = client.post("/api/tts/pronounce", json={"text": "shadowing", "language": "en"})
    assert r2.status_code == 200
    assert r2.json()["cached"] is True
    assert cloud_calls["n"] == 1


def test_live_asr_websocket_streaming_and_stop(
    isolated_env: Path, monkeypatch: pytest.MonkeyPatch
):
    """WS /api/shadowing/live bridges PCM16 frames to Gemini Live session and commits on stop."""
    import asyncio

    monkeypatch.setenv("GEMINI_API_KEY", "AIzaTestKeyForLiveAsr123456")

    sent_inputs: list[Any] = []
    stop_event = asyncio.Event()

    class FakeLiveSession:
        def __init__(self) -> None:
            self.turn = 0

        async def send_realtime_input(self, **kwargs: Any) -> None:
            sent_inputs.append(kwargs)
            if kwargs.get("audio_stream_end"):
                stop_event.set()

        async def receive(self):
            if self.turn == 0:
                self.turn += 1
                yield SimpleNamespace(
                    server_content=SimpleNamespace(
                        interim_input_transcription=SimpleNamespace(text="hello"),
                        input_transcription=None,
                        turn_complete=False,
                    )
                )
                yield SimpleNamespace(
                    server_content=SimpleNamespace(
                        interim_input_transcription=None,
                        input_transcription=SimpleNamespace(text="hello world"),
                        turn_complete=True,
                    )
                )
            else:
                await stop_event.wait()
                yield SimpleNamespace(
                    server_content=SimpleNamespace(
                        interim_input_transcription=None,
                        input_transcription=None,
                        turn_complete=True,
                    )
                )

    class FakeLiveCtx:
        async def __aenter__(self):
            return FakeLiveSession()

        async def __aexit__(self, exc_type, exc, tb):
            return False

    fake_ai = SimpleNamespace(
        aio=SimpleNamespace(live=SimpleNamespace(connect=lambda **kw: FakeLiveCtx()))
    )
    monkeypatch.setattr(live_asr, "get_live_ai", lambda: fake_ai)

    client = TestClient(app)
    with client.websocket_connect("/api/shadowing/live?language=en&silence_ms=650") as ws:
        status_msg = ws.receive_json()
        assert status_msg["type"] == "status"
        assert status_msg["state"] == "connected"

        ws.send_bytes(b"\x01\x00" * 320)
        interim_msg = ws.receive_json()
        assert interim_msg["type"] == "transcript"
        assert interim_msg["isFinal"] is False
        assert interim_msg["text"] == "hello"

        final_msg = ws.receive_json()
        assert final_msg["type"] == "transcript"
        assert final_msg["isFinal"] is True
        assert final_msg["text"] == "hello world"

        ws.send_text(json.dumps({"type": "stop"}))
        complete_msg = ws.receive_json()
        assert complete_msg["type"] == "complete"
        assert complete_msg["text"] == "hello world"

    assert any("audio_stream_end" in call for call in sent_inputs)


def test_live_asr_rollover_commits_interim_text(
    isolated_env: Path, monkeypatch: pytest.MonkeyPatch
):
    """Commits interim transcription across Gemini Live session rollovers without dropping words."""
    import asyncio

    monkeypatch.setenv("GEMINI_API_KEY", "AIzaTestKeyForRollover12345")
    stop_event = asyncio.Event()
    connect_count = {"n": 0}

    class FakeRolloverSession:
        def __init__(self, idx: int) -> None:
            self.idx = idx
            self.sent_stop = False

        async def send_realtime_input(self, **kwargs: Any) -> None:
            if kwargs.get("audio_stream_end"):
                self.sent_stop = True
                stop_event.set()

        async def receive(self):
            if self.idx == 1:
                yield SimpleNamespace(
                    server_content=SimpleNamespace(
                        interim_input_transcription=SimpleNamespace(text="first half"),
                        input_transcription=None,
                        turn_complete=False,
                    )
                )
                return  # Simulate upstream 10-min session close before turn_complete
            yield SimpleNamespace(
                server_content=SimpleNamespace(
                    interim_input_transcription=None,
                    input_transcription=SimpleNamespace(text="second half"),
                    turn_complete=True,
                )
            )
            await stop_event.wait()
            yield SimpleNamespace(
                server_content=SimpleNamespace(
                    interim_input_transcription=None,
                    input_transcription=None,
                    turn_complete=True,
                )
            )

    class FakeRolloverCtx:
        def __init__(self, idx: int) -> None:
            self.idx = idx

        async def __aenter__(self):
            return FakeRolloverSession(self.idx)

        async def __aexit__(self, exc_type, exc, tb):
            return False

    def fake_connect(**kw: Any):
        connect_count["n"] += 1
        return FakeRolloverCtx(connect_count["n"])

    fake_ai = SimpleNamespace(aio=SimpleNamespace(live=SimpleNamespace(connect=fake_connect)))
    monkeypatch.setattr(live_asr, "get_live_ai", lambda: fake_ai)

    client = TestClient(app)
    with client.websocket_connect("/api/shadowing/live?language=en") as ws:
        assert ws.receive_json()["state"] == "connected"
        m1 = ws.receive_json()
        assert m1["text"] == "first half"
        assert m1["isFinal"] is False

        # Rollover occurs automatically
        assert ws.receive_json()["state"] == "connected"
        m2 = ws.receive_json()
        assert m2["text"] == "first half second half"
        assert m2["isFinal"] is True

        ws.send_text(json.dumps({"type": "stop"}))
        done = ws.receive_json()
        assert done["type"] == "complete"
        assert done["text"] == "first half second half"

    assert connect_count["n"] == 2


# ---------------------------------------------------------------------------
# Phase 3: Two-Phase Tiered Shadowing, Files API > 10MB, Banded DP Stress
# ---------------------------------------------------------------------------


def test_two_phase_shadowing_cloud_native_telemetry_fallback_and_local(
    isolated_env: Path, monkeypatch: pytest.MonkeyPatch
):
    """Verifies Phase 1 defer_coaching=true + Phase 2 /api/shadowing/coach across all tiers."""
    client = TestClient(app)
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaTestKeyForShadowing12345")
    voiced_wav = _make_voiced_wav(duration_sec=1.6)

    # Mock Gemini Cloud services
    async def fake_transcribe_gemini(audio_bytes: bytes, language: str, mime_type: str = "audio/wav") -> str:
        return "Hello world today."

    tier_calls: list[tuple[str, float, str]] = []

    async def fake_tiered_coaching(
        det_report: dict[str, Any],
        audio_bytes: bytes | None,
        audio_mime_type: str | None,
        language: str,
        mode: str,
        duration_sec: float,
        ui_locale: str = "en",
    ) -> dict[str, Any]:
        tier = "native_audio" if (duration_sec <= 300 and audio_bytes) else "telemetry"
        tier_calls.append((tier, duration_sec, ui_locale))
        return {
            "coaching": {
                "phoneme_issues": [
                    {
                        "word": "world",
                        "phoneme_or_mora": "/wɜːrld/",
                        "observed_issue": f"issue-{ui_locale}",
                        "how_to_fix": f"fix-{ui_locale}",
                        "severity": "medium",
                    }
                ],
                "rhythm_and_intonation_notes": [f"note-{ui_locale}"],
                "top_2_actionable_drills": [f"drill1-{ui_locale}", f"drill2-{ui_locale}"],
                "encouragement": f"enc-{ui_locale}",
            },
            "modelName": "gemini-4-hydrogen" if tier == "native_audio" else "gemini-3.1-flash-lite",
            "coachingSourcePrefix": "gemini_native_audio" if tier == "native_audio" else "gemini_telemetry",
            "categoryLabel": "Native Audio Pronunciation",
            "analysisMethod": "deterministic_acoustics_gemini_coaching",
            "tier": tier,
        }

    monkeypatch.setattr(shadowing_routes, "transcribe_audio_with_gemini", fake_transcribe_gemini)
    monkeypatch.setattr(shadowing_routes, "generate_tiered_shadowing_coaching", fake_tiered_coaching)

    # 1. Switch to Gemini Cloud & run Phase 1 with defer_coaching=true (WebM + client_acoustics_json)
    client.post("/api/system/settings", json={"aiProvider": "gemini_cloud"})
    client_acoustics = {
        "durationSec": 2.4,
        "rmsDb": -22.0,
        "energyDynamicRangeDb": 12.0,
        "pauseCount": 0,
        "silenceRatio": 0.2,
        "voicedFrames": 40,
        "f0StdHz": 20.0,
        "f0StdSt": 2.1,
        "f0MedianHz": 170.0,
        "pitchContour": [165.0, 175.0, 180.0, 172.0, 168.0],
        "isSilent": False,
    }
    r_p1 = client.post(
        "/api/shadowing/analyze",
        data={
            "target_text": "Hello world today.",
            "language": "en",
            "mode": "listen_repeat",
            "ui_locale": "ja",
            "defer_coaching": "true",
            "duration_sec": "2.4",
            "client_acoustics_json": json.dumps(client_acoustics),
        },
        files={"audio": ("take.webm", b"webm-audio-bytes-" + b"\x01" * 128, "audio/webm")},
    )
    assert r_p1.status_code == 200
    p1 = r_p1.json()
    assert p1["coachingStatus"] == "pending"
    assert p1["coachingTier"] == "native_audio"
    assert p1["uiLocale"] == "ja"
    assert p1["recordingId"] is not None
    assert p1["recognizedTranscript"] == "Hello world today."
    assert p1["overallScore"] >= 75.0

    # Audio persisted before coaching and playable with audio/webm MIME
    rec_resp = client.get(p1["audioUrl"])
    assert rec_resp.status_code == 200
    assert rec_resp.headers["content-type"].startswith("audio/webm")

    # 2. Phase 2 Cloud <= 300s -> native_audio & updates SQLite history report
    r_p2 = client.post(
        "/api/shadowing/coach",
        json={"report": p1, "uiLocale": "zh-Hant"},
    )
    assert r_p2.status_code == 200
    p2 = r_p2.json()
    assert p2["coachingStatus"] == "complete"
    assert p2["coachingTier"] == "native_audio"
    assert p2["uiLocale"] == "zh-Hant"
    assert p2["audioCoaching"]["encouragement"] == "enc-zh-Hant"
    assert p2["coachingSource"] == "gemini_native_audio:gemini-4-hydrogen"

    saved_hist = db.get_history_report(p1["id"])
    assert saved_hist is not None
    assert saved_hist["audioCoaching"]["encouragement"] == "enc-zh-Hant"
    assert saved_hist["coachingStatus"] == "complete"

    # 3. Phase 2 Cloud > 300s -> telemetry tier without loading native audio
    long_report = {**p1, "durationSec": 420.0}
    r_long = client.post(
        "/api/shadowing/coach",
        json={"report": long_report, "uiLocale": "zh-Hans"},
    )
    assert r_long.status_code == 200
    assert r_long.json()["coachingTier"] == "telemetry"
    assert tier_calls[-1] == ("telemetry", 420.0, "zh-Hans")

    # 4. Local Qwen3.5 Phase 1 defer + Phase 2 coaching
    client.post("/api/system/settings", json={"aiProvider": "local"})

    async def fake_adk_local(*args: Any, **kwargs: Any) -> dict[str, Any]:
        return {
            "scoreExplanation": "ローカル分析：非常に明瞭な発音です。",
            "feedback": "ローカル分析：非常に明瞭な発音です。",
            "pronunciationFeedback": [],
            "intonationTips": ["文末の抑揚が自然です。"],
            "improvementSuggestions": ["1-1-1練習を続けましょう。"],
            "actionableImprovements": ["1-1-1練習を続けましょう。"],
        }

    monkeypatch.setattr(shadowing_agent, "execute_adk_agent_json", fake_adk_local)
    r_loc_p1 = client.post(
        "/api/shadowing/analyze",
        data={
            "target_text": "Hello world today.",
            "language": "en",
            "recognized_text": "Hello world today.",
            "ui_locale": "ja",
            "defer_coaching": "true",
        },
        files={"audio": ("take.wav", voiced_wav, "audio/wav")},
    )
    assert r_loc_p1.status_code == 200
    loc_p1 = r_loc_p1.json()
    assert loc_p1["coachingStatus"] == "pending"
    assert loc_p1["coachingTier"] == "local_llm"

    r_loc_p2 = client.post("/api/shadowing/coach", json={"report": loc_p1, "uiLocale": "ja"})
    assert r_loc_p2.status_code == 200
    loc_p2 = r_loc_p2.json()
    assert loc_p2["coachingStatus"] == "complete"
    assert loc_p2["coachingTier"] == "local_llm"
    assert loc_p2["coachingSource"] == "adk_agent"
    assert loc_p2["audioCoaching"]["top_2_actionable_drills"] == ["1-1-1練習を続けましょう。"]


@pytest.mark.asyncio
async def test_native_audio_coaching_auto_fallback_and_files_api_cleanup(
    isolated_env: Path, monkeypatch: pytest.MonkeyPatch
):
    """Tests native->telemetry auto-fallback and Files API upload+delete for >10MB audio."""
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaTestKeyForFallback12345")

    uploaded_calls: list[str] = []
    deleted_names: list[str] = []

    async def fake_upload(*, file: Any, config: Any) -> Any:
        uploaded_calls.append(config.mime_type)
        return SimpleNamespace(uri="https://generativelanguage.googleapis.com/v1beta/files/f1", name="files/f1")

    async def fake_delete(*, name: str) -> None:
        deleted_names.append(name)

    async def fake_generate_content(*, model: str, contents: Any, config: Any) -> Any:
        if model == "gemini-4-hydrogen":
            raise RuntimeError("503 UNAVAILABLE overloaded")
        return SimpleNamespace(
            text=json.dumps(
                {
                    "phoneme_issues": [],
                    "rhythm_and_intonation_notes": ["Good pace"],
                    "top_2_actionable_drills": ["Drill A", "Drill B"],
                    "encouragement": "Fallback worked cleanly.",
                }
            )
        )

    fake_ai = SimpleNamespace(
        aio=SimpleNamespace(
            files=SimpleNamespace(upload=fake_upload, delete=fake_delete),
            models=SimpleNamespace(generate_content=fake_generate_content),
        )
    )
    monkeypatch.setattr(gemini_client, "get_ai", lambda: fake_ai)

    # 10.5 MB payload triggers Gemini Files API upload + guaranteed delete even when native model errors
    large_audio = b"RIFF" + b"\x00" * (10 * 1024 * 1024 + 512 * 1024)
    det_report = {
        "overallScore": 82.0,
        "dimensions": {"contentAccuracy": 85.0, "pronunciation": 80.0, "fluency": 82.0, "prosody": 80.0},
        "metrics": {"speechRateValue": 130.0, "targetRateValue": 135.0, "omittedCount": 1, "substitutedCount": 0},
        "targetText": "Shadowing practice sentence.",
        "recognizedText": "Shadowing practice.",
        "wordDiff": [{"word": "sentence", "expectedWord": "sentence", "status": "omitted"}],
    }

    res = await gemini_client.generate_tiered_shadowing_coaching(
        det_report=det_report,
        audio_bytes=large_audio,
        audio_mime_type="audio/webm",
        language="en",
        mode="listen_repeat",
        duration_sec=120.0,
        ui_locale="zh-Hant",
    )
    assert uploaded_calls == ["audio/webm"]
    assert deleted_names == ["files/f1"]
    assert res["tier"] == "telemetry"
    assert res["coachingSourcePrefix"] == "gemini_telemetry_fallback"
    assert "自動切換為快速聲學指標指導" in res["fallbackNotice"]
    assert res["coaching"]["encouragement"] == "Fallback worked cleanly."


def test_banded_dp_stress_alignment_over_250k_cells():
    """Verifies banded DP handles >520 token transcripts (>270k cells, >410 edits) smoothly."""
    target_words = [f"word{i}" for i in range(520)]
    # Introduce 420 substitutions so Myers (max_edits=400) returns None and banded DP runs
    spoken_words = [
        f"alt{i}" if (i % 5 != 0) else f"word{i}"
        for i in range(520)
    ]
    target_text = " ".join(target_words)
    spoken_text = " ".join(spoken_words)

    diff = whisper_tools.compute_deterministic_word_diff(
        target_text, spoken_text, "en", ui_locale="zh-Hans"
    )
    assert diff["targetTokenCount"] == 520
    assert diff["spokenTokenCount"] == 520
    assert diff["matchedCount"] == 104
    assert diff["substitutedCount"] == 416
    assert any("原本应为" in str(item.get("explanation", "")) for item in diff["baselineWordDiff"])


@pytest.mark.asyncio
async def test_gemini_503_unavailable_not_misclassified_as_private_youtube(monkeypatch):
    """503 UNAVAILABLE high-demand errors must raise 503 GeminiApiError, not private-video 400."""

    async def fail_503():
        raise RuntimeError(
            "503 UNAVAILABLE. {'error': {'code': 503, 'message': 'This model is currently experiencing high demand.', 'status': 'UNAVAILABLE'}}"
        )

    with pytest.raises(gemini_client.GeminiApiError) as exc_info:
        await gemini_client.with_gemini_retry(fail_503, max_attempts=1, base_delay_sec=0.01)

    assert not isinstance(exc_info.value, gemini_client.GeminiYouTubeError)
    assert exc_info.value.status_code == 503
    assert "high demand" in str(exc_info.value).lower()
    assert "private" not in str(exc_info.value).lower()

    async def fail_private():
        raise RuntimeError("400 INVALID_ARGUMENT: private video cannot be accessed")

    with pytest.raises(gemini_client.GeminiYouTubeError) as yt_exc:
        await gemini_client.with_gemini_retry(fail_private, max_attempts=1, base_delay_sec=0.01)
    assert yt_exc.value.status_code == 400


@pytest.mark.asyncio
async def test_youtube_transcription_surfaces_503_without_flash_lite_hallucination(monkeypatch):
    """If gemini-4-hydrogen hits 503 UNAVAILABLE, YouTube ingestion raises 503 instead of hallucinating via Flash Lite."""
    called_models: list[str] = []

    async def fake_generate_content(*, model: str, contents: Any, config: Any) -> Any:
        called_models.append(model)
        raise RuntimeError("503 UNAVAILABLE high demand")

    async def fake_sleep(_sec: float) -> None:
        return None

    fake_ai = SimpleNamespace(
        aio=SimpleNamespace(
            models=SimpleNamespace(generate_content=fake_generate_content),
        )
    )
    monkeypatch.setattr(gemini_client, "get_ai", lambda: fake_ai)
    monkeypatch.setattr(gemini_client.asyncio, "sleep", fake_sleep)

    with pytest.raises(gemini_client.GeminiApiError) as exc_info:
        await gemini_client.generate_youtube_shadowing_material(
            video_id="rgbqwEyKmm8",
            preferred_language="ja",
            thinking_level="high",
            title="Test JA Video",
            channel="Test Channel",
        )
    assert exc_info.value.status_code == 503
    assert all(m == "gemini-4-hydrogen" for m in called_models)
    assert "gemini-3.1-flash-lite" not in called_models
