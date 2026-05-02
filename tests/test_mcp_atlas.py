"""Integration tests for the VOC Atlas MCP server tools.

Tests call the tool functions directly (without a running MCP server) by
injecting the in-memory ``atlas_db`` fixture connection.  This validates the
full query/fallback/z-score logic against the seeded atlas data.
"""

from __future__ import annotations

import math
import sqlite3

import pytest

from mcp.seed_atlas import (
    AGE_BANDS,
    SEXES,
    SMOKING_STATUSES,
    VOC_PANEL,
    _BASE_HEALTHY,
    _STRATUM_MODIFIERS,
)
from mcp.voc_atlas_server import (
    get_atlas_metadata,
    list_compounds,
    query_baseline,
    query_profile_zscores,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _expected_mean_std(
    compound: str,
    age_band: str,
    sex: str,
    smoking_status: str,
) -> tuple[float, float]:
    """Reproduce the seed script's mean/std calculation for a given stratum."""
    base_mean, base_std = _BASE_HEALTHY[compound]
    mean_mult, std_mult = _STRATUM_MODIFIERS.get(
        (age_band, sex, smoking_status), (1.0, 1.0)
    )
    mean_ppb = round(base_mean * mean_mult, 4)
    std_ppb = round(base_std * std_mult, 4)
    return mean_ppb, std_ppb


# ---------------------------------------------------------------------------
# query_baseline — exact stratum match
# ---------------------------------------------------------------------------

class TestQueryBaseline:
    """Tests for the query_baseline tool."""

    def test_exact_match_hexanal_50_59_male_never(self, atlas_db: sqlite3.Connection) -> None:
        """query_baseline returns correct mean/std for a known compound/stratum pair."""
        result = query_baseline(
            compound_name="Hexanal",
            age_band="50-59",
            sex="male",
            smoking_status="never",
            conn=atlas_db,
        )

        expected_mean, expected_std = _expected_mean_std("Hexanal", "50-59", "male", "never")

        assert result["compound_name"] == "Hexanal"
        assert result["age_band"] == "50-59"
        assert result["sex"] == "male"
        assert result["smoking_status"] == "never"
        assert math.isclose(result["mean_ppb"], expected_mean, rel_tol=1e-6)
        assert math.isclose(result["std_ppb"], expected_std, rel_tol=1e-6)
        assert result["fallback_used"] is False
        assert result["fallback_reason"] is None

    def test_exact_match_acetone_60_69_female_current(self, atlas_db: sqlite3.Connection) -> None:
        """query_baseline returns correct values for Acetone in a different stratum."""
        result = query_baseline(
            compound_name="Acetone",
            age_band="60-69",
            sex="female",
            smoking_status="current",
            conn=atlas_db,
        )

        expected_mean, expected_std = _expected_mean_std("Acetone", "60-69", "female", "current")

        assert result["compound_name"] == "Acetone"
        assert math.isclose(result["mean_ppb"], expected_mean, rel_tol=1e-6)
        assert math.isclose(result["std_ppb"], expected_std, rel_tol=1e-6)
        assert result["fallback_used"] is False

    def test_stratum_id_format(self, atlas_db: sqlite3.Connection) -> None:
        """stratum_id is the composite key string used for audit logging."""
        result = query_baseline(
            compound_name="Isoprene",
            age_band="40-49",
            sex="not-specified",
            smoking_status="former",
            conn=atlas_db,
        )
        assert result["stratum_id"] == "Isoprene|40-49|not-specified|former"

    def test_source_ref_present(self, atlas_db: sqlite3.Connection) -> None:
        """source_ref is a non-empty string."""
        result = query_baseline(
            compound_name="Nonanal",
            age_band="50-59",
            sex="male",
            smoking_status="never",
            conn=atlas_db,
        )
        assert isinstance(result["source_ref"], str)
        assert len(result["source_ref"]) > 0

    def test_all_voc_panel_compounds_queryable(self, atlas_db: sqlite3.Connection) -> None:
        """Every VOC_Panel compound can be queried for a standard stratum."""
        for compound in VOC_PANEL:
            result = query_baseline(
                compound_name=compound,
                age_band="50-59",
                sex="male",
                smoking_status="never",
                conn=atlas_db,
            )
            assert result["compound_name"] == compound
            assert result["mean_ppb"] > 0
            assert result["std_ppb"] > 0

    def test_unknown_compound_raises(self, atlas_db: sqlite3.Connection) -> None:
        """Querying a compound not in the atlas raises ValueError."""
        with pytest.raises(ValueError, match="No baseline data found"):
            query_baseline(
                compound_name="NonExistentCompound",
                age_band="50-59",
                sex="male",
                smoking_status="never",
                conn=atlas_db,
            )


# ---------------------------------------------------------------------------
# query_baseline — fallback stratum
# ---------------------------------------------------------------------------

class TestQueryBaselineFallback:
    """Tests for the fallback stratum selection in query_baseline."""

    def test_absent_stratum_triggers_fallback(self, atlas_db: sqlite3.Connection) -> None:
        """Querying an absent stratum returns nearest stratum and sets fallback_used=True."""
        # The seeded atlas only has age bands 40-49, 50-59, 60-69.
        # Use an age band that is not in the atlas to force a fallback.
        result = query_baseline(
            compound_name="Hexanal",
            age_band="70-79",  # not in atlas
            sex="male",
            smoking_status="never",
            conn=atlas_db,
        )

        assert result["fallback_used"] is True
        assert result["fallback_reason"] is not None
        assert "70-79" in result["fallback_reason"]
        # The returned stratum must be one that actually exists
        assert result["age_band"] in AGE_BANDS

    def test_fallback_minimises_hamming_distance(self, atlas_db: sqlite3.Connection) -> None:
        """Fallback selects the stratum with the smallest Hamming distance."""
        # Request a stratum where only age_band is absent; sex and smoking_status match.
        # The nearest stratum should differ only in age_band (Hamming distance = 1).
        result = query_baseline(
            compound_name="Acetone",
            age_band="30-39",  # not in atlas
            sex="female",
            smoking_status="never",
            conn=atlas_db,
        )

        assert result["fallback_used"] is True
        # sex and smoking_status should be preserved (Hamming distance 1)
        assert result["sex"] == "female"
        assert result["smoking_status"] == "never"

    def test_fallback_reason_contains_hamming_distance(self, atlas_db: sqlite3.Connection) -> None:
        """fallback_reason string mentions the Hamming distance."""
        result = query_baseline(
            compound_name="Hexanal",
            age_band="70-79",
            sex="male",
            smoking_status="never",
            conn=atlas_db,
        )
        assert "Hamming distance" in result["fallback_reason"]

    def test_absent_sex_triggers_fallback(self, atlas_db: sqlite3.Connection) -> None:
        """Querying with an absent sex value triggers fallback."""
        result = query_baseline(
            compound_name="Hexanal",
            age_band="50-59",
            sex="unknown-sex",  # not in atlas
            smoking_status="never",
            conn=atlas_db,
        )
        assert result["fallback_used"] is True
        assert result["sex"] in SEXES

    def test_absent_smoking_status_triggers_fallback(self, atlas_db: sqlite3.Connection) -> None:
        """Querying with an absent smoking_status triggers fallback."""
        result = query_baseline(
            compound_name="Hexanal",
            age_band="50-59",
            sex="male",
            smoking_status="passive",  # not in atlas
            conn=atlas_db,
        )
        assert result["fallback_used"] is True
        assert result["smoking_status"] in SMOKING_STATUSES


# ---------------------------------------------------------------------------
# query_profile_zscores
# ---------------------------------------------------------------------------

class TestQueryProfileZscores:
    """Tests for the query_profile_zscores tool."""

    def test_z_scores_match_manual_calculation(self, atlas_db: sqlite3.Connection) -> None:
        """z-scores match manual calculation for a synthetic profile."""
        age_band = "50-59"
        sex = "male"
        smoking_status = "never"

        # Build a synthetic profile with known concentrations
        test_compounds = ["Hexanal", "Nonanal", "Acetone"]
        concentrations = {
            "Hexanal": 2.0,
            "Nonanal": 1.5,
            "Acetone": 350.0,
        }

        compounds_input = [
            {"compound_name": c, "concentration_ppb": concentrations[c]}
            for c in test_compounds
        ]

        results = query_profile_zscores(
            compounds=compounds_input,
            age_band=age_band,
            sex=sex,
            smoking_status=smoking_status,
            conn=atlas_db,
        )

        assert len(results) == len(test_compounds)

        for entry in results:
            compound = entry["compound_name"]
            expected_mean, expected_std = _expected_mean_std(compound, age_band, sex, smoking_status)
            expected_z = (concentrations[compound] - expected_mean) / expected_std

            assert math.isclose(entry["z_score"], expected_z, rel_tol=1e-6), (
                f"z-score mismatch for {compound}: got {entry['z_score']}, expected {expected_z}"
            )
            assert math.isclose(entry["baseline_mean"], expected_mean, rel_tol=1e-6)
            assert math.isclose(entry["baseline_std"], expected_std, rel_tol=1e-6)

    def test_direction_elevated(self, atlas_db: sqlite3.Connection) -> None:
        """z > 1.0 is annotated as 'elevated'."""
        # Hexanal mean for 50-59/male/never is ~1.236 ppb, std ~0.412
        # Use a concentration well above mean to get z > 1.0
        mean, std = _expected_mean_std("Hexanal", "50-59", "male", "never")
        high_concentration = mean + 2.0 * std  # z = 2.0

        results = query_profile_zscores(
            compounds=[{"compound_name": "Hexanal", "concentration_ppb": high_concentration}],
            age_band="50-59",
            sex="male",
            smoking_status="never",
            conn=atlas_db,
        )
        assert results[0]["direction"] == "elevated"

    def test_direction_reduced(self, atlas_db: sqlite3.Connection) -> None:
        """z < -1.0 is annotated as 'reduced'."""
        mean, std = _expected_mean_std("Hexanal", "50-59", "male", "never")
        low_concentration = mean - 2.0 * std  # z = -2.0

        results = query_profile_zscores(
            compounds=[{"compound_name": "Hexanal", "concentration_ppb": low_concentration}],
            age_band="50-59",
            sex="male",
            smoking_status="never",
            conn=atlas_db,
        )
        assert results[0]["direction"] == "reduced"

    def test_direction_within_range(self, atlas_db: sqlite3.Connection) -> None:
        """z between -1.0 and 1.0 is annotated as 'within-range'."""
        mean, std = _expected_mean_std("Hexanal", "50-59", "male", "never")
        # z = 0.0 (exactly at mean)
        results = query_profile_zscores(
            compounds=[{"compound_name": "Hexanal", "concentration_ppb": mean}],
            age_band="50-59",
            sex="male",
            smoking_status="never",
            conn=atlas_db,
        )
        assert results[0]["direction"] == "within-range"

    def test_full_voc_panel_profile(self, atlas_db: sqlite3.Connection) -> None:
        """query_profile_zscores handles a full 20-compound VOC_Panel profile."""
        compounds_input = [
            {"compound_name": c, "concentration_ppb": 1.0}
            for c in VOC_PANEL
        ]

        results = query_profile_zscores(
            compounds=compounds_input,
            age_band="50-59",
            sex="male",
            smoking_status="never",
            conn=atlas_db,
        )

        assert len(results) == 20
        compound_names = {r["compound_name"] for r in results}
        assert compound_names == set(VOC_PANEL)

    def test_fallback_used_propagated(self, atlas_db: sqlite3.Connection) -> None:
        """fallback_used flag is propagated from query_baseline into z-score results."""
        results = query_profile_zscores(
            compounds=[{"compound_name": "Hexanal", "concentration_ppb": 1.0}],
            age_band="70-79",  # not in atlas — triggers fallback
            sex="male",
            smoking_status="never",
            conn=atlas_db,
        )
        assert results[0]["fallback_used"] is True


# ---------------------------------------------------------------------------
# list_compounds
# ---------------------------------------------------------------------------

class TestListCompounds:
    """Tests for the list_compounds tool."""

    def test_returns_all_20_voc_panel_compounds(self, atlas_db: sqlite3.Connection) -> None:
        """list_compounds returns all 20 VOC_Panel compound names."""
        compounds = list_compounds(conn=atlas_db)

        assert len(compounds) == 20
        assert set(compounds) == set(VOC_PANEL)

    def test_returns_sorted_list(self, atlas_db: sqlite3.Connection) -> None:
        """list_compounds returns a sorted list."""
        compounds = list_compounds(conn=atlas_db)
        assert compounds == sorted(compounds)

    def test_no_duplicates(self, atlas_db: sqlite3.Connection) -> None:
        """list_compounds returns no duplicate compound names."""
        compounds = list_compounds(conn=atlas_db)
        assert len(compounds) == len(set(compounds))


# ---------------------------------------------------------------------------
# get_atlas_metadata
# ---------------------------------------------------------------------------

class TestGetAtlasMetadata:
    """Tests for the get_atlas_metadata tool."""

    def test_returns_version(self, atlas_db: sqlite3.Connection) -> None:
        """get_atlas_metadata returns a version string."""
        metadata = get_atlas_metadata(conn=atlas_db)
        assert "version" in metadata
        assert isinstance(metadata["version"], str)
        assert len(metadata["version"]) > 0

    def test_returns_source_refs(self, atlas_db: sqlite3.Connection) -> None:
        """get_atlas_metadata returns a non-empty list of source references."""
        metadata = get_atlas_metadata(conn=atlas_db)
        assert "source_refs" in metadata
        assert isinstance(metadata["source_refs"], list)
        assert len(metadata["source_refs"]) > 0
        # Each source ref should be a non-empty string
        for ref in metadata["source_refs"]:
            assert isinstance(ref, str)
            assert len(ref) > 0

    def test_returns_available_strata(self, atlas_db: sqlite3.Connection) -> None:
        """get_atlas_metadata returns the correct number of available strata."""
        metadata = get_atlas_metadata(conn=atlas_db)
        assert "available_strata" in metadata

        # Expected: 20 compounds × 3 age bands × 3 sexes × 3 smoking statuses = 540
        expected_strata = len(VOC_PANEL) * len(AGE_BANDS) * len(SEXES) * len(SMOKING_STATUSES)
        assert metadata["available_strata"] == expected_strata

    def test_returns_last_updated(self, atlas_db: sqlite3.Connection) -> None:
        """get_atlas_metadata returns a last_updated timestamp."""
        metadata = get_atlas_metadata(conn=atlas_db)
        assert "last_updated" in metadata
        assert isinstance(metadata["last_updated"], str)
        assert len(metadata["last_updated"]) > 0

    def test_metadata_keys_complete(self, atlas_db: sqlite3.Connection) -> None:
        """get_atlas_metadata returns all required keys."""
        metadata = get_atlas_metadata(conn=atlas_db)
        required_keys = {"version", "source_refs", "available_strata", "last_updated"}
        assert required_keys.issubset(metadata.keys())
