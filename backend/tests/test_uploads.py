


"""Every upload endpoint rejects bad audio with a clear 4xx before a job starts."""
import array
import io
import wave

import pytest

from config import settings
from services.audio_service import convert_to_mono_wav


async def _user_voices(client):
    """The user's own voices (built-in samples are always listed first)."""
    return [v for v in (await client.get("/api/voices")).json()["voices"] if not v["builtin"]]


ENDPOINTS = [
    ("/api/asr", {}),
    ("/api/asr/translate", {"target_language": "fr"}),
    ("/api/clean", {}),
    ("/api/studio/pipeline", {"steps": "clean"}),
    ("/api/voices", {"name": "x"}),
]


def _wav(frames: bytes, channels=1, width=2, rate=16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(width)
        w.setframerate(rate)
        w.writeframes(frames)
    return buf.getvalue()


@pytest.mark.parametrize("path,data", ENDPOINTS)
@pytest.mark.asyncio
async def test_non_audio_is_400(async_client, path, data):
    resp = await async_client.post(path, files={"audio": ("a.wav", b"not audio" * 50, "audio/wav")}, data=data)
    assert resp.status_code == 400
    assert "WAV" in resp.json()["detail"]


@pytest.mark.parametrize("path,data", ENDPOINTS)
@pytest.mark.asyncio
async def test_oversized_upload_is_413(async_client, monkeypatch, sample_wav_1s, path, data):
    monkeypatch.setattr(settings, "max_upload_size_bytes", 1000)
    resp = await async_client.post(path, files={"audio": ("a.wav", sample_wav_1s, "audio/wav")}, data=data)
    assert resp.status_code == 413
    assert "limit" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_voice_sample_over_15s_is_400_and_not_saved(async_client, sample_wav_20s, isolated_storage):
    resp = await async_client.post("/api/voices", files={"audio": ("a.wav", sample_wav_20s, "audio/wav")},
                                   data={"name": "long"})
    assert resp.status_code == 400
    assert "too long" in resp.json()["detail"].lower()
    assert (await _user_voices(async_client)) == []


@pytest.mark.asyncio
async def test_long_recording_is_accepted_for_asr(async_client, sample_wav_20s):
    resp = await async_client.post("/api/asr", files={"audio": ("a.wav", sample_wav_20s, "audio/wav")})
    assert resp.status_code == 200


def test_stereo_is_averaged_to_mono_frame_by_frame():
    left, right = [1000, 2000, -3000], [3000, 0, -1000]
    inter = array.array("h", [v for pair in zip(left, right, strict=True) for v in pair]).tobytes()
    out = convert_to_mono_wav(_wav(inter, channels=2))
    with wave.open(io.BytesIO(out)) as w:
        assert w.getnchannels() == 1 and w.getsampwidth() == 2 and w.getnframes() == 3
        assert list(array.array("h", w.readframes(3))) == [2000, 1000, -2000]


def test_mono_16bit_is_returned_unchanged(sample_wav_1s):
    assert convert_to_mono_wav(sample_wav_1s) is sample_wav_1s


def test_24bit_is_rejected_with_a_clear_reason():
    from services.audio_service import AudioValidationError
    with pytest.raises(AudioValidationError, match="16-bit"):
        convert_to_mono_wav(_wav(b"\x00" * 300, width=3))
