"""Tests for TurnaroundTracker — SLA timestamp tracking and breach detection.

# Feature: pulmo-breath, Property 18: Turnaround Duration Non-Negativity
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import TurnaroundError
from pulmobreath.turnaround.turnaround_tracker import TurnaroundTracker


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_tracker() -> TurnaroundTracker:
    """Return a fresh in-memory TurnaroundTracker for testing."""
    audit = AuditLog()
    return TurnaroundTracker(db_path=":memory:", audit_log=audit)


BASE_COLLECTION = datetime.now(UTC).replace(microsecond=0)


# ---------------------------------------------------------------------------
# Unit tests — record_collection
# ---------------------------------------------------------------------------

class TestRecordCollection:
    def test_record_collection_persists(self):
        tracker = _make_tracker()
        tracker.record_collection("S-001", BASE_COLLECTION)
        record = tracker.get_turnaround("S-001")
        assert record is not None
        assert record.sample_id == "S-001"
        assert record.sample_collection_timestamp == BASE_COLLECTION
        assert record.report_delivery_timestamp is None
        assert record.turnaround_hours is None

    def test_record_collection_default_urgency_standard(self):
        tracker = _make_tracker()
        tracker.record_collection("S-002", BASE_COLLECTION)
        record = tracker.get_turnaround("S-002")
        assert record.urgency == "standard"
        assert record.sla_threshold_hours == 24

    def test_record_collection_urgent_sets_threshold_4(self):
        tracker = _make_tracker()
        tracker.record_collection("S-003", BASE_COLLECTION, urgency="urgent")
        record = tracker.get_turnaround("S-003")
        assert record.urgency == "urgent"
        assert record.sla_threshold_hours == 4


# ---------------------------------------------------------------------------
# Unit tests — record_delivery
# ---------------------------------------------------------------------------

class TestRecordDelivery:
    def test_record_delivery_computes_turnaround_hours(self):
        tracker = _make_tracker()
        tracker.record_collection("S-010", BASE_COLLECTION)
        delivered = BASE_COLLECTION + timedelta(hours=10)
        record = tracker.record_delivery("S-010", delivered)
        assert record.turnaround_hours == pytest.approx(10.0)

    def test_record_delivery_fractional_hours(self):
        tracker = _make_tracker()
        tracker.record_collection("S-011", BASE_COLLECTION)
        delivered = BASE_COLLECTION + timedelta(hours=2, minutes=30)
        record = tracker.record_delivery("S-011", delivered)
        assert record.turnaround_hours == pytest.approx(2.5)

    def test_record_delivery_zero_hours(self):
        tracker = _make_tracker()
        tracker.record_collection("S-012", BASE_COLLECTION)
        record = tracker.record_delivery("S-012", BASE_COLLECTION)
        assert record.turnaround_hours == pytest.approx(0.0)
        assert not record.sla_breached

    def test_delivery_before_collection_raises_turnaround_error(self):
        tracker = _make_tracker()
        tracker.record_collection("S-013", BASE_COLLECTION)
        delivered = BASE_COLLECTION - timedelta(hours=1)
        with pytest.raises(TurnaroundError):
            tracker.record_delivery("S-013", delivered)

    def test_delivery_without_collection_raises_turnaround_error(self):
        tracker = _make_tracker()
        with pytest.raises(TurnaroundError):
            tracker.record_delivery("S-UNKNOWN", BASE_COLLECTION)


# ---------------------------------------------------------------------------
# Unit tests — SLA breach detection
# ---------------------------------------------------------------------------

class TestSLABreach:
    def test_standard_sla_breach_over_24h(self):
        audit = AuditLog()
        tracker = TurnaroundTracker(db_path=":memory:", audit_log=audit)
        tracker.record_collection("S-020", BASE_COLLECTION, urgency="standard")
        delivered = BASE_COLLECTION + timedelta(hours=25)
        record = tracker.record_delivery("S-020", delivered)
        assert record.sla_breached is True
        assert record.sla_threshold_hours == 24
        # Check audit log has SLA breach event
        events = audit.all_events()
        breach_events = [e for e in events if e.event_type == "sla_breach"]
        assert len(breach_events) == 1
        assert breach_events[0].payload["sla_threshold_hours"] == 24

    def test_standard_sla_no_breach_at_24h(self):
        tracker = _make_tracker()
        tracker.record_collection("S-021", BASE_COLLECTION, urgency="standard")
        delivered = BASE_COLLECTION + timedelta(hours=24)
        record = tracker.record_delivery("S-021", delivered)
        assert record.sla_breached is False

    def test_urgent_sla_breach_over_4h(self):
        audit = AuditLog()
        tracker = TurnaroundTracker(db_path=":memory:", audit_log=audit)
        tracker.record_collection("S-022", BASE_COLLECTION, urgency="urgent")
        delivered = BASE_COLLECTION + timedelta(hours=5)
        record = tracker.record_delivery("S-022", delivered)
        assert record.sla_breached is True
        assert record.sla_threshold_hours == 4
        events = audit.all_events()
        breach_events = [e for e in events if e.event_type == "sla_breach"]
        assert len(breach_events) == 1
        assert breach_events[0].payload["sla_threshold_hours"] == 4

    def test_urgent_sla_no_breach_at_4h(self):
        tracker = _make_tracker()
        tracker.record_collection("S-023", BASE_COLLECTION, urgency="urgent")
        delivered = BASE_COLLECTION + timedelta(hours=4)
        record = tracker.record_delivery("S-023", delivered)
        assert record.sla_breached is False


# ---------------------------------------------------------------------------
# Unit tests — get_dashboard
# ---------------------------------------------------------------------------

class TestGetDashboard:
    def _populate_tracker(self, tracker: TurnaroundTracker, records: list[dict]) -> None:
        """Helper to populate tracker with a list of {sample_id, hours, urgency, breached} dicts."""
        for r in records:
            sample_id = r["sample_id"]
            hours = r["hours"]
            urgency = r.get("urgency", "standard")
            tracker.record_collection(sample_id, BASE_COLLECTION, urgency=urgency)
            delivered = BASE_COLLECTION + timedelta(hours=hours)
            tracker.record_delivery(sample_id, delivered)

    def test_dashboard_empty_returns_zeros(self):
        tracker = _make_tracker()
        dashboard = tracker.get_dashboard(days=30)
        assert dashboard.median_turnaround_hours == 0.0
        assert dashboard.p95_turnaround_hours == 0.0
        assert dashboard.sla_breach_count == 0
        assert dashboard.breach_rate_pct == 0.0

    def test_dashboard_median(self):
        tracker = _make_tracker()
        self._populate_tracker(tracker, [
            {"sample_id": "S-D1", "hours": 10},
            {"sample_id": "S-D2", "hours": 20},
            {"sample_id": "S-D3", "hours": 30},
        ])
        dashboard = tracker.get_dashboard(days=30)
        assert dashboard.median_turnaround_hours == pytest.approx(20.0)

    def test_dashboard_breach_count_and_rate(self):
        tracker = _make_tracker()
        # 2 breached (>24h), 2 not breached
        self._populate_tracker(tracker, [
            {"sample_id": "S-B1", "hours": 25},  # breach
            {"sample_id": "S-B2", "hours": 26},  # breach
            {"sample_id": "S-B3", "hours": 10},  # ok
            {"sample_id": "S-B4", "hours": 12},  # ok
        ])
        dashboard = tracker.get_dashboard(days=30)
        assert dashboard.sla_breach_count == 2
        assert dashboard.breach_rate_pct == pytest.approx(50.0)

    def test_dashboard_p95(self):
        tracker = _make_tracker()
        # 20 records with hours 1..20
        for i in range(1, 21):
            tracker.record_collection(f"S-P{i}", BASE_COLLECTION)
            tracker.record_delivery(f"S-P{i}", BASE_COLLECTION + timedelta(hours=i))
        dashboard = tracker.get_dashboard(days=30)
        # p95 of [1..20] should be around 19.05
        assert dashboard.p95_turnaround_hours >= 18.0
        assert dashboard.p95_turnaround_hours <= 20.0

    def test_dashboard_period_days_field(self):
        tracker = _make_tracker()
        dashboard = tracker.get_dashboard(days=7)
        assert dashboard.period_days == 7


# ---------------------------------------------------------------------------
# Property 18: Turnaround Duration Non-Negativity
# Feature: pulmo-breath, Property 18: Turnaround Duration Non-Negativity
# Validates: Requirements 12.8
# ---------------------------------------------------------------------------

@given(
    collection=st.datetimes(
        min_value=datetime(2000, 1, 1),
        max_value=datetime(2030, 12, 31),
    ),
    delta_seconds=st.integers(min_value=0, max_value=365 * 24 * 3600),
)
@settings(max_examples=20)
def test_property_18_turnaround_non_negativity(collection: datetime, delta_seconds: int):
    """Property 18: Turnaround Duration Non-Negativity
    **Validates: Requirements 12.8**

    For any delivery >= collection, turnaround_hours must be >= 0.0.
    """
    tracker = _make_tracker()
    delivery = collection + timedelta(seconds=delta_seconds)
    tracker.record_collection("S-PROP", collection)
    record = tracker.record_delivery("S-PROP", delivery)
    assert record.turnaround_hours is not None
    assert record.turnaround_hours >= 0.0


@given(
    collection=st.datetimes(
        min_value=datetime(2000, 1, 1),
        max_value=datetime(2030, 12, 31),
    ),
    delta_seconds=st.integers(min_value=1, max_value=365 * 24 * 3600),
)
@settings(max_examples=20)
def test_property_18_delivery_before_collection_raises(collection: datetime, delta_seconds: int):
    """Property 18 (negative case): delivery before collection raises TurnaroundError."""
    tracker = _make_tracker()
    delivery = collection - timedelta(seconds=delta_seconds)
    tracker.record_collection("S-PROP-NEG", collection)
    with pytest.raises(TurnaroundError):
        tracker.record_delivery("S-PROP-NEG", delivery)


# ---------------------------------------------------------------------------
# API tests
# ---------------------------------------------------------------------------

@pytest.fixture()
def client():
    from pulmobreath.api.app import create_app
    app = create_app()
    return TestClient(app)


def test_api_turnaround_record_not_found(client):
    resp = client.get("/api/turnaround/NONEXISTENT-SAMPLE")
    assert resp.status_code == 404


def test_api_turnaround_dashboard(client):
    resp = client.get("/api/turnaround/dashboard")
    assert resp.status_code == 200
    data = resp.json()
    assert "median_turnaround_hours" in data
    assert "p95_turnaround_hours" in data
    assert "sla_breach_count" in data
    assert "breach_rate_pct" in data
    assert "period_days" in data
