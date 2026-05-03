"""API routes for PulmoBreath."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from pulmobreath.api.dependencies import get_pipeline
from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import (
    APIError,
    ClinicalReport,
    PatientDemographics,
    ReferralOrder,
    ScreeningChecklist,
    ScreeningResult,
    TurnaroundDashboard,
    TurnaroundRecord,
    UploadEvent,
)
from pulmobreath.screening.screening_service import ScreeningService
from pulmobreath.turnaround.turnaround_tracker import TurnaroundTracker

router = APIRouter()

# Module-level singletons for screening and turnaround
_screening_service = ScreeningService()
_audit_log = AuditLog()
_turnaround_tracker = TurnaroundTracker()

# In-memory report store (would be a database in production)
_reports: dict[str, ClinicalReport] = {}


MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB

VALID_SEX = {"male", "female", "not-specified"}
VALID_SMOKING = {"never", "former", "current"}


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
    # ── Input validation ──────────────────────────────────────────────
    if not (1 <= patient_age <= 150):
        raise HTTPException(status_code=422, detail="patient_age must be between 1 and 150.")
    if patient_sex not in VALID_SEX:
        raise HTTPException(status_code=422, detail=f"patient_sex must be one of {sorted(VALID_SEX)}.")
    if patient_smoking not in VALID_SMOKING:
        raise HTTPException(status_code=422, detail=f"patient_smoking must be one of {sorted(VALID_SMOKING)}.")
    if not (0.0 <= sample_fraction_depth <= 2.0):
        raise HTTPException(status_code=422, detail="sample_fraction_depth must be between 0.0 and 2.0.")

    # ── File validation ───────────────────────────────────────────────
    if file.content_type and file.content_type not in ("text/csv", "application/octet-stream", "application/vnd.ms-excel"):
        raise HTTPException(status_code=422, detail="Only CSV files are accepted.")
    if file.filename and not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=422, detail="File must have a .csv extension.")

    pipeline = get_pipeline()

    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"File too large. Maximum size is {MAX_UPLOAD_BYTES // (1024*1024)} MB.")

    try:
        csv_content = content.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=422, detail="File is not valid UTF-8 text.")

    sample_id = f"S-{uuid.uuid4().hex[:8].upper()}"

    upload_event = UploadEvent(
        file_name=file.filename or "unknown.csv",
        user_id=user_id,
        sample_id=sample_id,
        lab_id=lab_id,
        timestamp=datetime.now(UTC),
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
async def list_reports(limit: int = 100) -> list[ClinicalReport]:
    """List generated clinical reports (most recent first, capped)."""
    reports = list(_reports.values())
    return reports[-min(limit, 500):]


@router.get("/health")
async def health() -> dict:
    return {"status": "ok", "service": "pulmobreath"}


# ---------------------------------------------------------------------------
# Screening endpoints (Requirement 11)
# ---------------------------------------------------------------------------

@router.post("/screening/evaluate", response_model=ScreeningResult)
async def screening_evaluate(checklist: ScreeningChecklist) -> ScreeningResult:
    """Evaluate a GP screening checklist and return eligibility result."""
    result = _screening_service.evaluate(checklist, _audit_log)
    return result


@router.post("/screening/referral", response_model=ReferralOrder, status_code=201)
async def screening_referral(checklist: ScreeningChecklist) -> ReferralOrder:
    """Generate a ReferralOrder if the patient is eligible; 422 if not eligible."""
    result = _screening_service.evaluate(checklist, _audit_log)
    if not result.eligible:
        raise HTTPException(
            status_code=422,
            detail={
                "error_code": "PATIENT_NOT_ELIGIBLE",
                "message": "Patient does not meet eligibility criteria for breath test referral.",
                "failed_criteria": result.failed_criteria,
            },
        )
    return result.referral_order  # type: ignore[return-value]


# ---------------------------------------------------------------------------
# Turnaround endpoints (Requirement 12)
# ---------------------------------------------------------------------------

@router.get("/turnaround/dashboard", response_model=TurnaroundDashboard)
async def turnaround_dashboard(days: int = 30) -> TurnaroundDashboard:
    """Return the turnaround SLA dashboard for the last N days."""
    if not (1 <= days <= 365):
        raise HTTPException(status_code=422, detail="days must be between 1 and 365.")
    return _turnaround_tracker.get_dashboard(days=days)


@router.get("/turnaround/{sample_id}", response_model=TurnaroundRecord)
async def turnaround_record(sample_id: str) -> TurnaroundRecord:
    """Return the TurnaroundRecord for a given sample_id."""
    record = _turnaround_tracker.get_turnaround(sample_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"No turnaround record found for sample_id={sample_id!r}")
    return record
