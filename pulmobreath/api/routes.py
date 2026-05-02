"""API routes for PulmoBreath."""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from pulmobreath.api.dependencies import get_pipeline
from pulmobreath.models import (
    APIError,
    ClinicalReport,
    PatientDemographics,
    UploadEvent,
)

router = APIRouter()

# In-memory report store (would be a database in production)
_reports: dict[str, ClinicalReport] = {}


@router.post("/upload", response_model=ClinicalReport)
async def upload_sample(
    file: UploadFile = File(...),
    lab_id: str = Form("LAB-DEFAULT"),
    patient_age: int = Form(60),
    patient_sex: str = Form("not-specified"),
    patient_smoking: str = Form("never"),
    user_id: str = Form("anonymous"),
    sample_fraction_depth: float = Form(1.0),
) -> ClinicalReport:
    """Upload a GC-MS CSV file and run the full analysis pipeline."""
    pipeline = get_pipeline()

    content = await file.read()
    csv_content = content.decode("utf-8")

    sample_id = f"S-{uuid.uuid4().hex[:8].upper()}"

    upload_event = UploadEvent(
        file_name=file.filename or "unknown.csv",
        user_id=user_id,
        sample_id=sample_id,
        lab_id=lab_id,
        timestamp=datetime.utcnow(),
        sample_fraction_depth=sample_fraction_depth,
    )

    demographics = PatientDemographics(
        age=patient_age,
        sex=patient_sex,  # type: ignore[arg-type]
        smoking_status=patient_smoking,  # type: ignore[arg-type]
    )

    report, hook_result = pipeline.process_upload(csv_content, upload_event, demographics)

    if report is None:
        raise HTTPException(
            status_code=422,
            detail=APIError(
                error_code="PIPELINE_HALTED",
                message=hook_result.message,
                details={"sample_id": sample_id},
            ).model_dump(),
        )

    _reports[report.report_id] = report
    return report


@router.get("/reports/{report_id}", response_model=ClinicalReport)
async def get_report(report_id: str) -> ClinicalReport:
    """Retrieve a previously generated clinical report."""
    report = _reports.get(report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return report


@router.get("/reports", response_model=list[ClinicalReport])
async def list_reports() -> list[ClinicalReport]:
    """List all generated clinical reports."""
    return list(_reports.values())


@router.get("/health")
async def health() -> dict:
    return {"status": "ok", "service": "pulmobreath"}
