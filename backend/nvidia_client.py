import array
import asyncio
import io
import logging
import re
import tempfile
import time
import wave
from pathlib import Path

import grpc
import httpx
import riva.client
from google.protobuf import descriptor_pool as _descriptor_pool
from google.protobuf import runtime_version as _runtime_version
from google.protobuf.internal import builder as _builder

from config import settings

logger = logging.getLogger(__name__)

# Model choices (benchmarked 2026-12-15 against the live NVCF catalog — see
# docs/design-docs/architecture.md "Model selection"):
#   ASR        whisper-large-v3       most noise-robust, multilingual, auto language
#   Translate  whisper (→ English) + riva-translate-1.6b (English → target)
#   TTS clone  magpie-tts-zeroshot    only hosted model that accepts a voice prompt
#   Clean      bnr                    preserves words; studiovoice distorts speech
# Canary-1B (the original ASR/translate model) was retired from NVCF.

# App-level short codes (models.Language) → what each model expects.
# Magpie TTS: BCP-47 locales from its synthesis config.
_TTS_LOCALE = {"en": "en-US", "fr": "fr-FR", "es": "es-US", "de": "de-DE", "hi": "hi-IN"}
# riva-translate-1.6b: rejects bare "es" ("no valid model for en:es").
_NMT_LANG = {"en": "en", "fr": "fr", "es": "es-US", "de": "de", "hi": "hi"}
# Whisper: bare ISO codes, or "multi" to auto-detect the spoken language.
WHISPER_AUTO = "multi"


def _to_tts_locale(language: str) -> str:
    return _TTS_LOCALE.get(language, language)


def _grpc_details(exc: Exception) -> str:
    """Pull the human-readable part out of a grpc error, else str(exc)."""
    details = getattr(exc, "details", None)
    if callable(details):
        try:
            text = details()
            if text:
                return text
        except Exception:  # noqa: BLE001
            pass
    return str(exc)


# gRPC's default 4 MB receive limit is only ~44 s of 48 kHz mono speech, so a
# re-voice of a long recording failed. 64 MB covers the 5000-char TTS limit
# (a few minutes of audio) with plenty to spare.
GRPC_MAX_MESSAGE_BYTES = 64 * 1024 * 1024
GRPC_CHANNEL_OPTIONS = [
    ("grpc.max_receive_message_length", GRPC_MAX_MESSAGE_BYTES),
    ("grpc.max_send_message_length", GRPC_MAX_MESSAGE_BYTES),
]


def _friendly_error(service: str, exc: Exception) -> "NvidiaAPIError":
    """Map a raw gRPC failure to a short message the UI can show."""
    code = getattr(exc, "code", None)
    code_name = code().name if callable(code) else ""
    details = _grpc_details(exc)
    if code_name == "NOT_FOUND":
        msg = f"{service} model is not available for this API key (NVIDIA may have retired it)."
    elif code_name in ("UNAUTHENTICATED", "PERMISSION_DENIED"):
        msg = f"{service}: NVIDIA rejected the API key. Check NVIDIA_API_KEY in backend/.env."
    elif code_name in ("UNAVAILABLE", "DEADLINE_EXCEEDED"):
        msg = f"{service}: NVIDIA service is busy or unreachable. Try again in a moment."
    elif code_name == "RESOURCE_EXHAUSTED" and "larger than max" in details:
        # Same status code as a quota error, but it's our own size cap.
        msg = f"{service}: the result was too large to receive. Try a shorter recording or text."
    elif code_name == "RESOURCE_EXHAUSTED":
        msg = f"{service}: NVIDIA rate limit reached. Wait a bit and retry."
    elif code_name == "INVALID_ARGUMENT":
        msg = f"{service}: request rejected — {details[:200]}"
    else:
        msg = f"{service} failed: {details[:200]}"
    return NvidiaAPIError(502, msg)


_RUNTIME_VERSION_VALIDATED = False


def _ensure_bnr_proto():
    global _RUNTIME_VERSION_VALIDATED
    if _RUNTIME_VERSION_VALIDATED:
        return
    _runtime_version.ValidateProtobufRuntimeVersion(
        _runtime_version.Domain.PUBLIC, 5, 27, 2, "", "bnr.proto"
    )
    _RUNTIME_VERSION_VALIDATED = True


