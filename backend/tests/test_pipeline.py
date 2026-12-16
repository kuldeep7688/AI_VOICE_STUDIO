import asyncio

import pytest

from job_manager import job_manager


async def _wait(async_client, job_id, timeout=5.0):
    deadline = asyncio.get_event_loop().time() + timeout
    while True:
        job = (await async_client.get(f"/api/jobs/{job_id}")).json()
        if job["status"] in ("done", "failed"):
            return job
        if asyncio.get_event_loop().time() > deadline:
            raise AssertionError(f"job {job_id} stuck: {job}")
        await asyncio.sleep(0.01)


async def _save_voice(async_client, wav):
    resp = await async_client.post(
        "/api/voices", files={"audio": ("v.wav", wav, "audio/wav")}, data={"name": "V"}
    )
    return resp.json()["id"]


async def _run(async_client, wav, steps, **form):
    resp = await async_client.post(
        "/api/studio/pipeline",
        files={"audio": ("r.wav", wav, "audio/wav")},
        data={"steps": steps, **form},
    )
    assert resp.status_code == 200
    return await _wait(async_client, resp.json()["job_id"])


@pytest.mark.asyncio
async def test_transcribe_reads_original_audio_not_cleaned(async_client, sample_wav_1s, fake_nvidia):
    job = await _run(async_client, sample_wav_1s, "clean,transcribe")
    assert job["status"] == "done"
    asr_call = next(c for c in fake_nvidia.calls if c[0] == "asr_transcribe")
    assert asr_call[1] == sample_wav_1s
    assert job["result"]["text"] == "hello world"
    assert job["result"]["audio_url"].startswith("/audio/clips/")


@pytest.mark.asyncio
async def test_translate_reuses_transcript(async_client, sample_wav_1s, fake_nvidia):
    job = await _run(async_client, sample_wav_1s, "transcribe,translate", target_language="fr")
    assert job["status"] == "done"
    call = next(c for c in fake_nvidia.calls if c[0] == "asr_translate")
    assert call[2] == "fr" and call[3] == "hello world"
    assert job["result"]["translated_text"] == "[fr] hello world"


@pytest.mark.asyncio
async def test_revoice_speaks_translation_in_target_language(async_client, sample_wav_1s, fake_nvidia):
    voice_id = await _save_voice(async_client, sample_wav_1s)
    job = await _run(
        async_client, sample_wav_1s, "transcribe,translate,revoice", target_language="de", voice_id=voice_id
    )
    assert job["status"] == "done"
    tts = next(c for c in fake_nvidia.calls if c[0] == "tts_clone")
    assert tts[1] == "[de] hello world" and tts[2] == "de"


@pytest.mark.asyncio
async def test_failed_step_keeps_earlier_results(async_client, sample_wav_1s, fake_nvidia):
    fake_nvidia.fail_on.add("asr_transcribe")
    job = await _run(async_client, sample_wav_1s, "clean,transcribe")
    assert job["status"] == "failed"
    assert job["error"]["stage"] == "transcribe"
    assert job["error"]["message"] == "asr_transcribe exploded"
    assert job["result"]["audio_url"].startswith("/audio/clips/")
    assert job["steps_completed"] == 1


@pytest.mark.asyncio
async def test_revoice_without_voice_fails_clearly(async_client, sample_wav_1s):
    job = await _run(async_client, sample_wav_1s, "transcribe,revoice")
    assert job["status"] == "failed"
    assert "voice" in job["error"]["message"].lower()


@pytest.mark.asyncio
async def test_tts_clone_passes_language(async_client, sample_wav_1s, fake_nvidia):
    voice_id = await _save_voice(async_client, sample_wav_1s)
    resp = await async_client.post(
        "/api/tts/clone", json={"voice_id": voice_id, "text": "Bonjour", "language": "fr"}
    )
    job = await _wait(async_client, resp.json()["job_id"])
    assert job["status"] == "done"
    assert ("tts_clone", "Bonjour", "fr") in fake_nvidia.calls


@pytest.mark.asyncio
async def test_tests_do_not_touch_real_library(async_client, sample_wav_1s, isolated_storage):
    await _save_voice(async_client, sample_wav_1s)
    saved = list((isolated_storage / "uploads" / "voices").iterdir())
    assert len(saved) == 1


def test_job_manager_is_shared():
    # Guards the assumption the polling helper relies on.
    from routers import studio
    assert studio.job_manager is job_manager


@pytest.mark.asyncio
async def test_steps_run_in_pipeline_order_whatever_the_request_order(async_client, sample_wav_1s, fake_nvidia):
    voice_id = await _save_voice(async_client, sample_wav_1s)
    job = await _run(async_client, sample_wav_1s, "revoice,transcribe,revoice", voice_id=voice_id)
    assert job["status"] == "done", job["error"]
    assert job["total_steps"] == 2  # duplicate collapsed
    names = [c[0] for c in fake_nvidia.calls]
    assert names.index("asr_transcribe") < names.index("tts_clone")


@pytest.mark.parametrize("steps", ["dance", "clean,dance", "", " , "])
@pytest.mark.asyncio
async def test_unknown_or_missing_steps_are_400_not_500(async_client, sample_wav_1s, steps):
    resp = await async_client.post(
        "/api/studio/pipeline", files={"audio": ("r.wav", sample_wav_1s, "audio/wav")}, data={"steps": steps}
    )
    # "" is rejected by FastAPI's required-form check (422); everything else by us (400).
    assert resp.status_code in (400, 422)
    if resp.status_code == 400:
        assert "Valid steps" in resp.json()["detail"] or "at least one step" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_unsupported_target_language_is_400(async_client, sample_wav_1s):
    resp = await async_client.post(
        "/api/studio/pipeline",
        files={"audio": ("r.wav", sample_wav_1s, "audio/wav")},
        data={"steps": "translate", "target_language": "xx"},
    )
    assert resp.status_code == 400
    assert "en, fr, es, de, hi" in resp.json()["detail"]
