"""Tests for IPFClassifier — Tasks 11.1–11.4.

# Feature: pulmo-breath
# Property 2: Classifier Determinism
# Property 9: Classifier Risk Score Range Invariant
# Property 10: Degraded Confidence on Missing Compounds
# Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6
"""

from __future__ import annotations

import time
from datetime import datetime, timezone

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.classifier.ipf_classifier import (
    CLINICAL_WEIGHTS,
    FEATURE_NAMES,
    IPFClassifier,
)
from pulmobreath.models import NormalisedCompound, NormalisedProfile

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_profile(
    compounds: dict[str, float] | None = None,
    sample_id: str = "S-TEST",
) -> NormalisedProfile:
    if compounds is None:
        compounds = {name: 1.0 for name in FEATURE_NAMES}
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


# Strategy for a complete profile with all FEATURE_NAMES
complete_profile_st = st.builds(
    _make_profile,
    compounds=st.fixed_dictionaries(
        {name: st.floats(min_value=0.0, max_value=1000.0, allow_nan=False, allow_infinity=False)
         for name in FEATURE_NAMES}
    ),
)


# ---------------------------------------------------------------------------
# Property 2: Classifier Determinism
# ---------------------------------------------------------------------------

@given(profile=complete_profile_st)
@settings(max_examples=100)
def test_property_2_classifier_determinism(profile):
    """Property 2: Same profile always produces identical risk_score and CI."""
    clf = IPFClassifier()
    result1 = clf.predict(profile)
    result2 = clf.predict(profile)
    assert result1.risk_score == result2.risk_score, (
        f"risk_score not deterministic: {result1.risk_score} != {result2.risk_score}"
    )
    assert result1.confidence_interval_95 == result2.confidence_interval_95


# ---------------------------------------------------------------------------
# Property 9: Classifier Risk Score Range Invariant
# ---------------------------------------------------------------------------

@given(profile=complete_profile_st)
@settings(max_examples=100)
def test_property_9_risk_score_range_invariant_complete(profile):
    """Property 9: risk_score is in [0.0, 1.0] for complete profiles."""
    clf = IPFClassifier()
    result = clf.predict(profile)
    assert 0.0 <= result.risk_score <= 1.0, (
        f"risk_score {result.risk_score} out of [0, 1]"
    )


@given(
    compounds=st.dictionaries(
        keys=st.sampled_from(FEATURE_NAMES),
        values=st.floats(min_value=0.0, max_value=1000.0, allow_nan=False, allow_infinity=False),
        min_size=1,
    )
)
@settings(max_examples=100)
def test_property_9_risk_score_range_invariant_degraded(compounds):
    """Property 9: risk_score is in [0.0, 1.0] even for degraded (partial) profiles."""
    clf = IPFClassifier()
    profile = _make_profile(compounds)
    result = clf.predict(profile)
    assert 0.0 <= result.risk_score <= 1.0


# ---------------------------------------------------------------------------
# Property 10: Degraded Confidence on Missing Compounds
# ---------------------------------------------------------------------------

@given(
    omit=st.frozensets(st.sampled_from(FEATURE_NAMES), min_size=1, max_size=len(FEATURE_NAMES) - 1)
)
@settings(max_examples=100)
def test_property_10_degraded_confidence_on_missing_compounds(omit):
    """Property 10: Missing compounds → degraded_confidence=True, missing_compounds populated."""
    present = {name: 1.0 for name in FEATURE_NAMES if name not in omit}
    profile = _make_profile(present)
    clf = IPFClassifier()
    result = clf.predict(profile)
    assert result.degraded_confidence is True
    assert set(result.missing_compounds) == set(omit), (
        f"Expected missing={omit}, got {result.missing_compounds}"
    )


# ---------------------------------------------------------------------------
# Unit tests for IPFClassifier
# ---------------------------------------------------------------------------

class TestModelVersion:
    def test_model_version_in_result(self):
        clf = IPFClassifier()
        result = clf.predict(_make_profile())
        assert result.model_version
        assert len(result.model_version) > 0

    def test_model_version_is_consistent(self):
        clf = IPFClassifier()
        r1 = clf.predict(_make_profile())
        r2 = clf.predict(_make_profile())
        assert r1.model_version == r2.model_version


