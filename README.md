# AI Voice Studio

A FastAPI + React app for exploring Nvidia's speech and audio models. Record, clone, clean, transcribe, translate, and re-voice audio with a studio-style UI.

Single-user local app: no authentication, no database. Audio and metadata are stored on the local filesystem.

> **Built on NVIDIA's free API.** This project is possible because NVIDIA offers its speech models to developers for free through the [API Catalog](https://build.nvidia.com). Speech recognition, translation, voice cloning and noise removal all run on NVIDIA's hosted endpoints, so you need no GPU, no model downloads and no paid plan, just a free developer key. Thank you, NVIDIA.

## Tech Stack

- **Backend**: FastAPI (Python 3.11+), gRPC calls to hosted Nvidia NIM functions via `nvidia-riva-client`, in-memory async job queue
- **Frontend**: React 19 + TypeScript (strict) on Vite, TailwindCSS v4, Web Audio API, MediaRecorder API
- **Testing / tooling**: pytest + httpx (backend), Vitest + React Testing Library (frontend), ruff, oxlint
- **Storage**: Local filesystem (`backend/uploads/`, `backend/data/`)

## Nvidia Models Used

| Model | Purpose |
|-------|---------|
| `magpie-tts-zeroshot` | Zero-shot voice cloning: speak any text in a sampled voice (en, fr, es, de, hi) |
| `whisper-large-v3` | Speech-to-text in any of the 5 languages (language auto-detected), and speech → English |
| `riva-translate-1.6b` | Text translation between the 5 languages |
| `bnr` (Background Noise Removal) | Clean up noisy recordings |

All four are hosted NIMs in the NVIDIA API Catalog, called over gRPC (`grpc.nvcf.nvidia.com`) with a free developer API key from build.nvidia.com. Trial keys are rate-limited and subject to the NVIDIA API Trial Terms. Nothing here needs NVIDIA AI Enterprise or a paid plan.

NVCF function IDs for these models are looked up automatically at startup using your API key. You can also set them yourself in `.env`.

**Why these models** (picked in a live bake-off on 2026-12-15, after NVIDIA retired the hosted `canary-1b-asr`):
- Whisper was the only hosted ASR that stayed accurate on heavily noisy speech and handled all 5 languages. The Parakeet models dropped or swapped words on noise, and most are English-only.
- `riva-translate-1.6b` was the most faithful translator. `riva-translate-4b-instruct` invented facts (changed a city name).
- `magpie-tts-zeroshot` is the only hosted model that clones a voice from a sample.
- Studio Voice was tested as a cleanup option but distorted words, so `bnr` stays.

**Long recordings:** the backend sends Whisper pieces of at most 25 s, cut at pauses, because the hosted model can drop words at its own 30 s boundaries. Hindi is re-run in 6 s pieces because Whisper stops after about 20 Hindi words per window. Details: `docs/design-docs/architecture.md` → "Model selection".

**Limits (measured 2026-12-16):** Studio takes up to ~3 min (16 MB); Clean, Transcribe and Translate have no length limit of their own. A 170 s take ran all 4 steps to French in 38 s and gave 219 s of re-voiced speech. Cloning text is capped at 5,000 characters, which gives ~5 min of speech (4,989 chars → 304 s in 18 s). Voice samples: 15 s.

## Languages

Five languages work end to end. Each was tested live in every feature.

| Language | Transcribe | Translate (from and to) | Clone & re-voice | Sample voice |
|----------|:----------:|:-----------------------:|:----------------:|--------------|
| English | ✓ | ✓ | ✓ | female, male |
| French | ✓ | ✓ | ✓ | female |
| Spanish | ✓ | ✓ | ✓ | male |
| German | ✓ | ✓ | ✓ | male |
| Hindi | ✓ | ✓ | ✓ | — |

