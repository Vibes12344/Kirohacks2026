"""Core Pydantic data models for the PulmoBreath pipeline."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Biomarker Schema
# ---------------------------------------------------------------------------

class CompoundDefinition(BaseModel):
    compound_name: str
    cas_number: Optional[str] = None
    expected_direction: Literal["elevated", "reduced", "unchanged"]
    pathway_annotation: str
    unit: str
    literature_source: str
    estimated: bool = False
    data_provenance: Optional[str] = None


# ---------------------------------------------------------------------------
# Raw GC-MS Sample
# ---------------------------------------------------------------------------

class RawCompoundRow(BaseModel):
    compound_name: str
    retention_time: float
    peak_area: float


class RawSample(BaseModel):
    sample_id: str
    lab_id: str
    upload_timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    rows: list[RawCompoundRow] = []


# ---------------------------------------------------------------------------
# Normalised Profile
# ---------------------------------------------------------------------------

class NormalisedCompound(BaseModel):
    compound_name: str
    concentration_ppb: float
    calibration_factor: float
    unit: str = "ppb"


class NormalisedProfile(BaseModel):
    sample_id: str
    lab_id: str
    normalisation_timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    compounds: list[NormalisedCompound] = []


# ---------------------------------------------------------------------------
# VOC Atlas / Z-Score
# ---------------------------------------------------------------------------

class CompoundZScore(BaseModel):
    compound_name: str
    z_score: float
    baseline_mean: float
    baseline_std: float
    stratum_id: str
    direction: Literal["elevated", "within-range", "reduced"]


class AtlasResult(BaseModel):
    sample_id: str
    matched_stratum: str
    fallback_used: bool = False
    z_scores: list[CompoundZScore] = []


# ---------------------------------------------------------------------------
# Classifier
# ---------------------------------------------------------------------------

class ContaminantFlag(BaseModel):
    """A compound flagged as a potential external contaminant."""
    compound_name: str
    reason: str


class ClassifierResult(BaseModel):
    sample_id: str
    model_version: str
    risk_score: float = Field(ge=0.0, le=1.0)
    confidence_interval_95: tuple[float, float]
    missing_compounds: list[str] = []
    degraded_confidence: bool = False
    contaminant_flags: list[ContaminantFlag] = []
    cap_warnings: list[str] = []
    inference_timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))


# ---------------------------------------------------------------------------
# Clinical Report
# ---------------------------------------------------------------------------

class LipidPeroxidationEntry(BaseModel):
    compound_name: str
    concentration_ppb: float
    z_score: float
    direction: Literal["elevated", "within-range", "reduced"]


class PulmonologistReport(BaseModel):
    sample_id: str
    submission_timestamp: datetime
    lab_id: str
    model_version: str
    compounds: list[CompoundZScore] = []
    lipid_peroxidation_panel: list[LipidPeroxidationEntry] = []
    lipid_peroxidation_annotation: Optional[str] = None
    risk_score: float
    confidence_interval_95: tuple[float, float]
    completeness_warnings: list[str] = []
    data_gap_warnings: list[str] = []


class GPFlag(BaseModel):
    text: str
    threshold_met: bool


class ClinicalReport(BaseModel):
    report_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    sample_id: str
    generated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    pulmonologist_report: PulmonologistReport
    gp_flag: GPFlag
    cap_warnings: list[str] = []


# ---------------------------------------------------------------------------
# Patient Demographics
# ---------------------------------------------------------------------------

class PatientDemographics(BaseModel):
    age: int
    sex: Literal["male", "female", "not-specified"] = "not-specified"
    smoking_status: Literal["never", "former", "current"] = "never"


# ---------------------------------------------------------------------------
# Cohort Generator
# ---------------------------------------------------------------------------

class CompoundStats(BaseModel):
    compound_name: str
    ipf_mean: float
    ipf_std: float
    healthy_mean: float
    healthy_std: float
    estimated: bool = False
    data_provenance: Optional[str] = None


class CohortConfig(BaseModel):
    compounds: list[CompoundStats]
    literature_sources: list[str] = []


# ---------------------------------------------------------------------------
# Audit
# ---------------------------------------------------------------------------

class AuditEvent(BaseModel):
    event_type: str
    sample_id: Optional[str] = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    payload: dict[str, Any] = {}


# ---------------------------------------------------------------------------
# Ingestion helpers
# ---------------------------------------------------------------------------

class IngestError(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = {}


class IngestWarning(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = {}


class IngestResult(BaseModel):
    sample: Optional[RawSample] = None
    errors: list[IngestError] = []
    warnings: list[IngestWarning] = []


# ---------------------------------------------------------------------------
# Hook
# ---------------------------------------------------------------------------

class UploadEvent(BaseModel):
    file_name: str
    user_id: str
    sample_id: str
    lab_id: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    sample_fraction_depth: float = 1.0
    sample_collection_timestamp: Optional[datetime] = None


class HookResult(BaseModel):
    success: bool
    message: str
    sample_id: Optional[str] = None
    report_location: Optional[str] = None


# ---------------------------------------------------------------------------
# Normalisation result
# ---------------------------------------------------------------------------

class NormalisationError(BaseModel):
    code: str
    message: str
    lab_id: Optional[str] = None


class NormalisationResult(BaseModel):
    profile: Optional[NormalisedProfile] = None
    error: Optional[NormalisationError] = None


# ---------------------------------------------------------------------------
# API error envelope
# ---------------------------------------------------------------------------

class APIError(BaseModel):
    error_code: str
    message: str
    details: dict[str, Any] = {}


# ---------------------------------------------------------------------------
# Screening (Requirement 11)
# ---------------------------------------------------------------------------

class ScreeningChecklist(BaseModel):
    patient_id: str
    gp_id: str
    lab_id: str
    age: int
    smoking_history: bool
    occupational_exposure: bool
    symptom_duration_months: int
    alternative_diagnosis_confirmed: bool
    urgency: Literal["standard", "urgent"] = "standard"
    checklist_timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))


class ScreeningResult(BaseModel):
    checklist: ScreeningChecklist
    eligible: bool
    failed_criteria: list[str] = []
    referral_order: Optional["ReferralOrder"] = None


class ReferralOrder(BaseModel):
    order_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    patient_id: str
    gp_id: str
    lab_id: str
    urgency: Literal["standard", "urgent"]
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    status: Literal["pending", "accepted", "rejected"] = "pending"


# ---------------------------------------------------------------------------
# Turnaround SLA (Requirement 12)
# ---------------------------------------------------------------------------

class TurnaroundRecord(BaseModel):
    sample_id: str
    urgency: Literal["standard", "urgent"] = "standard"
    sample_collection_timestamp: datetime
    report_delivery_timestamp: Optional[datetime] = None
    turnaround_hours: Optional[float] = None
    sla_threshold_hours: int
    sla_breached: bool = False


class SLABreachEvent(BaseModel):
    sample_id: str
    urgency: Literal["standard", "urgent"]
    elapsed_hours: float
    sla_threshold_hours: int
    detected_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class TurnaroundDashboard(BaseModel):
    period_days: int
    median_turnaround_hours: float
    p95_turnaround_hours: float
    sla_breach_count: int
    breach_rate_pct: float
    generated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class TurnaroundError(Exception):
    """Raised when turnaround timestamp logic is violated (e.g. delivery before collection)."""
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message
