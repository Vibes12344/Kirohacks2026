"""Sample Upload Hook — event handler that fires on file upload."""

from __future__ import annotations

from datetime import UTC, datetime

from pulmobreath.audit.audit_log import AuditLog
from pulmobreath.models import HookResult, UploadEvent

DEFAULT_MIN_DEPTH_THRESHOLD = 0.5


class SampleUploadHook:
    """Fires on upload, checks sample depth, dispatches the pipeline."""

    def __init__(
        self,
        audit_log: AuditLog,
        min_depth_threshold: float = DEFAULT_MIN_DEPTH_THRESHOLD,
    ) -> None:
        self._audit_log = audit_log
        self._min_depth_threshold = min_depth_threshold

    def on_upload(self, event: UploadEvent) -> HookResult:
        """Handle an upload event.

        1. Log the upload event.
        2. Check sample_fraction_depth >= threshold.
        3. If below: flag as insufficient, halt.
        4. Otherwise: signal that pipeline should proceed.
        """
        # Always log the upload
        self._audit_log.record_simple(
            event_type="sample_upload",
            sample_id=event.sample_id,
            file_name=event.file_name,
            user_id=event.user_id,
            hook_invocation_timestamp=datetime.now(UTC).isoformat(),
        )

        # Check depth threshold
        if event.sample_fraction_depth < self._min_depth_threshold:
            return HookResult(
                success=False,
                message=(
                    f"Sample fraction depth {event.sample_fraction_depth:.3f} is below "
                    f"the minimum threshold {self._min_depth_threshold:.3f}. "
                    f"Sample flagged as insufficient."
                ),
                sample_id=event.sample_id,
            )

        return HookResult(
            success=True,
            message="Upload validated. Pipeline invocation authorised.",
            sample_id=event.sample_id,
        )