_BNR_DESCRIPTOR = _descriptor_pool.Default().AddSerializedFile(
    b"\n\tbnr.proto\x12\x12nvidia.ai4m.bnr.v1\"F\n\x12EnhanceAudioConfig\x12\x1c\n\x0fintensity_ratio\x18\x01 \x01(\x02H\x00\x88\x01\x01B\x12\n\x10_intensity_ratio\"|\n\x13EnhanceAudioRequest\x12\x1b\n\x11audio_stream_data\x18\x01 \x01(\x0cH\x00\x12\x38\n\x06config\x18\x02 \x01(\x0b\x32&.nvidia.ai4m.bnr.v1.EnhanceAudioConfigH\x00B\x0e\n\x0cstream_input\"~\n\x14EnhanceAudioResponse\x12\x1b\n\x11audio_stream_data\x18\x01 \x01(\x0cH\x00\x12\x38\n\x06config\x18\x02 \x01(\x0b\x32&.nvidia.ai4m.bnr.v1.EnhanceAudioConfigH\x00B\x0f\n\rstream_output2n\n\x03BNR\x12g\n\x0cEnhanceAudio\x12'.nvidia.ai4m.bnr.v1.EnhanceAudioRequest\x1a(.nvidia.ai4m.bnr.v1.EnhanceAudioResponse\"\x00(\x01\x30\x01b\x06proto3"
)

_bnr_globals = globals()
_builder.BuildMessageAndEnumDescriptors(_BNR_DESCRIPTOR, _bnr_globals)
_builder.BuildTopDescriptorsAndMessages(_BNR_DESCRIPTOR, "bnr_pb2", _bnr_globals)
_EnhanceAudioConfig = _bnr_globals["EnhanceAudioConfig"]
_EnhanceAudioRequest = _bnr_globals["EnhanceAudioRequest"]
_EnhanceAudioResponse = _bnr_globals["EnhanceAudioResponse"]
_ENHANCE_AUDIO_METHOD = "/nvidia.ai4m.bnr.v1.BNR/EnhanceAudio"


def _wav_pcm_and_rate(wav_bytes: bytes) -> tuple[bytes, int]:
    """Strip the RIFF/WAVE header and return (raw_pcm_frames, sample_rate).

    riva.client's offline_recognize expects raw PCM samples, not a WAV file —
    the ASR server errors on nothing but silently returns empty results if you
    feed it a full WAV (the header bytes get parsed as garbage lead-in audio).
    """
    with wave.open(io.BytesIO(wav_bytes), "rb") as w:
        sample_rate = w.getframerate()
        pcm = w.readframes(w.getnframes())
    return pcm, sample_rate


# Hosted Whisper cuts audio into 30 s windows itself and can drop the words
# that straddle a window edge (measured: a whole sentence lost at ~30 s). So we
# send <= 25 s pieces, each cut at the quietest point near the limit.
WHISPER_CHUNK_SECS = 25.0
# Whisper also has a fixed token budget per window, and Devanagari is
# token-hungry: hosted Whisper silently stops after ~20 Hindi words (measured:
# 14 s of Hindi speech came back cut off after 8 s). Hindi pieces are re-run
# in <= 6 s pieces.
HINDI_CHUNK_SECS = 6.0
_DEVANAGARI = re.compile(r"[\u0900-\u097F]")


def _split_pcm_on_silence(
    pcm: bytes, sample_rate: int, max_secs: float = WHISPER_CHUNK_SECS, search_secs: float = 6.0
) -> list[bytes]:
    """Split 16-bit mono PCM into pieces of at most max_secs, cutting at pauses.

    For each cut we look at the last `search_secs` before the limit and pick the
    20 ms frame with the least energy. The pieces concatenate back to `pcm`.
    """
    samples = array.array("h", pcm[: len(pcm) - len(pcm) % 2])
    total = len(samples)
    max_n = int(max_secs * sample_rate)
    if total <= max_n:
        return [pcm]
    frame = max(1, int(0.02 * sample_rate))
    search = min(int(search_secs * sample_rate), max_n - frame)
    chunks, start = [], 0
    while total - start > max_n:
        lo, hi = start + max_n - search, start + max_n - frame
        best, best_energy = hi, None
        for f in range(lo, hi + 1, frame):
            energy = sum(abs(x) for x in samples[f : f + frame])
            if best_energy is None or energy < best_energy:
                best, best_energy = f + frame // 2, energy
        best = min(best, start + max_n)
        chunks.append(samples[start:best].tobytes())
        start = best
    chunks.append(samples[start:].tobytes())
    return chunks


