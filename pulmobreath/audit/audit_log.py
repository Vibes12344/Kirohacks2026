"""Append-only structured audit log."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pulmobreath.models import AuditEvent


class AuditLog:
    """In-memory append-only audit log.

    In production this would be backed by a persistent store (SQLite / Postgres).
    For the initial implementation we keep it in-memory for simplicity and testability.
    """

    def __init__(self) -> None:
        self._events: list[AuditEvent] = []

    def record(self, event: AuditEvent) -> None:
        self._events.append(event)

    def record_simple(
        self,
        event_type: str,
        sample_id: str | None = None,
        **payload: Any,
    ) -> None:
        self._events.append(
            AuditEvent(
                event_type=event_type,
                sample_id=sample_id,
                timestamp=datetime.utcnow(),
                payload=payload,
            )
        )

    def query(self, sample_id: str) -> list[AuditEvent]:
        return [e for e in self._events if e.sample_id == sample_id]

    def all_events(self) -> list[AuditEvent]:
        return list(self._events)
