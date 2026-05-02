"""Tests for ClinicalReportBuilder — Tasks 13.1–13.4.

# Feature: pulmo-breath
# Property 5: GP Flag Threshold Consistency
# Property 7: Lipid Peroxidation Annotation Consistency
# Property 15: Pulmonologist Report Field Completeness
# Requirements: 3.5, 4.2, 4.3, 4.5, 5.5, 7.1–7.8
"""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.models import (
    AtlasResult,
    ClassifierResult,
    CompoundZScore,
    IngestResult,
    NormalisedCompound,
    NormalisedProfile,
    RawSample,
)
from pulmobreath.report.clinical_report_builder import (
    ClinicalReportBuilder,
    GP_FLAG_NO_REFERRAL,
    GP_FLAG_REFERRAL,
    LIPID_PEROX_ANNOTATION,
    build_gp_flag,
)
from pulmobreath.schema.biomarker_schema import BiomarkerSchema

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_normalised_profile(
    compounds: dict[str, float] | None = None,
    sample_id: str = "S-RPT",
) -> NormalisedProfile:
    if compounds is None:
        compounds = {"Hexanal": 3.0, "Nonanal": 2.5}
    return NormalisedProfile(
        sample_id=sample_id,
        lab_id="LAB-001",
        normalisation_timestamp=datetime.now(timezone.utc),
        compounds=[
            NormalisedCompound(compound_name=n, concentration_ppb=v, calibration_factor=0.001)
            for n, v in compounds.items()
        ],
    )


def _make_atlas_result(
    z_scores: list[tuple[str, float]] | None = None,
    sample_id: str = "S-RPT",
    fallback: bool = False,
) -> AtlasResult:
    if z_scores is None:
        z_scores = [("Hexanal", 2.0), ("Nonanal", 2.0)]
    return AtlasResult(
        sample_id=sample_id,
        matched_stratum="50-59_male_never",
        fallback_used=fallback,
        z_scores=[
            CompoundZScore(
                compound_name=name,
                z_score=z,
                baseline_mean=1.5,
                baseline_std=0.7,
                stratum_id="50-59_male_never",
                direction="elevated" if z > 1.0 else ("reduced" if z < -1.0 else "within-range"),
            )
            for name, z in z_scores
        ],
    )


def _make_classifier_result(
    risk_score: float = 0.85,
    sample_id: str = "S-RPT",
    missing: list[str] | None = None,
) -> ClassifierResult:
    return ClassifierResult(
        sample_id=sample_id,
        model_version="test-v1",
        risk_score=risk_score,
        confidence_interval_95=(risk_score - 0.05, risk_score + 0.05),
        missing_compounds=missing or [],
        degraded_confidence=bool(missing),
        inference_timestamp=datetime.now(timezone.utc),
    )


def _make_ingest_result() -> IngestResult:
    return IngestResult(sample=None)


def _load_schema() -> BiomarkerSchema:
    s = BiomarkerSchema()
    s.load("data/biomarker_schema.json")
    return s


# ---------------------------------------------------------------------------
# Property 5: GP Flag Threshold Consistency
# ---------------------------------------------------------------------------

@given(risk_score=st.floats(min_value=0.0, max_value=1.0, allow_nan=False))
@settings(max_examples=200)
def test_property_5_gp_flag_threshold_consistency(risk_score):
    """Property 5: GP Flag text and threshold_met must be consistent with risk_score."""
    flag = build_gp_flag(risk_score)
    if risk_score >= 0.7:
        assert flag.threshold_met is True
        assert flag.text.startswith("This breath pattern is consistent with")
    else:
        assert flag.threshold_met is False
        assert flag.text.startswith("This breath pattern does not suggest")
    # Text must be exactly one sentence (ends with period, no internal periods except abbreviations)
    assert flag.text.endswith(".")


# ---------------------------------------------------------------------------
# Property 7: Lipid Peroxidation Annotation Consistency
# ---------------------------------------------------------------------------

@given(
    hexanal_z=st.floats(min_value=-5.0, max_value=5.0, allow_nan=False),
    nonanal_z=st.floats(min_value=-5.0, max_value=5.0, allow_nan=False),
)
@settings(max_examples=200)
def test_property_7_lipid_peroxidation_annotation_consistency(hexanal_z, nonanal_z):
    """Property 7: Annotation present iff both Hexanal and Nonanal z > 1.5."""
    schema = _load_schema()
    builder = ClinicalReportBuilder()

    atlas = _make_atlas_result([("Hexanal", hexanal_z), ("Nonanal", nonanal_z)])
    profile = _make_normalised_profile({"Hexanal": 3.0, "Nonanal": 2.5})
    clf_result = _make_classifier_result(0.5)

    report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
    pulm = report.pulmonologist_report

    both_elevated = hexanal_z > 1.5 and nonanal_z > 1.5
    if both_elevated:
        assert pulm.lipid_peroxidation_annotation == LIPID_PEROX_ANNOTATION
    else:
        assert pulm.lipid_peroxidation_annotation is None


# ---------------------------------------------------------------------------
# Property 15: Pulmonologist Report Field Completeness
# ---------------------------------------------------------------------------

