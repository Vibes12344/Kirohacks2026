"""ScreeningService — GP-facing eligibility checklist evaluation and referral order generation."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import (
    AuditEvent,
    ReferralOrder,
    ScreeningChecklist,
    ScreeningResult,
)


class ScreeningService:
    """Evaluates the GP-facing eligibility checklist and generates a ReferralOrder when eligible."""

    STANDARD_SLA_HOURS = 24
    URGENT_SLA_HOURS = 4

    def evaluate(self, checklist: ScreeningChecklist, audit_log: AuditLog) -> ScreeningResult:
        """Evaluate all four eligibility criteria and return a ScreeningResult.

        Criteria:
          1. age >= 40
          2. smoking_history OR occupational_exposure
          3. symptom_duration_months >= 3
          4. NOT alternative_diagnosis_confirmed

        Always records a checklist completion event in the audit log regardless of outcome.
        If all criteria are met, generates a ReferralOrder and attaches it to the result.
        """
        failed_criteria: list[str] = []

        # Criterion 1: age >= 40
        if checklist.age < 40:
            failed_criteria.append("age")

        # Criterion 2: smoking_history OR occupational_exposure
        if not checklist.smoking_history and not checklist.occupational_exposure:
            failed_criteria.append("smoking_or_exposure")

        # Criterion 3: symptom_duration_months >= 3
        if checklist.symptom_duration_months < 3:
            failed_criteria.append("symptom_duration")

        # Criterion 4: NOT alternative_diagnosis_confirmed
        if checklist.alternative_diagnosis_confirmed:
            failed_criteria.append("alternative_diagnosis")

        eligible = len(failed_criteria) == 0

        # Always record audit log entry
        audit_log.record(
            AuditEvent(
                event_type="screening_checklist_completed",
                sample_id=None,
                timestamp=datetime.now(UTC),
                payload={
                    "patient_id": checklist.patient_id,
                    "gp_id": checklist.gp_id,
                    "lab_id": checklist.lab_id,
                    "eligible": eligible,
                    "failed_criteria": failed_criteria,
                    "checklist_timestamp": checklist.checklist_timestamp.isoformat(),
                },
            )
        )

        referral_order: ReferralOrder | None = None
        if eligible:
            referral_order = self.create_referral_order(checklist, checklist.urgency)

        return ScreeningResult(
            checklist=checklist,
            eligible=eligible,
            failed_criteria=failed_criteria,
            referral_order=referral_order,
        )

    def create_referral_order(
        self,
        checklist: ScreeningChecklist,
        urgency: Literal["standard", "urgent"],
    ) -> ReferralOrder:
        """Build a pre-populated ReferralOrder from checklist data."""
        return ReferralOrder(
            patient_id=checklist.patient_id,
            gp_id=checklist.gp_id,
            lab_id=checklist.lab_id,
            urgency=urgency,
        )
