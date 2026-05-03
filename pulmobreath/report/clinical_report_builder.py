"""Clinical Report Builder — dual-audience output (Pulmonologist + GP)."""

from __future__ import annotations

from datetime import UTC, datetime

from pulmobreath.models import (
    AtlasResult,
    ClassifierResult,
    ClinicalReport,
    GPFlag,
    IngestResult,
    LipidPeroxidationEntry,
    NormalisedProfile,
    PulmonologistReport,
)
from pulmobreath.schema.biomarker_schema import BiomarkerSchema

GP_FLAG_REFERRAL = (
    "This breath pattern is consistent with early-stage idiopathic pulmonary "
    "fibrosis and referral for high-resolution computed tomography (HRCT) is recommended."
)

GP_FLAG_NO_REFERRAL = (
    "This breath pattern does not suggest idiopathic pulmonary fibrosis at "
    "this time and routine follow-up is recommended."
)

LIPID_PEROX_ANNOTATION = (
    "Consistent with active lipid peroxidation — alveolar origin suspected."
)


def build_gp_flag(risk_score: float) -> GPFlag:
    """Generate the GP Flag based on the classifier risk score threshold."""
    if risk_score >= 0.7:
        return GPFlag(text=GP_FLAG_REFERRAL, threshold_met=True)
    else:
        return GPFlag(text=GP_FLAG_NO_REFERRAL, threshold_met=False)


class ClinicalReportBuilder:
    """Assembles the dual-audience Clinical Report from pipeline results."""

    def build(
        self,
        ingest_result: IngestResult,
        normalised_profile: NormalisedProfile,
        atlas_result: AtlasResult,
        classifier_result: ClassifierResult,
        schema: BiomarkerSchema,
    ) -> ClinicalReport:
        # Build lipid peroxidation panel
        lipid_panel: list[LipidPeroxidationEntry] = []
        z_score_map = {z.compound_name: z for z in atlas_result.z_scores}
        conc_map = {c.compound_name: c.concentration_ppb for c in normalised_profile.compounds}

        for compound_name in schema.compound_names():
            if not schema.is_lipid_peroxidation_panel(compound_name):
                continue
            z_entry = z_score_map.get(compound_name)
            if z_entry is None:
                continue
            lipid_panel.append(
                LipidPeroxidationEntry(
                    compound_name=compound_name,
                    concentration_ppb=conc_map.get(compound_name, 0.0),
                    z_score=z_entry.z_score,
                    direction=z_entry.direction,
                )
            )

        # Lipid peroxidation annotation
        hexanal_z = z_score_map.get("Hexanal")
        nonanal_z = z_score_map.get("Nonanal")
        lipid_annotation = None
        if (
            hexanal_z is not None
            and nonanal_z is not None
            and hexanal_z.z_score > 1.5
            and nonanal_z.z_score > 1.5
        ):
            lipid_annotation = LIPID_PEROX_ANNOTATION

        # Completeness warnings
        completeness_warnings: list[str] = []
        if classifier_result.degraded_confidence:
            completeness_warnings.append(
                f"Degraded confidence: missing compounds {classifier_result.missing_compounds}"
            )

        # Data gap warnings
        data_gap_warnings: list[str] = []
        if atlas_result.fallback_used:
            data_gap_warnings.append(
                f"Exact demographic stratum not available; fell back to '{atlas_result.matched_stratum}'."
            )

        pulm_report = PulmonologistReport(
            sample_id=normalised_profile.sample_id,
            submission_timestamp=normalised_profile.normalisation_timestamp,
            lab_id=normalised_profile.lab_id,
            model_version=classifier_result.model_version,
            compounds=atlas_result.z_scores,
            lipid_peroxidation_panel=lipid_panel,
            lipid_peroxidation_annotation=lipid_annotation,
            risk_score=classifier_result.risk_score,
            confidence_interval_95=classifier_result.confidence_interval_95,
            completeness_warnings=completeness_warnings,
            data_gap_warnings=data_gap_warnings,
        )

        gp_flag = build_gp_flag(classifier_result.risk_score)

        return ClinicalReport(
            sample_id=normalised_profile.sample_id,
            generated_at=datetime.now(UTC),
            pulmonologist_report=pulm_report,
            gp_flag=gp_flag,
            cap_warnings=classifier_result.cap_warnings,
        )