def test_property_15_pulmonologist_report_field_completeness():
    """Property 15: All required top-level fields present in PulmonologistReport."""
    schema = _load_schema()
    builder = ClinicalReportBuilder()

    atlas = _make_atlas_result([("Hexanal", 2.0), ("Nonanal", 1.8)])
    profile = _make_normalised_profile({"Hexanal": 3.0, "Nonanal": 2.5})
    clf_result = _make_classifier_result(0.85)

    report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
    pulm = report.pulmonologist_report

    # Top-level fields
    assert pulm.sample_id == "S-RPT"
    assert pulm.submission_timestamp is not None
    assert pulm.lab_id == "LAB-001"
    assert pulm.model_version == "test-v1"
    assert 0.0 <= pulm.risk_score <= 1.0
    assert len(pulm.confidence_interval_95) == 2
    assert isinstance(pulm.completeness_warnings, list)
    assert isinstance(pulm.data_gap_warnings, list)

    # Compound z-score entries
    for z_entry in pulm.compounds:
        assert z_entry.compound_name
        assert z_entry.z_score is not None
        assert z_entry.baseline_mean is not None
        assert z_entry.baseline_std is not None
        assert z_entry.stratum_id


# ---------------------------------------------------------------------------
# Unit tests for ClinicalReportBuilder
# ---------------------------------------------------------------------------

class TestGPFlagBoundary:
    def test_risk_0_7_triggers_referral(self):
        flag = build_gp_flag(0.7)
        assert flag.threshold_met is True
        assert "referral" in flag.text.lower() or "HRCT" in flag.text

    def test_risk_0_699_no_referral(self):
        flag = build_gp_flag(0.699)
        assert flag.threshold_met is False
        assert "does not suggest" in flag.text

    def test_risk_1_0_triggers_referral(self):
        flag = build_gp_flag(1.0)
        assert flag.threshold_met is True

    def test_risk_0_0_no_referral(self):
        flag = build_gp_flag(0.0)
        assert flag.threshold_met is False


class TestLipidPeroxidationPanel:
    def test_lipid_panel_present_when_both_elevated(self):
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result([("Hexanal", 2.0), ("Nonanal", 2.0)])
        profile = _make_normalised_profile({"Hexanal": 3.0, "Nonanal": 2.5})
        clf_result = _make_classifier_result(0.85)
        report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        assert len(report.pulmonologist_report.lipid_peroxidation_panel) > 0

    def test_lipid_annotation_present_when_both_above_1_5(self):
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result([("Hexanal", 1.6), ("Nonanal", 1.6)])
        profile = _make_normalised_profile({"Hexanal": 3.0, "Nonanal": 2.5})
        clf_result = _make_classifier_result(0.5)
        report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        assert report.pulmonologist_report.lipid_peroxidation_annotation == LIPID_PEROX_ANNOTATION

    def test_lipid_annotation_absent_when_one_below_1_5(self):
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result([("Hexanal", 2.0), ("Nonanal", 1.0)])
        profile = _make_normalised_profile({"Hexanal": 3.0, "Nonanal": 2.5})
        clf_result = _make_classifier_result(0.5)
        report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        assert report.pulmonologist_report.lipid_peroxidation_annotation is None


class TestCompletenessWarnings:
    def test_degraded_confidence_produces_warning(self):
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result([("Hexanal", 1.0)])
        profile = _make_normalised_profile({"Hexanal": 3.0})
        clf_result = _make_classifier_result(0.5, missing=["Nonanal", "Acetone"])
        report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        assert len(report.pulmonologist_report.completeness_warnings) > 0

    def test_no_warning_when_complete(self):
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result([("Hexanal", 1.0)])
        profile = _make_normalised_profile({"Hexanal": 3.0})
        clf_result = _make_classifier_result(0.5)
        report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        assert len(report.pulmonologist_report.completeness_warnings) == 0


class TestDataGapWarnings:
    def test_fallback_stratum_produces_data_gap_warning(self):
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result([("Hexanal", 1.0)], fallback=True)
        profile = _make_normalised_profile({"Hexanal": 3.0})
        clf_result = _make_classifier_result(0.5)
        report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        assert len(report.pulmonologist_report.data_gap_warnings) > 0

    def test_no_data_gap_warning_on_exact_match(self):
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result([("Hexanal", 1.0)], fallback=False)
        profile = _make_normalised_profile({"Hexanal": 3.0})
        clf_result = _make_classifier_result(0.5)
        report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        assert len(report.pulmonologist_report.data_gap_warnings) == 0


class TestReportOutput:
    def test_json_output_produced(self):
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result()
        profile = _make_normalised_profile()
        clf_result = _make_classifier_result(0.85)
        report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        json_str = report.model_dump_json()
        assert len(json_str) > 0
        assert "risk_score" in json_str

    def test_report_id_is_uuid(self):
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result()
        profile = _make_normalised_profile()
        clf_result = _make_classifier_result(0.85)
        report = builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        assert len(report.report_id) == 36  # UUID format

    def test_report_generation_under_60_seconds(self):
        import time
        schema = _load_schema()
        builder = ClinicalReportBuilder()
        atlas = _make_atlas_result()
        profile = _make_normalised_profile()
        clf_result = _make_classifier_result(0.85)
        start = time.perf_counter()
        builder.build(_make_ingest_result(), profile, atlas, clf_result, schema)
        elapsed = time.perf_counter() - start
        assert elapsed < 60.0
