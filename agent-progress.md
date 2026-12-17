# Agent Progress

---

## Session 1 — 2026-07-06 (Design Phase)

**Time:** Not recorded (prior session before this tracking was established)

### Done
- Product scope defined (MVP: Voice Cloning + Studio Recorder + Library)
- Architecture designed (orchestrated backend, job queue, polling)
- API surface designed (12 endpoints)
- Frontend component tree designed (3 tabs, ~12 components)
- Spec written: `docs/superpowers/specs/2026-07-06-ai-voice-studio-mvp-design.md`
- Documentation: AGENTS.md, ARCHITECTURE.md, PRODUCT.md
- Implementation plan: `docs/superpowers/plans/2026-07-06-ai-voice-studio-mvp.md`

### Next Steps
- Execute implementation plan (tasks 1-22)

### Learnings / Cautions
- N/A (design phase)

---

## Session 2 — 2026-07-06 (Implementation Phase)

**Time:** ~20:00–21:30

### Done
- Created backend directory structure, requirements.txt, .env.example
- Created `backend/config.py` (pydantic-settings from .env)
- Created `backend/models.py` (all Pydantic schemas + enums)
- Created `backend/services/audio_service.py` (WAV validation, duration, mono conversion)
- Created `backend/services/storage.py` (local filesystem save/load/delete)
- Created `backend/nvidia_client.py` (async httpx client for TTS, ASR, BNR)
- Created `backend/job_manager.py` (in-memory async job queue with expiry cleanup)
- Created 6 routers: tts, asr, cleanup, studio, library, jobs
- Created `backend/tests/` — 25 passing tests (pytest)
- Verified backend boots at localhost:8000
- Scaffolded frontend with Vite + React + TypeScript + TailwindCSS v4
- Created `frontend/src/globals.css` (dark theme design tokens + Emil Kowalski animations)
- Created `frontend/src/lib/api.ts` (all 12 HTTP API calls)
- Created `frontend/src/lib/blobUtils.ts` (URL helpers, duration formatter)
- Created 5 hooks: useJobPolling, useRecorder, useAudioPlayer, useVoices, useClips
- Created `frontend/src/context/AppContext.tsx` (screen state)
- Created UI primitives: SectionLabel, Panel, Button, IconButton, Pill, StatusDot, VoiceTag, WaveformBars, HelpFab
- Created App Shell: Sidebar, ScreenHeader
- Created common: AudioPlaybackBar, ErrorBanner, JobPollingOverlay
- Created VoiceCloningScreen (record/upload, voice picker, generate)
- Created StudioRecorderScreen (mic circle, 4 pipeline stages, run bar)
- Created LibraryScreen (voices grid + clips list with tabs)
- Created App.tsx with AppProvider + sidebar-driven screen switching
- Fixed: LucideIcon type import in PipelineStageCard
- Fixed: CSS @import order for Google Fonts
- Fixed: App.test.tsx — tests failed due to duplicate text "Voice Cloning" in sidebar + screen header; used `getAllByText`
- Verified TypeScript strict clean, Vite build succeeds (225KB JS + 21KB CSS gzipped)
- 6 frontend tests passing
- Updated `agent-progress.md` and `session-handoff.md` with session tracking format

### Next Steps
- Commit all work to git
- Run `bash init.sh` for full verification
- Set up NVIDIA_API_KEY in backend/.env for real NIM API integration
- Integration testing with actual Nvidia models (TTS, ASR, BNR)

### Learnings / Cautions
- TailwindCSS v4 uses `@tailwindcss/vite` plugin — no `tailwind.config.ts` needed, use `@theme` in CSS
- TailwindCSS v4: `@apply` with arbitrary values needs `!important` suffix (e.g., `@apply !outline-2`)
- Vite proxy config matches full paths (`/api` matches `/api/health`, `/api/jobs/abc`)
- `pytest-asyncio` needs `mode=auto` in `pytest.ini` for async test functions to work without decorators
- `lucide-react` v0.475+ uses `LucideIcon` type from `lucide-react` directly (not a separate path)
- Vitest needs `environment: 'jsdom'` and `setupFiles` in vite.config.ts for React Testing Library
- CSS `@import` must come before `@tailwind` directives or they get overridden
- `getByText` throws on multiple matches. Sidebar and screen header both have "Voice Cloning" — use `getAllByText` when duplicates are intentional
- Backend uses Python 3.14.2 — ensure compatibility with httpx/pydantic versions

---

## Session 3 — 2026-07-07 (Design Tokens + Selection States Fix)

**Time:** ~00:00–04:20

