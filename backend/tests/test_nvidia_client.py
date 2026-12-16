import grpc
import pytest

import nvidia_client as nc


class _RpcError(grpc.RpcError):
    def __init__(self, code, details):
        self._code, self._details = code, details

    def code(self):
        return self._code

    def details(self):
        return self._details


@pytest.mark.parametrize(
    ("code", "expected"),
    [
        (grpc.StatusCode.NOT_FOUND, "not available for this API key"),
        (grpc.StatusCode.UNAUTHENTICATED, "rejected the API key"),
        (grpc.StatusCode.UNAVAILABLE, "busy or unreachable"),
        (grpc.StatusCode.RESOURCE_EXHAUSTED, "rate limit"),
    ],
)
def test_friendly_error_hides_raw_grpc(code, expected):
    err = nc._friendly_error("Speech recognition", _RpcError(code, "Function 'abc': Not found for account 'xyz'"))
    assert expected in err.message
    assert "account" not in err.message
    assert str(err) == err.message


def test_language_maps():
    assert nc._to_tts_locale("es") == "es-US"
    assert nc._to_tts_locale("hi") == "hi-IN"
    assert nc._NMT_LANG["es"] == "es-US"


@pytest.mark.asyncio
async def test_discovery_matches_exact_names(monkeypatch):
    catalog = {
        "functions": [
            {"id": "multi", "name": "ai-magpie-tts-multilingual", "status": "ACTIVE"},
            {"id": "zs", "name": "ai-magpie-tts-zeroshot", "status": "ACTIVE"},
            {"id": "wh-old", "name": "ai-whisper-large-v3", "status": "INACTIVE"},
            {"id": "wh", "name": "ai-whisper-large-v3", "status": "ACTIVE"},
            {"id": "bnr", "name": "ai-bnr", "status": "ACTIVE"},
            {"id": "nmt4b", "name": "ai-riva-translate-4b-instruct-v2", "status": "ACTIVE"},
            {"id": "nmt", "name": "ai-riva-translate-1_6b", "status": "ACTIVE"},
        ]
    }

    class _Resp:
        def raise_for_status(self):
            pass

        def json(self):
            return catalog

    class _Client:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def get(self, *a, **k):
            return _Resp()

    monkeypatch.setattr(nc.httpx, "AsyncClient", _Client)
    for key in ("asr_function_id", "tts_function_id", "bnr_function_id", "nmt_function_id"):
        monkeypatch.setattr(nc.settings, key, "")
    client = nc.NvidiaClient()
    await client.resolve_function_ids()
    assert client._asr_function_id == "wh"
    assert client._tts_function_id == "zs"
    assert client._bnr_function_id == "bnr"
    assert client._nmt_function_id == "nmt"


@pytest.mark.asyncio
async def test_translate_text_skips_same_language():
    client = nc.NvidiaClient()
    assert await client.translate_text("hello", "en", "en") == "hello"


def _tone_with_gaps(rate, segments):
    """segments: list of (seconds, loud: bool) → 16-bit mono PCM bytes."""
    import array
    import math
    out = array.array("h")
    for secs, loud in segments:
        n = int(secs * rate)
        if loud:
            out.extend(int(8000 * math.sin(2 * math.pi * 220 * i / rate)) for i in range(n))
        else:
            out.extend([0] * n)
    return out.tobytes()


def test_short_audio_is_not_split():
    from nvidia_client import _split_pcm_on_silence
    pcm = _tone_with_gaps(16000, [(10, True)])
    assert _split_pcm_on_silence(pcm, 16000) == [pcm]


