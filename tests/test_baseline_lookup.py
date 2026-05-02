"""Tests for BaselineLookup — Tasks 9.1 (Property 6) and 9.2.

# Feature: pulmo-breath
# Property 6: Z-Score Computation Correctness
# Requirements: 3.2, 3.3, 3.4, 3.5
"""

from __future__ import annotations

import math
from datetime import datetime, timezone

import pytest
from hypothesis import assume, given, settings
from hypothesis import strategies as st

from pulmobreath.atlas.baseline_lookup import (
    AtlasError,
    BaselineEntry,
    BaselineLookup,
    DemographicStratum,
    compute_z_score,
    direction_from_z,
)
from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import NormalisedCompound, NormalisedProfile, PatientDemographics

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_stratum(
    stratum_id: str = "50-59_male_never",
    age_band: str = "50-59",
    sex: str = "male",
    smoking: str = "never",
    baselines: list[BaselineEntry] | None = None,
) -> DemographicStratum:
    return DemographicStratum(
        stratum_id=stratum_id,
        age_band=age_band,
        sex=sex,
        smoking_status=smoking,
        baselines=baselines or [],
    )


def _make_profile(
    compounds: dict[str, float],
    sample_id: str = "S-TEST",
) -> NormalisedProfile:
    return NormalisedProfile(
        sample_id=sample_id,
        lab_id="LAB-001",
        normalisation_timestamp=datetime.now(timezone.utc),
        compounds=[
            NormalisedCompound(
                compound_name=name,
                concentration_ppb=ppb,
                calibration_factor=0.001,
            )
            for name, ppb in compounds.items()
        ],
    )


def _make_demographics(
    age: int = 55,
    sex: str = "male",
    smoking: str = "never",
) -> PatientDemographics:
    return PatientDemographics(age=age, sex=sex, smoking_status=smoking)


# ---------------------------------------------------------------------------
# Property 6: Z-Score Computation Correctness
# ---------------------------------------------------------------------------

@given(
    concentration=st.floats(allow_nan=False, allow_infinity=False, min_value=-1e6, max_value=1e6),
    mean=st.floats(allow_nan=False, allow_infinity=False, min_value=-1e6, max_value=1e6),
    std=st.floats(min_value=1e-9, max_value=1e6, allow_nan=False, allow_infinity=False),
)
@settings(max_examples=200)
def test_property_6_zscore_computation_correctness(concentration, mean, std):
    """Property 6: z = (concentration - mean) / std to floating-point precision."""
    z = compute_z_score(concentration, mean, std)
    expected = (concentration - mean) / std
    assert math.isclose(z, expected, rel_tol=1e-9, abs_tol=1e-12), (
        f"z={z} != expected={expected} for conc={concentration}, mean={mean}, std={std}"
    )


def test_zscore_zero_std_returns_zero():
    """std <= 0 must return 0.0 (guard against division by zero)."""
    assert compute_z_score(5.0, 3.0, 0.0) == 0.0
    assert compute_z_score(5.0, 3.0, -1.0) == 0.0


def test_direction_elevated():
    assert direction_from_z(1.5) == "elevated"
    assert direction_from_z(2.0) == "elevated"


def test_direction_reduced():
    assert direction_from_z(-1.5) == "reduced"
    assert direction_from_z(-3.0) == "reduced"


def test_direction_within_range():
    assert direction_from_z(0.0) == "within-range"
    assert direction_from_z(0.9) == "within-range"
    assert direction_from_z(-0.9) == "within-range"
    assert direction_from_z(1.0) == "within-range"   # boundary: exactly 1.0 is within-range
    assert direction_from_z(-1.0) == "within-range"  # boundary: exactly -1.0 is within-range


# ---------------------------------------------------------------------------
# Unit tests for BaselineLookup
# ---------------------------------------------------------------------------

class TestExactStratumMatch:
    def test_exact_match_returns_correct_stratum(self):
        atlas = BaselineLookup()
        stratum = _make_stratum(
            stratum_id="50-59_male_never",
            age_band="50-59",
            sex="male",
            smoking="never",
            baselines=[BaselineEntry(compound_name="Hexanal", mean=1.5, std=0.7)],
        )
        atlas.add_stratum(stratum)
        profile = _make_profile({"Hexanal": 3.0})
        demographics = _make_demographics(age=55, sex="male", smoking="never")
        audit = AuditLog()
        result = atlas.lookup(profile, demographics, audit)
        assert result.matched_stratum == "50-59_male_never"
        assert result.fallback_used is False

    def test_exact_match_computes_correct_zscore(self):
        atlas = BaselineLookup()
        stratum = _make_stratum(
            baselines=[BaselineEntry(compound_name="Hexanal", mean=1.5, std=0.7)],
        )
        atlas.add_stratum(stratum)
        profile = _make_profile({"Hexanal": 3.0})
        demographics = _make_demographics(age=55)
        audit = AuditLog()
        result = atlas.lookup(profile, demographics, audit)
        z_entry = next(z for z in result.z_scores if z.compound_name == "Hexanal")
        expected_z = (3.0 - 1.5) / 0.7
        assert math.isclose(z_entry.z_score, expected_z, rel_tol=1e-9)

    def test_exact_match_does_not_log_fallback(self):
        atlas = BaselineLookup()
        atlas.add_stratum(_make_stratum())
        profile = _make_profile({"Hexanal": 1.5})
        demographics = _make_demographics(age=55)
        audit = AuditLog()
        atlas.lookup(profile, demographics, audit)
        fallback_events = [e for e in audit.all_events() if e.event_type == "atlas_fallback"]
        assert fallback_events == []


