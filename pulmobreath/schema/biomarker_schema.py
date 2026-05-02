"""Biomarker Schema — single source of truth for the VOC panel."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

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


class SchemaValidationError(Exception):
    """Raised when the biomarker schema fails validation."""

    def __init__(self, message: str, missing_fields: list[str] | None = None):
        super().__init__(message)
        self.missing_fields = missing_fields or []


class BiomarkerSchema:
    """Loads and validates the biomarker schema JSON; provides compound lookups."""

    def __init__(self) -> None:
        self._compounds: dict[str, CompoundDefinition] = {}
        self._raw: dict | None = None

    def load(self, path: str | Path) -> None:
        """Load the schema from a JSON file."""
        path = Path(path)
        with path.open("r") as f:
            data = json.load(f)
        self._raw = data
        self._compounds = {}
        for entry in data.get("compounds", []):
            cd = CompoundDefinition(**entry)
            self._compounds[cd.compound_name] = cd

    def validate(self) -> list[str]:
        """Validate the loaded schema. Returns list of error messages (empty = valid)."""
        errors: list[str] = []
        if self._raw is None:
            errors.append("No schema loaded.")
            return errors
        if "schema_version" not in self._raw:
            errors.append("Missing 'schema_version' field.")
        if "compounds" not in self._raw:
            errors.append("Missing 'compounds' array.")
            return errors
        for i, entry in enumerate(self._raw["compounds"]):
            missing = REQUIRED_FIELDS - set(entry.keys())
            if missing:
                errors.append(
                    f"Compound at index {i} missing fields: {sorted(missing)}"
                )
        return errors

    @staticmethod
    def validate_compound_definition(data: dict) -> list[str]:
        """Validate a single compound definition dict. Returns missing field names."""
        missing = []
        for field in REQUIRED_FIELDS:
            if field not in data or not data[field]:
                missing.append(field)
        return missing

    def get_compound(self, name: str) -> Optional[CompoundDefinition]:
        return self._compounds.get(name)

    def get_pathway_annotation(self, name: str) -> Optional[str]:
        cd = self._compounds.get(name)
        return cd.pathway_annotation if cd else None

    def is_lipid_peroxidation_panel(self, name: str) -> bool:
        return name in LIPID_PEROXIDATION_COMPOUNDS

    def compound_names(self) -> list[str]:
        return list(self._compounds.keys())

    @property
    def compounds(self) -> dict[str, CompoundDefinition]:
        return dict(self._compounds)
