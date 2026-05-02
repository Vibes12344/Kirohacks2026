# Feature: pulmo-breath, Property 4: Clinical Report JSON Round-Trip
"""
Property 4: Clinical Report JSON Round-Trip

For any valid ClinicalReport, serialising it to JSON and deserialising it
SHALL produce a report with identical risk score, GP_Flag text, and
per-compound values.

Validates: Requirements 7.8
"""

from __future__ import annotations

from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.models import (
    ClinicalReport,
    CompoundZScore,
    GPFlag,
    LipidPeroxidationEntry,
    PulmonologistReport,
)

# ---------------------------------------------------------------------------
# Strategies
# ---------------------------------------------------------------------------

_bounded_float = st.floats(allow_nan=False, allow_infinity=False)
_direction = st.sampled_from(["elevated", "within-range", "reduced"])

compound_zscore_strategy = st.builds(
    CompoundZScore,
    compound_name=st.text(min_size=1, max_size=64),
    z_score=_bounded_float,
    baseline_mean=_bounded_float,
    baseline_std=_bounded_float,
    stratum_id=st.text(min_size=1, max_size=64),
    direction=_direction,
)

lipid_entry_strategy = st.builds(
    LipidPeroxidationEntry,
    compound_name=st.text(min_size=1, max_size=64),
    concentration_ppb=_bounded_float,
    z_score=_bounded_float,
    direction=_direction,
)

pulmonologist_report_strategy = st.builds(
    PulmonologistReport,
    sample_id=st.text(min_size=1, max_size=64),
    submission_timestamp=st.datetimes(),
    lab_id=st.text(min_size=1, max_size=64),
    model_version=st.text(min_size=1, max_size=32),
    compounds=st.lists(compound_zscore_strategy, min_size=0, max_size=20),
    lipid_peroxidation_panel=st.lists(lipid_entry_strategy, min_size=0, max_size=5),
    lipid_peroxidation_annotation=st.one_of(st.none(), st.text(min_size=1, max_size=128)),
    risk_score=st.floats(min_value=0.0, max_value=1.0, allow_nan=False, allow_infinity=False),
    confidence_interval_95=st.tuples(_bounded_float, _bounded_float),
    completeness_warnings=st.lists(st.text(min_size=1, max_size=128), max_size=5),
    data_gap_warnings=st.lists(st.text(min_size=1, max_size=128), max_size=5),
)

gp_flag_strategy = st.builds(
    GPFlag,
    text=st.text(min_size=1, max_size=256),
    threshold_met=st.booleans(),
)

clinical_report_strategy = st.builds(
    ClinicalReport,
    report_id=st.text(min_size=1, max_size=64),
    sample_id=st.text(min_size=1, max_size=64),
    generated_at=st.datetimes(),
    pulmonologist_report=pulmonologist_report_strategy,
    gp_flag=gp_flag_strategy,
)


# ---------------------------------------------------------------------------
# Property test
# ---------------------------------------------------------------------------

@given(report=clinical_report_strategy)
@settings(max_examples=100)
def test_clinical_report_json_roundtrip(report: ClinicalReport) -> None:
    """
    **Validates: Requirements 7.8**

    Serialise a ClinicalReport to JSON and deserialise it; assert that
    risk score, GP_Flag text, and per-compound values are identical.
    """
    json_str = report.model_dump_json()
    restored = ClinicalReport.model_validate_json(json_str)

    # GP Flag identity
    assert restored.gp_flag.text == report.gp_flag.text
    assert restored.gp_flag.threshold_met == report.gp_flag.threshold_met

    # Risk score identity
    assert restored.pulmonologist_report.risk_score == report.pulmonologist_report.risk_score

    # Confidence interval identity
    assert (
        restored.pulmonologist_report.confidence_interval_95
        == report.pulmonologist_report.confidence_interval_95
    )

    # Per-compound values identity
    assert len(restored.pulmonologist_report.compounds) == len(
        report.pulmonologist_report.compounds
    )
    for original, roundtripped in zip(
        report.pulmonologist_report.compounds,
        restored.pulmonologist_report.compounds,
    ):
        assert roundtripped.compound_name == original.compound_name
        assert roundtripped.z_score == original.z_score
        assert roundtripped.baseline_mean == original.baseline_mean
        assert roundtripped.baseline_std == original.baseline_std
        assert roundtripped.direction == original.direction