- **Transcribe** detects the spoken language for you.
- **Translate** works between any two of the five (through English).
- **Any voice can speak all five.** That includes your own and the samples; for example, the English sample voices speak German and Hindi.
- Re-voice without Translate speaks English (Whisper doesn't report the language it heard).

**How translation works:** Whisper produces the original-language transcript and an English version in parallel. For English targets, that English text is the result. For other targets, `riva-translate-1.6b` translates the English text. Riva Translate has no source-language auto-detect, so English is the pivot.

## Features

### Home
- The screen the app opens on: what the project does, buttons into each screen, how the pipeline steps work, the 4 models (with links to their build.nvidia.com pages), the measured limits, and a link to the GitHub repo
- Also: a thank-you note for NVIDIA's free API, a table of the 5 supported languages, and credits for the sample voices

### Voice Cloning Workshop
- **Voice sample**: record from the microphone, or upload or drag & drop an audio file (up to 15s); preview it with its waveform and duration
- **Save voices**: name a sample and save it to the voice library
- **Generate**: type text, pick its language, and hear it spoken in the cloned voice (`magpie-tts-zeroshot`); export the clip as WAV

### Studio Recorder
Record from the browser microphone (with pause/resume and a live waveform) or upload a file. Preview the take, set input Gain (±12 dB) and Compression (1:1–8:1) with the knobs, then run any combination of these pipeline stages:
- **Clean**: remove background noise with BNR
- **Transcribe**: convert speech to text with Whisper (runs on the original audio, not the cleaned audio, because BNR artefacts hurt accuracy)
- **Translate**: translate the speech into English, French, Spanish, German, or Hindi
- **Re-voice**: speak the translation (or the transcript) in a saved cloned voice, in the target language

The button shows which step is running. If a step fails, the results of the steps that finished stay visible.

### Asset Library
- Browse saved voices (with their real waveforms) and generated clips; ▶ plays straight away in a bottom player bar
- Rename a voice in place (✎, Enter to save, Esc to cancel); delete asks for confirmation
- The 5 built-in [sample voices](#sample-voices) come first, marked **Sample voice · CC BY 4.0** (hover for the full credit). They can be played and cloned but not renamed or deleted. They also appear first in the Cloning picker and in the Studio's "Re-voice with" list (as a "Sample voices" group)

### UX
- Dark theme by default, with a light theme toggle
- Background jobs with progress polling (every 2s) and dismissable error banners with plain-language messages
- Backend status indicator in the sidebar; API Docs link to the FastAPI `/docs` page

## How the API Works

Uploads must be 16-bit PCM WAV (stereo is mixed to mono) and at most 16 MB. In the Studio that is about 3 minutes (the browser sends mono 16-bit WAV at the device rate, usually 48 kHz). Voice samples must be 15 s or shorter. Bad uploads are rejected straight away with a 400 (or 413 for size) and a plain-language `detail`.

Every processing endpoint is asynchronous. The `POST` request returns a `job_id` right away. Poll `GET /api/jobs/{job_id}` until `status` is `done` or `failed`. The finished job's `result` holds `audio_url`, `text`, and/or `translated_text`. Jobs expire after 1 hour.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/tts/clone` | Clone TTS: JSON `{voice_id, text, language?}` (`en`/`fr`/`es`/`de`/`hi`, default `en`) → job |
| `POST` | `/api/asr` | Transcribe an audio file (multipart `audio`) → job |
| `POST` | `/api/asr/translate` | Transcribe + translate (`audio`, `target_language`: `en`/`fr`/`es`/`de`/`hi`) → job |
| `POST` | `/api/clean` | Background noise removal (`audio`) → job |
| `POST` | `/api/studio/pipeline` | Multi-step pipeline (`audio`, `steps`=any of `clean,transcribe,translate,revoice`, always run in that order; optional `target_language`, `voice_id`) → job |
| `GET` | `/api/jobs/{job_id}` | Poll job status, progress, result, and error |
| `GET` | `/api/voices` | List voices: the 5 built-in samples first (`builtin: true`, `attribution`), then yours. Each has an `audio_url` |
| `POST` | `/api/voices` | Save a voice sample (multipart `name`, `audio`) |
| `PATCH` | `/api/voices/{voice_id}` | Rename a voice: JSON `{name}` (trimmed, 1–100 chars). 403 for sample voices |
| `DELETE` | `/api/voices/{voice_id}` | Delete a voice. 403 for sample voices |
| `GET` | `/api/clips` | List generated clips |
| `DELETE` | `/api/clips/{clip_id}` | Delete a clip |
| `GET` | `/api/models` | List models in use |
| `GET` | `/api/health` | Health check |
| `GET` | `/audio/{voices,clips,recordings}/...` | Serve stored audio files |

## Sample Voices

Five ready-made voices ship with the app (`backend/sample_voices/`), so anyone can clone straight away without recording. They are listed first everywhere, marked **Sample voice · CC BY 4.0**, and are read-only.

| Voice | Source | Speaker |
|-------|--------|---------|
| Sample · English (female) | LibriTTS-R | 4970 |
| Sample · English (male) | LibriTTS-R | 908 |
| Sample · French (female) | Multilingual LibriSpeech | 2154 |
| Sample · Spanish (male) | Multilingual LibriSpeech | 3468 |
| Sample · German (male) | Multilingual LibriSpeech | 4705 |

Each clip is 8.5–9.7 s of a volunteer reader from [LibriVox](https://librivox.org) public-domain audiobook recordings. We picked them for clean recordings (each clone was checked by transcribing it back). `backend/sample_voices/manifest.json` records the exact utterance each one came from.

### Credits

- **LibriTTS-R**: Y. Koizumi et al., "LibriTTS-R: A Restored Multi-Speaker Text-to-Speech Corpus", 2023. https://www.openslr.org/141/, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Multilingual LibriSpeech (MLS)**: V. Pratap et al., "MLS: A Large-Scale Multilingual Dataset for Speech Research", 2020. https://www.openslr.org/94/, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Changes made:** each clip was cut to under 10 s at a pause, resampled to 24 kHz mono 16-bit WAV, and volume-matched.
- The models are provided by NVIDIA through the [NVIDIA API Catalog](https://build.nvidia.com) (see above). Whisper is by OpenAI.

## Project Structure

```
ai-voice-studio/
├── backend/
│   ├── main.py              # FastAPI app, routers, static /audio mount, startup discovery
│   ├── config.py            # Settings loaded from .env
│   ├── nvidia_client.py     # gRPC client for NIM (ASR, NMT, TTS, BNR) + function-id discovery
│   ├── job_manager.py       # In-memory job queue with auto-expiry
│   ├── models.py            # Pydantic schemas
│   ├── routers/
│   │   ├── tts.py           # /tts/clone
│   │   ├── asr.py           # /asr, /asr/translate
│   │   ├── cleanup.py       # /clean
│   │   ├── studio.py        # /studio/pipeline
│   │   ├── library.py       # /voices, /clips
│   │   ├── jobs.py          # /jobs/{id}
│   │   └── uploads.py       # Shared upload checks (WAV format, size, duration → 400/413)
│   ├── services/
│   │   ├── audio_service.py # WAV parsing, duration, stereo → mono
│   │   ├── sample_voices.py # Built-in sample voices (read-only)
│   │   └── storage.py       # File storage for voices and clips
│   ├── sample_voices/       # 5 built-in CC BY 4.0 voices + manifest.json (tracked in git)
│   ├── data/                # Voice/clip metadata JSON (generated)
│   ├── uploads/             # voices/, clips/, recordings/ (generated)
│   └── tests/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Home/            # Landing screen: overview, pipeline, models, limits, repo link
│   │   │   ├── VoiceCloning/    # Sample input (record / upload / drag & drop), voice picker, text + language, generate
│   │   │   ├── StudioRecorder/  # Recorder screen, live waveform, stage results
│   │   │   ├── Library/         # Voice cards, clip rows
│   │   │   ├── common/          # Audio player, playback bar, error banner
│   │   │   └── ui/              # Design-system primitives (Button, Knob, Panel, ...)
│   │   ├── context/             # AppContext, ThemeContext
│   │   ├── hooks/               # useRecorder, useAudioPlayer, useJobPolling, useVoices, useClips,
│   │   │                        # useWaveformPeaks, useBackendHealth
│   │   ├── lib/                 # api.ts (all backend calls), logger, blob utils (WAV + gain/comp), languages,
│   │   │                        # projectInfo (repo URL, models, limits shown on Home)
│   │   └── App.tsx
│   └── tests/
├── docs/                    # Product specs, design docs, exec plans
├── notebooks/               # NIM model exploration notebook
├── init.sh                  # Environment + build sanity check
└── README.md
```

## Setup

Requirements: Python 3.11+, Node 18+, and an [Nvidia API key](https://build.nvidia.com).

```bash
# Optional: check the whole environment (venv, deps, server boot, typecheck, build)
bash init.sh

# Backend (http://localhost:8000)
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # add your NVIDIA_API_KEY
uvicorn main:app --reload

# Frontend (http://localhost:5173, proxies /api and /audio to :8000)
cd frontend
npm install
npm run dev
```

### Configuration (`backend/.env`)

| Variable | Default | Notes |
|----------|---------|-------|
| `NVIDIA_API_KEY` | — | Required |
| `STORAGE_DIR` | `./uploads` | Where audio files are stored |
| `GRPC_SERVER` | `grpc.nvcf.nvidia.com:443` | NIM gRPC endpoint |
| `TTS_FUNCTION_ID` / `ASR_FUNCTION_ID` / `BNR_FUNCTION_ID` / `NMT_FUNCTION_ID` | auto-discovered | Set these to pin specific NVCF functions (TTS = magpie-tts-zeroshot, ASR = whisper-large-v3, NMT = riva-translate-1.6b) |
| `MAX_UPLOAD_SIZE_BYTES` | `16777216` (16 MB) | Larger uploads get a 413 |
| `MAX_VOICE_SAMPLE_DURATION_SECS` | `15` | Longer voice samples get a 400 |
| `JOB_EXPIRY_SECONDS` / `JOB_CLEANUP_INTERVAL_SECONDS` | `3600` / `900` | Finished jobs are dropped from memory after this |
| `LOG_LEVEL` / `LOG_FORMAT` / `LOG_FILE` | `INFO` / `text` / — | Logging |

## Development

```bash
# One-shot sanity check: venv, deps, imports, server boot, Node, type-check, build
bash init.sh

# Backend tests and lint
cd backend && pytest -v
cd backend && ruff check .

# Frontend tests, type-check, lint, build
cd frontend && npm test
cd frontend && npx tsc --noEmit
cd frontend && npm run lint
cd frontend && npm run build
```

## Roadmap / Ideas

These features are not built yet:

- Preset-voice TTS (`magpie-tts-multilingual`), for speech without a saved voice. Cloned voices already speak all 5 languages. Hosted `chatterbox-multilingual-tts` can't clone (it rejects voice prompts)
- Pick the spoken language for Transcribe (today it is auto-detected) and for Re-voice without Translate (today English)
- Real-time streaming ASR and push-to-talk voice chat over WebSocket (`nemotron-asr-streaming` + LLM + TTS)
- Lip-Sync Studio (`LipSync`): sync a speaking-face video to generated audio
- Waveform trim/crop editor, playlist, keyboard shortcuts
- Demo ideas: "self-voiced podcast" (record → clean → transcribe → edit → re-voice), a real-time translator that speaks in your own voice
