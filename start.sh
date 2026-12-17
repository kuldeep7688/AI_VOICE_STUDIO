#!/usr/bin/env bash
# Set up and run AI Voice Studio with one command: ./start.sh
#
# First run: creates backend/.env, the Python venv and node_modules, and builds
# the frontend. Later runs skip what is already up to date and start in seconds.
#
# Options (environment variables):
#   PORT=9000       use this port (default: 8000, or the next free one)
#   PYTHON=python3.12  use this Python (default: the newest python3.x found, 3.11+)
#   NO_BROWSER=1    do not open the browser
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
ENV_FILE="$BACKEND/.env"

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
step() { printf '  • %s\n' "$*"; }
fail() { printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

bold "AI Voice Studio"

# ── 1. NVIDIA API key ─────────────────────────────────────────────
# Checked first, so nobody waits for an install only to be told to add a key.
if [ ! -f "$ENV_FILE" ]; then
  cp "$BACKEND/.env.example" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  step "Created backend/.env from backend/.env.example"
fi

key="${NVIDIA_API_KEY:-}"
if [ -z "$key" ]; then
  key="$(grep -E '^[[:space:]]*NVIDIA_API_KEY[[:space:]]*=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d "\"' \r\t" || true)"
fi
case "$key" in
  "" | "nvapi-..." | "nvapi-xxx")
    cat >&2 <<EOF

Add your free NVIDIA API key, then run ./start.sh again:
  1. Get a key at https://build.nvidia.com (sign in, open any model, "Get API Key").
  2. Open backend/.env and set:  NVIDIA_API_KEY=nvapi-...
EOF
    exit 1
    ;;
esac

# ── 2. Tools ──────────────────────────────────────────────────────
py_ok() { "$1" -c 'import sys; sys.exit(sys.version_info < (3, 11))' >/dev/null 2>&1; }

PY="${PYTHON:-}"
if [ -n "$PY" ]; then
  py_ok "$PY" || fail "PYTHON=$PY is not Python 3.11 or newer."
else
  for candidate in python3.14 python3.13 python3.12 python3.11 python3; do
    if command -v "$candidate" >/dev/null 2>&1 && py_ok "$candidate"; then PY="$candidate"; break; fi
  done
  [ -n "$PY" ] || fail "Python 3.11 or newer is needed. Install it from https://www.python.org/downloads/ (or: brew install python)."
fi

command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1 \
  || fail "Node.js 20.19+ or 22.12+ is needed. Install it from https://nodejs.org (or: brew install node)."
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>=23||(a===22&&b>=12)||(a===20&&b>=19)?0:1)' \
  || fail "Node.js $(node --version) is too old. Vite needs 20.19+ or 22.12+: https://nodejs.org"

# ── 3. Backend packages ──────────────────────────────────────────
cd "$BACKEND"
if [ ! -x venv/bin/python ] || ! py_ok venv/bin/python; then
  step "Creating the Python environment (backend/venv)"
  rm -rf venv
  "$PY" -m venv venv
fi
req_sum="$(cksum < requirements.txt)"
if [ "$(cat venv/.requirements.cksum 2>/dev/null || true)" != "$req_sum" ]; then
  step "Installing Python packages (first run takes a minute)"
  venv/bin/python -m pip install --quiet --disable-pip-version-check -r requirements.txt
  printf '%s\n' "$req_sum" > venv/.requirements.cksum
fi

# ── 4. Frontend packages and build ───────────────────────────────
cd "$FRONTEND"
lock_sum="$(cksum < package-lock.json)"
if [ ! -d node_modules ] || [ "$(cat node_modules/.ai-voice-studio.cksum 2>/dev/null || true)" != "$lock_sum" ]; then
  step "Installing frontend packages (first run takes a minute)"
  npm ci --no-audit --no-fund --loglevel=error
  printf '%s\n' "$lock_sum" > node_modules/.ai-voice-studio.cksum
fi

needs_build=0
if [ ! -f dist/index.html ]; then
  needs_build=1
else
  sources="src index.html package.json package-lock.json vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json"
  [ -d public ] && sources="$sources public"
  # shellcheck disable=SC2086
  if [ -n "$(find $sources -newer dist/index.html -print 2>/dev/null | head -n 1)" ]; then needs_build=1; fi
fi
if [ "$needs_build" = 1 ]; then
  step "Building the frontend"
  npm run build --silent >/dev/null || { npm run build; fail "The frontend build failed (output above)."; }
fi

# ── 5. Port ──────────────────────────────────────────────────────
port_free() { "$PY" -c 'import socket,sys; s=socket.socket(); s.bind(("127.0.0.1", int(sys.argv[1])))' "$1" >/dev/null 2>&1; }

if [ -n "${PORT:-}" ]; then
  port_free "$PORT" || fail "Port $PORT is already in use. Pick another, for example: PORT=8100 ./start.sh"
else
  PORT=""
  for p in 8000 8001 8002 8003 8004 8005 8006 8007 8008 8009 8010 8011 8012 8013 8014 8015 8016 8017 8018 8019; do
    if port_free "$p"; then PORT="$p"; break; fi
  done
  [ -n "$PORT" ] || fail "Ports 8000-8019 are all in use. Pick one with: PORT=9000 ./start.sh"
fi

# ── 6. Run ───────────────────────────────────────────────────────
URL="http://127.0.0.1:$PORT"
cd "$BACKEND"
venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port "$PORT" --log-level warning &
SERVER_PID=$!

stop_server() {
  trap - INT TERM EXIT
  if kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
}
trap 'echo; step "Stopping"; stop_server; exit 0' INT TERM
trap stop_server EXIT

step "Starting the server"
ready=0
for _ in $(seq 1 60); do
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then fail "The server stopped while starting (output above)."; fi
  if curl -fsS "$URL/api/health" >/dev/null 2>&1; then ready=1; break; fi
  sleep 0.5
done
[ "$ready" = 1 ] || fail "The server did not answer at $URL within 30 seconds."

echo
bold "Running at $URL  (press Ctrl+C to stop)"
if [ -z "${NO_BROWSER:-}" ]; then
  if command -v open >/dev/null 2>&1; then open "$URL"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" >/dev/null 2>&1 || true
  fi
fi

wait "$SERVER_PID" || true
