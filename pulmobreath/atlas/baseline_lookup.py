"""VOC Atlas — demographic stratum lookup, z-score computation, and contaminant filtering.

All healthy-population baseline values (mean_ppb, std_ppb) are loaded exclusively
from data/biomarker_metadata.json via MetadataRegistry.  No ppb values are
hardcoded in this module.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Literal, NamedTuple

import logging

from pydantic import BaseModel

from pulmobreath.audit.audit_log import AuditLog

logger = logging.getLogger(__name__)
from pulmobreath.models import (
    AtlasResult,
    CompoundZScore,
    ContaminantFlag,
    NormalisedProfile,
    PatientDemographics,
)

# ---------------------------------------------------------------------------
# MetadataRegistry — single source of truth for healthy-population baselines
# ---------------------------------------------------------------------------

_METADATA_PATH = Path(__file__).resolve().parent.parent.parent / "data" / "biomarker_metadata.json"


class BaselineSpec(NamedTuple):
    """Healthy-population baseline for a single compound."""
    mean_ppb: float
    std_ppb: float
    estimated: bool
    data_provenance: str


class MetadataRegistry:
    """Loads and caches healthy-population baselines from biomarker_metadata.json.

    This is the single authoritative source for all ppb baseline values used
    in z-score computation.  No ppb values are hardcoded anywhere else.
    """

    _instance: "MetadataRegistry | None" = None

    def __init__(self, metadata_path: Path = _METADATA_PATH) -> None:
        self._path = metadata_path
        self._baselines: dict[str, BaselineSpec] = {}
        self._loaded = False

    def _load(self) -> None:
        if self._loaded:
            return
        if not self._path.exists():
            raise FileNotFoundError(
                f"biomarker_metadata.json not found at '{self._path}'. "
                "Cannot compute z-scores without healthy-population baselines."
            )
        with self._path.open("r", encoding="utf-8") as f:
            data = json.load(f)
        for entry in data.get("biomarkers", []):
            name = entry.get("compound_name")
            mean = entry.get("healthy_mean_ppb")
            std = entry.get("healthy_std_ppb")
            if name and mean is not None and std is not None:
                self._baselines[name] = BaselineSpec(
                    mean_ppb=float(mean),
                    std_ppb=float(std),
                    estimated=bool(entry.get("estimated", True)),
                    data_provenance=entry.get("data_provenance", ""),
                )
        self._loaded = True

    def get_baseline(self, compound_name: str) -> BaselineSpec | None:
        """Return the healthy-population baseline for *compound_name*, or None."""
        self._load()
        return self._baselines.get(compound_name)

    def all_baselines(self) -> dict[str, BaselineSpec]:
        """Return a copy of all loaded baselines."""
        self._load()
        return dict(self._baselines)

    def reload(self) -> None:
        """Force a reload from disk (useful after the JSON is updated)."""
        self._loaded = False
        self._baselines = {}
        self._load()

    @classmethod
    def get_instance(cls) -> "MetadataRegistry":
        """Return the module-level singleton, creating it on first call."""
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance


# Module-level singleton — import this wherever baselines are needed
METADATA_REGISTRY = MetadataRegistry.get_instance()



class BaselineEntry(BaseModel):
    """Population baseline for a single compound in a demographic stratum."""

    compound_name: str
    mean: float
    std: float


class DemographicStratum(BaseModel):
    """A demographic stratum in the VOC Atlas."""

    stratum_id: str
    age_band: str  # e.g. "50-59"
    sex: Literal["male", "female", "not-specified"]
    smoking_status: Literal["never", "former", "current"]
    baselines: list[BaselineEntry] = []


class AtlasError(Exception):
    """Raised when no stratum is available at all."""
    pass


def _age_to_band(age: int) -> str:
    decade = (age // 10) * 10
    return f"{decade}-{decade + 9}"


def _stratum_distance(
    stratum: DemographicStratum,
    age_band: str,
    sex: str,
    smoking_status: str,
) -> int:
    """Compute a simple distance metric for fallback selection."""
    dist = 0
    if stratum.age_band != age_band:
        dist += 2
    if stratum.sex != sex:
        dist += 1
    if stratum.smoking_status != smoking_status:
        dist += 1
    return dist


def compute_z_score(concentration: float, mean: float, std: float) -> float:
    """Compute z-score: (concentration - mean) / std."""
    if std <= 0:
        logger.warning(
            "compute_z_score called with std=%s (mean=%s, conc=%s); returning 0.0",
            std, mean, concentration,
        )
        return 0.0
    return (concentration - mean) / std


def direction_from_z(z: float) -> Literal["elevated", "within-range", "reduced"]:
    if z > 1.0:
        return "elevated"
    elif z < -1.0:
        return "reduced"
    return "within-range"


# ---------------------------------------------------------------------------
# Owlstone 148 VOC Atlas — reference panel for contaminant filtering
# Compounds NOT in this set are flagged as external contaminants.
# ---------------------------------------------------------------------------
OWLSTONE_148_PANEL: set[str] = {
    "Hexanal", "Nonanal", "Heptanal", "Octanal", "Pentanal",
    "Acetaldehyde", "Acetone", "Isoprene", "Ethanol", "Dimethyl sulfide",
    "2-Ethylhexanol", "Cyclohexanone", "Benzaldehyde", "Decanal",
    "2-Pentylfuran", "Toluene", "Styrene", "Methanol", "Carbon disulfide",
    "Limonene", "p-Cymene", "Acetoin", "Proline", "Allysine",
    "Butanal", "Propanal", "Formaldehyde", "Acrolein", "Crotonaldehyde",
    "2-Butanone", "2-Pentanone", "2-Hexanone", "2-Heptanone", "2-Octanone",
    "2-Nonanone", "2-Decanone", "2-Undecanone", "Dodecanal", "Undecanal",
    "Furfural", "5-Methylfurfural", "Phenol", "Cresol", "Indole",
    "Skatole", "Pyrrole", "Furan", "2-Methylfuran", "Tetrahydrofuran",
    "Dimethyl disulfide", "Dimethyl trisulfide", "Methanethiol",
    "Hydrogen sulfide", "Carbonyl sulfide", "Thiophene",
    "Benzene", "Ethylbenzene", "Xylene", "Trimethylbenzene",
    "Naphthalene", "Alpha-pinene", "Beta-pinene", "Camphene", "Myrcene",
    "3-Carene", "Eucalyptol", "Linalool", "Camphor", "Menthol",
    "Geraniol", "Citronellol", "Thymol", "Carvacrol", "Eugenol",
    "Anethole", "Estragole", "Cinnamaldehyde", "Vanillin",
    "Methyl salicylate", "Benzyl alcohol", "Phenylethyl alcohol",
    "Acetophenone", "Propiophenone", "Butyrophenone",
    "Methyl acetate", "Ethyl acetate", "Propyl acetate", "Butyl acetate",
    "Isoamyl acetate", "Hexyl acetate", "Methyl butyrate", "Ethyl butyrate",
    "Methyl hexanoate", "Ethyl hexanoate", "Methyl octanoate",
    "Acetic acid", "Propionic acid", "Butyric acid", "Valeric acid",
    "Hexanoic acid", "Heptanoic acid", "Octanoic acid", "Nonanoic acid",
    "Decanoic acid", "Isovaleric acid", "Isobutyric acid",
    "1-Propanol", "1-Butanol", "1-Pentanol", "1-Hexanol", "1-Heptanol",
    "1-Octanol", "2-Propanol", "2-Butanol", "2-Methyl-1-propanol",
    "3-Methyl-1-butanol", "2-Methyl-1-butanol", "1-Octen-3-ol",
    "Chloroform", "Dichloromethane", "Tetrachloroethylene",
    "Trichloroethylene", "1,4-Dioxane",
    "Ammonia", "Trimethylamine", "Triethylamine", "Pyridine",
    "Nitric oxide", "Nitrogen dioxide", "Carbon monoxide",
    "Hydrogen cyanide", "Acetonitrile", "Acrylonitrile",
    "Diethyl ether", "Methyl tert-butyl ether",
}


def validate_contaminants(
    profile: NormalisedProfile,
    audit_log: AuditLog,
) -> list[ContaminantFlag]:
    """Check VOC inputs against the Owlstone 148 VOC Atlas baseline.

    Compounds not in the reference panel are flagged as potential
    external contaminants and should be excluded from classification.
    """
    flags: list[ContaminantFlag] = []
    for compound in profile.compounds:
        if compound.compound_name not in OWLSTONE_148_PANEL:
            flag = ContaminantFlag(
                compound_name=compound.compound_name,
                reason="Not present in Owlstone 148 VOC Atlas reference panel",
            )
            flags.append(flag)
            audit_log.record_simple(
                event_type="contaminant_flagged",
                sample_id=profile.sample_id,
                compound_name=compound.compound_name,
                reason=flag.reason,
            )
    return flags


class BaselineLookup:
    """Queries the VOC Atlas for matching demographic strata and computes z-scores."""

    def __init__(self) -> None:
        self._strata: list[DemographicStratum] = []

    def add_stratum(self, stratum: DemographicStratum) -> None:
        self._strata.append(stratum)

    def lookup(
        self,
        profile: NormalisedProfile,
        demographics: PatientDemographics,
        audit_log: AuditLog,
    ) -> AtlasResult:
        if not self._strata:
            raise AtlasError("No strata available in the VOC Atlas.")

        age_band = _age_to_band(demographics.age)
        target_sex = demographics.sex
        target_smoking = demographics.smoking_status

        # Try exact match first
        exact = [
            s
            for s in self._strata
            if s.age_band == age_band
            and s.sex == target_sex
            and s.smoking_status == target_smoking
        ]

        fallback_used = False
        if exact:
            stratum = exact[0]
        else:
            # Fallback to nearest stratum
            ranked = sorted(
                self._strata,
                key=lambda s: _stratum_distance(s, age_band, target_sex, target_smoking),
            )
            stratum = ranked[0]
            fallback_used = True
            audit_log.record_simple(
                event_type="atlas_fallback",
                sample_id=profile.sample_id,
                requested_age_band=age_band,
                requested_sex=target_sex,
                requested_smoking=target_smoking,
                fallback_stratum=stratum.stratum_id,
            )

        # Build baseline lookup by compound name
        baseline_map = {b.compound_name: b for b in stratum.baselines}

        z_scores: list[CompoundZScore] = []
        for compound in profile.compounds:
            baseline = baseline_map.get(compound.compound_name)
            if baseline is None:
                # Fall back to MetadataRegistry if stratum has no entry for this compound
                spec = METADATA_REGISTRY.get_baseline(compound.compound_name)
                if spec is None:
                    continue  # No baseline available at all — skip
                mean, std = spec.mean_ppb, spec.std_ppb
            else:
                mean, std = baseline.mean, baseline.std

            z = compute_z_score(compound.concentration_ppb, mean, std)
            z_scores.append(
                CompoundZScore(
                    compound_name=compound.compound_name,
                    z_score=z,
                    baseline_mean=mean,
                    baseline_std=std,
                    stratum_id=stratum.stratum_id,
                    direction=direction_from_z(z),
                )
            )

        return AtlasResult(
            sample_id=profile.sample_id,
            matched_stratum=stratum.stratum_id,
            fallback_used=fallback_used,
            z_scores=z_scores,
        )
