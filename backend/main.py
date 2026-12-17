import logging
import logging.config
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from config import settings, get_voices_dir, get_clips_dir, get_recordings_dir
from routers import tts, asr, cleanup, studio, library, jobs
from nvidia_client import nvidia_client
from job_manager import job_manager
from services.sample_voices import SAMPLES_DIR, AUDIO_PREFIX as SAMPLES_AUDIO_PREFIX
from services.frontend import mount_frontend

for d in [get_voices_dir(), get_clips_dir(), get_recordings_dir()]:
    d.mkdir(parents=True, exist_ok=True)

LOGGING_CONFIG: dict = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "text": {
            "format": "%(asctime)s | %(levelname)-8s | %(name)s:%(lineno)d | %(message)s",
            "datefmt": "%Y-%m-%d %H:%M:%S",
        },
        "json": {
            "format": '{"timestamp":"%(asctime)s","level":"%(levelname)s","logger":"%(name)s","line":%(lineno)d,"message":"%(message)s"}',
            "datefmt": "%Y-%m-%dT%H:%M:%S",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": settings.log_format,
            "stream": "ext://sys.stderr",
        },
    },
    "root": {
        "level": settings.log_level.upper(),
        "handlers": ["console"],
    },
    "loggers": {
        "uvicorn": {"level": "WARNING", "handlers": ["console"], "propagate": False},
        "httpx": {"level": "WARNING", "handlers": ["console"], "propagate": False},
    },
}

if settings.log_file:
    LOGGING_CONFIG["handlers"]["file"] = {
        "class": "logging.handlers.RotatingFileHandler",
        "filename": settings.log_file,
        "maxBytes": 10 * 1024 * 1024,
        "backupCount": 3,
        "formatter": settings.log_format,
    }
    LOGGING_CONFIG["root"]["handlers"].append("file")
    for logger_name in LOGGING_CONFIG["loggers"]:
        LOGGING_CONFIG["loggers"][logger_name]["handlers"].append("file")

logging.config.dictConfig(LOGGING_CONFIG)

logger = logging.getLogger(__name__)
logger.info("Starting AI Voice Studio v0.1.0, log_level=%s", settings.log_level)

@asynccontextmanager
async def lifespan(_app: FastAPI):
    await nvidia_client.resolve_function_ids()
    job_manager.start_cleanup()  # finished jobs expire after settings.job_expiry_seconds
    yield
    logger.info("Shutting down AI Voice Studio")
    await job_manager.stop_cleanup()
    await nvidia_client.close()


app = FastAPI(title="AI Voice Studio", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Built-in sample voices ship with the repo; mounted before /audio so it wins.
app.mount(SAMPLES_AUDIO_PREFIX, StaticFiles(directory=str(SAMPLES_DIR)), name="samples")
app.mount("/audio", StaticFiles(directory=str(Path(settings.storage_dir))), name="audio")

app.include_router(tts.router, prefix="/api")
app.include_router(asr.router, prefix="/api")
app.include_router(cleanup.router, prefix="/api")
app.include_router(studio.router, prefix="/api")
app.include_router(library.router, prefix="/api")
app.include_router(jobs.router, prefix="/api")


@app.middleware("http")
async def log_errors_middleware(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logger.error("Unhandled exception: %s %s", request.method, request.url.path, exc_info=True)
        from fastapi.responses import JSONResponse
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/models")
def list_models():
    return [
        {"id": "magpie-tts-zeroshot", "name": "Magpie TTS Zero-Shot", "type": "tts", "status": "available"},
        {"id": "whisper-large-v3", "name": "Whisper Large v3", "type": "asr", "status": "available"},
        {"id": "riva-translate-1.6b", "name": "Riva Translate 1.6B", "type": "translate", "status": "available"},
        {"id": "bnr", "name": "Background Noise Removal", "type": "cleanup", "status": "available"},
    ]


# The built React app at /. Keep this last: the mount catches every unmatched path.
mount_frontend(app)
