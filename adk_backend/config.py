import os
import re
import uuid
from pathlib import Path

from dotenv import load_dotenv

# Resolve project root relatively from adk_backend/config.py
BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent

# Load .env files if present (backend directory first, then project root)
load_dotenv(BACKEND_DIR / ".env")
load_dotenv(PROJECT_ROOT / ".env")

VALID_GEMINI_MODEL_RE = re.compile(r"^gemini-[a-z0-9._-]{3,64}$", re.IGNORECASE)


def sanitize_model_id(raw: str | None, fallback: str) -> str:
    """Validates a Gemini model ID override from env, falling back safely."""
    trimmed = (raw or "").strip()
    if not trimmed or not VALID_GEMINI_MODEL_RE.fullmatch(trimmed):
        return fallback
    return trimmed


def resolve_project_path(raw_path: str | Path, default_base: Path = PROJECT_ROOT) -> Path:
    """Resolves a relative path against PROJECT_ROOT so external CWDs work reliably."""
    p = Path(raw_path)
    return p if p.is_absolute() else (default_base / p).resolve()


# Local AI Server Endpoints
LLAMA_SERVER_URL = os.getenv("LLAMA_SERVER_URL", "http://127.0.0.1:8080/v1")
WHISPER_SERVER_URL = os.getenv("WHISPER_SERVER_URL", "http://127.0.0.1:8081")
LLAMA_MODEL_NAME = os.getenv("LLAMA_MODEL_NAME", "qwen3.5-9b")

# Verified Google Gemini Cloud 6-Model Routing Constants
GEMINI_HYDROGEN_MODEL = sanitize_model_id(
    os.getenv("GEMINI_HYDROGEN_MODEL"), "gemini-4-hydrogen"
)
GEMINI_LIVE_MODEL = sanitize_model_id(
    os.getenv("GEMINI_LIVE_MODEL"), "gemini-3.5-transcribe-live"
)
GEMINI_TRANSCRIBE_MODEL = sanitize_model_id(
    os.getenv("GEMINI_TRANSCRIBE_MODEL"), "gemini-3.5-transcribe"
)
_raw_flash_lite = sanitize_model_id(
    os.getenv("GEMINI_FLASH_LITE_MODEL"), "gemini-3.1-flash-lite"
)
GEMINI_FLASH_LITE_MODEL = (
    "gemini-3.1-flash-lite"
    if _raw_flash_lite.lower() == "gemini-3.5-flash-lite"
    else _raw_flash_lite
)
GEMINI_TTS_MODEL = sanitize_model_id(
    os.getenv("GEMINI_TTS_MODEL"), "gemini-3.8-flash-lite-tts"
)
DEFAULT_YOUTUBE_THINKING_LEVEL = (
    "high"
    if os.getenv("GEMINI_YOUTUBE_THINKING_LEVEL", "medium").strip().lower() == "high"
    else "medium"
)


def get_gemini_models_config() -> dict[str, str]:
    """Returns the active 6-role Gemini Cloud model routing map."""
    return {
        "youtube": GEMINI_HYDROGEN_MODEL,
        "liveAsr": GEMINI_LIVE_MODEL,
        "coaching": GEMINI_HYDROGEN_MODEL,
        "dictionary": GEMINI_FLASH_LITE_MODEL,
        "transcribe": GEMINI_TRANSCRIBE_MODEL,
        "tts": GEMINI_TTS_MODEL,
    }


# HTTP Ports
API_PORT = int(os.getenv("API_PORT", "3000"))
FRONTEND_DEV_PORT = int(os.getenv("FRONTEND_DEV_PORT", "5173"))

# Relative Model Paths
MODELS_DIR = resolve_project_path(os.getenv("ECHOLEARNING_MODELS_DIR", str(PROJECT_ROOT / "models")))
MODEL_MANIFEST_PATH = MODELS_DIR / "manifest.json"
LLAMA_MODEL_PATH = resolve_project_path(
    os.getenv("LLAMA_MODEL_PATH", str(MODELS_DIR / "Qwen3.5-9B-Q6_K.gguf"))
)
WHISPER_MODEL_PATH = resolve_project_path(
    os.getenv("WHISPER_MODEL_PATH", str(MODELS_DIR / "ggml-large-v3-turbo.bin"))
)