def test_long_audio_splits_at_silence_and_loses_nothing():
    from nvidia_client import _split_pcm_on_silence
    rate = 16000
    # speech 22s, pause 0.5s, speech 22s, pause 0.5s, speech 10s  (55s total)
    pcm = _tone_with_gaps(rate, [(22, True), (0.5, False), (22, True), (0.5, False), (10, True)])
    chunks = _split_pcm_on_silence(pcm, rate, max_secs=25.0)
    assert b"".join(chunks) == pcm                     # nothing dropped or duplicated
    assert all(len(c) / 2 / rate <= 25.0 for c in chunks)
    assert len(chunks) == 3
    # each cut lands inside a pause, not mid-"word"
    cut1 = len(chunks[0]) // 2 / rate
    cut2 = (len(chunks[0]) + len(chunks[1])) // 2 / rate
    assert 22.0 <= cut1 <= 22.5 and 44.5 <= cut2 <= 45.0


def test_long_audio_without_pauses_still_splits_under_the_limit():
    from nvidia_client import _split_pcm_on_silence
    pcm = _tone_with_gaps(16000, [(70, True)])
    chunks = _split_pcm_on_silence(pcm, 16000, max_secs=25.0)
    assert b"".join(chunks) == pcm and all(len(c) / 2 / 16000 <= 25.0 for c in chunks)


@pytest.mark.asyncio
async def test_hindi_is_retranscribed_in_short_pieces(monkeypatch):
    """Hosted Whisper stops after ~20 Devanagari words per window. A long piece
    that comes back in Hindi must be re-split into <= 6 s pieces."""
    import nvidia_client as nc
    rate = 16000
    pcm = _tone_with_gaps(rate, [(5, True), (0.3, False), (5, True), (0.3, False), (4, True)])  # 14.6 s
    seen = []

    async def fake_pcm(self, chunk, sample_rate, language, translate):
        secs = len(chunk) / 2 / sample_rate
        seen.append(round(secs, 1))
        if secs <= nc.HINDI_CHUNK_SECS:
            assert language == "hi"  # re-runs pin the language (auto-detect said Urdu)
        return "नमस्ते दुनिया" if secs <= nc.HINDI_CHUNK_SECS else "नमस्ते"  # long window = truncated

    monkeypatch.setattr(nc.NvidiaClient, "_whisper_pcm", fake_pcm)
    import io
    import wave
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    text = await nc.NvidiaClient()._whisper(buf.getvalue(), "multi", translate=False)
    assert seen[0] > nc.HINDI_CHUNK_SECS            # first try: whole clip
    assert all(s <= nc.HINDI_CHUNK_SECS for s in seen[1:]) and len(seen) >= 4
    assert text == " ".join(["नमस्ते दुनिया"] * (len(seen) - 1))


@pytest.mark.asyncio
async def test_latin_text_is_not_retranscribed(monkeypatch):
    import io
    import wave

    import nvidia_client as nc
    calls = []

    async def fake_pcm(self, chunk, sample_rate, language, translate):
        calls.append(1)
        return "hello world"

    monkeypatch.setattr(nc.NvidiaClient, "_whisper_pcm", fake_pcm)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(_tone_with_gaps(16000, [(14, True)]))
    assert await nc.NvidiaClient()._whisper(buf.getvalue(), "multi", translate=False) == "hello world"
    assert len(calls) == 1


def test_message_too_large_is_not_called_a_rate_limit():
    # gRPC reports an oversized response with the same code as a quota error.
    exc = _RpcError(grpc.StatusCode.RESOURCE_EXHAUSTED, "CLIENT: Received message larger than max (5358842 vs. 4194304)")
    err = nc._friendly_error("Voice cloning", exc)
    assert "rate limit" not in err.message
    assert "too large" in err.message


def test_grpc_channels_accept_long_audio(monkeypatch):
    # 4 MB (the gRPC default) is only ~44 s of 48 kHz speech; the 5000-char
    # TTS limit can produce several minutes.
    seen = {}

    class FakeAuth:
        def __init__(self, **kwargs):
            seen.update(kwargs)

    monkeypatch.setattr(nc.riva.client, "Auth", FakeAuth)
    nc.NvidiaClient()._get_auth("fid")
    opts = dict(seen["options"])
    assert opts["grpc.max_receive_message_length"] >= 64 * 1024 * 1024
    assert nc.GRPC_CHANNEL_OPTIONS == seen["options"]
