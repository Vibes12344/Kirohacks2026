"""Unit tests for GCMSIngestor — Task 6.1.

# Feature: pulmo-breath
# Requirements: 1.1, 1.2, 1.3, 1.4
"""

from __future__ import annotations

import textwrap

import pytest

from pulmobreath.ingestion.gcms_ingestor import GCMSIngestor, REQUIRED_COLUMNS
from pulmobreath.schema.biomarker_schema import BiomarkerSchema

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture()
def schema() -> BiomarkerSchema:
    s = BiomarkerSchema()
    s.load("data/biomarker_schema.json")
    return s


@pytest.fixture()
def ingestor() -> GCMSIngestor:
    return GCMSIngestor()


def _make_csv(*rows: tuple, header: str = "sample_id,compound_name,retention_time,peak_area") -> str:
    lines = [header]
    for row in rows:
        lines.append(",".join(str(v) for v in row))
    return "\n".join(lines) + "\n"


VALID_PANEL_CSV = textwrap.dedent("""\
    sample_id,compound_name,retention_time,peak_area
    S-001,Hexanal,5.23,4200
    S-001,Nonanal,8.14,3800
    S-001,Heptanal,6.31,2900
    S-001,Octanal,7.02,3100
    S-001,Pentanal,4.85,3500
    S-001,Acetaldehyde,2.11,12000
    S-001,Acetone,3.04,450000
    S-001,Isoprene,2.52,50000
    S-001,Ethanol,2.81,180000
    S-001,Dimethyl sulfide,3.55,1800
    S-001,2-Ethylhexanol,9.22,2500
    S-001,Cyclohexanone,7.53,1500
    S-001,Benzaldehyde,6.84,2000
    S-001,Decanal,9.81,2800
    S-001,2-Pentylfuran,8.52,1200
    S-001,Toluene,4.01,8000
    S-001,Styrene,5.55,1000
    S-001,Methanol,1.52,200000
    S-001,Carbon disulfide,3.22,1500
    S-001,Limonene,7.83,5000
    S-001,p-Cymene,4.50,800
    S-001,Acetoin,3.80,3200
    S-001,Proline,6.10,5500
    S-001,Allysine,5.90,4000
""")


# ---------------------------------------------------------------------------
# Missing column detection
# ---------------------------------------------------------------------------

class TestMissingColumns:
    def test_missing_peak_area_returns_error(self, ingestor, schema):
        csv = "sample_id,compound_name,retention_time\nS-001,Hexanal,5.23\n"
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert result.errors
        codes = [e.code for e in result.errors]
        assert "MISSING_COLUMN" in codes
        missing_cols = [e.details["column"] for e in result.errors if e.code == "MISSING_COLUMN"]
        assert "peak_area" in missing_cols

    def test_missing_sample_id_returns_error(self, ingestor, schema):
        csv = "compound_name,retention_time,peak_area\nHexanal,5.23,4200\n"
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert result.errors
        missing_cols = [e.details["column"] for e in result.errors if e.code == "MISSING_COLUMN"]
        assert "sample_id" in missing_cols

    def test_multiple_missing_columns_all_reported(self, ingestor, schema):
        csv = "compound_name,peak_area\nHexanal,4200\n"
        result = ingestor.ingest(csv, "LAB-001", schema)
        missing_cols = {e.details["column"] for e in result.errors if e.code == "MISSING_COLUMN"}
        assert "sample_id" in missing_cols
        assert "retention_time" in missing_cols

    def test_missing_column_halts_pipeline(self, ingestor, schema):
        csv = "sample_id,compound_name,retention_time\nS-001,Hexanal,5.23\n"
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert result.sample is None

    def test_error_contains_column_name_in_details(self, ingestor, schema):
        csv = "sample_id,compound_name,retention_time\nS-001,Hexanal,5.23\n"
        result = ingestor.ingest(csv, "LAB-001", schema)
        for e in result.errors:
            if e.code == "MISSING_COLUMN":
                assert "column" in e.details


# ---------------------------------------------------------------------------
# Unrecognised compound handling
# ---------------------------------------------------------------------------

