"""Integration tests for the full pipeline — Task 15.1.

# Feature: pulmo-breath
# Requirements: 1.1, 1.3, 2.3, 7.6, 7.7
"""

from __future__ import annotations

import time

import pytest
from httpx import ASGITransport, AsyncClient

from pulmobreath.api.app import create_app

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture()
def app():
    """Create a fresh FastAPI app with pipeline initialised."""
    from pulmobreath.api.dependencies import init_pipeline
    application = create_app()
    # Manually trigger startup since ASGI test transport doesn't fire on_event
    init_pipeline()
    return application


@pytest.fixture()
async def client(app):
    """Async HTTP client for testing the FastAPI app."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


# ---------------------------------------------------------------------------
# Integration tests
# ---------------------------------------------------------------------------

class TestEndToEndUpload:
    @pytest.mark.asyncio
    async def test_upload_sample_breath_csv_produces_report(self, client):
        """Upload data/sample_breath.csv → ClinicalReport JSON within 60s."""
        with open("data/sample_breath.csv", "rb") as f:
            csv_bytes = f.read()

        start = time.perf_counter()
        response = await client.post(
            "/api/upload",
            files={"file": ("sample_breath.csv", csv_bytes, "text/csv")},
            data={
                "lab_id": "LAB-001",
                "patient_age": "60",
                "patient_sex": "male",
                "patient_smoking": "never",
            },
        )
        elapsed = time.perf_counter() - start

        assert response.status_code == 200, f"Upload failed: {response.text}"
        report = response.json()
        assert "report_id" in report
        assert "pulmonologist_report" in report
        assert "gp_flag" in report
        assert report["pulmonologist_report"]["risk_score"] >= 0.0
        assert report["pulmonologist_report"]["risk_score"] <= 1.0
        assert elapsed < 60.0, f"Pipeline took {elapsed:.1f}s (limit: 60s)"

    @pytest.mark.asyncio
    async def test_upload_returns_gp_flag(self, client):
        with open("data/sample_breath.csv", "rb") as f:
            csv_bytes = f.read()

        response = await client.post(
            "/api/upload",
            files={"file": ("sample_breath.csv", csv_bytes, "text/csv")},
            data={"lab_id": "LAB-001"},
        )
        assert response.status_code == 200
        report = response.json()
        gp_flag = report["gp_flag"]
        assert "text" in gp_flag
        assert "threshold_met" in gp_flag


class TestMissingColumnError:
    @pytest.mark.asyncio
    async def test_missing_column_returns_422(self, client):
        """CSV missing a required column → structured error."""
        bad_csv = b"sample_id,compound_name,retention_time\nS-001,Hexanal,5.23\n"
        response = await client.post(
            "/api/upload",
            files={"file": ("bad.csv", bad_csv, "text/csv")},
            data={"lab_id": "LAB-001"},
        )
        assert response.status_code == 422
        detail = response.json()["detail"]
        assert "PIPELINE_HALTED" in str(detail) or "MISSING_COLUMN" in str(detail)


class TestUncalibratedLab:
    @pytest.mark.asyncio
    async def test_uncalibrated_lab_returns_422(self, client):
        """Upload from an uncalibrated lab → structured error."""
        with open("data/sample_breath.csv", "rb") as f:
            csv_bytes = f.read()

        response = await client.post(
            "/api/upload",
            files={"file": ("sample_breath.csv", csv_bytes, "text/csv")},
            data={"lab_id": "LAB-UNKNOWN-XYZ"},
        )
        assert response.status_code == 422


class TestReportRetrieval:
    @pytest.mark.asyncio
    async def test_get_report_by_id(self, client):
        """Upload then retrieve the report by ID."""
        with open("data/sample_breath.csv", "rb") as f:
            csv_bytes = f.read()

        upload_resp = await client.post(
            "/api/upload",
            files={"file": ("sample_breath.csv", csv_bytes, "text/csv")},
            data={"lab_id": "LAB-001"},
        )
        assert upload_resp.status_code == 200
        report_id = upload_resp.json()["report_id"]

        get_resp = await client.get(f"/api/reports/{report_id}")
        assert get_resp.status_code == 200
        assert get_resp.json()["report_id"] == report_id

    @pytest.mark.asyncio
    async def test_get_nonexistent_report_returns_404(self, client):
        response = await client.get("/api/reports/nonexistent-id")
        assert response.status_code == 404


class TestHealthEndpoint:
    @pytest.mark.asyncio
    async def test_health_returns_ok(self, client):
        response = await client.get("/api/health")
        assert response.status_code == 200
        assert response.json()["status"] == "ok"
