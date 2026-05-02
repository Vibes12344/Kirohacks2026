"""Pipeline orchestrator — ties all components together."""

from __future__ import annotations

from pulmobreath.atlas.baseline_lookup import BaselineLookup, validate_contaminants
from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.classifier.ipf_classifier import IPFClassifier
from pulmobreath.hooks.sample_upload_hook import SampleUploadHook
from pulmobreath.ingestion.gcms_ingestor import GCMSIngestor
from pulmobreath.models import (
    ClinicalReport,
    HookResult,
    PatientDemographics,
    UploadEvent,
)
from pulmobreath.normalisation.voc_normaliser import LabRegistry, VOCNormaliser
from pulmobreath.report.clinical_report_builder import ClinicalReportBuilder
from pulmobreath.schema.biomarker_schema import BiomarkerSchema


class PipelineError(Exception):
    """Raised when the pipeline cannot complete."""
    pass


class PulmoBreathPipeline:
    """Full processing pipeline: upload → ingest → normalise → atlas → classify → report."""

    def __init__(
        self,
        schema: BiomarkerSchema,
        lab_registry: LabRegistry,
        atlas: BaselineLookup,
        classifier: IPFClassifier,
        audit_log: AuditLog,
        min_depth_threshold: float = 0.5,
    ) -> None:
        self.schema = schema
        self.lab_registry = lab_registry
        self.atlas = atlas
        self.classifier = classifier
        self.audit_log = audit_log
        self.ingestor = GCMSIngestor()
        self.normaliser = VOCNormaliser()
        self.report_builder = ClinicalReportBuilder()
        self.upload_hook = SampleUploadHook(audit_log, min_depth_threshold)

    def process_upload(
        self,
        csv_content: str,
        upload_event: UploadEvent,
        demographics: PatientDemographics,
    ) -> tuple[ClinicalReport | None, HookResult]:
        """Run the full pipeline from upload to clinical report.

        Returns (ClinicalReport, HookResult). ClinicalReport is None if
        the pipeline was halted (e.g. insufficient depth, ingestion error).
        """
        # Step 1: Upload hook
        hook_result = self.upload_hook.on_upload(upload_event)
        if not hook_result.success:
            return None, hook_result

        # Step 2: Ingest
        ingest_result = self.ingestor.ingest(
            csv_content, upload_event.lab_id, self.schema
        )
        if ingest_result.errors:
            error_msgs = "; ".join(e.message for e in ingest_result.errors)
            return None, HookResult(
                success=False,
                message=f"Ingestion failed: {error_msgs}",
                sample_id=upload_event.sample_id,
            )

        assert ingest_result.sample is not None

        # Step 3: Normalise
        try:
            normalised = self.normaliser.normalise(
                ingest_result.sample, self.lab_registry, self.audit_log
            )
        except Exception as exc:
            return None, HookResult(
                success=False,
                message=f"Normalisation failed: {exc}",
                sample_id=upload_event.sample_id,
            )

        # Step 4: Contaminant filter (Owlstone 148 VOC Atlas)
        contaminant_flags = validate_contaminants(normalised, self.audit_log)

        # Step 5: Atlas lookup
        atlas_result = self.atlas.lookup(normalised, demographics, self.audit_log)

        # Step 6: Classify
        classifier_result = self.classifier.predict(normalised)
        classifier_result.contaminant_flags = contaminant_flags

        # Step 7: Build report
        report = self.report_builder.build(
            ingest_result, normalised, atlas_result, classifier_result, self.schema
        )

        hook_result = HookResult(
            success=True,
            message="Pipeline completed successfully. Clinical report available.",
            sample_id=upload_event.sample_id,
            report_location=f"/reports/{report.report_id}",
        )

        self.audit_log.record_simple(
            event_type="pipeline_complete",
            sample_id=upload_event.sample_id,
            report_id=report.report_id,
        )

        return report, hook_result