### Done
- Fixed design tokens for TailwindCSS v4 architecture:
  - Moved color definitions from inline `@theme` block to `:root` + separate `@theme` block referencing CSS variables
  - Improved color contrast hierarchy: `--surface #161616` (was #111111), `--surface-hover #1f1f1f`, `--border #2a2a2a`, `--border-strong #3a3a3a`
  - Added `--text-subtle #5a5a5a` for tertiary text
  - Added `--accent-solid: rgba(118, 185, 0, 0.25)` for visible selection states
  - Registered all colors in `@theme` block for Tailwind utility class access
- Fixed TypeScript errors:
  - `StageOutput.tsx`: template literal type issue (extracted to variable)
  - `AppContext.tsx`: `ReactNode` type-only import
  - `vite.config.ts`: `@ts-expect-error` for vitest config type mismatch
- Fixed selection states not showing green:
  - Root cause: Tailwind v4 doesn't support `bg-[--accent-solid]` arbitrary syntax for theme-registered colors
  - Solution: Use `bg-accent-solid` (Tailwind utility) instead of arbitrary CSS variable syntax
  - Updated: `Sidebar.tsx`, `ClonedVoicePicker.tsx`, `PipelineStageCard.tsx`
- Verified with Playwright:
  - Sidebar navigation active state: `backgroundColor: rgba(118, 185, 0, 0.25)`
  - Pipeline stage selected state: `backgroundColor: rgba(118, 185, 0, 0.25)`, `borderColor: rgb(118, 185, 0)`
- Vite build succeeds (225.10 kB JS, 21.56 kB CSS)
- 6 frontend tests passing
- Updated `feature_list.json`:
  - `feat-frontend-design-tokens`: completed
  - `feat-frontend-ui-primitives`: completed (selection states verified working)

### Next Steps
- Run `bash init.sh` for full project verification
- Commit all work to git
- Set NVIDIA_API_KEY in backend/.env for real NIM API integration
- Integration testing with actual Nvidia models

### Learnings / Cautions
- TailwindCSS v4 requires `@theme` block to register CSS custom properties as design tokens — without it, utilities like `bg-accent` won't work
- Tailwind v4 arbitrary value syntax `bg-[--var]` doesn't work for theme-registered colors — must use `bg-colorname` utility
- Color contrast needs at least 9-12 hex units between surfaces for visible separation on dark themes
- Selection states need ~25% opacity minimum on dark backgrounds to be visible (10-15% is imperceptible)
- Playwright browser automation is essential for verifying visual states — console logs and snapshots catch issues manual testing misses

---

## Session 4 — 2026-07-07 (UI Refresh Brainstorming + Planning)

**Time:** ~04:20–05:00

### Done
- Brainstormed UI refresh with user: grid layout refactor, dual theme system (amber/terracotta), sidebar redesign
- Clarified design decisions: both themes with toggle, sidebar included in scope, update primitives in-place, phased approach
- Explored frontend codebase thoroughly (all components, hooks, context, globals, routing)
- Created design doc: `docs/design-docs/2026-07-07-ui-refresh-theme-system.md`
- Created implementation plan: `docs/exec-plans/active/2026-07-07-ui-refresh-theme-system.md`
- Updated `feature_list.json` with 4 new UI refresh features (feat-ui-theme-system, feat-ui-voice-cloning, feat-ui-studio-recorder, feat-ui-library) — all in "pending" status
- Updated `agent-progress.md` and `session-handoff.md`

### Next Steps
- Execute Phase 1: Theme System + Shell Refactor (feat-ui-theme-system)
  - Update globals.css with dual theme tokens
  - Create ThemeContext with localStorage persistence
  - Refresh sidebar (capsule nav + theme toggle)
  - Update all UI primitives
  - Write tests, verify build

### Learnings / Cautions
- System uses 3 views (Voice Cloning, Studio Recorder, Library) rendered via AppContext state — no router
- Theme toggle must use `data-theme="dark/light"` on `<html>` element for CSS scoping
- CSS `transition-property` should be limited to `background-color, color, border-color` for smooth theme toggles (avoid transitioning transforms)
- TailwindCSS v4 requires `@theme` block to register CSS vars — any new color tokens need registration there
- Current accent is NVIDIA green `#76b900` — replace with amber `#DDAA77` / terracotta `#C87A53`

---

## Session 5 — 2026-07-18 (Stitch Studio UI Implementation)

**Time:** ~01:45–02:00

### Done
- Implemented **Stitch Studio UI** 7-phase implementation plan:
  - **Phase 1:** Design System Foundation — dual-theme `globals.css` (dark: navy/green accents; light: white/lavender), `@theme` block with all tokens, `[data-theme]` CSS variables, glass-panel utilities, theme transition. `index.html` with Material Symbols CDN + theme-preservation inline script. `ThemeContext.tsx` with localStorage persistence. Removed `lucide-react`, created `Icon.tsx` (Material Symbols wrapper), updated 11 source files
  - **Phase 2:** Layout Shell — `Sidebar.tsx` (256px w-64, brand + "AI Voice Studio" + "Pro Audio Engine", New Project button, nav items Studio/Cloning/Library with active state, Status/Help footer with theme toggle). `TopAppBar.tsx` (sticky h-16 with backdrop-blur, search bar, notification/settings/avatar). `AppFooter.tsx` (fixed bottom left-64, engine version v2.4.0, pulse status dot, API Docs/Support). `App.tsx` with ThemeProvider + layout. `ScreenHeader.tsx` simplified (title + model pill only)
  - **Phase 3:** UI Primitives — `GlassPanel.tsx` (glassmorphism with backdrop-blur, optional onClick). `Button.tsx` (4 variants: primary, primary-container, secondary, ghost — all theme-aware). `SegmentedControl.tsx` (pill-shaped rounded-full tab switcher). `Knob.tsx` (DAW-style conic-gradient rotary control). `Pill.tsx` (rounded-full badge). Removed `HelpFab.tsx` from all screens
  - **Phase 4:** Voice Cloning Screen — 12-col grid: Create New Voice (7 cols) with Upload/Record two-card `VoiceSampleInput`, naming input + Save button. Technical Specs aside (5 cols) with audio visualization placeholder + Pro Workshop Tips panel. Full-width Test Voice Output with textarea + generate + custom `AudioPlayer` (seek bar with glow dot, transport controls, volume slider, Export button)
  - **Phase 5:** Studio Recorder Screen — Main canvas: Studio Toolbar (project name/sample rate/timer), waveform viewport with grid overlay + zoom. Transport controls glass panel (Stop/Record/Pause with labels). Live Transcription preview. Right sidebar (w-80): pipeline checkbox stages (Clean/Transcribe/Translate with language dropdown/Re-voice with voice dropdown), Sensitivity section with Gain+Comp Knobs, Run Pipeline button
  - **Phase 6:** Library Screen — `SegmentedControl` for Voices/Clips tabs. Voices grid: glass cards with waveform preview, play button, hover actions (play/delete), dashed "Clone New Voice" add card. Clips table in `GlassPanel` with Name/Duration/Created/Actions columns (play/download/delete). Empty states with "Go to Studio" buttons. Created `VoiceCard.tsx` and `ClipRow.tsx`
  - **Phase 7:** Tests & Verification — Updated `App.test.tsx` for new shell. Verified: `npx tsc --noEmit` clean, `npm run build` succeeds, 11 frontend tests pass, backend 25 tests pass, server boots and responds to health

### Next Steps
- Visual verification of Stitch Studio UI in browser (manual)
- Integration testing with NVIDIA_API_KEY for real NIM API calls
- Remove old `figma_design/` directory if it exists

### Learnings / Cautions
- TailwindCSS v4 uses CSS `@theme` block — no separate `tailwind.config.ts` needed
- Material Symbols replaced lucide-react across 11 files, 14 icon instances
- Theme transition on `<html>`: `transition: color 300ms ease-out, background-color 300ms ease-out`
- Backward-compatible CSS variable aliases (`--text`, `--accent`, `--border`) prevent breaking existing components during migration
- Glass panel pattern: `bg-white/[var(--glass-opacity)] backdrop-blur-xl border border-white/10`

---

## Session 6 — 2026-07-18 (Logging + Bugfixes + gRPC Plan)

**Time:** ~09:50–11:45

### Done
- **Phase 1: Backend Logging Infrastructure (7 tasks)**
  - Added `LOG_LEVEL`, `LOG_FORMAT`, `LOG_FILE` settings to `config.py`
  - Configured root logger via `dictConfig` in `main.py` with text/JSON formatters, console + optional rotating file handler, suppressed uvicorn/httpx to WARNING, startup/shutdown messages
  - Added global error middleware in `main.py` catching unhandled exceptions with full stack traces
  - Added `logging.getLogger(__name__)` to all 6 routers (tts, asr, cleanup, studio, library, jobs) with INFO on request entry, WARNING on 404s, DEBUG on job poll
  - Added logging to `nvidia_client.py`: DEBUG `_call` with timing + retry warnings + error logs, INFO on all 4 method entry/exit with sizes
  - Added logging to `job_manager.py`: INFO create/start/done/fail, DEBUG update status transitions, INFO cleanup loop, ERROR with full traceback
  - Added logging to `storage.py` (INFO saves, WARNING deletes) and `audio_service.py` (DEBUG validation, WARNING duration parse)
  - Updated `.env.example` with LOG_LEVEL/LOG_FORMAT/LOG_FILE documentation
- **Phase 2: Frontend Logging Infrastructure (5 tasks)**
  - Created `frontend/src/lib/logger.ts`: zero-dependency `createLogger(context)` with level filtering, timestamp prefix, dev-mode debug/prod-mode warn
  - Wrapped all 12 api.ts functions with `apiCall<T>()` with request/response timing and error logging
  - Added `createLogger` to all 5 hooks (useJobPolling, useRecorder, useAudioPlayer, useVoices, useClips) — replaced silent catches with `log.error()`
  - Added `createLogger` to 3 screen components (VoiceCloningScreen, StudioRecorderScreen, LibraryScreen) and AppContext for user action logging
  - Created `ErrorBoundary.tsx` (class component, logs unhandled React render errors) and wrapped App in `main.tsx`
- **Phase 3: Voice Recording Bugfixes**
  - Browser DSP enabled: `echoCancellation: true`, `noiseSuppression: true`, `autoGainControl: true` in `useRecorder.ts`
  - MediaRecorder forced to Opus codec with 128kbps bitrate (was default low-bitrate whatever browser chose)
  - Removed time-slicing argument from `recorder.start()` — was causing lossy chunks
  - `blobToWav()` fix 1: `new Float32Array(audioBuffer.getChannelData(0))` to copy data BEFORE `finally { audioContext.close() }` — Float32Array invalidated after close()
  - `blobToWav()` fix 2: WAV header `numChannels = 1` (was `audioBuffer.numberOfChannels` which returned 2 for stereo decks, but data was always single-channel)
- **Phase 4: BNR Placeholder + Sidebar Icons**
  - Discovered all Nvidia audio models use gRPC, not REST HTTP — documented as planned
  - `main.py`: BNR status set to `"planned"` instead of `"available"`
  - `nvidia_client.bnr_denoise()`: raises descriptive `NvidiaAPIError(503)` with gRPC explanation
  - `cleanup.py` POST /cleanup: returns 503 with coming-soon response
  - `studio.py` clean step: raises clear error when BNR is unavailable
  - `StudioRecorderScreen`: clean pipeline checkbox disabled with "(COMING SOON)" badge
  - `Sidebar.tsx`: replaced raw `<span className="material-symbols-outlined">` with `<Icon>` component (sets `font-variation-settings` CSS var that font needs)
- **Phase 5: gRPC Implementation Plan**
  - Created `docs/exec-plans/active/2026-07-18-grpc-nim-client.md`
  - Based on actual NVIDIA skills repo code patterns: `nvidia-riva-client` package, `riva.client.Auth` for gRPC auth, `ASRService.offline_recognize()` for Canary-1B, `SpeechSynthesisService.synthesize()` for Magpie TTS
  - Covers NVCF function ID auto-discovery, sync-to-async pattern (`asyncio.to_thread`), audio format requirements
  - Documents Magpie TTS Zeroshot access approval requirement and MaxineBNR proto caveat
- **Phase 6: Reusable Recording Skill**
  - Created `~/.agents/skills/clean-browser-audio-recording/SKILL.md` with all 3 fix patterns documented for reuse
- **Verification:** 25 backend tests pass, 11 frontend tests pass, TypeScript clean, lint passes, Vite build succeeds (236KB JS + 34KB CSS), recording quality confirmed improved

### Next Steps
- Commit all work in 4 groups: logging, recording fixes, BNR+sidebar, docs
- Implement gRPC NIM client per the plan
- Remove COMING SOON badges and 503 placeholders once gRPC verified

### Learnings / Cautions
- FastAPI `on_event("shutdown")` is deprecated — should migrate to lifespan handlers in future cleanup
- `npx tsc -b` (build mode) is stricter than `npx tsc --noEmit` — caught unused `React` import in ErrorBoundary that `--noEmit` didn't
- With React 18+ JSX transform, `import React` is unnecessary for JSX — just import `Component`, `ReactNode`, `ErrorInfo`
- Backend logging via Python's `logging` module works seamlessly across routers/services without DI
- Frontend logger with `import.meta.env.DEV` auto-switches between debug (dev) and warn (prod) levels — Vite dead-code-eliminates debug calls in production build
- **All Nvidia audio models require gRPC** (`grpc.nvcf.nvidia.com:443` with NVCF function IDs) — the REST HTTP URLs in the current nvidia_client.py are wrong and all audio endpoints will fail until rewritten
- **Recording quality fix requires all 3 changes together:** DSP constraints + Opus 128kbps + no time-slicing — any one alone isn't enough
- **blobToWav gotcha:** `AudioBuffer.getChannelData()` returns a live Float32Array view — must `new Float32Array(original)` to copy before `audioContext.close()` zeros it

## Session 7 — 2026-12-15 (Full-app QA review, no code changes)

**Time:** ~21:53–22:10 (local)

### Done
- Ran the full verification suite and a live end-to-end test against the real NVIDIA endpoints (macOS `say` speech samples: clean, noisy, voice sample)
- Drove the whole UI in Playwright (fake mic fed from a WAV file), tested every button, knob and player control, both themes
- Removed all test voices/clips created during the session from the library

### Results
- WORKS (live): BNR clean (noise floor 1991 → 19), Save Voice, TTS clone (ASR read back exact text), recording + live bar waveform, Clean-only pipeline, audio player play/pause/seek/volume, theme toggle + persistence, Library tabs, delete
- BROKEN — blocker: hosted Canary-1B NVCF function `b0e8b4a5-…` is retired (404 for this key, not in catalog). Transcribe, Translate, and any pipeline with transcribe/translate/revoice fail with a raw gRPC NOT_FOUND
  - Verified working replacements: ASR `ai-parakeet-tdt-0_6b-v2` (d3fe9151-…), `ai-whisper-large-v3`, `ai-parakeet-1_1b-rnnt-multilingual-asr`; translation `ai-riva-translate-1_6b` (0778f2eb-…) via `NeuralMachineTranslationClient`, fr/de/hi OK, Spanish needs `es-US`
- Bugs found:
  - Library voice card: Edit (pencil) button calls onDelete → deletes voice instantly, no confirm
  - Second recording take ignored (Studio + Cloning): `recordingBlob`/`sampleBlob` only set when empty → pipeline re-runs on first take
  - Cloned voice picker uses its own `useVoices()` instance → newly saved voice not shown until screen remount (but is silently selected)
  - Error banner ✕ only clears screenError, never job errors; raw gRPC dumps shown to user
  - Pipeline failure discards completed stage outputs in the UI
  - ~70 Tailwind v3-style `x-[--var]` classes compile to invalid CSS in v4 (ErrorBanner, StageOutput, ClonedVoicePicker, TextInput, Panel, IconButton, VoiceTag, WaveformBars, AudioPlaybackBar)
  - Library ▶ on a card doesn't play; it only loads a bottom bar (invisible play button) that needs a second press
  - `rounded-full` mapped to 20px by @theme → large circles render as squircles
  - Drag & drop advertised on upload card but not implemented; upload gives no visual confirmation
- Non-functional controls: Gain/Comp knobs (hard-coded), Stop/Pause transport, Zoom ±, player Skip ⏮/⏭, Export Test Clip, New Project, Status, Help, Search, notifications, settings, avatar, API Docs, Support; "Live Transcription" + "Technical Specs" bars are placeholders
- Tooling: pytest writes into the real library (3 junk voices per run; 40 orphan WAVs in uploads/voices); frontend tests fail on Node 25+/26 (built-in localStorage shadows jsdom; pass with `NODE_OPTIONS=--no-experimental-webstorage`); ruff 0.16 default rules report 67 issues (no ruff config in repo)
- Dead code: RecordControls, PipelineStages, PipelineStageCard, JobPollingOverlay

### Next Steps
- Swap ASR/translate off Canary (decision pending with user), then fix the bug list above
- Isolate pytest storage (tmp_path + settings override)

### Learnings / Cautions
- NVIDIA can retire hosted NVCF functions without notice; discovery silently keeps a stale ID in a long-running server
## Session 8 — 2026-12-15 (Model swap + full bug-fix pass from the Session 7 QA)

**Time:** ~22:10 (Session 7 end) – ~23:00 (local)

### Done
- **Models (live bake-off with the free developer key, real speech clips):** ASR → `whisper-large-v3`; translation → Whisper speech→English + `riva-translate-1.6b` (gRPC NMT) for other targets; TTS clone now takes a language; cleanup stays `bnr`. Full results and rejected candidates are in `docs/design-docs/architecture.md` → "Model selection"
- **Backend:**
  - Exact-name, ACTIVE-only function discovery (+ `NMT_FUNCTION_ID`)
  - gRPC errors mapped to plain messages
  - Pipeline transcribes the ORIGINAL audio (BNR output hurt Whisper), reuses the transcript for translation, re-voices in the target language, and stores partial results after every step
  - Sentence-split before NMT (fixes "trimestrales.La")
  - pytest storage isolated (autouse tmp storage + FakeNvidiaClient)
  - `ruff.toml` added
- **Frontend: every Session 7 bug fixed:**
  - Recording: second take replaces the first; Stop/Pause/Resume work; the take preview shows waveform, duration, player and Export; take upload added
  - Knobs: Gain/Comp interactive (drag, wheel, arrows, double-click reset, `role=slider`) and applied via OfflineAudioContext before upload
  - Voice Cloning: drag & drop and sample confirmation; picker shares one `useVoices` and refreshes after a save; save errors shown; text-language select; Export clip; 15s limit enforced in the UI
  - Results and errors: partial results shown on failure; dismissable job errors
  - Library: edit-that-deleted button removed; deletes confirm; ▶ autoplays in a sticky bar with the item name and a close button; real waveforms
  - Cleanup: Tailwind v4 class/radius fixes; dead components deleted; fake chrome removed (New Project, search, bell, settings, avatar, Support, Zoom, fake specs); Backend status, Help and API Docs work; icon ligatures `aria-hidden`
- **Tooling:**
  - `tests/setup.ts` restores jsdom localStorage (Node 25+)
  - init.sh fixed (`((PASS++))` under `set -e`, no `timeout` on macOS, Node ≥18 check, false API-key warning)
- **Tests:** backend 40 (was 25), frontend 32 (was 11, 10 failing)
- Docs: README, architecture, product spec, feature_list.json (3 new entries with evidence)

### Verification
- pytest 40 passed · ruff clean · vitest 32 passed · tsc -b clean · oxlint clean · vite build OK · `bash init.sh` all 8 checks passed
- Live Playwright run against real NVCF (fake mic from WAV):
  - Pause freezes the clock; second take replaces the first; knobs work every way
  - Save refreshes the picker; FR clone round-trips exactly through ASR
  - 4-step pipeline on heavy-noise EN → perfect transcript → Spanish → re-voiced Spanish (verified by ASR)
  - Error dismiss works; Library autoplay, switch, close and delete-cancel work; dark and light themes OK
- Session test voices/clips deleted (library back to 11 voices / 5 clips)

### Next Steps
- Ask the user about deleting 9 silent 1.0s voices ("Test Voice"/"Voice 1"/"My Voice", Sep 19–20) and ~40 orphan WAVs in `backend/uploads/voices`, all leaked by the old non-isolated tests
- Nothing committed yet: the user decides on commit/PR (branch `docs/update-readme`)
- Possible: per-stage language for re-voice without translate; source-language override for Whisper; duplicate title (TopAppBar + ScreenHeader)

### Learnings / Cautions
- Hosted NVCF functions can be retired without notice. Discovery now ignores INACTIVE entries and warns about missing models at startup
- Don't feed BNR output to ASR. Riva NMT: `es-US` not `es`, no source auto-detect, split sentences first
- Material Symbols ligature text leaks into accessible names unless the icon span is `aria-hidden`
- Under `set -e`, `((x++))` with x=0 exits the script
- Playwright MCP intercepts `confirm()` dialogs itself; `page.once('dialog')` in run_code doesn't fire

## Session 9 — 2026-12-15 (Comprehensive re-check + fixes)

**Time:** ~23:00 – ~00:15 (local)

### Done
- Three layers of checks: automated (init.sh, pytest, ruff, vitest, tsc, oxlint, build); every API endpoint live against NVCF (`fullcheck.py`, 58 checks); full Playwright UI pass with a fake mic
- **Bugs found and fixed:**
  - Pipeline ran steps in request order (`revoice,transcribe` → re-voice before any text). It now always runs clean → transcribe → translate → revoice and drops duplicates
  - Unknown pipeline step → 500; unsupported pipeline `target_language` not checked. Both are now 400 with the valid values listed
  - Voice upload over 15 s or non-audio → 500. Non-audio to ASR/clean only failed inside the job ("file does not start with RIFF id"). New `routers/uploads.py` checks every upload first: 400 with a plain reason, 413 over 16 MB (that limit was documented but never enforced)
  - `convert_to_mono_wav` was broken (summed whole channels). It was unused, so stereo WAVs reached ASR unconverted. Rewritten and now used for every upload
  - **Hosted Whisper lost a whole sentence at its 30 s window edge.** Audio is now sent as ≤25 s pieces cut at the quietest point, in parallel (77 s recording: 93% → 96%, sentence recovered)
  - **Hosted Whisper stopped after ~20 Hindi words** (token budget per window). Hindi pieces >6 s are re-run as ≤6 s pieces with `hi` pinned (auto-detect returned Urdu script on short pieces). 14 s Hindi: 20 → 46/46 words
  - UI: the button briefly showed the previous run's step when starting; browser "Unable to decode audio data" is replaced with a plain message
- Tests: backend 40 → 66 (new `test_uploads.py`; ordering, validation, chunking and Hindi tests)
- Docs: README (upload rules, long recordings), architecture (limits row corrected: there was never a 60 s limit; new pipeline rules), feature_list.json
- Library restored to the pre-session baseline (11 voices / 5 clips, 51/5 files)

### Verification
- init.sh 8/8 · pytest 66 · ruff clean · vitest 32 · tsc clean · oxlint clean · build OK
- Live: 58/58, covering every endpoint, 5-language ASR, 9 translation pairs, clone in 5 languages verified by ASR round-trip, 8 pipeline combinations, and the error paths
- UI: every control on all 3 screens; delete Cancel and OK (the voice is also removed from the Studio list and the Cloning picker); dark and light themes; 1024 px with no horizontal overflow

### Next Steps
- Still open from Session 8: the user decides whether to delete 9 silent 1.0s test voices and ~40 orphan WAVs; nothing is committed yet
- Possible: a frontend test for the "Starting…" label; FastAPI `on_event` → lifespan (deprecation warnings)

### Learnings / Cautions
- "done" from hosted Whisper doesn't mean complete. It drops words at 30 s window edges and after ~20 Hindi words. Check coverage, not just status
- A looped test clip is a bad ASR length test, because Whisper skips repeated text. Use varied speech (macOS `say -f`)
- `audioop` is gone in Python 3.13+. Use `array('h')` for PCM work
- Playwright MCP confirm dialogs: use `browser_click` + `browser_handle_dialog`, not `page.once('dialog')` inside run_code

## Session 10 — 2026-12-16 (Project cleanup + voice rename)

**Time:** ~00:15 – ~01:30 (local)

### Done
- **Dead code removed:** RunPipelineButton, IconButton, Pill, VoiceTag components; `public/icons.svg`; `api.ts` transcribe/translate/cleanAudio; `downloadBlob`; `LanguageId`; `storage.save_recording/get_path/get_clip_path`; settings `api_base_url` (also from `.env.example`) and `max_recording_duration_secs`. All were unused
- **Bug: job expiry never ran.** `start_cleanup()` was never called, and the interval and expiry settings were ignored. Now `main.py` uses a FastAPI lifespan that runs discovery, starts the cleanup loop, and stops it on shutdown. This also removed the `on_event` deprecation warnings
- **Missing MVP feature: rename voice** (in the spec, never built). `PATCH /api/voices/{id}` plus a ✎ button on Library cards (Enter or click-away saves, Esc cancels, inline error). Saving a voice now uses the same name rules (trimmed, 1–100 characters)
- Docs: 3 finished plans moved `active/` → `completed/` (`active/.gitkeep` keeps the folder); architecture.md component tree, job system and error handling corrected (no retry on 429; no JobContext); tech-debt tracker filled (TD-1…6); product-spec tech stack; README (rename, PATCH, job-expiry settings); AGENTS.md docs tree

### Verification
- init.sh 8/8 · pytest 77, 0 warnings · ruff clean · vitest 34 · tsc clean · oxlint clean · build OK
- Live suite 58/58 after the backend changes
- Rename tested in Playwright end to end; library restored to baseline (11 voices / 5 clips)

### Next Steps
- The user decides: delete the 9 silent 1.0 s test voices and ~40 orphan WAVs in `uploads/voices`; commit
- Tech-debt items TD-1…TD-6 in `docs/exec-plans/tech-debt-tracker.md`

### Learnings / Cautions
- A 4-step pipeline saves the cleaned audio as its own clip, but the job result returns only the final audio URL. Test scripts that delete "their" clips by result URL leave the cleaned clip behind, so diff against a baseline instead
- pydantic-settings here uses `extra: "ignore"`, so removing a setting doesn't break old `.env` files that still have it
- Playwright: count list items only after waiting for them; an immediate count right after a screen switch can return 0 while the list is loading

### Addendum (later the same session): long re-voice bug
- Probing the limits found that clone/re-voice failed for any output over ~44 s (~140 words): gRPC's 4 MB default receive size, shown as "NVIDIA rate limit reached". Fixed: 64 MB channel options, plus an honest error message. Verified live up to 304 s of speech and a full 170 s, 4-step pipeline (see `fix-grpc-message-size`)
- The user stopped the old detached servers (87-day-old PIDs) and now runs the app from their own terminals. Live probes used a temporary backend on :8765, which was stopped afterwards
- The library now has the user's own new items (voices "test2" and "tom_cruise" plus their clips). The old `baseline_*.json` in the scratchpad is out of date; don't "restore" to it
- Learning: gRPC `RESOURCE_EXHAUSTED` also means "message too large" on the client side. Read `details()` before telling the user it's a quota problem
- Added a Home (landing) screen at the user's request, after approval of a short design (opens on Home). Facts live in `frontend/src/lib/projectInfo.ts`; keep its limits in step with `backend/config.py` (see `feat-home-screen`). Visual check used a temporary vite on :5199, stopped afterwards

## Session 11 — 2026-12-16 (Sample voices, NVIDIA thanks, languages)

**Time:** ~05:00 – ~06:45 (local)

### Done
- **Declined:** voice samples of named celebrities (impersonation and consent risk, against NVIDIA's terms, copyright). Offered free, licensed voices instead, and the user approved "built-in and read-only"
- **Built-in sample voices** (`feat-sample-voices`): 5 clips in `backend/sample_voices/`: English female (LibriTTS-R speaker 4970), English male (908), French female (MLS 2154), Spanish male (MLS 3468), German male (MLS 4705). Each clip is 8.5–9.7 s, 24 kHz mono, and volume-matched. All are CC BY 4.0 from LibriVox recordings; `manifest.json` gives the exact source of each
  - API: voices now carry `audio_url`, `builtin` and `attribution`. Samples are listed first, served at `/audio/samples/`, and rename or delete returns 403. Clone and re-voice use `storage.resolve_voice_path()`
  - UI: a "Sample voice · CC BY 4.0" badge (the credit shows on hover) and "built in" in place of a date, with no rename or delete. Samples come first in the Cloning picker, and the Studio "Re-voice with" list has "Sample voices" and "Your voices" groups
- **Home and README:** a thank-you note for NVIDIA's free API Catalog, a Languages table (5 languages × Transcribe, Translate, Clone & re-voice, sample voice), and credits for the sample voices (README "Sample Voices" + "Credits")

### Verification
- pytest 85, ruff clean · vitest 44, tsc clean, oxlint clean, build OK · init.sh 8/8
- Live, on a temporary backend on :8765: each sample cloned a sentence in its own language, and transcribing it back gave the sentence word for word. German scored 80% in the first run. Over 3 more runs and a comparison of 4 speakers, speaker 4705 was 6/6 complete, so it was kept. The English and Spanish samples also spoke Hindi correctly. All test clips were deleted
- Browser checks (temporary vite on :5199, dark and light themes) passed with no console errors. Both temporary servers were stopped

### Next Steps
- The user decides: delete the 9 silent 1.0 s test voices and ~40 orphan WAVs in `uploads/voices`
- Tech-debt items TD-1…TD-6

### Learnings / Cautions
- Tests that list `/api/voices` must skip `builtin` voices (`_user_voices` helper in test_library.py and test_uploads.py)
- The `/audio/samples` mount must come before `/audio`, or Starlette sends sample requests to the uploads folder and returns 404
- The HF Dataset Viewer gives MLS durations as strings, so filter them locally. macOS `afconvert` decodes Opus (no ffmpeg needed)
- Never add voices of real, named people. Sample voices must have a license that allows redistribution, and the credit is required

### Addendum (later the same session): README trims + notebook
- README: removed Project Structure, the model bake-off notes, the Configuration table (settings now documented in `backend/.env.example`) and repeated details; Features is now a short list of core features. Merged to master at the user's request
- `notebooks/nim_models_test.ipynb` rewritten for the current models (it still used the retired Canary model, hard-coded function IDs and the old TTS voice name). It looks function IDs up by name, uses the built-in sample voices as input, and covers BNR, Whisper (transcribe and to-English), riva-translate, Magpie cloning, the full pipeline, and an optional recorder. Ran headless with nbclient against the live API: all cells OK. Stored without outputs
- Learning: BNR accepts 24 kHz input and returns 48 kHz, so no resampling is needed before cleaning

## Session 12 — 2026-12-16/17 (Notebook merge, one-command start)

**Time:** 2026-12-16 late – 2026-12-17 ~01:00 (local)

### Done
- Merged `docs/update-notebook` into master (fast-forward, ec75f9b) and pushed, at the user's request
- Discussed a macOS app download (PyInstaller / Tauri / Electron, signing costs). The user chose the simpler route: start from a clone with one command, key kept in `backend/.env`, no settings page
- **One-command start** (`feat-one-command-start`, branch `feat/one-command-start`): `./start.sh` plus one server. The backend serves `frontend/dist` at `/` (`services/frontend.py`, mounted last in `main.py`); the frontend uses relative `/api`, `/audio` and `/docs`; the Vite proxy also forwards `/docs` and `/openapi.json`. Design: `docs/design-docs/2026-12-16-one-command-start.md`
- README Setup is now clone → `./start.sh` → add the key → `./start.sh`; the two-terminal flow moved to Development. Node requirement corrected to 20.19+/22.12+ (Vite 8) in README and `init.sh`

### Verification
- pytest 88 (3 new), ruff clean · vitest 44, tsc clean, oxlint clean, build OK · init.sh 8/8
- Fresh copy of the tracked files in the scratchpad: missing .env, placeholder key, real key (12 s first start, all 4 models), browser clone through the single server, port fallback (8001), busy `PORT=`, rebuild on change, real Ctrl+C in a pty and SIGTERM. All test servers stopped

### Next Steps
- The user decides: merge `feat/one-command-start` into master
- The user decides: delete the 9 silent 1.0 s test voices and ~40 orphan WAVs in `uploads/voices`
- Possible later step: a packaged macOS app (PyInstaller `.app` on GitHub Releases) reusing the single-server setup

### Learnings / Cautions
- A script started with `&` from a non-interactive shell ignores SIGINT, so testing Ctrl+C that way is wrong; use a pseudo-terminal (`pty.fork` + `\x03`)
- The `/` mount must stay the last thing registered in `main.py`, or it hides routes added after it
- `start.sh` must stay compatible with macOS bash 3.2 (no associative arrays, no `${var,,}`)
