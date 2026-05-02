"""Tests for VOCNormaliser — Tasks 7.1 (Property 8) and 7.2.

# Feature: pulmo-breath
# Property 8: Normalised Profile Completeness and Units
# Requirements: 2.1, 2.2, 2.3, 2.4, 2.5
"""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import RawCompoundRow, RawSample
from pulmobreath.normalisation.voc_normaliser import (
    LabRegistry,
    NormalisationError,
    VOCNormaliser,
)
from pulmobreath.schema.biomarker_schema import VOC_PANEL_NAMES

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

VOC_PANEL_20 = [
    "Hexanal", "Nonanal", "Heptanal", "Octanal", "Pentanal",
    "Acetaldehyde", "Acetone", "Isoprene", "Ethanol", "Dimethyl sulfide",
    "2-Ethylhexanol", "Cyclohexanone", "Benzaldehyde", "Decanal",
    "2-Pentylfuran", "Toluene", "Styrene", "Methanol", "Carbon disulfide",
    "Limonene",
]


def _make_raw_sample(
    compounds: list[str] | None = None,
    lab_id: str = "LAB-001",
    sample_id: str = "S-TEST",
    peak_area: float = 1000.0,
) -> RawSample:
    if compounds is None:
        compounds = VOC_PANEL_20
    return RawSample(
        sample_id=sample_id,
        lab_id=lab_id,
        upload_timestamp=datetime.now(timezone.utc),
        rows=[
            RawCompoundRow(
                compound_name=c,
                retention_time=float(i + 1),
                peak_area=peak_area,
            )
            for i, c in enumerate(compounds)
        ],
    )


def _make_registry(lab_id: str = "LAB-001", factor: float = 0.001) -> LabRegistry:
    reg = LabRegistry()
    reg.register(lab_id, factor)
    return reg


# ---------------------------------------------------------------------------
# Property 8: Normalised Profile Completeness and Units
# ---------------------------------------------------------------------------

@given(
    factor=st.floats(min_value=1e-6, max_value=10.0, allow_nan=False, allow_infinity=False),
    peak_area=st.floats(min_value=0.0, max_value=1e9, allow_nan=False, allow_infinity=False),
)
@settings(max_examples=100)
def test_property_8_normalised_profile_completeness_and_units(factor, peak_area):
    """Property 8: All 20 VOC_Panel compounds present; every unit is 'ppb'."""
    sample = _make_raw_sample(compounds=VOC_PANEL_20, peak_area=peak_area)
    registry = _make_registry(factor=factor)
    audit = AuditLog()
    normaliser = VOCNormaliser()

    profile = normaliser.normalise(sample, registry, audit)

    assert len(profile.compounds) == len(VOC_PANEL_20)
    for compound in profile.compounds:
        assert compound.unit == "ppb"


# ---------------------------------------------------------------------------
# Unit tests for VOCNormaliser
# ---------------------------------------------------------------------------

class TestCalibrationFactorApplication:
    def test_calibration_factor_applied_to_peak_area(self):
        sample = _make_raw_sample(compounds=["Hexanal"], peak_area=5000.0)
        registry = _make_registry(factor=0.002)
        audit = AuditLog()
        profile = VOCNormaliser().normalise(sample, registry, audit)
        assert profile.compounds[0].concentration_ppb == pytest.approx(5000.0 * 0.002)

    def test_calibration_factor_stored_on_compound(self):
        sample = _make_raw_sample(compounds=["Hexanal"], peak_area=1000.0)
        registry = _make_registry(factor=0.0015)
        audit = AuditLog()
        profile = VOCNormaliser().normalise(sample, registry, audit)
        assert profile.compounds[0].calibration_factor == pytest.approx(0.0015)

    def test_all_compounds_use_same_lab_factor(self):
        sample = _make_raw_sample(compounds=["Hexanal", "Nonanal"], peak_area=2000.0)
        registry = _make_registry(factor=0.003)
        audit = AuditLog()
        profile = VOCNormaliser().normalise(sample, registry, audit)
        for c in profile.compounds:
            assert c.calibration_factor == pytest.approx(0.003)
            assert c.concentration_ppb == pytest.approx(2000.0 * 0.003)