def _bnr_request_iterator(wav_bytes: bytes, intensity_ratio: float | None = None):
    if intensity_ratio is not None:
        config = _EnhanceAudioConfig()
        config.intensity_ratio = intensity_ratio
        yield _EnhanceAudioRequest(config=config)
    CHUNK = 64 * 1024
    for i in range(0, len(wav_bytes), CHUNK):
        yield _EnhanceAudioRequest(audio_stream_data=wav_bytes[i : i + CHUNK])


class NvidiaAPIError(Exception):
    def __init__(self, status_code: int, message: str):
        self.status_code = status_code
        self.message = message
        super().__init__(message)


class NvidiaClient:
    def __init__(self):
        self._asr_service = None
        self._tts_service = None
        self._nmt_service = None
        self._asr_function_id = settings.asr_function_id
        self._tts_function_id = settings.tts_function_id
        self._bnr_function_id = settings.bnr_function_id
        self._nmt_function_id = settings.nmt_function_id
        logger.info(
            "NvidiaClient init: grpc_server=%s asr_fn=%s tts_fn=%s nmt_fn=%s",
            settings.grpc_server,
            self._asr_function_id or "(pending discovery)",
            self._tts_function_id or "(pending discovery)",
            self._nmt_function_id or "(pending discovery)",
        )

    async def resolve_function_ids(self):
        try:
            url = "https://api.nvcf.nvidia.com/v2/nvcf/functions?visibility=public,authorized"
            async with httpx.AsyncClient() as client:
                resp = await client.get(
                    url,
                    headers={"Authorization": f"Bearer {settings.nvidia_api_key}"},
                    timeout=15.0,
                )
                resp.raise_for_status()
                data = resp.json()

            # Exact NVCF function names. Substring matching is unsafe here:
            # "magpie"+"tts" also matches ai-magpie-tts-multilingual (no
            # cloning), and "bnr" style matches can pick up unrelated models.
            wanted = {
                "ai-whisper-large-v3": "_asr_function_id",
                "ai-magpie-tts-zeroshot": "_tts_function_id",
                "ai-bnr": "_bnr_function_id",
                "ai-riva-translate-1_6b": "_nmt_function_id",
            }
            for fn in data.get("functions", []):
                if fn.get("status") != "ACTIVE":
                    continue
                attr = wanted.get(fn["name"].lower())
                if attr and not getattr(self, attr):
                    setattr(self, attr, fn["id"])
                    logger.info("Discovered %s function-id=%s", fn["name"], fn["id"])

            for name, attr in wanted.items():
                if not getattr(self, attr):
                    env = attr.strip("_").upper()
                    logger.warning("%s not found in NVCF catalog — set %s in .env", name, env)
        except Exception as exc:  # noqa: BLE001
            logger.error("Function ID discovery failed: %s", exc)

    def _get_auth(self, function_id: str):
        return riva.client.Auth(
            uri=settings.grpc_server,
            use_ssl=True,
            metadata_args=[
                ["function-id", function_id],
                ["authorization", f"Bearer {settings.nvidia_api_key}"],
            ],
            options=GRPC_CHANNEL_OPTIONS,
        )

    def _get_asr(self):
        if not self._asr_function_id:
            raise NvidiaAPIError(503, "ASR function-id not configured")
        if self._asr_service is None:
            self._asr_service = riva.client.ASRService(self._get_auth(self._asr_function_id))
        return self._asr_service

    def _get_tts(self):
        if not self._tts_function_id:
            raise NvidiaAPIError(503, "TTS function-id not configured")
        if self._tts_service is None:
            self._tts_service = riva.client.SpeechSynthesisService(
                self._get_auth(self._tts_function_id)
            )
        return self._tts_service

    def _get_nmt(self):
        if not self._nmt_function_id:
            raise NvidiaAPIError(503, "Translation model not configured (set NMT_FUNCTION_ID in .env)")
        if self._nmt_service is None:
            self._nmt_service = riva.client.NeuralMachineTranslationClient(
                self._get_auth(self._nmt_function_id)
            )
        return self._nmt_service

    async def _whisper(self, audio: bytes, language: str, translate: bool) -> str:
        pcm, sample_rate = _wav_pcm_and_rate(audio)
        chunks = _split_pcm_on_silence(pcm, sample_rate)
        if len(chunks) > 1:
            logger.info("Whisper: %.1fs audio sent as %d chunks", len(pcm) / 2 / sample_rate, len(chunks))
        texts = await asyncio.gather(*(self._whisper_chunk(c, sample_rate, language, translate) for c in chunks))
        return " ".join(t for t in texts if t)

    async def _whisper_chunk(self, pcm: bytes, sample_rate: int, language: str, translate: bool) -> str:
        text = await self._whisper_pcm(pcm, sample_rate, language, translate)
        secs = len(pcm) / 2 / sample_rate
        if _DEVANAGARI.search(text) and secs > HINDI_CHUNK_SECS:
            pieces = _split_pcm_on_silence(pcm, sample_rate, max_secs=HINDI_CHUNK_SECS, search_secs=3.5)
            # Short pieces give auto-detect too little context: it has returned
            # Urdu script for Hindi speech. We already know it's Hindi.
            lang = "hi" if language == WHISPER_AUTO else language
            logger.info("Whisper: Hindi in a %.1fs piece; re-running as %d pieces", secs, len(pieces))
            texts = await asyncio.gather(*(self._whisper_pcm(p, sample_rate, lang, translate) for p in pieces))
            text = " ".join(t for t in texts if t)
        return text

    async def _whisper_pcm(self, pcm: bytes, sample_rate: int, language: str, translate: bool) -> str:
        cfg = riva.client.RecognitionConfig(
            encoding=riva.client.AudioEncoding.LINEAR_PCM,
            sample_rate_hertz=sample_rate,
            language_code=language,
            audio_channel_count=1,
            enable_automatic_punctuation=True,
            max_alternatives=1,
        )
        if translate:
            # Whisper's built-in speech translation: any spoken language → English.
            riva.client.add_custom_configuration_to_config(cfg, "task:translate")
        asr = self._get_asr()
        try:
            result = await asyncio.to_thread(asr.offline_recognize, pcm, cfg)
        except Exception as exc:  # noqa: BLE001
            raise _friendly_error("Speech recognition", exc) from exc
        # Long audio comes back as several result segments — join them all.
        parts = [r.alternatives[0].transcript.strip() for r in result.results if r.alternatives]
        return " ".join(p for p in parts if p)

    async def asr_transcribe(self, audio: bytes, language: str = WHISPER_AUTO) -> str:
        """Transcribe speech in its own language (auto-detected by default)."""
        logger.info("NIM asr_transcribe: audio_size=%d lang=%s", len(audio), language)
        start = time.monotonic()
        text = await self._whisper(audio, language, translate=False)
        logger.info(
            "NIM asr_transcribe done: elapsed=%.2fs text_len=%d", time.monotonic() - start, len(text)
        )
        return text

    async def translate_text(self, text: str, target_language: str, source_language: str = "en") -> str:
        """Text translation with riva-translate-1.6b."""
        if not text.strip() or target_language == source_language:
            return text
        nmt = self._get_nmt()
        src = _NMT_LANG.get(source_language, source_language)
        tgt = _NMT_LANG.get(target_language, target_language)
        # One sentence per item: given a paragraph, the model sometimes glues
        # sentences together ("trimestrales.La reunión").
        sentences = [s for s in re.split(r"(?<=[.!?।])\s+", text.strip()) if s]
        try:
            resp = await asyncio.to_thread(nmt.translate, sentences, "", src, tgt)
        except Exception as exc:  # noqa: BLE001
            raise _friendly_error("Translation", exc) from exc
        return " ".join(t.text.strip() for t in resp.translations).strip()

    async def asr_translate(
        self, audio: bytes, target_language: str = "en", transcript: str | None = None
    ) -> tuple[str, str]:
        """Speech in any language → (original transcript, text in target_language).

        Pivots through English: Whisper translates speech of any language to
        English, then riva-translate turns English into the target. The text
        model needs a known source language and Whisper doesn't report the one
        it detected, so English is the only safe pivot.
        """
        logger.info("NIM asr_translate: audio_size=%d target=%s", len(audio), target_language)
        start = time.monotonic()
        if transcript is None:
            transcript, english = await asyncio.gather(
                self._whisper(audio, WHISPER_AUTO, translate=False),
                self._whisper(audio, WHISPER_AUTO, translate=True),
            )
        else:
            english = await self._whisper(audio, WHISPER_AUTO, translate=True)
        translated = await self.translate_text(english, target_language, "en")
        logger.info(
            "NIM asr_translate done: elapsed=%.2fs translated_len=%d",
            time.monotonic() - start, len(translated),
        )
        return transcript, translated

    async def tts_clone(self, voice_audio: bytes, text: str, language: str = "en") -> bytes:
        locale = _to_tts_locale(language)
        logger.info(
            "NIM tts_clone: voice_size=%d text_len=%d lang=%s", len(voice_audio), len(text), locale
        )
        start = time.monotonic()

        tts = self._get_tts()

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp.write(voice_audio)
            tmp.flush()
            tmp_path = tmp.name

        try:
            resp = await asyncio.to_thread(
                tts.synthesize,
                text=text,
                voice_name="Magpie-ZeroShot-Multilingual",
                language_code=locale,
                sample_rate_hz=48000,
                zero_shot_audio_prompt_file=Path(tmp_path),
                zero_shot_quality=20,
            )
        except Exception as exc:  # noqa: BLE001
            elapsed = time.monotonic() - start
            logger.error("NIM tts_clone failed: elapsed=%.2fs error=%s", elapsed, exc)
            raise _friendly_error("Voice cloning", exc) from exc
        finally:
            import os
            os.unlink(tmp_path)

        if not resp.audio:
            raise NvidiaAPIError(502, "TTS returned no audio")

        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(48000)
            w.writeframes(resp.audio)

        wav_bytes = buf.getvalue()
        elapsed = time.monotonic() - start
        logger.info("NIM tts_clone done: elapsed=%.2fs output_size=%d", elapsed, len(wav_bytes))
        return wav_bytes

    async def bnr_denoise(self, audio: bytes) -> bytes:
        if not self._bnr_function_id:
            raise NvidiaAPIError(503, "BNR function-id not configured")
        logger.info("NIM bnr_denoise: audio_size=%d fid=%s", len(audio), self._bnr_function_id)
        start = time.monotonic()

        _ensure_bnr_proto()

        metadata = (
            ("authorization", f"Bearer {settings.nvidia_api_key}"),
            ("function-id", self._bnr_function_id),
        )

        def _call_bnr() -> bytes:
            credentials = grpc.ssl_channel_credentials()
            with grpc.secure_channel(
                target=settings.grpc_server, credentials=credentials, options=GRPC_CHANNEL_OPTIONS
            ) as channel:
                stream_method = channel.stream_stream(
                    _ENHANCE_AUDIO_METHOD,
                    _EnhanceAudioRequest.SerializeToString,
                    _EnhanceAudioResponse.FromString,
                )
                response = stream_method(
                    _bnr_request_iterator(audio),
                    metadata=metadata,
                )
                output = bytearray()
                for msg in response:
                    if hasattr(msg, "audio_stream_data") and msg.audio_stream_data:
                        output.extend(msg.audio_stream_data)
            return bytes(output)

        try:
            result = await asyncio.to_thread(_call_bnr)
        except Exception as exc:  # noqa: BLE001
            elapsed = time.monotonic() - start
            logger.error("NIM bnr_denoise failed: elapsed=%.2fs error=%s", elapsed, exc)
            raise _friendly_error("Noise removal", exc) from exc

        elapsed = time.monotonic() - start
        logger.info("NIM bnr_denoise done: elapsed=%.2fs output_size=%d", elapsed, len(result))
        return result

    async def close(self):
        self._asr_service = None
        self._tts_service = None
        self._nmt_service = None


nvidia_client = NvidiaClient()
