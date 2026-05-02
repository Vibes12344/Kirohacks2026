"""Biomarker Schema — single source of truth for the VOC panel."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

import jsonschema
import jsonschema.exceptions

from pulmobreath.models import CompoundDefinition

# The 24 compounds in the VOC panel (expanded with Yamada 2017 / Moor 2021 markers)
VOC_PANEL_NAMES: list[str] = [
    "p-Cymene",
    "Acetoin",
    "Proline",
    "Allysine",
    "Hexanal",
    "Nonanal",
    "Heptanal",
    "Octanal",
    "Pentanal",
    "Acetaldehyde",
    "Acetone",
    "Isoprene",
    "Ethanol",
    "Dimethyl sulfide",
    "2-Ethylhexanol",
    "Cyclohexanone",
    "Benzaldehyde",
    "Decanal",
    "2-Pentylfuran",
    "Toluene",
    "Styrene",
    "Methanol",
    "Carbon disulfide",
    "Limonene",
]

LIPID_PEROXIDATION_COMPOUNDS = {"Hexanal", "Nonanal"}

REQUIRED_FIELDS = {
    "compound_name",
    "cas_number",
    "expected_direction",
    "pathway_annotation",
    "unit",
    "literature_source",
}

# JSON Schema draft-07 definition for biomarker_schema.json
BIOMARKER_JSON_SCHEMA: dict = {
    "$schema": "http://json-schema.org/draft-07/schema#",
    "title": "BiomarkerSchema",
    "description": "Schema for the PulmoBreath VOC panel biomarker definitions.",
    "type": "object",
    "required": ["schema_version", "compounds"],
    "properties": {
        "schema_version": {
            "type": "string",
            "description": "Semantic version of this schema file.",
        },
        "compounds": {
            "type": "array",
            "description": "List of VOC panel compound definitions.",
            "items": {
                "type": "object",
                "required": [
                    "compound_name",
                    "cas_number",
                    "expected_direction",
                    "pathway_annotation",
                    "unit",
                    "literature_source",
                ],
                "properties": {
                    "compound_name": {
                        "type": "string",
                        "minLength": 1,
                        "description": "IUPAC or common name of the compound.",
                    },
                    "cas_number": {
                        "type": ["string", "null"],
                        "description": "CAS registry number (may be null if unavailable).",
                    },
                    "expected_direction": {
                        "type": "string",
                        "enum": ["elevated", "reduced", "unchanged"],
                        "description": "Expected direction of change in IPF patients.",
                    },
                    "pathway_annotation": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Mechanistic pathway annotation for this compound.",
                    },
                    "unit": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Unit of measurement (e.g. ppb).",
                    },
                    "literature_source": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Literature reference supporting this entry.",
                    },
                },
                "additionalProperties": False,
            },
        },
    },
    "additionalProperties": False,
}


class SchemaValidationError(Exception):
    """Raised when the biomarker schema fails validation."""

    def __init__(self, message: str, missing_fields: list[str] | None = None):
        super().__init__(message)
        self.missing_fields = missing_fields or []


class ValidationResult:
    """Result of a schema validation operation."""

    def __init__(self, errors: list[str]) -> None:
        self.errors = errors

    @property
    def is_valid(self) -> bool:
        return len(self.errors) == 0

    def __repr__(self) -> str:  # pragma: no cover
        return f"ValidationResult(valid={self.is_valid}, errors={self.errors})"


class BiomarkerSchema:
    """Loads and validates the biomarker schema JSON; provides compound lookups."""

    def __init__(self) -> None:
        self._compounds: dict[str, CompoundDefinition] = {}
        self._raw: dict | None = None

    def load(self, path: str | Path) -> None:
        """Load the schema from a JSON file.

        Incomplete or structurally invalid compound entries are stored in
        ``_raw`` for later reporting by :meth:`validate`, but are silently
        skipped when building the ``_compounds`` lookup so that callers can
        still call :meth:`validate` to obtain structured error messages.
        """
        path = Path(path)
        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)
        self._raw = data
        self._compounds = {}
        for entry in data.get("compounds", []):
            try:
                cd = CompoundDefinition(**entry)
                self._compounds[cd.compound_name] = cd
            except Exception:
                # Entry is structurally invalid; validate() will report the error.
                pass

    def validate(self) -> ValidationResult:
        """Validate the loaded schema against JSON Schema draft-07.

        Returns a :class:`ValidationResult` whose ``errors`` list is empty when
        the schema is valid, or contains structured error messages otherwise.
        """
        errors: list[str] = []

        if self._raw is None:
            errors.append("No schema loaded.")
            return ValidationResult(errors)

        # Validate against JSON Schema draft-07
        validator = jsonschema.Draft7Validator(BIOMARKER_JSON_SCHEMA)
        for error in sorted(validator.iter_errors(self._raw), key=str):
            errors.append(f"JSON Schema error at {list(error.absolute_path)}: {error.message}")

        # Additional semantic checks: non-empty required string fields per compound
        for i, entry in enumerate(self._raw.get("compounds", [])):
            for field in REQUIRED_FIELDS:
                value = entry.get(field)
                # cas_number is allowed to be null/None
                if field == "cas_number":
                    continue
                if value is None or (isinstance(value, str) and not value.strip()):
                    errors.append(
                        f"Compound at index {i} ({entry.get('compound_name', '<unknown>')!r}): "
                        f"field '{field}' is missing or empty."
                    )

        return ValidationResult(errors)

    @staticmethod
    def validate_compound_definition(data: dict) -> list[str]:
        """Validate a single compound definition dict.

        Returns a list of missing or empty field names (empty list = valid).
        """
        missing: list[str] = []
        for field in REQUIRED_FIELDS:
            value = data.get(field)
            # cas_number is allowed to be null/None per the model
            if field == "cas_number":
                if field not in data:
                    missing.append(field)
                continue
            if value is None or (isinstance(value, str) and not value.strip()):
                missing.append(field)
        return missing

    def get_compound(self, name: str) -> Optional[CompoundDefinition]:
        """Return the :class:`CompoundDefinition` for *name*, or ``None``."""
        return self._compounds.get(name)

    def get_pathway_annotation(self, name: str) -> Optional[str]:
        """Return the pathway annotation string for *name*, or ``None``."""
        cd = self._compounds.get(name)
        return cd.pathway_annotation if cd else None

    def is_lipid_peroxidation_panel(self, name: str) -> bool:
        """Return ``True`` if *name* is a member of the Lipid Peroxidation Panel."""
        return name in LIPID_PEROXIDATION_COMPOUNDS

    def compound_names(self) -> list[str]:
        """Return the list of all loaded compound names."""
        return list(self._compounds.keys())

    @property
    def compounds(self) -> dict[str, CompoundDefinition]:
        """Return a copy of the internal compound dictionary."""
        return dict(self._compounds)
