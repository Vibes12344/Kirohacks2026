"""VOC Atlas — demographic stratum lookup and z-score computation."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import (
    AtlasResult,
    CompoundZScore,
    NormalisedProfile,
    PatientDemographics,
)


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
        return 0.0
    return (concentration - mean) / std


def direction_from_z(z: float) -> Literal["elevated", "within-range", "reduced"]:
    if z > 1.0:
        return "elevated"
    elif z < -1.0:
        return "reduced"
    return "within-range"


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
                # No baseline for this compound — skip
                continue
            z = compute_z_score(compound.concentration_ppb, baseline.mean, baseline.std)
            z_scores.append(
                CompoundZScore(
                    compound_name=compound.compound_name,
                    z_score=z,
                    baseline_mean=baseline.mean,
                    baseline_std=baseline.std,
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