class TestUnrecognisedCompounds:
    def test_unrecognised_compound_excluded_from_sample(self, ingestor, schema):
        csv = _make_csv(
            ("S-001", "Hexanal", 5.23, 4200),
            ("S-001", "UNKNOWN_VOC_XYZ", 9.99, 999),
        )
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert result.sample is not None
        names = [r.compound_name for r in result.sample.rows]
        assert "Hexanal" in names
        assert "UNKNOWN_VOC_XYZ" not in names

    def test_unrecognised_compound_produces_warning(self, ingestor, schema):
        csv = _make_csv(
            ("S-001", "Hexanal", 5.23, 4200),
            ("S-001", "MYSTERY_GAS", 9.99, 999),
        )
        result = ingestor.ingest(csv, "LAB-001", schema)
        warn_codes = [w.code for w in result.warnings]
        assert "UNRECOGNISED_COMPOUND" in warn_codes

    def test_unrecognised_compound_warning_contains_name(self, ingestor, schema):
        csv = _make_csv(("S-001", "MYSTERY_GAS", 9.99, 999))
        result = ingestor.ingest(csv, "LAB-001", schema)
        for w in result.warnings:
            if w.code == "UNRECOGNISED_COMPOUND":
                assert w.details.get("compound_name") == "MYSTERY_GAS"

    def test_pipeline_continues_after_unrecognised_compound(self, ingestor, schema):
        csv = _make_csv(
            ("S-001", "Hexanal", 5.23, 4200),
            ("S-001", "MYSTERY_GAS", 9.99, 999),
            ("S-001", "Nonanal", 8.14, 3800),
        )
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert result.sample is not None
        assert len(result.sample.rows) == 2


# ---------------------------------------------------------------------------
# Valid CSV — clean result
# ---------------------------------------------------------------------------

class TestValidCSV:
    def test_all_24_panel_compounds_produce_clean_result(self, ingestor, schema):
        result = ingestor.ingest(VALID_PANEL_CSV, "LAB-001", schema)
        assert result.errors == []
        assert result.sample is not None
        assert len(result.sample.rows) == 24

    def test_sample_id_is_set_correctly(self, ingestor, schema):
        result = ingestor.ingest(VALID_PANEL_CSV, "LAB-001", schema)
        assert result.sample.sample_id == "S-001"

    def test_lab_id_is_set_correctly(self, ingestor, schema):
        result = ingestor.ingest(VALID_PANEL_CSV, "LAB-XYZ", schema)
        assert result.sample.lab_id == "LAB-XYZ"

    def test_peak_area_values_are_parsed_correctly(self, ingestor, schema):
        csv = _make_csv(("S-001", "Hexanal", 5.23, 4200.5))
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert result.sample is not None
        row = result.sample.rows[0]
        assert row.peak_area == pytest.approx(4200.5)

    def test_retention_time_values_are_parsed_correctly(self, ingestor, schema):
        csv = _make_csv(("S-001", "Hexanal", 5.23, 4200))
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert result.sample.rows[0].retention_time == pytest.approx(5.23)


# ---------------------------------------------------------------------------
# Large file (500 rows)
# ---------------------------------------------------------------------------

class TestLargeFile:
    def test_500_compound_rows_accepted(self, ingestor, schema):
        """A file with 500 rows (cycling through panel compounds) must be accepted."""
        panel = [
            "Hexanal", "Nonanal", "Heptanal", "Octanal", "Pentanal",
            "Acetaldehyde", "Acetone", "Isoprene", "Ethanol", "Dimethyl sulfide",
        ]
        lines = ["sample_id,compound_name,retention_time,peak_area"]
        for i in range(500):
            compound = panel[i % len(panel)]
            lines.append(f"S-BIG,{compound},{i * 0.1:.2f},{i * 100}")
        csv = "\n".join(lines) + "\n"
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert result.errors == []
        assert result.sample is not None
        assert len(result.sample.rows) == 500

    def test_500_rows_with_mixed_known_unknown(self, ingestor, schema):
        """500 rows where half are unknown — known rows accepted, unknowns warned."""
        lines = ["sample_id,compound_name,retention_time,peak_area"]
        for i in range(250):
            lines.append(f"S-MIX,Hexanal,{i * 0.1:.2f},{i * 100}")
        for i in range(250):
            lines.append(f"S-MIX,UNKNOWN_{i},{i * 0.1:.2f},{i * 100}")
        csv = "\n".join(lines) + "\n"
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert result.sample is not None
        assert len(result.sample.rows) == 250
        assert len(result.warnings) == 250


# ---------------------------------------------------------------------------
# Edge cases
# ---------------------------------------------------------------------------

class TestEdgeCases:
    def test_empty_csv_returns_empty_file_error(self, ingestor, schema):
        csv = "sample_id,compound_name,retention_time,peak_area\n"
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert any(e.code == "EMPTY_FILE" for e in result.errors)
        assert result.sample is None

    def test_invalid_peak_area_produces_parse_warning(self, ingestor, schema):
        csv = _make_csv(("S-001", "Hexanal", 5.23, "NOT_A_NUMBER"))
        result = ingestor.ingest(csv, "LAB-001", schema)
        assert any(w.code == "PARSE_ERROR" for w in result.warnings)

    def test_invalid_csv_headers_returns_error(self, ingestor, schema):
        result = ingestor.ingest("", "LAB-001", schema)
        assert result.errors
