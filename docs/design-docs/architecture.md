# ARCHITECTURE.md

## AI Voice Studio -- Architecture

### Overview

```
┌──────────────────────────────────────────────────────────────┐
│                    Frontend (React + Vite + TailwindCSS)      │
│  ┌──────────┐  ┌──────────────┐  ┌──────────┐               │
│  │VoiceClone│  │StudioRecorder│  │ Library  │  Tab switcher  │
│  └────┬─────┘  └──────┬───────┘  └────┬─────┘               │
│       │               │               │                       │
│  ┌────┴───────────────┴───────────────┴────┐                  │
│  │           api.ts (fetch wrapper)         │  HTTP + poll   │
│  └────────────────────┬────────────────────┘                  │
└───────────────────────┼──────────────────────────────────────┘
                        │
┌───────────────────────┼──────────────────────────────────────┐
│              Backend (FastAPI + Uvicorn)                      │
│                       │                                       │
│  ┌────────────┐  ┌───┴────┐  ┌──────────┐  ┌──────────┐    │
│  │ router/tts │  │router/ │  │router/   │  │router/   │    │
│  │ /clone,etc │  │asr     │  │clean     │  │studio/lb │    │
│  └─────┬──────┘  └───┬────┘  └────┬─────┘  └────┬──────┘    │
│        └──────────────┼───────────┼─────────────┘           │
│                       │                                      │
│  ┌────────────────────┴─────────────────────────────┐       │
│  │              nvidia_client.py (httpx async)       │       │
│  └──────────────────────┬───────────────────────────┘       │
└─────────────────────────┼────────────────────────────────────┘
                          │
          ┌───────────────┼───────────────┐
          ▼               ▼               ▼
    [magpie-tts]  [whisper-large-v3] [riva-translate-1.6b] [bnr]
    NVCF gRPC      NVCF gRPC          NVCF gRPC           NVCF gRPC
```

### Backend Architecture

```
backend/
├── main.py              # FastAPI app, CORS, static files, lifespan (discovery + job cleanup)
├── config.py            # Settings from .env (NVIDIA_API_KEY, function ids, limits)
├── models.py            # Pydantic schemas
├── nvidia_client.py     # NIM client: gRPC (riva-client) for ASR/NMT/TTS/BNR, httpx for function-id discovery
├── job_manager.py       # In-memory job queue + expiry loop
├── routers/
│   ├── tts.py           # POST /api/tts/clone
│   ├── asr.py           # POST /api/asr, /api/asr/translate
│   ├── cleanup.py       # POST /api/clean
│   ├── studio.py        # POST /api/studio/pipeline
│   ├── library.py       # GET/POST/PATCH/DELETE /api/voices (samples listed first, 403 on change), GET/DELETE /api/clips
│   ├── jobs.py          # GET /api/jobs/:id
│   └── uploads.py       # Shared upload checks (400/413)
├── services/
│   ├── audio_service.py # WAV parsing, validation, stereo → mono
│   ├── frontend.py      # Serves the built React app (frontend/dist) at /, mounted last
│   ├── sample_voices.py # Built-in CC BY 4.0 voices from backend/sample_voices/manifest.json
│   └── storage.py       # Local filesystem CRUD; resolve_voice_path() checks samples first
└── uploads/
    ├── voices/          # Voice reference samples
    ├── clips/           # Generated audio
    └── recordings/      # Created at startup; not written by the app today
```

### API Design

All generative endpoints return a `job_id`. The client polls `GET /api/jobs/:id` for status.

**Job Response:**
```json
{
  "job_id": "j_abc123",
  "status": "processing",
  "progress": 60,
  "step": "transcribe",
  "steps_completed": 2,
  "total_steps": 4,
  "result": { "audio_url": null, "text": "Hello world", "translated_text": null },
  "error": null
}
```

**API Surface (12 endpoints):**

| Method | Path | Returns |
|--------|------|---------|
| POST | /api/tts/clone | { job_id } |
| POST | /api/asr | { job_id } |
| POST | /api/asr/translate | { job_id } |
| POST | /api/clean | { job_id } |
| POST | /api/studio/pipeline | { job_id } |
| GET | /api/jobs/{job_id} | Job status |
| GET | /api/voices | Voice[]: built-in samples first, then the user's newest first. Each has `audio_url`, `builtin`, `attribution` |
| POST | /api/voices | { id, name } |
| PATCH | /api/voices/{id} `{name}` | Voice (400 blank/too long, 403 sample, 404 unknown) |
| DELETE | /api/voices/{id} | 204 (403 for a sample voice) |
| GET | /api/clips | Clip[] |
| DELETE | /api/clips/{id} | 204 |
| GET | /api/models | Model[] |
| GET | / | The built React app (`frontend/dist`), when it exists |

