# Feature: pulmo-breath, Property 1: VOC Profile JSON Round-Trip
"""
Property 1: VOC Profile JSON Round-Trip

For any valid NormalisedProfile, serialising it to JSON and deserialising it
SHALL produce a profile with identical compound names, concentration values,
and units.

Validates: Requirements 3.6
"""

from __future__ import annotations

from datetime import datetime, timezone

from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.models import NormalisedCompound, NormalisedProfile

# ---------------------------------------------------------------------------
# Strategies
# ---------------------------------------------------------------------------

normalised_compound_strategy = st.builds(
    NormalisedCompound,
    compound_name=st.text(min_size=1, max_size=64),
    concentration_ppb=st.floats(allow_nan=False, allow_infinity=False),
    calibration_factor=st.floats(allow_nan=False, allow_infinity=False),
    unit=st.just("ppb"),
)

normalised_profile_strategy = st.builds(
    NormalisedProfile,
    sample_id=st.text(min_size=1, max_size=64),
    lab_id=st.text(min_size=1, max_size=64),
    normalisation_timestamp=st.datetimes(),
    compounds=st.lists(normalised_compound_strategy, min_size=0, max_size=25),
)


# ---------------------------------------------------------------------------
# Property test
# ---------------------------------------------------------------------------

@given(profile=normalised_profile_strategy)
@settings(max_examples=100)
def test_voc_profile_json_roundtrip(profile: NormalisedProfile) -> None:
    """
    **Validates: Requirements 3.6**

    Serialise a NormalisedProfile to JSON and deserialise it; assert that
    compound names, concentration values, and units are identical.
    """
    json_str = profile.model_dump_json()
    restored = NormalisedProfile.model_validate_json(json_str)

    # Top-level identity
    assert restored.sample_id == profile.sample_id
    assert restored.lab_id == profile.lab_id
    assert len(restored.compounds) == len(profile.compounds)

    # Per-compound identity
    for original, roundtripped in zip(profile.compounds, restored.compounds):
        assert roundtripped.compound_name == original.compound_name
        assert roundtripped.concentration_ppb == original.concentration_ppb
        assert roundtripped.unit == original.unit
