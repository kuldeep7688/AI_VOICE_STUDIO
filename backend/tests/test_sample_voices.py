import json
import wave
from pathlib import Path

import pytest

SAMPLES = Path(__file__).resolve().parent.parent / "sample_voices"
MANIFEST = json.loads((SAMPLES / "manifest.json").read_text())["voices"]


def test_manifest_files_are_valid_short_mono_wavs_with_credits():
    assert len(MANIFEST) == 5
    for v in MANIFEST:
        with wave.open(str(SAMPLES / v["file"])) as w:
            secs = w.getnframes() / w.getframerate()
            assert (w.getnchannels(), w.getsampwidth()) == (1, 2)
        assert 7 <= secs <= 10, v["file"]
        assert abs(secs - v["duration_secs"]) < 0.05
        assert v["id"].startswith("sample-")
        assert v["license"] == "CC BY 4.0" and v["license_url"].startswith("https://creativecommons.org/")
        assert v["source"]["url"].startswith("https://www.openslr.org/")
        assert "CC BY 4.0" in v["attribution"]


@pytest.mark.asyncio
async def test_samples_listed_first_and_marked_builtin(async_client, sample_wav_1s):
    await async_client.post("/api/voices", files={"audio": ("t.wav", sample_wav_1s, "audio/wav")}, data={"name": "Mine"})
    voices = (await async_client.get("/api/voices")).json()["voices"]
    assert [v["id"] for v in voices[:5]] == [v["id"] for v in MANIFEST]
    for v in voices[:5]:
        assert v["builtin"] is True
        assert v["audio_url"].startswith("/audio/samples/")
        assert "CC BY 4.0" in v["attribution"]
    mine = voices[5]
    assert mine["name"] == "Mine" and mine["builtin"] is False
    assert mine["audio_url"] == f"/audio/voices/{mine['filename']}"


@pytest.mark.asyncio
async def test_sample_audio_is_served(async_client):
    voices = (await async_client.get("/api/voices")).json()["voices"]
    resp = await async_client.get(voices[0]["audio_url"])
    assert resp.status_code == 200
    assert resp.content[:4] == b"RIFF"


@pytest.mark.asyncio
async def test_clone_with_sample_voice_uses_its_audio(async_client, fake_nvidia):
    import asyncio

    resp = await async_client.post("/api/tts/clone", json={"voice_id": "sample-fr-female", "text": "Bonjour", "language": "fr"})
    job_id = resp.json()["job_id"]
    for _ in range(50):
        job = (await async_client.get(f"/api/jobs/{job_id}")).json()
        if job["status"] in ("done", "failed"):
            break
        await asyncio.sleep(0.02)
    assert job["status"] == "done", job
    assert fake_nvidia.voice_audio_seen[-1] == (SAMPLES / "fr-female.wav").read_bytes()


@pytest.mark.asyncio
async def test_pipeline_revoice_with_sample_voice(async_client, sample_wav_1s, fake_nvidia):
    import asyncio

    resp = await async_client.post(
        "/api/studio/pipeline",
        files={"audio": ("t.wav", sample_wav_1s, "audio/wav")},
        data={"steps": "transcribe,revoice", "voice_id": "sample-en-male"},
    )
    job_id = resp.json()["job_id"]
    for _ in range(50):
        job = (await async_client.get(f"/api/jobs/{job_id}")).json()
        if job["status"] in ("done", "failed"):
            break
        await asyncio.sleep(0.02)
    assert job["status"] == "done", job
    assert fake_nvidia.voice_audio_seen[-1] == (SAMPLES / "en-male.wav").read_bytes()


@pytest.mark.asyncio
async def test_samples_cannot_be_deleted_or_renamed(async_client):
    assert (await async_client.delete("/api/voices/sample-en-female")).status_code == 403
    resp = await async_client.patch("/api/voices/sample-en-female", json={"name": "Mine now"})
    assert resp.status_code == 403
    assert "sample" in resp.json()["detail"].lower()
    assert (SAMPLES / "en-female.wav").exists()
    names = [v["name"] for v in (await async_client.get("/api/voices")).json()["voices"]]
    assert "Sample · English (female)" in names