### Data Flow

**Voice Cloning:**
```
Record/Upload → Save voice (POST /api/voices) → Select voice → Type text
→ POST /api/tts/clone { voice_id, text } → Poll job → Play audio → Save clip
```

**Studio Pipeline:**
```
Record audio → Check stages (clean/transcribe/translate/revoice)
→ Select voice (if revoice) → POST /api/studio/pipeline
→ Poll job → View per-stage results → Play/save output
```

### Job System

- In-memory dict: `Map<job_id, JobState>`
- Jobs run as asyncio background tasks
- Finished (done/failed) jobs expire after `JOB_EXPIRY_SECONDS` (1 hour); running jobs are never removed
- The cleanup loop starts with the app (FastAPI lifespan) and runs every `JOB_CLEANUP_INTERVAL_SECONDS` (15 minutes)
- Polling interval: 2 seconds from frontend

### Frontend Architecture

```
App.tsx  (ErrorBoundary → ThemeProvider → AppProvider)
├── Sidebar (nav: Home | Studio | Cloning | Library, backend status, Help, theme toggle)
├── TopAppBar + ScreenHeader (title + model pill)
├── [Active screen]  (opens on Home)
│   ├── HomeScreen (overview, NVIDIA thanks, pipeline steps, models, languages, sample-voice credits, limits, GitHub link; facts from lib/projectInfo.ts)
│   │
│   ├── VoiceCloningScreen
│   │   ├── VoiceSampleInput (upload / drag & drop / record, ≤15 s check)
│   │   ├── ClonedVoicePicker (saved voices)
│   │   ├── TextInput (text + language)
│   │   ├── GenerateButton
│   │   └── AudioPlayer (play/pause/seek/±5 s/volume/export)
│   │
│   ├── StudioRecorderScreen
│   │   ├── record / pause / stop / upload controls, Gain + Comp knobs (ui/Knob)
│   │   ├── WaveformViz (live waveform)
│   │   ├── pipeline step checkboxes + target language + re-voice voice
│   │   └── StageOutput (per-step results, partial results on failure)
│   │
│   └── LibraryScreen
│       ├── [Voices | Clips] SegmentedControl
│       ├── VoiceCard[] (real waveform, play, rename in place, delete with confirm; samples: CC BY badge, no rename/delete)
│       └── ClipRow[] (play, download, delete with confirm)
├── AudioPlaybackBar (library player, shows the item name)
└── AppFooter (version, API Docs link)
```

**Hooks:**
- `useJobPolling(jobId)` -- polls /api/jobs/:id every 2s, returns { status, result, error }
- `useRecorder()` -- MediaRecorder wrapper with pause/resume and a live analyser
- `useAudioPlayer()` -- HTMLAudioElement wrapper: play, pause, seek, volume, duration, currentTime
- `useVoices()` / `useClips()` -- library lists with refresh and delete
- `useWaveformPeaks(url)` -- decodes a stored file into waveform bars
- `useBackendHealth()` -- polls /api/health for the sidebar status dot

**State Management:**
- `AppContext` -- active screen
- `ThemeContext` -- dark/light, saved in localStorage
- Screen-local state via useState

### Error Handling

| Layer | Strategy |
|-------|----------|
| NIM API | nvidia_client.py wraps all calls and maps gRPC errors (rate limit, unavailable, bad input) to plain messages; no automatic retry |
| Jobs | status: "failed", error: { stage, message } |
| Files | 16-bit PCM WAV only (stereo is mixed to mono), max 15 s voice samples, 16 MB upload limit (413). Checked by `routers/uploads.py` before any job is created; bad files get a 400 with a plain reason. Recordings have no fixed length limit: Whisper input is chunked (see below) |
| Frontend | api.ts handles all HTTP errors uniformly, ErrorBanner for display |

### NIM Models Used

| Model | Endpoint |
|-------|----------|
| magpie-tts-zeroshot | /api/tts/clone, pipeline "revoice" |
| whisper-large-v3 | /api/asr, /api/asr/translate, pipeline "transcribe"/"translate" |
| riva-translate-1.6b | /api/asr/translate, pipeline "translate" (non-English targets) |
| bnr | /api/clean, pipeline "clean" |

### Model selection

