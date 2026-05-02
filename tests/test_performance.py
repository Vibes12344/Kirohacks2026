"""Performance tests — Task 18.

# Feature: pulmo-breath
# Requirements: 1.6, 5.2, 7.7, 8.1
"""

from __future__ import annotations

import time
from datetime import datetime, timezone

import pytest

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.atlas.baseline_lookup import BaselineEntry, BaselineLookup, DemographicStratum
from pulmobreath.classifier.ipf_classifier import FEATURE_NAMES, IPFClassifier
from pulmobreath.hooks.sample_upload_hook import SampleUploadHook
from pulmobreath.ingestion.gcms_ingestor import GCMSIngestor
from pulmobreath.models import (
    NormalisedCompound,
    NormalisedProfile,
    PatientDemographics,
    UploadEvent,
)
from pulmobreath.normalisation.voc_normaliser import LabRegistry, VOCNormaliser
from pulmobreath.report.clinical_report_builder import ClinicalReportBuilder
from pulmobreath.schema.biomarker_schema import BiomarkerSchema, VOC_PANEL_NAMES

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture()
def schema() -> BiomarkerSchema:
    s = BiomarkerSchema()
    s.load("data/biomarker_schema.json")
    return s


def _make_large_csv(n_rows: int = 500) -> str:
    """Generate a CSV with n_rows compound rows cycling through the panel."""
    lines = ["sample_id,compound_name,retention_time,peak_area"]
    for i in range(n_rows):
        compound = VOC_PANEL_NAMES[i % len(VOC_PANEL_NAMES)]
        lines.append(f"S-PERF,{compound},{i * 0.1:.2f},{(i + 1) * 100}")
    return "\n".join(lines) + "\n"


def _make_profile() -> NormalisedProfile:
    return NormalisedProfile(
        sample_id="S-PERF",
        lab_id="LAB-001",
        normalisation_timestamp=datetime.now(timezone.utc),
        compounds=[
            NormalisedCompound(compound_name=n, concentration_ppb=1.0, calibration_factor=0.001)
            for n in FEATURE_NAMES
        ],
    )


# ---------------------------------------------------------------------------
# Requirement 1.6: 500-row file processed within 30s
# ---------------------------------------------------------------------------

def test_500_row_file_processed_within_30s(schema):
    """A single sample file with 500 compound rows must be processed within 30 seconds."""
    csv_content = _make_large_csv(500)
    ingestor = GCMSIngestor()
    lab_registry = LabRegistry()
    lab_registry.register("LAB-001", 0.001)
    normaliser = VOCNormaliser()
    audit = AuditLog()

    start = time.perf_counter()

    result = ingestor.ingest(csv_content, "LAB-001", schema)
    assert result.sample is not None

    profile = normaliser.normalise(result.sample, lab_registry, audit)
    assert len(profile.compounds) > 0

    elapsed = time.perf_counter() - start
    assert elapsed < 30.0, f"Processing took {elapsed:.2f}s (limit: 30s)"


# ---------------------------------------------------------------------------
# Requirement 5.2: Classifier returns within 5s
# ---------------------------------------------------------------------------

def test_classifier_returns_within_5s():
    """Classifier must return a result within 5 seconds of profile submission."""
    clf = IPFClassifier()
    profile = _make_profile()

    start = time.perf_counter()
    result = clf.predict(profile)
    elapsed = time.perf_counter() - start

    assert result.risk_score is not None
    assert elapsed < 5.0, f"Classifier took {elapsed:.2f}s (limit: 5s)"


# ---------------------------------------------------------------------------
# Requirement 7.7: Full report generated within 60s
# ---------------------------------------------------------------------------

def test_full_report_generated_within_60s(schema):
    """Full ClinicalReport must be generated within 60 seconds of a validated profile."""
    profile = _make_profile()

    atlas = BaselineLookup()
    baselines = [BaselineEntry(compound_name=n, mean=1.0, std=0.5) for n in FEATURE_NAMES]
    atlas.add_stratum(DemographicStratum(
        stratum_id="50-59_male_never",
        age_band="50-59", sex="male", smoking_status="never",
        baselines=baselines,
    ))

    clf = IPFClassifier()
    audit = AuditLog()
    demographics = PatientDemographics(age=55, sex="male", smoking_status="never")
    builder = ClinicalReportBuilder()

    start = time.perf_counter()

    atlas_result = atlas.lookup(profile, demographics, audit)
    clf_result = clf.predict(profile)
    from pulmobreath.models import IngestResult
    report = builder.build(IngestResult(), profile, atlas_result, clf_result, schema)

    elapsed = time.perf_counter() - start

    assert report.report_id is not None
    assert elapsed < 60.0, f"Report generation took {elapsed:.2f}s (limit: 60s)"


# ---------------------------------------------------------------------------
# Requirement 8.1: Hook invokes pipeline within 5s
# ---------------------------------------------------------------------------

def test_hook_invokes_within_5s():
    """Upload hook must complete depth check and return within 5 seconds."""
    audit = AuditLog()
    hook = SampleUploadHook(audit, min_depth_threshold=0.5)
    event = UploadEvent(
        file_name="test.csv",
        user_id="perf-test",
        sample_id="S-HOOK-PERF",
        lab_id="LAB-001",
        timestamp=datetime.now(timezone.utc),
        sample_fraction_depth=1.0,
    )

    start = time.perf_counter()
    result = hook.on_upload(event)
    elapsed = time.perf_counter() - start

    assert result.success is True
    assert elapsed < 5.0, f"Hook took {elapsed:.2f}s (limit: 5s)"
