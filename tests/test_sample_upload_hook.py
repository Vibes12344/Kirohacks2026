"""Tests for SampleUploadHook — Tasks 14.1 (Property 14) and 14.2.

# Feature: pulmo-breath
# Property 14: Audit Log Completeness on Upload
# Requirements: 8.1, 8.2, 8.3, 8.4, 8.5
"""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.hooks.sample_upload_hook import SampleUploadHook
from pulmobreath.models import UploadEvent

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_event(
    depth: float = 1.0,
    sample_id: str = "S-HOOK",
    file_name: str = "test.csv",
    user_id: str = "user-001",
) -> UploadEvent:
    return UploadEvent(
        file_name=file_name,
        user_id=user_id,
        sample_id=sample_id,
        lab_id="LAB-001",
        timestamp=datetime.now(timezone.utc),
        sample_fraction_depth=depth,
    )


# ---------------------------------------------------------------------------
# Property 14: Audit Log Completeness on Upload
# ---------------------------------------------------------------------------

@given(
    depth=st.floats(min_value=0.0, max_value=2.0, allow_nan=False, allow_infinity=False),
    file_name=st.text(min_size=1, max_size=50).filter(lambda s: s.strip()),
    user_id=st.text(min_size=1, max_size=30).filter(lambda s: s.strip()),
)
@settings(max_examples=100)
def test_property_14_audit_log_completeness_on_upload(depth, file_name, user_id):
    """Property 14: Audit log always contains file_name, user_id, hook_invocation_timestamp."""
    audit = AuditLog()
    hook = SampleUploadHook(audit, min_depth_threshold=0.5)
    event = _make_event(depth=depth, file_name=file_name, user_id=user_id)
    hook.on_upload(event)

    events = audit.query(event.sample_id)
    assert len(events) >= 1
    upload_event = events[0]
    assert upload_event.payload["file_name"] == file_name
    assert upload_event.payload["user_id"] == user_id
    assert "hook_invocation_timestamp" in upload_event.payload


# ---------------------------------------------------------------------------
# Unit tests for SampleUploadHook
# ---------------------------------------------------------------------------

class TestDepthCheck:
    def test_depth_below_threshold_halts_pipeline(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        result = hook.on_upload(_make_event(depth=0.3))
        assert result.success is False
        assert "0.300" in result.message
        assert "0.500" in result.message

    def test_depth_at_threshold_passes(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        result = hook.on_upload(_make_event(depth=0.5))
        assert result.success is True

    def test_depth_above_threshold_passes(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        result = hook.on_upload(_make_event(depth=0.8))
        assert result.success is True

    def test_depth_zero_halts(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        result = hook.on_upload(_make_event(depth=0.0))
        assert result.success is False


class TestAuditLogging:
    def test_audit_log_written_for_valid_upload(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        hook.on_upload(_make_event(depth=1.0, sample_id="S-VALID"))
        events = audit.query("S-VALID")
        assert len(events) == 1
        assert events[0].event_type == "sample_upload"

    def test_audit_log_written_for_invalid_upload(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        hook.on_upload(_make_event(depth=0.1, sample_id="S-INVALID"))
        events = audit.query("S-INVALID")
        assert len(events) == 1
        assert events[0].event_type == "sample_upload"

    def test_audit_log_contains_file_name(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        hook.on_upload(_make_event(file_name="breath_sample.csv", sample_id="S-FN"))
        event = audit.query("S-FN")[0]
        assert event.payload["file_name"] == "breath_sample.csv"

    def test_audit_log_contains_user_id(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        hook.on_upload(_make_event(user_id="dr-smith", sample_id="S-UID"))
        event = audit.query("S-UID")[0]
        assert event.payload["user_id"] == "dr-smith"


class TestHookResult:
    def test_success_result_contains_sample_id(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        result = hook.on_upload(_make_event(depth=1.0, sample_id="S-RES"))
        assert result.sample_id == "S-RES"

    def test_failure_result_contains_sample_id(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        result = hook.on_upload(_make_event(depth=0.1, sample_id="S-FAIL"))
        assert result.sample_id == "S-FAIL"

    def test_success_message_indicates_authorised(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        result = hook.on_upload(_make_event(depth=1.0))
        assert "authorised" in result.message.lower() or "validated" in result.message.lower()

    def test_failure_message_indicates_insufficient(self):
        audit = AuditLog()
        hook = SampleUploadHook(audit, min_depth_threshold=0.5)
        result = hook.on_upload(_make_event(depth=0.2))
        assert "insufficient" in result.message.lower() or "below" in result.message.lower()
