"""Built-in sample voices: short CC BY 4.0 clips shipped with the repo.

They live in backend/sample_voices/ (tracked in git, unlike uploads/), are
listed before the user's own voices, can be cloned like any voice, and are
read-only. manifest.json holds each clip's source and the attribution the
license requires.
"""
import json
import logging
from functools import lru_cache
from pathlib import Path
from typing import Optional

from models import VoiceResponse

logger = logging.getLogger(__name__)

SAMPLES_DIR = Path(__file__).resolve().parent.parent / "sample_voices"
AUDIO_PREFIX = "/audio/samples"


@lru_cache(maxsize=1)
def _manifest() -> dict:
    path = SAMPLES_DIR / "manifest.json"
    if not path.exists():
        logger.warning("No sample voices: %s missing", path)
        return {"created_at": "", "voices": []}
    return json.loads(path.read_text())


def sample_voices() -> list[dict]:
    return _manifest()["voices"]


def is_sample(voice_id: str) -> bool:
    return any(v["id"] == voice_id for v in sample_voices())


def sample_voice_path(voice_id: str) -> Optional[Path]:
    for v in sample_voices():
        if v["id"] == voice_id:
            path = SAMPLES_DIR / v["file"]
            return path if path.exists() else None
    return None


def sample_voice_responses() -> list[VoiceResponse]:
    created_at = _manifest()["created_at"]
    return [
        VoiceResponse(
            id=v["id"],
            name=v["name"],
            filename=v["file"],
            duration_secs=v["duration_secs"],
            created_at=created_at,
            audio_url=f"{AUDIO_PREFIX}/{v['file']}",
            builtin=True,
            attribution=v["attribution"],
        )
        for v in sample_voices()
    ]
