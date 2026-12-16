import wave
import io
import pytest
from httpx import AsyncClient, ASGITransport
from main import app


def sample_wav(duration_secs: float = 1.0, sample_rate: int = 16000) -> bytes:
    """Generate a simple WAV file with silence for testing."""
    num_samples = int(sample_rate * duration_secs)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sample_rate)
        w.writeframes(b"\x00\x00" * num_samples)
    return buf.getvalue()


@pytest.fixture
def sample_wav_1s() -> bytes:
    return sample_wav(1.0)


@pytest.fixture
def sample_wav_20s() -> bytes:
    return sample_wav(20.0)


@pytest.fixture
async def async_client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


class FakeNvidiaClient:
    """Records calls; returns canned outputs. Never touches the network."""

    def __init__(self):
        self.calls: list[tuple] = []
        self.fail_on: set[str] = set()
        self.voice_audio_seen: list[bytes] = []  # sample audio passed to tts_clone

    def _maybe_fail(self, name):
        if name in self.fail_on:
            from nvidia_client import NvidiaAPIError
            raise NvidiaAPIError(502, f"{name} exploded")

    async def bnr_denoise(self, audio: bytes) -> bytes:
        self.calls.append(("bnr_denoise", audio))
        self._maybe_fail("bnr_denoise")
        return sample_wav(0.5, 48000)

    async def asr_transcribe(self, audio: bytes, language: str = "multi") -> str:
        self.calls.append(("asr_transcribe", audio))
        self._maybe_fail("asr_transcribe")
        return "hello world"

    async def asr_translate(self, audio: bytes, target_language: str = "en", transcript=None):
        self.calls.append(("asr_translate", audio, target_language, transcript))
        self._maybe_fail("asr_translate")
        return (transcript or "hello world"), f"[{target_language}] hello world"

    async def tts_clone(self, voice_audio: bytes, text: str, language: str = "en") -> bytes:
        self.calls.append(("tts_clone", text, language))
        self.voice_audio_seen.append(voice_audio)
        self._maybe_fail("tts_clone")
        return sample_wav(0.5, 48000)


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path, monkeypatch):
    """Keep every test out of the real uploads/ and data/ folders."""
    from config import settings
    import routers.library as library
    import services.storage as storage

    monkeypatch.setattr(settings, "storage_dir", str(tmp_path / "uploads"))
    monkeypatch.setattr(library, "META_FILE_VOICES", tmp_path / "data" / "voices_meta.json")
    monkeypatch.setattr(storage, "CLIPS_META_FILE", tmp_path / "data" / "clips_meta.json")
    for sub in ("voices", "clips", "recordings"):
        (tmp_path / "uploads" / sub).mkdir(parents=True)
    return tmp_path


@pytest.fixture(autouse=True)
def fake_nvidia(monkeypatch):
    """Swap the NIM client everywhere it was imported."""
    import routers.asr
    import routers.cleanup
    import routers.studio
    import routers.tts

    fake = FakeNvidiaClient()
    for mod in (routers.asr, routers.cleanup, routers.studio, routers.tts):
        monkeypatch.setattr(mod, "nvidia_client", fake)
    return fake
