import json
import logging
from pathlib import Path
from datetime import datetime, timezone
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from models import VoiceResponse, VoiceListResponse, VoiceRenameRequest, ClipResponse, ClipListResponse
from services.storage import save_voice, delete_voice, delete_clip, load_clips_meta, save_clips_meta
from services.audio_service import get_duration_secs
from config import settings
from routers.uploads import read_wav_upload
from services.sample_voices import is_sample, sample_voice_responses

logger = logging.getLogger(__name__)

router = APIRouter()
META_FILE_VOICES = Path("data/voices_meta.json")
MAX_NAME_LEN = 100


def _user_voice(voice_id: str, info: dict) -> VoiceResponse:
    return VoiceResponse(
        id=voice_id,
        name=info["name"],
        filename=info["filename"],
        duration_secs=info["duration_secs"],
        created_at=info["created_at"],
        audio_url=f"/audio/voices/{info['filename']}",
    )


def _refuse_sample(voice_id: str, action: str):
    if is_sample(voice_id):
        raise HTTPException(403, detail=f"Sample voices are built in and can't be {action}. Save your own copy to change it.")


def _clean_name(name: str) -> str:
    name = name.strip()
    if not name:
        raise HTTPException(400, detail="Voice name can't be empty")
    if len(name) > MAX_NAME_LEN:
        raise HTTPException(400, detail=f"Voice name is too long ({len(name)} characters); the limit is {MAX_NAME_LEN}")
    return name


def _load_meta(path: Path) -> dict:
    if not path.exists():
        return {}
    return json.loads(path.read_text())


def _save_meta(path: Path, meta: dict):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(meta, indent=2))


@router.get("/voices", response_model=VoiceListResponse)
async def list_voices():
    meta = _load_meta(META_FILE_VOICES)
    samples = sample_voice_responses()
    logger.info("List voices: count=%d samples=%d", len(meta), len(samples))
    voices = [_user_voice(vid, info) for vid, info in meta.items()]
    voices.sort(key=lambda v: v.created_at, reverse=True)
    voices = samples + voices
    return VoiceListResponse(voices=voices)


@router.post("/voices", response_model=VoiceResponse)
async def save_voice_endpoint(
    name: str = Form(...),
    audio: UploadFile = File(...),
):
    name = _clean_name(name)
    audio_bytes = await read_wav_upload(audio, max_duration_secs=settings.max_voice_sample_duration_secs)
    filename = save_voice(audio_bytes)
    duration = get_duration_secs(audio_bytes)
    logger.info("Save voice: name=%s filename=%s size=%d duration=%.1fs", name, filename, len(audio_bytes), duration)
    voice_id = filename.replace(".wav", "")
    meta = _load_meta(META_FILE_VOICES)
    meta[voice_id] = {
        "name": name,
        "filename": filename,
        "duration_secs": duration,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _save_meta(META_FILE_VOICES, meta)
    return _user_voice(voice_id, meta[voice_id])


@router.patch("/voices/{voice_id}", response_model=VoiceResponse)
async def rename_voice_endpoint(voice_id: str, body: VoiceRenameRequest):
    _refuse_sample(voice_id, "renamed")
    name = _clean_name(body.name)
    meta = _load_meta(META_FILE_VOICES)
    info = meta.get(voice_id)
    if not info:
        logger.warning("Rename voice failed: voice=%s not found", voice_id)
        raise HTTPException(404, "Voice not found")
    logger.info("Rename voice: voice=%s %r -> %r", voice_id, info["name"], name)
    info["name"] = name
    _save_meta(META_FILE_VOICES, meta)
    return _user_voice(voice_id, info)


@router.delete("/voices/{voice_id}", status_code=204)
async def delete_voice_endpoint(voice_id: str):
    _refuse_sample(voice_id, "deleted")
    meta = _load_meta(META_FILE_VOICES)
    info = meta.pop(voice_id, None)
    if not info:
        logger.warning("Delete voice failed: voice=%s not found", voice_id)
        raise HTTPException(404, "Voice not found")
    logger.info("Delete voice: voice=%s filename=%s", voice_id, info["filename"])
    delete_voice(info["filename"])
    _save_meta(META_FILE_VOICES, meta)


@router.get("/clips", response_model=ClipListResponse)
async def list_clips():
    meta = load_clips_meta()
    logger.info("List clips: count=%d", len(meta))
    clips = []
    for cid, info in meta.items():
        clips.append(ClipResponse(
            id=cid,
            name=info["name"],
            filename=info["filename"],
            duration_secs=info["duration_secs"],
            created_at=info["created_at"],
            source_job_id=info.get("source_job_id", ""),
        ))
    clips.sort(key=lambda c: c.created_at, reverse=True)
    return ClipListResponse(clips=clips)


@router.delete("/clips/{clip_id}", status_code=204)
async def delete_clip_endpoint(clip_id: str):
    meta = load_clips_meta()
    info = meta.pop(clip_id, None)
    if not info:
        logger.warning("Delete clip failed: clip=%s not found", clip_id)
        raise HTTPException(404, "Clip not found")
    logger.info("Delete clip: clip=%s filename=%s", clip_id, info["filename"])
    delete_clip(info["filename"])
    save_clips_meta(meta)
