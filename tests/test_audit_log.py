"""Unit tests for AuditLog — Task 5.1.

# Feature: pulmo-breath
# Requirements: 2.5, 8.4
"""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

import pytest

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import AuditEvent


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_event(event_type: str, sample_id: str | None = None, **payload) -> AuditEvent:
    from datetime import UTC, datetime
    return AuditEvent(
        event_type=event_type,
        sample_id=sample_id,
        timestamp=datetime.now(UTC),
        payload=payload,
    )


# ---------------------------------------------------------------------------
# In-memory behaviour
# ---------------------------------------------------------------------------

class TestAuditLogInMemory:
    def test_record_appends_event(self):
        log = AuditLog()
        e = _make_event("test_event", sample_id="S-001")
        log.record(e)
        assert len(log.all_events()) == 1
        assert log.all_events()[0].event_type == "test_event"

    def test_record_does_not_overwrite_prior_entries(self):
        log = AuditLog()
        for i in range(5):
            log.record(_make_event(f"event_{i}", sample_id="S-001"))
        events = log.all_events()
        assert len(events) == 5
        for i, e in enumerate(events):
            assert e.event_type == f"event_{i}"

    def test_query_returns_only_matching_sample_id(self):
        log = AuditLog()
        log.record(_make_event("upload", sample_id="S-001"))
        log.record(_make_event("normalise", sample_id="S-001"))
        log.record(_make_event("upload", sample_id="S-002"))
        result = log.query("S-001")
        assert len(result) == 2
        assert all(e.sample_id == "S-001" for e in result)

    def test_query_returns_empty_for_unknown_sample(self):
        log = AuditLog()
        log.record(_make_event("upload", sample_id="S-001"))
        assert log.query("S-UNKNOWN") == []

    def test_record_simple_creates_event(self):
        log = AuditLog()
        log.record_simple("pipeline_complete", sample_id="S-003", report_id="R-001")
        events = log.query("S-003")
        assert len(events) == 1
        assert events[0].event_type == "pipeline_complete"
        assert events[0].payload["report_id"] == "R-001"

    def test_all_events_returns_copy(self):
        log = AuditLog()
        log.record(_make_event("e1", sample_id="S-001"))
        snapshot = log.all_events()
        log.record(_make_event("e2", sample_id="S-001"))
        # snapshot should not grow
        assert len(snapshot) == 1
        assert len(log.all_events()) == 2


# ---------------------------------------------------------------------------
# File-backed JSONL behaviour
# ---------------------------------------------------------------------------

class TestAuditLogFileBacked:
    def test_record_writes_jsonl_line(self, tmp_path):
        log_file = tmp_path / "audit.jsonl"
        log = AuditLog(log_path=log_file)
        log.record(_make_event("upload", sample_id="S-010"))
        lines = log_file.read_text().strip().splitlines()
        assert len(lines) == 1
        parsed = json.loads(lines[0])
        assert parsed["event_type"] == "upload"
        assert parsed["sample_id"] == "S-010"

    def test_record_appends_without_overwriting(self, tmp_path):
        log_file = tmp_path / "audit.jsonl"
        log = AuditLog(log_path=log_file)
        for i in range(3):
            log.record(_make_event(f"event_{i}", sample_id="S-020"))
        lines = log_file.read_text().strip().splitlines()
        assert len(lines) == 3
        for i, line in enumerate(lines):
            assert json.loads(line)["event_type"] == f"event_{i}"

    def test_file_is_valid_jsonl_after_multiple_records(self, tmp_path):
        log_file = tmp_path / "audit.jsonl"
        log = AuditLog(log_path=log_file)
        for i in range(10):
            log.record_simple(f"event_{i}", sample_id=f"S-{i:03d}")
        lines = log_file.read_text().strip().splitlines()
        assert len(lines) == 10
        for line in lines:
            obj = json.loads(line)
            assert "event_type" in obj
            assert "timestamp" in obj

    def test_second_log_instance_appends_to_existing_file(self, tmp_path):
        """Opening a second AuditLog on the same file must not truncate it."""
        log_file = tmp_path / "audit.jsonl"
        log1 = AuditLog(log_path=log_file)
        log1.record(_make_event("first", sample_id="S-001"))

        log2 = AuditLog(log_path=log_file)
        log2.record(_make_event("second", sample_id="S-002"))

        lines = log_file.read_text().strip().splitlines()
        assert len(lines) == 2
        assert json.loads(lines[0])["event_type"] == "first"
        assert json.loads(lines[1])["event_type"] == "second"

    def test_load_from_file_reconstructs_events(self, tmp_path):
        log_file = tmp_path / "audit.jsonl"
        log = AuditLog(log_path=log_file)
        log.record_simple("upload", sample_id="S-100", file_name="test.csv")
        log.record_simple("normalise", sample_id="S-100", lab_id="LAB-001")

        reloaded = AuditLog.load_from_file(log_file)
        events = reloaded.query("S-100")
        assert len(events) == 2
        assert events[0].event_type == "upload"
        assert events[1].event_type == "normalise"

    def test_query_on_file_backed_log(self, tmp_path):
        log_file = tmp_path / "audit.jsonl"
        log = AuditLog(log_path=log_file)
        log.record_simple("upload", sample_id="S-A")
        log.record_simple("upload", sample_id="S-B")
        log.record_simple("normalise", sample_id="S-A")
        assert len(log.query("S-A")) == 2
        assert len(log.query("S-B")) == 1

    def test_log_path_parent_dirs_created_automatically(self, tmp_path):
        nested = tmp_path / "deep" / "nested" / "audit.jsonl"
        log = AuditLog(log_path=nested)
        log.record_simple("test", sample_id="S-001")
        assert nested.exists()
