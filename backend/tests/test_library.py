import pytest

async def _user_voices(client):
    """The user's own voices (built-in samples are always listed first)."""
    return [v for v in (await client.get("/api/voices")).json()["voices"] if not v["builtin"]]


@pytest.mark.asyncio
async def test_save_voice(async_client, sample_wav_1s):
    resp = await async_client.post(
        "/api/voices",
        files={"audio": ("test.wav", sample_wav_1s, "audio/wav")},
        data={"name": "My Voice"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "My Voice"
    assert "id" in data
    assert data["duration_secs"] > 0


@pytest.mark.asyncio
async def test_list_voices(async_client, sample_wav_1s):
    await async_client.post(
        "/api/voices",
        files={"audio": ("test.wav", sample_wav_1s, "audio/wav")},
        data={"name": "Voice 1"},
    )
    resp = await async_client.get("/api/voices")
    assert resp.status_code == 200
    data = resp.json()
    assert "voices" in data
    assert len(data["voices"]) > 0


@pytest.mark.asyncio
async def test_delete_voice(async_client, sample_wav_1s):
    create = await async_client.post(
        "/api/voices",
        files={"audio": ("test.wav", sample_wav_1s, "audio/wav")},
        data={"name": "Delete Me"},
    )
    voice_id = create.json()["id"]
    resp = await async_client.delete(f"/api/voices/{voice_id}")
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_nonexistent_voice(async_client):
    resp = await async_client.delete("/api/voices/nonexistent")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_health_endpoint(async_client):
    resp = await async_client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_models_endpoint(async_client):
    resp = await async_client.get("/api/models")
    assert resp.status_code == 200
    models = resp.json()
    ids = [m["id"] for m in models]
    assert ids == ["magpie-tts-zeroshot", "whisper-large-v3", "riva-translate-1.6b", "bnr"]
    assert "canary-1b-asr" not in ids


async def _make_voice(client, wav, name="Original"):
    resp = await client.post("/api/voices", files={"audio": ("t.wav", wav, "audio/wav")}, data={"name": name})
    return resp.json()["id"]


@pytest.mark.asyncio
async def test_rename_voice(async_client, sample_wav_1s):
    vid = await _make_voice(async_client, sample_wav_1s)
    resp = await async_client.patch(f"/api/voices/{vid}", json={"name": "  Narrator  "})
    assert resp.status_code == 200
    assert resp.json()["name"] == "Narrator"  # trimmed
    assert resp.json()["id"] == vid
    listed = (await _user_voices(async_client))
    assert [v["name"] for v in listed if v["id"] == vid] == ["Narrator"]


@pytest.mark.asyncio
async def test_rename_keeps_audio_file_and_still_clones(async_client, sample_wav_1s):
    vid = await _make_voice(async_client, sample_wav_1s)
    before = (await _user_voices(async_client))[0]["filename"]
    await async_client.patch(f"/api/voices/{vid}", json={"name": "New"})
    after = (await _user_voices(async_client))[0]
    assert after["filename"] == before
    resp = await async_client.post("/api/tts/clone", json={"voice_id": vid, "text": "hi"})
    assert resp.status_code == 200


@pytest.mark.asyncio
@pytest.mark.parametrize("bad", ["", "   ", "x" * 101])
async def test_rename_rejects_blank_or_too_long(async_client, sample_wav_1s, bad):
    vid = await _make_voice(async_client, sample_wav_1s)
    resp = await async_client.patch(f"/api/voices/{vid}", json={"name": bad})
    assert resp.status_code == 400
    assert "name" in resp.json()["detail"].lower()
    listed = (await _user_voices(async_client))
    assert listed[0]["name"] == "Original"


@pytest.mark.asyncio
async def test_rename_unknown_voice_is_404(async_client):
    resp = await async_client.patch("/api/voices/nope", json={"name": "X"})
    assert resp.status_code == 404


@pytest.mark.asyncio
@pytest.mark.parametrize("bad", ["   ", "x" * 101])
async def test_save_voice_rejects_blank_or_too_long_name(async_client, sample_wav_1s, bad):
    resp = await async_client.post("/api/voices", files={"audio": ("t.wav", sample_wav_1s, "audio/wav")}, data={"name": bad})
    assert resp.status_code == 400
    assert (await _user_voices(async_client)) == []