Decided 2026-12-15, after NVIDIA retired the hosted `canary-1b-asr` NVCF function (404, removed from the catalog). Every candidate was called live on the same clips (clean, heavy-noise, accented English; fr/de/es/hi speech) with the project's free developer key.

| Job | Chosen | Rejected (why) |
|-----|--------|----------------|
| ASR | whisper-large-v3 (`language_code="multi"` auto-detects) | parakeet-1.1b-rnnt-multilingual (swapped and dropped words on noise); parakeet-tdt-0.6b-v2, parakeet-ctc-1.1b, nemotron-asr-streaming (English-only, failed on noise) |
| Translation | riva-translate-1.6b over gRPC (`NeuralMachineTranslationClient`) | riva-translate-4b-instruct-v2 (hallucinated "Zurich→Geneva"); megatron-1b-nmt (worker link failures) |
| Cloning TTS | magpie-tts-zeroshot (12 locales incl. our 5) | chatterbox-multilingual-tts (hosted build rejects voice prompts); magpie-tts-multilingual (preset voices only) |
| Cleanup | bnr | studiovoice (distorts words: "fox→fofs"; heavy noise became gibberish) |

Pipeline rules that came out of the bake-off:
- **Transcribe the original audio, never the BNR output.** BNR artefacts made Whisper worse.
- **Translate by pivoting through English.** Whisper `task:translate` gives speech→English. riva-translate-1.6b has no source auto-detect, so it translates that English into the target. Whisper's English translation of Hindi speech is the weakest link.
- Riva Translate needs `es-US` for Spanish (bare `es` fails). Text is split into sentences before NMT, or sentences get glued together.
- Discovery matches exact catalog names and ACTIVE status only, so a lookalike (e.g. the 4B translate model) or a retired function is never picked.
- **Chunk Whisper input ourselves.** The hosted Whisper cuts audio into 30 s windows and can drop the words on a window edge (measured: one full sentence lost at ~30 s in a 77 s recording). `_split_pcm_on_silence` sends <= 25 s pieces cut at the quietest 20 ms frame near the limit, in parallel. Coverage went from 93% to 96% (what's left is number formatting).
- **Hindi needs shorter pieces.** Whisper has a fixed token budget per window, and Devanagari uses many tokens: the hosted model silently stops after ~20 Hindi words. A piece that comes back in Devanagari and is longer than 6 s is re-run as <= 6 s pieces with `language="hi"` pinned (on short pieces, auto-detect returned Urdu script). This costs extra calls only for Hindi.
- **Pipeline steps always run in the order clean → transcribe → translate → revoice**, whatever order the request lists them in. Unknown steps and unsupported `target_language` values are a 400.

## Sample voices

`backend/sample_voices/` holds 5 short clips (24 kHz mono 16-bit WAV, 8.5–9.7 s) and `manifest.json`, which gives each one's id, name, language, file, duration, source (dataset, speaker, utterance) and attribution. They come from LibriTTS-R and Multilingual LibriSpeech, both CC BY 4.0. Unlike `uploads/`, this folder is tracked in git.

- `services/sample_voices.py` loads the manifest once and turns each entry into a `VoiceResponse` with `builtin: true`.
- `GET /api/voices` lists the samples first, in manifest order. Rename and delete return 403.
- `/audio/samples/` is a static mount on that folder, added before the `/audio` mount so it takes priority.
- Cloning and the Studio's re-voice step find the audio with `storage.resolve_voice_path(voice_id)`, which checks samples before the user's voices.
- The frontend never builds voice URLs itself; it plays `audio_url`.

## Running: one server

`./start.sh` (repo root) sets up and runs the whole app with one command. See [2026-12-16-one-command-start.md](2026-12-16-one-command-start.md).

- When `frontend/dist/index.html` exists, `services/frontend.py` mounts the build at `/`. It is called at the end of `main.py`, after every router and the `/audio` mounts, because a mount at `/` catches every path not matched before it.
- The frontend calls relative paths (`/api`, `/audio`, `/docs`), so it works from whatever port the backend uses. In development, the Vite proxy forwards those paths to `localhost:8000`; CORS still allows `localhost:5173` for that case.
- `start.sh` keeps the key in `backend/.env` (there is no settings screen): it creates the file from `.env.example`, stops with instructions while the key is empty or the placeholder, then installs only what changed (checksums of `requirements.txt` and `package-lock.json`), rebuilds only when frontend sources are newer than `dist`, picks port 8000 or the next free one, binds `127.0.0.1`, and stops the server on Ctrl+C.
