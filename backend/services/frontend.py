"""Serve the built React app (frontend/dist) from the backend, so one server runs everything."""
import logging
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

logger = logging.getLogger(__name__)

FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


def mount_frontend(app: FastAPI, dist_dir: Path = FRONTEND_DIST) -> bool:
    """Mount dist_dir at / if it holds a build. Call it last: a mount at / catches
    every path that no earlier route or mount has matched."""
    if not (dist_dir / "index.html").is_file():
        logger.info("No frontend build at %s; serving the API only (run ./start.sh or npm run build)", dist_dir)
        return False
    app.mount("/", StaticFiles(directory=str(dist_dir), html=True), name="frontend")
    logger.info("Serving the frontend from %s", dist_dir)
    return True