class TestFallbackStratum:
    def test_absent_stratum_triggers_fallback(self):
        atlas = BaselineLookup()
        # Only add a female stratum; request male
        stratum = _make_stratum(
            stratum_id="50-59_female_never",
            age_band="50-59",
            sex="female",
            smoking="never",
        )
        atlas.add_stratum(stratum)
        profile = _make_profile({"Hexanal": 1.5})
        demographics = _make_demographics(age=55, sex="male")
        audit = AuditLog()
        result = atlas.lookup(profile, demographics, audit)
        assert result.fallback_used is True

    def test_fallback_records_event_in_audit_log(self):
        atlas = BaselineLookup()
        atlas.add_stratum(_make_stratum(sex="female", stratum_id="50-59_female_never"))
        profile = _make_profile({"Hexanal": 1.5}, sample_id="S-FALLBACK")
        demographics = _make_demographics(age=55, sex="male")
        audit = AuditLog()
        atlas.lookup(profile, demographics, audit)
        events = [e for e in audit.query("S-FALLBACK") if e.event_type == "atlas_fallback"]
        assert len(events) == 1

    def test_fallback_audit_event_contains_stratum_info(self):
        atlas = BaselineLookup()
        atlas.add_stratum(_make_stratum(sex="female", stratum_id="50-59_female_never"))
        profile = _make_profile({"Hexanal": 1.5}, sample_id="S-FB2")
        demographics = _make_demographics(age=55, sex="male")
        audit = AuditLog()
        atlas.lookup(profile, demographics, audit)
        event = next(e for e in audit.query("S-FB2") if e.event_type == "atlas_fallback")
        assert "fallback_stratum" in event.payload

    def test_nearest_stratum_selected_by_distance(self):
        """When multiple fallback candidates exist, the nearest one is chosen."""
        atlas = BaselineLookup()
        # Stratum differing only in sex (distance=1)
        atlas.add_stratum(_make_stratum(stratum_id="50-59_female_never", sex="female"))
        # Stratum differing in sex AND smoking (distance=2)
        atlas.add_stratum(_make_stratum(stratum_id="50-59_female_current", sex="female", smoking="current"))
        profile = _make_profile({"Hexanal": 1.5})
        demographics = _make_demographics(age=55, sex="male", smoking="never")
        audit = AuditLog()
        result = atlas.lookup(profile, demographics, audit)
        assert result.matched_stratum == "50-59_female_never"


class TestAtlasError:
    def test_empty_atlas_raises_atlas_error(self):
        atlas = BaselineLookup()
        profile = _make_profile({"Hexanal": 1.5})
        demographics = _make_demographics()
        audit = AuditLog()
        with pytest.raises(AtlasError):
            atlas.lookup(profile, demographics, audit)


class TestZScoreResults:
    def test_compound_without_baseline_is_skipped(self):
        atlas = BaselineLookup()
        # Only Hexanal has a stratum baseline; use a compound absent from
        # both the stratum AND the MetadataRegistry to confirm skip behaviour.
        atlas.add_stratum(_make_stratum(
            baselines=[BaselineEntry(compound_name="Hexanal", mean=1.5, std=0.7)],
        ))
        # "SYNTHETIC_UNKNOWN" is not in the registry or the stratum
        profile = _make_profile({"Hexanal": 3.0, "SYNTHETIC_UNKNOWN": 2.0})
        demographics = _make_demographics()
        audit = AuditLog()
        result = atlas.lookup(profile, demographics, audit)
        names = [z.compound_name for z in result.z_scores]
        assert "Hexanal" in names
        assert "SYNTHETIC_UNKNOWN" not in names

    def test_z_score_direction_annotation_is_set(self):
        atlas = BaselineLookup()
        atlas.add_stratum(_make_stratum(
            baselines=[BaselineEntry(compound_name="Hexanal", mean=1.5, std=0.7)],
        ))
        profile = _make_profile({"Hexanal": 3.0})  # z ≈ +2.14 → elevated
        demographics = _make_demographics()
        audit = AuditLog()
        result = atlas.lookup(profile, demographics, audit)
        z_entry = result.z_scores[0]
        assert z_entry.direction == "elevated"

    def test_z_score_baseline_values_stored(self):
        atlas = BaselineLookup()
        atlas.add_stratum(_make_stratum(
            baselines=[BaselineEntry(compound_name="Hexanal", mean=1.5, std=0.7)],
        ))
        profile = _make_profile({"Hexanal": 1.5})
        demographics = _make_demographics()
        audit = AuditLog()
        result = atlas.lookup(profile, demographics, audit)
        z_entry = result.z_scores[0]
        assert z_entry.baseline_mean == pytest.approx(1.5)
        assert z_entry.baseline_std == pytest.approx(0.7)
