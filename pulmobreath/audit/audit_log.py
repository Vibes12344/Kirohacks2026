"""Append-only structured audit log — file-backed JSONL."""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from pulmobreath.models import AuditEvent


class AuditLog:
    """Append-only audit log backed by a JSONL file.

    Each call to ``record()`` appends a single JSON line to the log file.
    The file is opened in append mode so existing entries are never overwritten.

    If no ``log_path`` is provided the log is kept in-memory only (useful for
    tests and ephemeral pipeline runs).
    """

    def __init__(self, log_path: str | Path | None = None) -> None:
        self._log_path: Path | None = Path(log_path) if log_path else None
        self._events: list[AuditEvent] = []

        if self._log_path is not None:
            self._log_path.parent.mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------------
    # Write
    # ------------------------------------------------------------------

    def record(self, event: AuditEvent) -> None:
        """Append *event* to the in-memory list and (if configured) to the JSONL file."""
        self._events.append(event)
        if self._log_path is not None:
            with self._log_path.open("a", encoding="utf-8") as fh:
                fh.write(event.model_dump_json() + "\n")

    def record_simple(
        self,
        event_type: str,
        sample_id: str | None = None,
        **payload: Any,
    ) -> None:
        """Convenience wrapper — builds an ``AuditEvent`` and calls ``record()``."""
        self.record(
            AuditEvent(
                event_type=event_type,
                sample_id=sample_id,
                timestamp=datetime.now(UTC),
                payload=payload,
            )
        )

    # ------------------------------------------------------------------
    # Read
    # ------------------------------------------------------------------

    def query(self, sample_id: str) -> list[AuditEvent]:
        """Return all events whose ``sample_id`` matches *sample_id*.

        Reads from the in-memory list; if a log file is configured the
        in-memory list is always kept in sync so no extra file I/O is needed.
        """
        return [e for e in self._events if e.sample_id == sample_id]

    def all_events(self) -> list[AuditEvent]:
        """Return a copy of all recorded events."""
        return list(self._events)

    # ------------------------------------------------------------------
    # Persistence helpers
    # ------------------------------------------------------------------

    @classmethod
    def load_from_file(cls, log_path: str | Path) -> "AuditLog":
        """Reconstruct an ``AuditLog`` from an existing JSONL file.

        Useful for replaying or inspecting a persisted log.
        """
        instance = cls(log_path=log_path)
        path = Path(log_path)
        if path.exists():
            with path.open("r", encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if line:
                        instance._events.append(AuditEvent.model_validate_json(line))
        return instance
