"""Property-based and unit tests for BiomarkerSchema validation.

# Feature: pulmo-breath, Property 13: Schema Validation Rejects Incomplete Compounds

**Validates: Requirements 9.3, 9.5**
"""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Optional

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.models import CompoundDefinition
from pulmobreath.schema.biomarker_schema import (
    REQUIRED_FIELDS,
    BiomarkerSchema,
    ValidationResult,
)

# ---------------------------------------------------------------------------
# Hypothesis strategies
# ---------------------------------------------------------------------------

# Strategy for a non-empty string (avoids empty strings which are also invalid)
non_empty_str = st.text(min_size=1, max_size=80).filter(lambda s: s.strip())

# Strategy for a complete, valid compound definition dict
complete_compound_st = st.fixed_dictionaries(
    {
        "compound_name": non_empty_str,
        "cas_number": st.one_of(st.none(), non_empty_str),
        "expected_direction": st.sampled_from(["elevated", "reduced", "unchanged"]),
        "pathway_annotation": non_empty_str,
        "unit": non_empty_str,
        "literature_source": non_empty_str,
    }
)

# Strategy that produces a compound dict with at least one required field removed
# (cas_number is allowed to be null, so we only omit the other five)
OMITTABLE_FIELDS = REQUIRED_FIELDS - {"cas_number"}


def _make_schema_json(compounds: list[dict]) -> dict:
    """Wrap a list of compound dicts in a minimal schema envelope."""
    return {"schema_version": "1.0.0", "compounds": compounds}


def _write_schema_file(data: dict) -> Path:
    """Write *data* to a temporary JSON file and return its path."""
    tmp = tempfile.NamedTemporaryFile(
        mode="w", suffix=".json", delete=False, encoding="utf-8"
    )
    json.dump(data, tmp)
    tmp.flush()
    tmp.close()
    return Path(tmp.name)


# ---------------------------------------------------------------------------
# Property 13: Schema Validation Rejects Incomplete Compounds
# ---------------------------------------------------------------------------


@given(compound=complete_compound_st)
@settings(max_examples=100)
def test_property13_complete_compound_is_accepted(compound: dict) -> None:
    """A compound definition with all six required fields populated SHALL be accepted.

    **Validates: Requirements 9.3, 9.5**
    """
    schema = BiomarkerSchema()
    path = _write_schema_file(_make_schema_json([compound]))
    schema.load(path)
    result = schema.validate()
    assert result.is_valid, (
        f"Expected valid schema but got errors: {result.errors}\n"
        f"Compound: {compound}"
    )


@given(
    compound=complete_compound_st,
    fields_to_remove=st.frozensets(
        st.sampled_from(sorted(OMITTABLE_FIELDS)), min_size=1
    ),
)
@settings(max_examples=100)
def test_property13_incomplete_compound_is_rejected(
    compound: dict, fields_to_remove: frozenset
) -> None:
    """A compound definition missing one or more required fields SHALL be rejected
    with a structured validation error identifying the missing fields.

    **Validates: Requirements 9.3, 9.5**
    """
    incomplete = {k: v for k, v in compound.items() if k not in fields_to_remove}
    schema = BiomarkerSchema()
    path = _write_schema_file(_make_schema_json([incomplete]))
    schema.load(path)
    result = schema.validate()
    assert not result.is_valid, (
        f"Expected validation to fail for compound missing {fields_to_remove}, "
        f"but it passed.\nCompound: {incomplete}"
    )
    # The error messages must reference at least one of the missing fields
    combined_errors = " ".join(result.errors)
    assert any(field in combined_errors for field in fields_to_remove), (
        f"Validation errors do not mention any of the missing fields {fields_to_remove}.\n"
        f"Errors: {result.errors}"
    )


# ---------------------------------------------------------------------------
# Unit tests for BiomarkerSchema
# ---------------------------------------------------------------------------


def _make_valid_compound(**overrides) -> dict:
    base = {
        "compound_name": "TestCompound",
        "cas_number": "123-45-6",
        "expected_direction": "elevated",
        "pathway_annotation": "test pathway",
        "unit": "ppb",
        "literature_source": "Test et al. 2024",
    }
    base.update(overrides)
    return base


def test_load_real_schema() -> None:
    """BiomarkerSchema.load() should parse data/biomarker_schema.json without error."""
    schema = BiomarkerSchema()
    schema.load("data/biomarker_schema.json")
    assert len(schema.compound_names()) > 0


def test_real_schema_is_valid() -> None:
    """data/biomarker_schema.json must pass JSON Schema draft-07 validation."""
    schema = BiomarkerSchema()
    schema.load("data/biomarker_schema.json")
    result = schema.validate()
    assert result.is_valid, f"Real schema has validation errors: {result.errors}"