class TestInferenceSpeed:
    def test_predict_returns_within_5_seconds(self):
        clf = IPFClassifier()
        profile = _make_profile()
        start = time.perf_counter()
        clf.predict(profile)
        elapsed = time.perf_counter() - start
        assert elapsed < 5.0, f"predict() took {elapsed:.2f}s (limit: 5s)"


class TestClinicalCoefficients:
    def test_p_cymene_coefficient_is_negative(self):
        """p-Cymene must have a negative coefficient (decreases in IPF)."""
        assert CLINICAL_WEIGHTS["p-Cymene"] < 0

    def test_proline_coefficient_is_positive(self):
        """Proline must have a positive coefficient (collagen breakdown)."""
        assert CLINICAL_WEIGHTS["Proline"] > 0

    def test_allysine_coefficient_is_positive(self):
        assert CLINICAL_WEIGHTS["Allysine"] > 0

    def test_acetoin_coefficient_is_positive(self):
        assert CLINICAL_WEIGHTS["Acetoin"] > 0

    def test_isoprene_coefficient_is_positive(self):
        assert CLINICAL_WEIGHTS["Isoprene"] > 0

    def test_high_ipf_markers_score_higher_than_healthy(self):
        """A profile with elevated IPF markers should score higher than a healthy profile."""
        clf = IPFClassifier()

        # IPF profile: p-Cymene low, Proline/Allysine/Acetoin high
        ipf_compounds = {name: 1.0 for name in FEATURE_NAMES}
        ipf_compounds["p-Cymene"] = 0.1   # very low
        ipf_compounds["Proline"] = 8.0    # very high
        ipf_compounds["Allysine"] = 6.0   # very high
        ipf_compounds["Acetoin"] = 5.0    # very high

        # Healthy profile: all at moderate baseline
        healthy_compounds = {name: 1.0 for name in FEATURE_NAMES}
        healthy_compounds["p-Cymene"] = 3.0  # normal/high

        ipf_result = clf.predict(_make_profile(ipf_compounds))
        healthy_result = clf.predict(_make_profile(healthy_compounds))

        assert ipf_result.risk_score > healthy_result.risk_score, (
            f"IPF profile ({ipf_result.risk_score:.4f}) should score higher "
            f"than healthy ({healthy_result.risk_score:.4f})"
        )


class TestFVCMultiplier:
    def test_fvc_drop_above_threshold_increases_risk(self):
        clf = IPFClassifier()
        profile = _make_profile()
        result_no_fvc = clf.predict(profile)
        # 12% drop: 3.5 -> 3.08
        result_with_fvc = clf.predict(profile, fvc_readings=[3.5, 3.3, 3.08])
        assert result_with_fvc.risk_score >= result_no_fvc.risk_score

    def test_fvc_drop_below_threshold_no_change(self):
        clf = IPFClassifier()
        profile = _make_profile()
        result_no_fvc = clf.predict(profile)
        # 5% drop: below 10% threshold
        result_with_fvc = clf.predict(profile, fvc_readings=[3.5, 3.4, 3.325])
        assert result_with_fvc.risk_score == pytest.approx(result_no_fvc.risk_score)

    def test_risk_score_capped_at_1_after_multiplier(self):
        clf = IPFClassifier()
        # Use a profile that already scores high — large positive values
        ipf_compounds = {name: 50.0 for name in FEATURE_NAMES}
        ipf_compounds["p-Cymene"] = 0.01  # low p-Cymene pushes score up
        profile = _make_profile(ipf_compounds)
        result = clf.predict(profile, fvc_readings=[3.5, 3.0])
        assert result.risk_score <= 1.0


class TestConfidenceInterval:
    def test_ci_lower_lte_risk_score(self):
        clf = IPFClassifier()
        result = clf.predict(_make_profile())
        assert result.confidence_interval_95[0] <= result.risk_score

    def test_ci_upper_gte_risk_score(self):
        clf = IPFClassifier()
        result = clf.predict(_make_profile())
        assert result.confidence_interval_95[1] >= result.risk_score

    def test_ci_bounds_in_range(self):
        clf = IPFClassifier()
        result = clf.predict(_make_profile())
        lo, hi = result.confidence_interval_95
        assert 0.0 <= lo <= 1.0
        assert 0.0 <= hi <= 1.0

    def test_inference_timestamp_is_set(self):
        clf = IPFClassifier()
        result = clf.predict(_make_profile())
        assert result.inference_timestamp is not None
