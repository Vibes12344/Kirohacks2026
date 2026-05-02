"""Tests for ScreeningService — eligibility checklist and referral order.

# Feature: pulmo-breath, Property 17: Screening Eligibility Determinism
"""

from __future__ import annotations

from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import ScreeningChecklist
from pulmobreath.screening.screening_service import ScreeningService


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_eligible_checklist(**overrides) -> ScreeningChecklist:
    """Return a checklist that passes all four criteria by default."""
    defaults = dict(
        patient_id="P-001",
        gp_id="GP-001",
        lab_id="LAB-001",
        age=45,
        smoking_history=True,
        occupational_exposure=False,
        symptom_duration_months=6,
        alternative_diagnosis_confirmed=False,
        urgency="standard",
    )
    defaults.update(overrides)
    return ScreeningChecklist(**defaults)


# ---------------------------------------------------------------------------
# Unit tests — individual criteria failures
# ---------------------------------------------------------------------------

class TestScreeningCriteriaFailures:
    def test_age_below_40_fails(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(age=39)
        result = service.evaluate(checklist, audit)
        assert not result.eligible
        assert "age" in result.failed_criteria

    def test_age_exactly_40_passes(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(age=40)
        result = service.evaluate(checklist, audit)
        assert "age" not in result.failed_criteria

    def test_no_smoking_no_exposure_fails(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(smoking_history=False, occupational_exposure=False)
        result = service.evaluate(checklist, audit)
        assert not result.eligible
        assert "smoking_or_exposure" in result.failed_criteria

    def test_smoking_history_only_passes(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(smoking_history=True, occupational_exposure=False)
        result = service.evaluate(checklist, audit)
        assert "smoking_or_exposure" not in result.failed_criteria

    def test_occupational_exposure_only_passes(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(smoking_history=False, occupational_exposure=True)
        result = service.evaluate(checklist, audit)
        assert "smoking_or_exposure" not in result.failed_criteria

    def test_symptom_duration_below_3_fails(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(symptom_duration_months=2)
        result = service.evaluate(checklist, audit)
        assert not result.eligible
        assert "symptom_duration" in result.failed_criteria

    def test_symptom_duration_exactly_3_passes(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(symptom_duration_months=3)
        result = service.evaluate(checklist, audit)
        assert "symptom_duration" not in result.failed_criteria

    def test_alternative_diagnosis_confirmed_fails(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(alternative_diagnosis_confirmed=True)
        result = service.evaluate(checklist, audit)
        assert not result.eligible
        assert "alternative_diagnosis" in result.failed_criteria

    def test_alternative_diagnosis_not_confirmed_passes(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(alternative_diagnosis_confirmed=False)
        result = service.evaluate(checklist, audit)
        assert "alternative_diagnosis" not in result.failed_criteria


class TestScreeningEligible:
    def test_all_criteria_met_eligible(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist()
        result = service.evaluate(checklist, audit)
        assert result.eligible
        assert result.failed_criteria == []
        assert result.referral_order is not None

    def test_referral_order_populated_correctly(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(
            patient_id="P-999", gp_id="GP-999", lab_id="LAB-999", urgency="urgent"
        )
        result = service.evaluate(checklist, audit)
        order = result.referral_order
        assert order is not None
        assert order.patient_id == "P-999"
        assert order.gp_id == "GP-999"
        assert order.lab_id == "LAB-999"
        assert order.urgency == "urgent"
        assert order.status == "pending"
        assert order.order_id  # non-empty UUID

    def test_ineligible_has_no_referral_order(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(age=30)
        result = service.evaluate(checklist, audit)
        assert not result.eligible
        assert result.referral_order is None


class TestScreeningAuditLog:
    def test_audit_log_written_for_eligible(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist()
        service.evaluate(checklist, audit)
        events = audit.all_events()
        assert len(events) == 1
        assert events[0].event_type == "screening_checklist_completed"
        assert events[0].payload["eligible"] is True

    def test_audit_log_written_for_ineligible(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(age=30)
        service.evaluate(checklist, audit)
        events = audit.all_events()
        assert len(events) == 1
        assert events[0].event_type == "screening_checklist_completed"
        assert events[0].payload["eligible"] is False

    def test_audit_log_contains_patient_and_gp_ids(self):
        service = ScreeningService()
        audit = AuditLog()
        checklist = _make_eligible_checklist(patient_id="P-XYZ", gp_id="GP-XYZ")
        service.evaluate(checklist, audit)
        events = audit.all_events()
        assert events[0].payload["patient_id"] == "P-XYZ"
        assert events[0].payload["gp_id"] == "GP-XYZ"


# ---------------------------------------------------------------------------
# Property 17: Screening Eligibility Determinism
# Feature: pulmo-breath, Property 17: Screening Eligibility Determinism
# Validates: Requirements 11.2, 11.3
# ---------------------------------------------------------------------------

_checklist_strategy = st.builds(
    ScreeningChecklist,
    patient_id=st.text(min_size=1, max_size=20),
    gp_id=st.text(min_size=1, max_size=20),
    lab_id=st.text(min_size=1, max_size=20),
    age=st.integers(min_value=0, max_value=120),
    smoking_history=st.booleans(),
    occupational_exposure=st.booleans(),
    symptom_duration_months=st.integers(min_value=0, max_value=120),
    alternative_diagnosis_confirmed=st.booleans(),
    urgency=st.sampled_from(["standard", "urgent"]),
)


@given(_checklist_strategy)
@settings(max_examples=20)
def test_property_17_screening_eligibility_determinism(checklist: ScreeningChecklist):
    """Property 17: Screening Eligibility Determinism
    **Validates: Requirements 11.2, 11.3**

    Evaluating the same checklist twice must produce identical eligible and failed_criteria.
    """
    service = ScreeningService()
    audit1 = AuditLog()
    audit2 = AuditLog()

    result1 = service.evaluate(checklist, audit1)
    result2 = service.evaluate(checklist, audit2)

    assert result1.eligible == result2.eligible
    assert sorted(result1.failed_criteria) == sorted(result2.failed_criteria)


# ---------------------------------------------------------------------------
# API tests
# ---------------------------------------------------------------------------

@pytest.fixture()
def client():
    from pulmobreath.api.app import create_app
    app = create_app()
    return TestClient(app)


def test_api_screening_evaluate_eligible(client):
    payload = {
        "patient_id": "P-001",
        "gp_id": "GP-001",
        "lab_id": "LAB-001",
        "age": 50,
        "smoking_history": True,
        "occupational_exposure": False,
        "symptom_duration_months": 6,
        "alternative_diagnosis_confirmed": False,
        "urgency": "standard",
    }
    resp = client.post("/api/screening/evaluate", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["eligible"] is True
    assert data["failed_criteria"] == []
    assert data["referral_order"] is not None


def test_api_screening_evaluate_ineligible(client):
    payload = {
        "patient_id": "P-002",
        "gp_id": "GP-002",
        "lab_id": "LAB-002",
        "age": 30,  # fails age criterion
        "smoking_history": False,
        "occupational_exposure": False,
        "symptom_duration_months": 1,
        "alternative_diagnosis_confirmed": True,
        "urgency": "standard",
    }
    resp = client.post("/api/screening/evaluate", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["eligible"] is False
    assert len(data["failed_criteria"]) > 0
    assert data["referral_order"] is None


def test_api_screening_referral_eligible(client):
    payload = {
        "patient_id": "P-003",
        "gp_id": "GP-003",
        "lab_id": "LAB-003",
        "age": 55,
        "smoking_history": True,
        "occupational_exposure": False,
        "symptom_duration_months": 4,
        "alternative_diagnosis_confirmed": False,
        "urgency": "urgent",
    }
    resp = client.post("/api/screening/referral", json=payload)
    assert resp.status_code == 201
    data = resp.json()
    assert data["patient_id"] == "P-003"
    assert data["urgency"] == "urgent"
    assert "order_id" in data


def test_api_screening_referral_ineligible_returns_422(client):
    payload = {
        "patient_id": "P-004",
        "gp_id": "GP-004",
        "lab_id": "LAB-004",
        "age": 25,  # fails age
        "smoking_history": False,
        "occupational_exposure": False,
        "symptom_duration_months": 1,
        "alternative_diagnosis_confirmed": True,
        "urgency": "standard",
    }
    resp = client.post("/api/screening/referral", json=payload)
    assert resp.status_code == 422