def test_hexanal_pathway_annotation() -> None:
    """Hexanal must carry pathway_annotation 'lipid peroxidation — saturated aldehyde'."""
    schema = BiomarkerSchema()
    schema.load("data/biomarker_schema.json")
    annotation = schema.get_pathway_annotation("Hexanal")
    assert annotation == "lipid peroxidation — saturated aldehyde"


def test_nonanal_pathway_annotation() -> None:
    """Nonanal must carry pathway_annotation 'lipid peroxidation — saturated aldehyde'."""
    schema = BiomarkerSchema()
    schema.load("data/biomarker_schema.json")
    annotation = schema.get_pathway_annotation("Nonanal")
    assert annotation == "lipid peroxidation — saturated aldehyde"


def test_hexanal_is_lipid_peroxidation_panel() -> None:
    """Hexanal must be identified as a lipid peroxidation panel member."""
    schema = BiomarkerSchema()
    assert schema.is_lipid_peroxidation_panel("Hexanal") is True


def test_nonanal_is_lipid_peroxidation_panel() -> None:
    """Nonanal must be identified as a lipid peroxidation panel member."""
    schema = BiomarkerSchema()
    assert schema.is_lipid_peroxidation_panel("Nonanal") is True


def test_non_lipid_compound_not_in_panel() -> None:
    """p-Cymene must not be identified as a lipid peroxidation panel member."""
    schema = BiomarkerSchema()
    assert schema.is_lipid_peroxidation_panel("p-Cymene") is False


def test_get_compound_returns_definition() -> None:
    """get_compound() should return a CompoundDefinition for a known compound."""
    schema = BiomarkerSchema()
    schema.load("data/biomarker_schema.json")
    cd = schema.get_compound("Hexanal")
    assert cd is not None
    assert cd.compound_name == "Hexanal"
    assert cd.cas_number == "66-25-1"
    assert cd.expected_direction == "elevated"
    assert cd.unit == "ppb"


def test_get_compound_returns_none_for_unknown() -> None:
    """get_compound() should return None for an unrecognised compound name."""
    schema = BiomarkerSchema()
    schema.load("data/biomarker_schema.json")
    assert schema.get_compound("UnknownCompound") is None


def test_get_pathway_annotation_returns_none_for_unknown() -> None:
    """get_pathway_annotation() should return None for an unrecognised compound."""
    schema = BiomarkerSchema()
    schema.load("data/biomarker_schema.json")
    assert schema.get_pathway_annotation("UnknownCompound") is None


def test_validate_returns_errors_for_missing_schema_version() -> None:
    """validate() should report an error when schema_version is absent."""
    schema = BiomarkerSchema()
    compound = _make_valid_compound()
    path = _write_schema_file({"compounds": [compound]})
    schema.load(path)
    result = schema.validate()
    assert not result.is_valid
    assert any("schema_version" in e for e in result.errors)


def test_validate_returns_errors_for_empty_compound_name() -> None:
    """validate() should reject a compound with an empty compound_name."""
    schema = BiomarkerSchema()
    compound = _make_valid_compound(compound_name="")
    path = _write_schema_file(_make_schema_json([compound]))
    schema.load(path)
    result = schema.validate()
    assert not result.is_valid


def test_validate_no_schema_loaded() -> None:
    """validate() should return an error when no schema has been loaded."""
    schema = BiomarkerSchema()
    result = schema.validate()
    assert not result.is_valid
    assert any("No schema loaded" in e for e in result.errors)


def test_validate_compound_definition_static_complete() -> None:
    """validate_compound_definition() should return empty list for a complete dict."""
    compound = _make_valid_compound()
    missing = BiomarkerSchema.validate_compound_definition(compound)
    assert missing == []


def test_validate_compound_definition_static_missing_fields() -> None:
    """validate_compound_definition() should list missing fields for an incomplete dict."""
    compound = {"compound_name": "X", "cas_number": "1-2-3"}
    missing = BiomarkerSchema.validate_compound_definition(compound)
    assert "expected_direction" in missing
    assert "pathway_annotation" in missing
    assert "unit" in missing
    assert "literature_source" in missing


def test_all_voc_panel_compounds_have_six_fields() -> None:
    """Every compound in data/biomarker_schema.json must have all six required fields."""
    schema = BiomarkerSchema()
    schema.load("data/biomarker_schema.json")
    for name, cd in schema.compounds.items():
        assert cd.compound_name, f"{name}: compound_name is empty"
        assert cd.expected_direction in ("elevated", "reduced", "unchanged"), (
            f"{name}: unexpected direction '{cd.expected_direction}'"
        )
        assert cd.pathway_annotation, f"{name}: pathway_annotation is empty"
        assert cd.unit, f"{name}: unit is empty"
        assert cd.literature_source, f"{name}: literature_source is empty"
