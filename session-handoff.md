# Session Handoff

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
