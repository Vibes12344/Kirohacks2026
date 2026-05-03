"""TurnaroundTracker — SLA timestamp tracking, breach detection, and dashboard aggregation."""

from __future__ import annotations

import sqlite3
import statistics
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import (
    AuditEvent,
    SLABreachEvent,
    TurnaroundDashboard,
    TurnaroundError,
    TurnaroundRecord,
)

_CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS turnaround_records (
    sample_id TEXT PRIMARY KEY,
    urgency TEXT NOT NULL DEFAULT 'standard',
    sample_collection_timestamp TEXT NOT NULL,
    report_delivery_timestamp TEXT,
    turnaround_hours REAL,
    sla_threshold_hours INTEGER NOT NULL,
    sla_breached INTEGER NOT NULL DEFAULT 0
);
"""


class TurnaroundTracker:
    """Records sample collection and report delivery timestamps, enforces SLA thresholds,
    and exposes a 30-day dashboard aggregation.
    """

    STANDARD_SLA_HOURS = 24
    URGENT_SLA_HOURS = 4

    def __init__(
        self,
        db_path: str = "data/turnaround.db",
        audit_log: Optional[AuditLog] = None,
    ) -> None:
        self._db_path = db_path
        self._audit_log = audit_log or AuditLog()

        if db_path == ":memory:":
            # Keep a persistent in-memory connection for the lifetime of this instance
            self._conn: Optional[sqlite3.Connection] = sqlite3.connect(":memory:")
            self._conn.row_factory = sqlite3.Row
            self._conn.execute(_CREATE_TABLE_SQL)
            self._conn.commit()
        else:
            self._conn = None
            # Ensure the data directory exists and create the table
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
            with self._get_connection() as conn:
                conn.execute(_CREATE_TABLE_SQL)
                conn.commit()

    def _get_connection(self) -> sqlite3.Connection:
        """Return the active SQLite connection."""
        if self._conn is not None:
            return self._conn
        conn = sqlite3.connect(self._db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _close_if_file(self, conn: sqlite3.Connection) -> None:
        """Close the connection only if it is a file-backed connection (not in-memory)."""
        if self._conn is None:
            conn.close()

    def record_collection(
        self,
        sample_id: str,
        collected_at: datetime,
        urgency: str = "standard",
    ) -> None:
        """Persist sample_collection_timestamp for sample_id."""
        sla_threshold = (
            self.URGENT_SLA_HOURS if urgency == "urgent" else self.STANDARD_SLA_HOURS
        )
        conn = self._get_connection()
        try:
            conn.execute(
                """
                INSERT INTO turnaround_records
                    (sample_id, urgency, sample_collection_timestamp, sla_threshold_hours)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(sample_id) DO UPDATE SET
                    urgency = excluded.urgency,
                    sample_collection_timestamp = excluded.sample_collection_timestamp,
                    sla_threshold_hours = excluded.sla_threshold_hours
                """,
                (sample_id, urgency, collected_at.isoformat(), sla_threshold),
            )
            conn.commit()
        finally:
            self._close_if_file(conn)

    def record_delivery(
        self,
        sample_id: str,
        delivered_at: datetime,
    ) -> TurnaroundRecord:
        """Persist report_delivery_timestamp, compute turnaround, check SLA.

        Raises TurnaroundError if delivered_at < sample_collection_timestamp.
        Emits SLABreachEvent to audit log if SLA is breached.
        Returns the updated TurnaroundRecord.
        """
        conn = self._get_connection()
        try:
            row = conn.execute(
                "SELECT * FROM turnaround_records WHERE sample_id = ?",
                (sample_id,),
            ).fetchone()

            if row is None:
                raise TurnaroundError(
                    f"No collection record found for sample_id={sample_id!r}. "
                    "Call record_collection() before record_delivery()."
                )

            collected_at = datetime.fromisoformat(row["sample_collection_timestamp"])
            urgency = row["urgency"]
            sla_threshold_hours = row["sla_threshold_hours"]

            if delivered_at < collected_at:
                raise TurnaroundError(
                    f"report_delivery_timestamp ({delivered_at.isoformat()}) is before "
                    f"sample_collection_timestamp ({collected_at.isoformat()}) for "
                    f"sample_id={sample_id!r}."
                )

            turnaround_hours = (delivered_at - collected_at).total_seconds() / 3600.0
            sla_breached = turnaround_hours > sla_threshold_hours

            conn.execute(
                """
                UPDATE turnaround_records
                SET report_delivery_timestamp = ?,
                    turnaround_hours = ?,
                    sla_breached = ?
                WHERE sample_id = ?
                """,
                (
                    delivered_at.isoformat(),
                    turnaround_hours,
                    1 if sla_breached else 0,
                    sample_id,
                ),
            )
            conn.commit()

            if sla_breached:
                breach_event = SLABreachEvent(
                    sample_id=sample_id,
                    urgency=urgency,  # type: ignore[arg-type]
                    elapsed_hours=turnaround_hours,
                    sla_threshold_hours=sla_threshold_hours,
                )
                self._audit_log.record(
                    AuditEvent(
                        event_type="sla_breach",
                        sample_id=sample_id,
                        timestamp=breach_event.detected_at,
                        payload=breach_event.model_dump(mode="json"),
                    )
                )

            return TurnaroundRecord(
                sample_id=sample_id,
                urgency=urgency,  # type: ignore[arg-type]
                sample_collection_timestamp=collected_at,
                report_delivery_timestamp=delivered_at,
                turnaround_hours=turnaround_hours,
                sla_threshold_hours=sla_threshold_hours,
                sla_breached=sla_breached,
            )
        finally:
            self._close_if_file(conn)

    def get_turnaround(self, sample_id: str) -> Optional[TurnaroundRecord]:
        """Return TurnaroundRecord for sample_id, or None if not found."""
        conn = self._get_connection()
        try:
            row = conn.execute(
                "SELECT * FROM turnaround_records WHERE sample_id = ?",
                (sample_id,),
            ).fetchone()
        finally:
            self._close_if_file(conn)

        if row is None:
            return None

        return TurnaroundRecord(
            sample_id=row["sample_id"],
            urgency=row["urgency"],  # type: ignore[arg-type]
            sample_collection_timestamp=datetime.fromisoformat(
                row["sample_collection_timestamp"]
            ),
            report_delivery_timestamp=(
                datetime.fromisoformat(row["report_delivery_timestamp"])
                if row["report_delivery_timestamp"]
                else None
            ),
            turnaround_hours=row["turnaround_hours"],
            sla_threshold_hours=row["sla_threshold_hours"],
            sla_breached=bool(row["sla_breached"]),
        )

    def get_dashboard(self, days: int = 30) -> TurnaroundDashboard:
        """Aggregate over the last `days` days: median, p95, breach_count, breach_rate_pct."""
        cutoff = datetime.now(UTC) - timedelta(days=days)
        conn = self._get_connection()
        try:
            rows = conn.execute(
                """
                SELECT turnaround_hours, sla_breached
                FROM turnaround_records
                WHERE report_delivery_timestamp IS NOT NULL
                  AND report_delivery_timestamp >= ?
                """,
                (cutoff.isoformat(),),
            ).fetchall()
        finally:
            self._close_if_file(conn)

        if not rows:
            return TurnaroundDashboard(
                period_days=days,
                median_turnaround_hours=0.0,
                p95_turnaround_hours=0.0,
                sla_breach_count=0,
                breach_rate_pct=0.0,
            )

        hours_list = [r["turnaround_hours"] for r in rows if r["turnaround_hours"] is not None]
        breach_count = sum(1 for r in rows if r["sla_breached"])
        total = len(rows)

        if not hours_list:
            median_h = 0.0
            p95_h = 0.0
        elif len(hours_list) == 1:
            median_h = hours_list[0]
            p95_h = hours_list[0]
        else:
            median_h = statistics.median(hours_list)
            # Use statistics.quantiles for p95 (requires Python 3.8+)
            # quantiles returns cut points; for p95 we need the 95th percentile
            sorted_hours = sorted(hours_list)
            idx = int(0.95 * (len(sorted_hours) - 1))
            # Linear interpolation
            lo = int(0.95 * (len(sorted_hours) - 1))
            frac = 0.95 * (len(sorted_hours) - 1) - lo
            if lo + 1 < len(sorted_hours):
                p95_h = sorted_hours[lo] + frac * (sorted_hours[lo + 1] - sorted_hours[lo])
            else:
                p95_h = sorted_hours[lo]

        breach_rate_pct = (breach_count / total * 100.0) if total > 0 else 0.0

        return TurnaroundDashboard(
            period_days=days,
            median_turnaround_hours=median_h,
            p95_turnaround_hours=p95_h,
            sla_breach_count=breach_count,
            breach_rate_pct=breach_rate_pct,
        )
