"""Property-based test for MCP Atlas Round-Trip Consistency.

# Feature: pulmo-breath, Property 16: MCP Atlas Round-Trip Consistency

For any compound in the VOC_Panel and any valid demographic stratum, calling
``query_baseline`` via the MCP server and then calling ``query_profile_zscores``
with a concentration equal to the returned ``mean_ppb`` SHALL produce a z-score
of exactly 0.0 (within floating-point tolerance).

Validates: Requirements 3.2, 3.4
"""

from __future__ import annotations

import math
import sqlite3
from typing import Literal

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st
from pydantic import BaseModel

from mcp.seed_atlas import AGE_BANDS, SEXES, SMOKING_STATUSES, VOC_PANEL
from mcp.voc_atlas_server import query_baseline, query_profile_zscores


# ---------------------------------------------------------------------------
# PatientDemographics model
# ---------------------------------------------------------------------------

class PatientDemographics(BaseModel):
    """Demographic information used to select the atlas baseline stratum."""

    age: int
    sex: Literal["male", "female", "not-specified"]
    smoking_status: Literal["never", "former", "current"]


# ---------------------------------------------------------------------------
# Age-band helper
# ---------------------------------------------------------------------------

def _age_to_band(age: int) -> str:
    """Map an integer age to the nearest atlas age band.

    The atlas contains bands 40-49, 50-59, 60-69.  Ages outside this range
    are clamped to the nearest available band, which will trigger the fallback
    mechanism — but the round-trip property must still hold.
    """
    if age < 50:
        return "40-49"
    if age < 60:
        return "50-59"
    return "60-69"


# ---------------------------------------------------------------------------
# Hypothesis strategies
# ---------------------------------------------------------------------------

# Generate PatientDemographics with ages spanning all three atlas bands plus
# out-of-range values to exercise the fallback path.
_demographics_strategy = st.builds(
    PatientDemographics,
    age=st.integers(min_value=18, max_value=90),
    sex=st.sampled_from(["male", "female", "not-specified"]),
    smoking_status=st.sampled_from(["never", "former", "current"]),
)

_compound_strategy = st.sampled_from(VOC_PANEL)


# ---------------------------------------------------------------------------
# Fixture: shared in-memory atlas connection
# ---------------------------------------------------------------------------
# We use a module-scoped fixture to avoid re-seeding for every hypothesis
# example.  The atlas data is read-only during tests so sharing is safe.

@pytest.fixture(scope="module")
def atlas_db_module() -> sqlite3.Connection:
    """Module-scoped in-memory atlas connection for property tests."""
    import sys
    from pathlib import Path

    _REPO_ROOT = Path(__file__).parent.parent
    if str(_REPO_ROOT) not in sys.path:
        sys.path.insert(0, str(_REPO_ROOT))

    from mcp.seed_atlas import seed_connection

    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    seed_connection(conn)
    yield conn
    conn.close()


# ---------------------------------------------------------------------------
# Property 16: MCP Atlas Round-Trip Consistency
# ---------------------------------------------------------------------------

class TestMCPAtlasRoundTripConsistency:
    """Property 16: MCP Atlas Round-Trip Consistency.

    Validates: Requirements 3.2, 3.4
    """

    @given(
        compound=_compound_strategy,
        demographics=_demographics_strategy,
    )
    @settings(max_examples=100)
    def test_round_trip_z_score_is_zero(
        self,
        atlas_db_module: sqlite3.Connection,
        compound: str,
        demographics: PatientDemographics,
    ) -> None:
        """Calling query_profile_zscores with concentration = mean_ppb yields z = 0.0.

        # Feature: pulmo-breath, Property 16: MCP Atlas Round-Trip Consistency
        Validates: Requirements 3.2, 3.4

        Steps:
        1. Map age to the nearest atlas age band.
        2. Call query_baseline to retrieve mean_ppb for the compound/stratum.
        3. Call query_profile_zscores with concentration_ppb = mean_ppb.
        4. Assert the returned z_score is 0.0 within floating-point tolerance.
        """
        age_band = _age_to_band(demographics.age)
        sex = demographics.sex
        smoking_status = demographics.smoking_status

        # Step 1: retrieve the baseline mean for this compound/stratum
        baseline = query_baseline(
            compound_name=compound,
            age_band=age_band,
            sex=sex,
            smoking_status=smoking_status,
            conn=atlas_db_module,
        )
        mean_ppb: float = baseline["mean_ppb"]

        # Step 2: query z-scores using the mean as the concentration
        z_results = query_profile_zscores(
            compounds=[{"compound_name": compound, "concentration_ppb": mean_ppb}],
            age_band=age_band,
            sex=sex,
            smoking_status=smoking_status,
            conn=atlas_db_module,
        )

        assert len(z_results) == 1
        z_entry = z_results[0]

        # Step 3: assert z-score is 0.0 within floating-point tolerance
        assert math.isclose(z_entry["z_score"], 0.0, abs_tol=1e-9), (
            f"Round-trip z-score for {compound} in stratum "
            f"{age_band}/{sex}/{smoking_status} was {z_entry['z_score']}, "
            f"expected 0.0 (mean_ppb={mean_ppb})"
        )

    @given(
        compound=_compound_strategy,
        demographics=_demographics_strategy,
    )
    @settings(max_examples=50)
    def test_round_trip_uses_consistent_stratum(
        self,
        atlas_db_module: sqlite3.Connection,
        compound: str,
        demographics: PatientDemographics,
    ) -> None:
        """query_baseline and query_profile_zscores use the same stratum.

        # Feature: pulmo-breath, Property 16: MCP Atlas Round-Trip Consistency
        Validates: Requirements 3.2, 3.4

        The stratum_id returned by query_baseline must match the stratum_id
        in the query_profile_zscores result, confirming both calls resolve to
        the same atlas row.
        """
        age_band = _age_to_band(demographics.age)
        sex = demographics.sex
        smoking_status = demographics.smoking_status

        baseline = query_baseline(
            compound_name=compound,
            age_band=age_band,
            sex=sex,
            smoking_status=smoking_status,
            conn=atlas_db_module,
        )

        z_results = query_profile_zscores(
            compounds=[{"compound_name": compound, "concentration_ppb": baseline["mean_ppb"]}],
            age_band=age_band,
            sex=sex,
            smoking_status=smoking_status,
            conn=atlas_db_module,
        )

        assert z_results[0]["stratum_id"] == baseline["stratum_id"], (
            f"Stratum mismatch for {compound}: "
            f"query_baseline returned '{baseline['stratum_id']}', "
            f"query_profile_zscores returned '{z_results[0]['stratum_id']}'"
        )
