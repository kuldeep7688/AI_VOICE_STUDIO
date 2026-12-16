# Session Handoff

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

