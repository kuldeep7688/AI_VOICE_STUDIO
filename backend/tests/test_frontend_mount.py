"""The backend serves the built frontend at / so one server runs the whole app."""
import httpx
import pytest
from fastapi import FastAPI

from services.frontend import mount_frontend


def _app_with_api() -> FastAPI:
    app = FastAPI()

    @app.get("/api/ping")
    def ping():
        return {"ok": True}

    return app


async def _get(app: FastAPI, path: str) -> httpx.Response:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        return await client.get(path)


@pytest.fixture
def dist(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<!doctype html><title>AI Voice Studio</title>")
    (tmp_path / "assets" / "app.js").write_text("console.log('hi')")
    return tmp_path


@pytest.mark.asyncio
async def test_serves_index_and_assets(dist):
    app = _app_with_api()
    assert mount_frontend(app, dist) is True

    index = await _get(app, "/")
    assert index.status_code == 200
    assert "AI Voice Studio" in index.text

    asset = await _get(app, "/assets/app.js")
    assert asset.status_code == 200
    assert "console.log" in asset.text


@pytest.mark.asyncio
async def test_api_routes_still_win(dist):
    app = _app_with_api()
    mount_frontend(app, dist)

    resp = await _get(app, "/api/ping")
    assert resp.status_code == 200
    assert resp.json() == {"ok": True}


@pytest.mark.asyncio
async def test_no_mount_without_a_build(tmp_path):
    app = _app_with_api()
    assert mount_frontend(app, tmp_path / "missing") is False
    assert mount_frontend(app, tmp_path) is False  # folder exists, no index.html

    resp = await _get(app, "/")
    assert resp.status_code == 404
