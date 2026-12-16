import pytest
from job_manager import JobManager
from models import JobStatus


@pytest.fixture
def manager():
    return JobManager(expiry_seconds=3600)


def test_create_job(manager):
    job_id = manager.create_job()
    assert job_id.startswith("j_")
    assert len(job_id) > 2


def test_get_job_nonexistent(manager):
    job = manager.get_job("j_nonexistent")
    assert job is None


def test_create_and_get_job(manager):
    job_id = manager.create_job(total_steps=3)
    job = manager.get_job(job_id)
    assert job is not None
    assert job.status == JobStatus.queued
    assert job.total_steps == 3


def test_update_job(manager):
    job_id = manager.create_job()
    manager.update_job(job_id, status=JobStatus.processing, progress=50, step="transcribe")
    job = manager.get_job(job_id)
    assert job.status == JobStatus.processing
    assert job.progress == 50
    assert job.step == "transcribe"


def test_update_nonexistent_job(manager):
    manager.update_job("j_nonexistent", status=JobStatus.done)


def test_job_to_response(manager):
    job_id = manager.create_job()
    job = manager.get_job(job_id)
    resp = job.to_response()
    assert resp.job_id == job_id
    assert resp.status == JobStatus.queued
    assert resp.progress == 0


def test_expired_finished_jobs_are_removed_running_jobs_kept():
    from datetime import datetime, timedelta, timezone

    from job_manager import JobManager
    from models import JobStatus

    jm = JobManager(expiry_seconds=3600, cleanup_interval=900)
    old_done, old_running, new_done = jm.create_job(), jm.create_job(), jm.create_job()
    jm.update_job(old_done, status=JobStatus.done)
    jm.update_job(old_running, status=JobStatus.processing)
    jm.update_job(new_done, status=JobStatus.failed)
    two_hours_ago = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    jm.get_job(old_done).created_at = two_hours_ago
    jm.get_job(old_running).created_at = two_hours_ago

    assert jm.remove_expired() == 1
    assert jm.get_job(old_done) is None
    assert jm.get_job(old_running) is not None
    assert jm.get_job(new_done) is not None


def test_singleton_uses_configured_expiry_and_interval():
    from config import settings
    from job_manager import job_manager

    assert job_manager._expiry_seconds == settings.job_expiry_seconds
    assert job_manager._cleanup_interval == settings.job_cleanup_interval_seconds


async def test_app_startup_starts_cleanup_loop(monkeypatch):
    import main
    from job_manager import job_manager

    async def no_discovery():  # startup would otherwise call NVIDIA
        return None

    monkeypatch.setattr(main.nvidia_client, "resolve_function_ids", no_discovery)

    async with main.lifespan(main.app):
        assert job_manager._cleanup_task is not None and not job_manager._cleanup_task.done()
    assert job_manager._cleanup_task is None  # stopped on shutdown