class TestUncalibratedLab:
    def test_uncalibrated_lab_raises_normalisation_error(self):
        sample = _make_raw_sample(lab_id="LAB-UNKNOWN")
        registry = _make_registry(lab_id="LAB-001")  # different lab
        audit = AuditLog()
        with pytest.raises(NormalisationError) as exc_info:
            VOCNormaliser().normalise(sample, registry, audit)
        assert "LAB-UNKNOWN" in str(exc_info.value)

    def test_normalisation_error_carries_lab_id(self):
        sample = _make_raw_sample(lab_id="LAB-MISSING")
        registry = LabRegistry()
        audit = AuditLog()
        with pytest.raises(NormalisationError) as exc_info:
            VOCNormaliser().normalise(sample, registry, audit)
        assert exc_info.value.lab_id == "LAB-MISSING"


class TestInvalidCalibrationFactor:
    def test_zero_calibration_factor_raises_value_error(self):
        registry = LabRegistry()
        with pytest.raises(ValueError):
            registry.register("LAB-001", 0.0)

    def test_negative_calibration_factor_raises_value_error(self):
        registry = LabRegistry()
        with pytest.raises(ValueError):
            registry.register("LAB-001", -0.5)


class TestAuditLogEntry:
    def test_audit_log_records_normalisation_event(self):
        sample = _make_raw_sample(sample_id="S-AUDIT")
        registry = _make_registry(factor=0.001)
        audit = AuditLog()
        VOCNormaliser().normalise(sample, registry, audit)
        events = audit.query("S-AUDIT")
        assert len(events) == 1
        assert events[0].event_type == "normalisation_complete"

    def test_audit_log_contains_calibration_factor(self):
        sample = _make_raw_sample(sample_id="S-AUDIT2")
        registry = _make_registry(factor=0.0025)
        audit = AuditLog()
        VOCNormaliser().normalise(sample, registry, audit)
        event = audit.query("S-AUDIT2")[0]
        assert event.payload["calibration_factor"] == pytest.approx(0.0025)

    def test_audit_log_contains_lab_id(self):
        sample = _make_raw_sample(sample_id="S-AUDIT3", lab_id="LAB-XYZ")
        registry = _make_registry(lab_id="LAB-XYZ", factor=0.001)
        audit = AuditLog()
        VOCNormaliser().normalise(sample, registry, audit)
        event = audit.query("S-AUDIT3")[0]
        assert event.payload["lab_id"] == "LAB-XYZ"

    def test_audit_log_contains_timestamp(self):
        sample = _make_raw_sample(sample_id="S-AUDIT4")
        registry = _make_registry(factor=0.001)
        audit = AuditLog()
        VOCNormaliser().normalise(sample, registry, audit)
        event = audit.query("S-AUDIT4")[0]
        assert "normalisation_timestamp" in event.payload


class TestNormalisedProfileMetadata:
    def test_sample_id_preserved(self):
        sample = _make_raw_sample(sample_id="S-META")
        registry = _make_registry()
        audit = AuditLog()
        profile = VOCNormaliser().normalise(sample, registry, audit)
        assert profile.sample_id == "S-META"

    def test_lab_id_preserved(self):
        sample = _make_raw_sample(lab_id="LAB-META")
        registry = _make_registry(lab_id="LAB-META")
        audit = AuditLog()
        profile = VOCNormaliser().normalise(sample, registry, audit)
        assert profile.lab_id == "LAB-META"

    def test_normalisation_timestamp_is_set(self):
        sample = _make_raw_sample()
        registry = _make_registry()
        audit = AuditLog()
        profile = VOCNormaliser().normalise(sample, registry, audit)
        assert profile.normalisation_timestamp is not None
