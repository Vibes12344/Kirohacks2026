"""Shared pipeline dependencies — initialised at startup."""

from __future__ import annotations

import os
from pathlib import Path

from pulmobreath.atlas.baseline_lookup import BaselineLookup, BaselineEntry, DemographicStratum
from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.classifier.ipf_classifier import IPFClassifier
from pulmobreath.normalisation.voc_normaliser import LabRegistry
from pulmobreath.pipeline import PulmoBreathPipeline
from pulmobreath.schema.biomarker_schema import BiomarkerSchema, VOC_PANEL_NAMES

_pipeline: PulmoBreathPipeline | None = None


def _build_default_atlas(schema: BiomarkerSchema) -> BaselineLookup:
    """Build a default VOC Atlas with representative healthy-population baselines."""
    atlas = BaselineLookup()

    # Default healthy baselines (derived from literature)
    default_baselines = {
        "Hexanal": (1.5, 0.7),
        "Nonanal": (1.2, 0.6),
        "Heptanal": (1.0, 0.5),
        "Octanal": (1.1, 0.5),
        "Pentanal": (1.3, 0.6),
        "Acetaldehyde": (5.0, 2.0),
        "Acetone": (300.0, 80.0),
        "Isoprene": (100.0, 30.0),
        "Ethanol": (100.0, 40.0),
        "Dimethyl sulfide": (0.5, 0.3),
        "2-Ethylhexanol": (0.8, 0.4),
        "Cyclohexanone": (0.4, 0.2),
        "Benzaldehyde": (0.7, 0.3),
        "Decanal": (0.9, 0.4),
        "2-Pentylfuran": (0.3, 0.2),
        "Toluene": (7.5, 3.0),
        "Styrene": (0.9, 0.5),
        "Methanol": (120.0, 45.0),
        "Carbon disulfide": (0.6, 0.3),
        "Limonene": (12.0, 4.0),
    }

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

    classifier = IPFClassifier()
    if Path(model_path).exists():
        classifier.load_model(model_path)
    else:
        # Train on the fly if no model exists
        from pulmobreath.classifier.train import train_from_config
        train_from_config(model_output_path=model_path)
        classifier.load_model(model_path)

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
