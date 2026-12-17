# One-command start (`./start.sh`)

**Status:** approved 2026-12-16 · **Goal:** a user clones the repo and starts the whole app with one command, not two terminals.

## Decisions

- **One server.** When `frontend/dist` exists, FastAPI serves it at `/`, next to `/api` and `/audio`. The app has no client-side routes, so this is a static mount registered last.
- **Relative API paths.** The frontend calls `/api` instead of `http://localhost:8000/api`. In development, the Vite proxy forwards `/api`, `/audio`, `/docs` and `/openapi.json` to the backend, so `npm run dev` keeps working.
- **The key stays in `backend/.env`.** There is no settings page. `start.sh` creates `.env` from `.env.example` when it is missing, and stops with instructions while `NVIDIA_API_KEY` is empty or the placeholder. To change the key, edit `.env` and run `./start.sh` again.
- **Local only.** The server binds `127.0.0.1`.

## `start.sh`

1. Check the key (before any setup, so the user does not wait for nothing). An `NVIDIA_API_KEY` set in the shell also counts.
2. Find Python 3.11+ (`PYTHON=` overrides) and Node `^20.19 || >=22.12` (the Vite 8 requirement).
3. Create `backend/venv` if missing; install `requirements.txt` only when its checksum changed.
4. Run `npm ci` only when `package-lock.json` changed since the last install.
5. Build the frontend only when `frontend/dist/index.html` is missing or older than the frontend sources.
6. Use port 8000, or the next free one up to 8019. `PORT=` picks a port and fails if it is taken.
7. Start uvicorn, wait for `/api/health`, open the browser (`NO_BROWSER=1` skips this), and stop the server on Ctrl+C.

The script must run on the macOS system bash (3.2) and on Linux.

## Testing

- Backend: `/` serves `index.html` and assets when the build exists; `/api/*` and `/audio/*` still win; no mount when the build is missing.
- Frontend: the API Docs link is `/docs`.
- Live: run `./start.sh` from a fresh clone: no `.env`, placeholder key, then a real key, then a full page load and one model call through the browser.
