import logging
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from typing import Optional
import asyncio
from models import (
    JobCreatedResponse,
    JobResult,
    Language,
    PipelineStep,
)
from job_manager import job_manager
from nvidia_client import nvidia_client
from services.storage import save_clip, resolve_voice_path
from routers.uploads import read_wav_upload

logger = logging.getLogger(__name__)

router = APIRouter()


async def _pipeline_task(
    job_id: str,
    audio_bytes: bytes,
    steps: list[PipelineStep],
    target_language: Optional[str] = None,
    voice_id: Optional[str] = None,
    total_steps: int = 1,
) -> JobResult:
    logger.info("Pipeline job=%s: steps=%s audio_size=%d", job_id, [s.value for s in steps], len(audio_bytes))
    result = JobResult()
    # Speech recognition always reads the ORIGINAL recording: benchmarks showed
    # Whisper on raw noisy audio beats Whisper on BNR output (noise removal
    # smears consonants — "Zurich" came back as "Durham"). The cleaned audio is
    # for listening, not for ASR.
    spoken_text: Optional[str] = None
    target = target_language or "en"

    for i, step in enumerate(steps):
        logger.info("Pipeline job=%s: step %d/%d=%s", job_id, i + 1, total_steps, step.value)
        job_manager.update_job(job_id, step=step.value, steps_completed=i, progress=int(i / total_steps * 100))

        if step == PipelineStep.clean:
            clean_audio = await nvidia_client.bnr_denoise(audio_bytes)
            filename = save_clip(clean_audio, name="Studio Pipeline — Cleaned", source_job_id=job_id)
            result.audio_url = f"/audio/clips/{filename}"

        elif step == PipelineStep.transcribe:
            spoken_text = await nvidia_client.asr_transcribe(audio_bytes)
            result.text = spoken_text

        elif step == PipelineStep.translate:
            text, translated = await nvidia_client.asr_translate(audio_bytes, target, transcript=spoken_text)
            spoken_text = text
            if not result.text:
                result.text = text
            result.translated_text = translated

        elif step == PipelineStep.revoice:
            if not voice_id:
                raise ValueError("Pick a voice for the Re-voice step")
            voice_path = resolve_voice_path(voice_id)
            if not voice_path:
                raise FileNotFoundError(f"Voice {voice_id} not found")
            voice_audio = voice_path.read_bytes()
            if result.translated_text:
                text_to_speak, speak_lang = result.translated_text, target
            else:
                # Whisper doesn't report the language it detected; without a
                # translate step we speak the transcript with English settings.
                text_to_speak, speak_lang = result.text, "en"
            if not text_to_speak:
                raise ValueError("Nothing to re-voice: add Transcribe or Translate, or the recording had no speech")
            logger.info("Pipeline job=%s: revoice voice=%s lang=%s text_len=%d", job_id, voice_id, speak_lang, len(text_to_speak))
            revoiced_audio = await nvidia_client.tts_clone(voice_audio, text_to_speak, speak_lang)
            filename = save_clip(revoiced_audio, name="Studio Pipeline — Re-voiced", source_job_id=job_id)
            result.audio_url = f"/audio/clips/{filename}"

        # Publish after every step so a later failure still shows what finished.
        job_manager.update_job(job_id, result=result.model_copy(), steps_completed=i + 1)

    job_manager.update_job(job_id, steps_completed=total_steps, progress=100)
    return result


@router.post("/studio/pipeline", response_model=JobCreatedResponse)
async def run_pipeline(
    audio: UploadFile = File(...),
    steps: str = Form(...),
    target_language: Optional[str] = Form(None),
    voice_id: Optional[str] = Form(None),
):
    requested = {s.strip() for s in steps.split(",") if s.strip()}
    valid = [p.value for p in PipelineStep]
    unknown = sorted(requested - set(valid))
    if unknown or not requested:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown pipeline step(s): {', '.join(unknown)}. Valid steps: {', '.join(valid)}"
            if unknown else f"Choose at least one step: {', '.join(valid)}",
        )
    # Always run in pipeline order (clean → transcribe → translate → revoice),
    # whatever order the client listed them in; duplicates collapse.
    parsed_steps = [p for p in PipelineStep if p.value in requested]
    if target_language is not None and target_language not in {lang.value for lang in Language}:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported target_language '{target_language}'. "
                   f"Use one of: {', '.join(lang.value for lang in Language)}",
        )
    audio_bytes = await read_wav_upload(audio)
    total = len(parsed_steps)
    job_id = job_manager.create_job(total_steps=total)
    logger.info("Pipeline request: steps=%s lang=%s voice=%s size=%d -> job=%s",
                steps, target_language, voice_id, len(audio_bytes), job_id)
    asyncio.ensure_future(
        job_manager.run_job(
            job_id,
            _pipeline_task,
            audio_bytes,
            parsed_steps,
            target_language,
            voice_id,
            total_steps=total,
        )
    )
    return JobCreatedResponse(job_id=job_id, status="queued")