# Runtime & Durable Storage Paths
PIDS_DIR = PROJECT_ROOT / ".pids"
LOGS_DIR = PROJECT_ROOT / "logs"
TEMP_AUDIO_DIR = BACKEND_DIR / ".tmp_audio"
TEMP_AUDIO_DIR.mkdir(parents=True, exist_ok=True)


def get_data_dir() -> Path:
    """Returns the durable data directory (overrideable via ECHOLEARNING_DATA_DIR)."""
    raw = os.getenv("ECHOLEARNING_DATA_DIR")
    if raw:
        return resolve_project_path(raw)
    return PROJECT_ROOT / "data"


def get_db_path() -> Path:
    """Returns the SQLite database path (overrideable via ECHOLEARNING_DB_PATH for tests)."""
    raw = os.getenv("ECHOLEARNING_DB_PATH")
    if raw:
        return resolve_project_path(raw)
    return get_data_dir() / "echolearning.sqlite3"


def get_audio_dir() -> Path:
    """Returns the durable local audio directory (overrideable via ECHOLEARNING_AUDIO_DIR)."""
    raw = os.getenv("ECHOLEARNING_AUDIO_DIR")
    if raw:
        return resolve_project_path(raw)
    return get_data_dir() / "audio"


def get_gemini_key_path() -> Path:
    """Returns the path to the 0600-protected saved Gemini API key file."""
    return get_data_dir() / ".gemini_api_key"


def _read_saved_gemini_key() -> str:
    key_path = get_gemini_key_path()
    if key_path.is_file():
        try:
            content = key_path.read_text(encoding="utf-8").strip()
            if content:
                return content.splitlines()[0].strip()
        except OSError:
            return ""
    return ""


def get_gemini_api_key() -> str:
    """Resolves the Gemini API key: saved data/.gemini_api_key first, then env override."""
    saved = _read_saved_gemini_key()
    if saved:
        return saved
    return (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()


def is_gemini_configured() -> bool:
    """Returns True when a Gemini API key is available from file or env."""
    return bool(get_gemini_api_key())


def mask_gemini_api_key(key: str | None) -> str | None:
    """Masks a Gemini API key for safe display (e.g. AIza••••xxxx)."""
    clean = (key or "").strip()
    if not clean:
        return None
    if len(clean) >= 10:
        return f"{clean[:4]}••••{clean[-4:]}"
    return "••••"


def save_gemini_api_key(key: str) -> dict[str, object]:
    """Validates and atomically writes the Gemini API key with chmod 0o600."""
    clean = (key or "").strip()
    if not clean:
        raise ValueError("Gemini API key cannot be empty.")
    if not clean.isascii() or any(ch.isspace() for ch in clean):
        raise ValueError("Gemini API key must contain only non-whitespace ASCII characters.")
    if len(clean) < 20 or len(clean) > 256:
        raise ValueError("Gemini API key length must be between 20 and 256 characters.")

    key_path = get_gemini_key_path()
    key_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = key_path.parent / f".gemini_api_key.{uuid.uuid4().hex[:8]}.tmp"
    fd = os.open(str(tmp_path), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(clean + "\n")
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise
    os.chmod(tmp_path, 0o600)
    os.replace(tmp_path, key_path)
    os.chmod(key_path, 0o600)
    return get_gemini_key_status()


def clear_gemini_api_key() -> dict[str, object]:
    """Removes the saved data/.gemini_api_key file if present."""
    key_path = get_gemini_key_path()
    key_path.unlink(missing_ok=True)
    return get_gemini_key_status()


def get_gemini_key_status() -> dict[str, object]:
    """Returns safe non-secret Gemini key status without exposing raw keys."""
    saved = _read_saved_gemini_key()
    if saved:
        return {
            "configured": True,
            "mask": mask_gemini_api_key(saved),
            "source": "saved",
        }
    env_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    if env_key:
        return {
            "configured": True,
            "mask": mask_gemini_api_key(env_key),
            "source": "env",
        }
    return {
        "configured": False,
        "mask": None,
        "source": "none",
    }
