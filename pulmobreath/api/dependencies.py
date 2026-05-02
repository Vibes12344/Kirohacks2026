"""Shared pipeline dependencies — initialised at startup."""

from __future__ import annotations

import json
import os
from pathlib import Path

from pulmobreath.atlas.baseline_lookup import BaselineLookup, BaselineEntry, DemographicStratum
from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.classifier.ipf_classifier import IPFClassifier
from pulmobreath.normalisation.voc_normaliser import LabRegistry
from pulmobreath.pipeline import PulmoBreathPipeline
from pulmobreath.schema.biomarker_schema import BiomarkerSchema, VOC_PANEL_NAMES

_pipeline: PulmoBreathPipeline | None = None

_METADATA_PATH = Path(__file__).resolve().parent.parent.parent / "data" / "biomarker_metadata.json"


def _load_baselines_from_metadata() -> dict[str, tuple[float, float]]:
    """Load healthy-population baselines from data/biomarker_metadata.json.

    Returns a dict of {compound_name: (healthy_mean_ppb, healthy_std_ppb)}.
    Falls back to a minimal hardcoded set if the file is missing or a compound
    is absent from the metadata.
    """
    _FALLBACK: dict[str, tuple[float, float]] = {
        "p-Cymene": (2.5, 0.9), "Acetoin": (1.0, 0.5), "Proline": (2.0, 0.8),
        "Allysine": (1.2, 0.5), "Hexanal": (1.5, 0.7), "Nonanal": (1.2, 0.6),
        "Heptanal": (1.0, 0.5), "Octanal": (1.1, 0.5), "Pentanal": (1.3, 0.6),
        "Acetaldehyde": (5.0, 2.0), "Acetone": (477.0, 200.0),
        "Isoprene": (99.3, 45.0), "Ethanol": (100.0, 40.0),
        "Dimethyl sulfide": (0.5, 0.3), "2-Ethylhexanol": (0.8, 0.4),
        "Cyclohexanone": (0.4, 0.2), "Benzaldehyde": (0.7, 0.3),
        "Decanal": (0.9, 0.4), "2-Pentylfuran": (0.3, 0.2),
        "Toluene": (7.5, 3.0), "Styrene": (0.9, 0.5),
        "Methanol": (120.0, 45.0), "Carbon disulfide": (0.6, 0.3),
        "Limonene": (12.0, 4.0),
    }

    if not _METADATA_PATH.exists():
        return _FALLBACK

    with _METADATA_PATH.open("r", encoding="utf-8") as f:
        metadata = json.load(f)

    baselines: dict[str, tuple[float, float]] = {}
    for entry in metadata.get("biomarkers", []):
        name = entry.get("compound_name")
        mean = entry.get("healthy_mean_ppb")
        std = entry.get("healthy_std_ppb")
        if name and mean is not None and std is not None:
            baselines[name] = (float(mean), float(std))

    # Fill any gaps with fallback values
    for name, values in _FALLBACK.items():
        if name not in baselines:
            baselines[name] = values

    return baselines


def _build_default_atlas(schema: BiomarkerSchema) -> BaselineLookup:
    """Build a default VOC Atlas loaded from biomarker_metadata.json."""
    atlas = BaselineLookup()

    default_baselines = _load_baselines_from_metadata()

    baselines = [
        BaselineEntry(compound_name=name, mean=mean, std=std)
        for name, (mean, std) in default_baselines.items()
    ]

    # Create strata for common demographics
    for age_band in ["20-29", "30-39", "40-49", "50-59", "60-69", "70-79"]:
        for sex in ["male", "female", "not-specified"]:
            for smoking in ["never", "former", "current"]:
                stratum_id = f"{age_band}_{sex}_{smoking}"
                atlas.add_stratum(
                    DemographicStratum(
                        stratum_id=stratum_id,
                        age_band=age_band,
                        sex=sex,
                        smoking_status=smoking,
                        baselines=baselines,
                    )
                )

    return atlas


def init_pipeline(
    schema_path: str = "data/biomarker_schema.json",
    model_path: str = "data/ipf_model.joblib",
) -> None:
    """Initialise the global pipeline singleton."""
    global _pipeline

    schema = BiomarkerSchema()
    schema.load(schema_path)

    lab_registry = LabRegistry()
    # Register a default lab for demo purposes
    lab_registry.register("LAB-001", 0.001)
    lab_registry.register("LAB-002", 0.0012)
    lab_registry.register("LAB-DEFAULT", 0.001)

    atlas = _build_default_atlas(schema)

    # Classifier uses clinically-constrained Logistic Regression (no external model file needed)
    classifier = IPFClassifier()

    audit_log = AuditLog()

    _pipeline = PulmoBreathPipeline(
        schema=schema,
        lab_registry=lab_registry,
        atlas=atlas,
        classifier=classifier,
        audit_log=audit_log,
    )


def get_pipeline() -> PulmoBreathPipeline:
    """Get the initialised pipeline. Raises if not initialised."""
    if _pipeline is None:
        raise RuntimeError("Pipeline not initialised. Call init_pipeline() first.")
    return _pipeline
