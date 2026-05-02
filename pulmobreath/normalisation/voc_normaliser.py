"""VOC Normaliser — applies per-laboratory calibration factors."""

from __future__ import annotations

from datetime import datetime

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import NormalisedCompound, NormalisedProfile, RawSample


class NormalisationError(Exception):
    """Raised when normalisation cannot proceed."""

    def __init__(self, message: str, lab_id: str | None = None):
        super().__init__(message)
        self.lab_id = lab_id


class LabRegistry:
    """Registry of per-laboratory calibration baselines.

    Each lab has a calibration factor (multiplier) that converts raw peak area
    to ppb concentration: concentration_ppb = peak_area * calibration_factor.
    """

    def __init__(self) -> None:
        self._baselines: dict[str, float] = {}

    def register(self, lab_id: str, calibration_factor: float) -> None:
        if calibration_factor <= 0:
            raise ValueError(
                f"Calibration factor must be positive, got {calibration_factor}"
            )
        self._baselines[lab_id] = calibration_factor

    def get_calibration_factor(self, lab_id: str) -> float | None:
        return self._baselines.get(lab_id)

    def has_lab(self, lab_id: str) -> bool:
        return lab_id in self._baselines


class VOCNormaliser:
    """Applies per-laboratory calibration and converts peak areas to ppb."""

    def normalise(
        self,
        raw_sample: RawSample,
        lab_registry: LabRegistry,
        audit_log: AuditLog,
    ) -> NormalisedProfile:
        lab_id = raw_sample.lab_id
        factor = lab_registry.get_calibration_factor(lab_id)

        if factor is None:
            raise NormalisationError(
                f"No calibration baseline exists for laboratory '{lab_id}'. "
                "Sample rejected — laboratory is uncalibrated.",
                lab_id=lab_id,
            )

        now = datetime.utcnow()
        compounds: list[NormalisedCompound] = []

        for row in raw_sample.rows:
            concentration_ppb = row.peak_area * factor
            compounds.append(
                NormalisedCompound(
                    compound_name=row.compound_name,
                    concentration_ppb=concentration_ppb,
                    calibration_factor=factor,
                    unit="ppb",
                )
            )

        audit_log.record_simple(
            event_type="normalisation_complete",
            sample_id=raw_sample.sample_id,
            lab_id=lab_id,
            calibration_factor=factor,
            normalisation_timestamp=now.isoformat(),
        )

        return NormalisedProfile(
            sample_id=raw_sample.sample_id,
            lab_id=lab_id,
            normalisation_timestamp=now,
            compounds=compounds,
        )
