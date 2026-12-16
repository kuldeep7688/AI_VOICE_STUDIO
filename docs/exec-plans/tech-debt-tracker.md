# Tech Debt Tracker

| ID | Description | Severity | Created | Status |
|----|-------------|----------|---------|--------|
| TD-1 | Hindi ASR is sent in ≤6 s pieces (hosted Whisper stops after ~20 Hindi words per window). A cut inside continuous speech can repeat or drop a few characters at the join | Low | 2026-12-16 | Open |
| TD-2 | Transcribe auto-detects the spoken language; there is no way to pin it from the UI. Re-voice without Translate always speaks English | Low | 2026-12-16 | Open |
| TD-3 | Each screen shows its title twice (TopAppBar and ScreenHeader) | Low | 2026-12-16 | Open |
| TD-4 | Job store is in memory: jobs (not files) are lost when the backend restarts | Low (single-user app, by design) | 2026-12-16 | Accepted |
| TD-5 | No automatic retry on NVIDIA rate limits (RESOURCE_EXHAUSTED); the user sees a plain message and retries | Low | 2026-12-16 | Open |
| TD-6 | `uploads/recordings/` is created at startup but nothing writes to it | Low | 2026-12-16 | Open |
