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

LIPID_PEROX_ANNOTATION = (
    "Consistent with active lipid peroxidation — alveolar origin suspected."
)


def build_gp_flag(
    risk_score: float,
    confidence_interval_95: tuple[float, float] | None = None,
    elevated_compounds: list[str] | None = None,
    lipid_peroxidation_active: bool = False,
    degraded_confidence: bool = False,
) -> GPFlag:
    """Generate a contextual GP Flag sentence from the analysis results.

    The text varies based on risk tier, number of elevated compounds,
    lipid peroxidation status, and confidence level — so no two reports
    with different profiles produce identical boilerplate.
    """
    threshold_met = risk_score >= 0.7
    pct = round(risk_score * 100)
    elevated = elevated_compounds or []
    n_elevated = len(elevated)

    if threshold_met:
        text = _build_referral_text(pct, confidence_interval_95, n_elevated, elevated, lipid_peroxidation_active, degraded_confidence)
    else:
        text = _build_routine_text(pct, confidence_interval_95, n_elevated, lipid_peroxidation_active, degraded_confidence)

    return GPFlag(text=text, threshold_met=threshold_met)


def _build_referral_text(
    pct: int,
    ci: tuple[float, float] | None,
    n_elevated: int,
    elevated: list[str],
    lipid_active: bool,
    degraded: bool,
) -> str:
    # Risk tier description
    if pct >= 90:
        risk_desc = f"VOC profile strongly consistent with IPF (risk {pct}%"
    elif pct >= 80:
        risk_desc = f"VOC profile consistent with early-stage IPF (risk {pct}%"
    else:
        risk_desc = f"VOC profile suggests possible IPF (risk {pct}%"

    # Add CI if available
    if ci:
        ci_lo, ci_hi = round(ci[0] * 100), round(ci[1] * 100)
        risk_desc += f", 95% CI {ci_lo}–{ci_hi}%)"
    else:
        risk_desc += ")"

    # Compound detail
    if n_elevated >= 5:
        compound_detail = f" with {n_elevated} compounds elevated"
    elif n_elevated > 0 and len(elevated) <= 3:
        compound_detail = f" — elevated: {', '.join(elevated[:3])}"
    elif n_elevated > 0:
        compound_detail = f" with {n_elevated} compounds outside baseline"
    else:
        compound_detail = ""

    # Lipid peroxidation callout
    lipid_note = ""
    if lipid_active:
        lipid_note = "; lipid peroxidation markers elevated, suggesting alveolar involvement"

    # Degraded confidence caveat
    caveat = ""
    if degraded:
        caveat = " (note: incomplete panel — interpret with caution)"

    return f"Refer for HRCT — {risk_desc}{compound_detail}{lipid_note}.{caveat}"


def _build_routine_text(
    pct: int,
    ci: tuple[float, float] | None,
    n_elevated: int,
    lipid_active: bool,
    degraded: bool,
) -> str:
    if pct <= 20:
        risk_desc = f"VOC profile within normal limits (risk {pct}%"
    elif pct <= 40:
        risk_desc = f"VOC profile does not suggest IPF at this time (risk {pct}%"
    else:
        risk_desc = f"VOC profile shows borderline findings below referral threshold (risk {pct}%"

    if ci:
        ci_lo, ci_hi = round(ci[0] * 100), round(ci[1] * 100)
        risk_desc += f", 95% CI {ci_lo}–{ci_hi}%)"
    else:
        risk_desc += ")"

    # Mention mild elevations if present
    if n_elevated > 0:
        note = f" — {n_elevated} compound{'s' if n_elevated > 1 else ''} mildly elevated but within expected variation"
    else:
        note = " — all compounds within expected range"

    # Lipid note for borderline cases
    lipid_note = ""
    if lipid_active:
        lipid_note = "; however, lipid peroxidation markers are elevated — consider follow-up in 6 months"

    caveat = ""
    if degraded:
        caveat = " (note: incomplete panel — repeat with full sample recommended)"

    return f"Routine follow-up — {risk_desc}{note}{lipid_note}.{caveat}"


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

        gp_flag = build_gp_flag(
            risk_score=classifier_result.risk_score,
            confidence_interval_95=classifier_result.confidence_interval_95,
            elevated_compounds=[
                z.compound_name for z in atlas_result.z_scores if z.direction != "within-range"
            ],
            lipid_peroxidation_active=lipid_annotation is not None,
            degraded_confidence=classifier_result.degraded_confidence,
        )

        return ClinicalReport(
            sample_id=normalised_profile.sample_id,
            generated_at=datetime.now(UTC),
            pulmonologist_report=pulm_report,
            gp_flag=gp_flag,
            cap_warnings=classifier_result.cap_warnings,
        )
