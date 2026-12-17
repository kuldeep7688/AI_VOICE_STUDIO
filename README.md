# AI Voice Studio

A FastAPI + React app for exploring Nvidia's speech and audio models. Record, clone, clean, transcribe, translate, and re-voice audio with a studio-style UI.

Single-user local app: no authentication, no database.

> **Built on NVIDIA's free API.** This project is possible because NVIDIA offers its speech models to developers for free through the [API Catalog](https://build.nvidia.com). Speech recognition, translation, voice cloning and noise removal all run on NVIDIA's hosted endpoints, so you need no GPU, no model downloads and no paid plan, just a free developer key. Thank you, NVIDIA.

## Tech Stack

- **Backend**: FastAPI, gRPC calls to hosted Nvidia NIM functions via `nvidia-riva-client`, in-memory async job queue
- **Frontend**: React 19 + TypeScript (strict) on Vite, TailwindCSS v4, Web Audio API, MediaRecorder API
- **Testing / tooling**: pytest + httpx (backend), Vitest + React Testing Library (frontend), ruff, oxlint
- **Storage**: Local filesystem (`backend/uploads/`, `backend/data/`)

## Nvidia Models Used

| Model | Purpose |
|-------|---------|
| `magpie-tts-zeroshot` | Voice cloning: speaks text in a voice taken from a short sample |
| `whisper-large-v3` (OpenAI) | Speech to text, and speech → English |
| `riva-translate-1.6b` | Text translation |
| `bnr` (Background Noise Removal) | Noise removal |

All four are hosted NIMs, called over gRPC (`grpc.nvcf.nvidia.com`). Trial keys are rate-limited and subject to the NVIDIA API Trial Terms.

**Long recordings:** the backend sends Whisper pieces of at most 25 s, cut at pauses, because the hosted model can drop words at its own 30 s boundaries. Hindi is re-run in 6 s pieces because Whisper stops after about 20 Hindi words per window. Details: `docs/design-docs/architecture.md` → "Model selection".

**Limits (measured 2026-12-16):** uploads up to 16 MB, which is ~3 min of Studio recording; Clean, Transcribe and Translate have no length limit of their own. A 170 s take ran all 4 steps to French in 38 s and gave 219 s of re-voiced speech. Cloning text is capped at 5,000 characters, which gives ~5 min of speech (4,989 chars → 304 s in 18 s). Voice samples: 15 s.

## Languages

Five languages work end to end. Each was tested live in every feature.

| Language | Transcribe | Translate (from and to) | Clone & re-voice |
|----------|:----------:|:-----------------------:|:----------------:|
| English | ✓ | ✓ | ✓ |
| French | ✓ | ✓ | ✓ |
| Spanish | ✓ | ✓ | ✓ |
| German | ✓ | ✓ | ✓ |
| Hindi | ✓ | ✓ | ✓ |

Any voice can speak all five, your own and the samples alike. Re-voice without Translate speaks English, because Whisper doesn't report the language it heard.

**How translation works:** Whisper produces the original-language transcript and an English version in parallel. For English targets, that English text is the result. For other targets, `riva-translate-1.6b` translates the English text. Riva Translate has no source-language auto-detect, so English is the pivot.

## Features

- **Voice cloning**: record or upload a short sample, then hear any text spoken in that voice
- **Noise removal**: clean background noise out of a recording
- **Transcription**: turn speech into text, with the language detected for you
- **Translation**: translate speech between any two of the 5 languages
- **Re-voicing**: speak the transcript or translation in a cloned voice, so a recording comes out in another language in your own voice
- **Studio pipeline**: record a take and run any mix of clean → transcribe → translate → re-voice in one go
- **Voice library**: save, rename, play and delete voices and generated clips; 5 free [sample voices](#sample-voices) are built in

## How the API Works

Uploads must be 16-bit PCM WAV (stereo is mixed to mono) and within the [limits](#nvidia-models-used) above. Bad uploads are rejected straight away with a 400 (or 413 for size) and a plain-language `detail`.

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
| `GET` | `/audio/...` | Serve stored audio files and the sample voices (`/audio/samples/...`) |
| `GET` | `/` | The app itself (the built frontend), served by the same server |

## Sample Voices

Five ready-made voices ship with the app (`backend/sample_voices/`), so anyone can clone straight away without recording. They are listed first, marked **Sample voice · CC BY 4.0**, and are read-only.

| Voice | Source | Speaker |
|-------|--------|---------|
| Sample · English (female) | LibriTTS-R | 4970 |
| Sample · English (male) | LibriTTS-R | 908 |
| Sample · French (female) | Multilingual LibriSpeech | 2154 |
| Sample · Spanish (male) | Multilingual LibriSpeech | 3468 |
| Sample · German (male) | Multilingual LibriSpeech | 4705 |

Each is a volunteer reader from [LibriVox](https://librivox.org) public-domain audiobook recordings, picked for clean audio (each clone was checked by transcribing it back). `backend/sample_voices/manifest.json` records the exact utterance each one came from.

### Credits

- **LibriTTS-R**: Y. Koizumi et al., "LibriTTS-R: A Restored Multi-Speaker Text-to-Speech Corpus", 2023. https://www.openslr.org/141/, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Multilingual LibriSpeech (MLS)**: V. Pratap et al., "MLS: A Large-Scale Multilingual Dataset for Speech Research", 2020. https://www.openslr.org/94/, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Changes made:** each clip was cut to under 10 s at a pause, resampled to 24 kHz mono 16-bit WAV, and volume-matched.

## Setup

Requirements: Python 3.11+, Node.js 20.19+ (or 22.12+), and a free [Nvidia API key](https://build.nvidia.com).

```bash
git clone https://github.com/kuldeep7688/AI_VOICE_STUDIO.git
cd AI_VOICE_STUDIO
./start.sh
```

The first run creates `backend/.env` and stops. Put your key in it (`NVIDIA_API_KEY=nvapi-...`), then run `./start.sh` again. It installs everything, builds the app and opens it in your browser at `http://127.0.0.1:8000`. Later runs start in a few seconds. Press Ctrl+C to stop.

Options: `PORT=9000 ./start.sh` picks the port (by default 8000, or the next free one), and `NO_BROWSER=1` skips opening the browser. To change the key or other settings, edit `backend/.env` and run `./start.sh` again.

## Development

To work on the code with live reload, run the backend and frontend in two terminals:

```bash
# Backend (http://localhost:8000)
cd backend && source venv/bin/activate && uvicorn main:app --reload

# Frontend (http://localhost:5173, proxies /api, /audio and /docs to :8000)
cd frontend && npm run dev
```

Checks:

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

The code layout, API design and job system are described in [`docs/design-docs/architecture.md`](docs/design-docs/architecture.md).

To try the 4 models directly, without the app, open [`notebooks/nim_models_test.ipynb`](notebooks/nim_models_test.ipynb). It runs every model, then the full pipeline, using the sample voices as input.

## Roadmap / Ideas

These features are not built yet:

- Preset-voice TTS (`magpie-tts-multilingual`), for speech without a saved voice. Hosted `chatterbox-multilingual-tts` can't clone (it rejects voice prompts)
- Pick the spoken language for Transcribe and for Re-voice without Translate
- Real-time streaming ASR and push-to-talk voice chat over WebSocket (`nemotron-asr-streaming` + LLM + TTS)
- Lip-Sync Studio (`LipSync`): sync a speaking-face video to generated audio
- Waveform trim/crop editor, playlist, keyboard shortcuts
- Demo ideas: "self-voiced podcast" (record → clean → transcribe → edit → re-voice), a real-time translator that speaks in your own voice
