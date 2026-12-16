"""Shared reading + checking of uploaded audio, so every endpoint rejects bad
input the same way, with a clear 4xx, before any job is created."""
from fastapi import HTTPException, UploadFile

from config import settings
from services.audio_service import AudioValidationError, convert_to_mono_wav, validate_wav


async def read_wav_upload(upload: UploadFile, max_duration_secs: int = -1) -> bytes:
    data = await upload.read()
    limit = settings.max_upload_size_bytes
    if len(data) > limit:
        raise HTTPException(
            status_code=413,
            detail=f"File is {len(data) / 2**20:.1f} MB; the limit is {limit / 2**20:.0f} MB",
        )
    try:
        validate_wav(data, max_duration_secs=max_duration_secs)
        return convert_to_mono_wav(data)
    except AudioValidationError as exc:
        msg = str(exc)
        if "too long" not in msg.lower():
            msg += ". Upload a 16-bit PCM WAV file."
        raise HTTPException(status_code=400, detail=msg) from exc
