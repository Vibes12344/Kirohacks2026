"""GC-MS CSV ingestion and validation."""

from __future__ import annotations

import csv
import io
from datetime import UTC, datetime
from typing import Optional

from pulmobreath.models import (
    IngestError,
    IngestResult,
    IngestWarning,
    RawCompoundRow,
    RawSample,
)
from pulmobreath.schema.biomarker_schema import BiomarkerSchema

REQUIRED_COLUMNS = {"sample_id", "compound_name", "retention_time", "peak_area"}
MAX_CSV_ROWS = 10_000
MIN_RECOGNISED_COMPOUNDS = 1


class GCMSIngestor:
    """Parses uploaded GC-MS CSV files and validates against the biomarker schema."""

    def ingest(
        self,
        csv_content: str,
        lab_id: str,
        schema: BiomarkerSchema,
    ) -> IngestResult:
        """Parse CSV content, validate columns, match compounds against schema."""
        errors: list[IngestError] = []
        warnings: list[IngestWarning] = []

        reader = csv.DictReader(io.StringIO(csv_content))
        if reader.fieldnames is None:
            return IngestResult(
                errors=[
                    IngestError(
                        code="INVALID_CSV",
                        message="Could not parse CSV headers.",
                    )
                ]
            )

        # Check required columns
        present_columns = set(reader.fieldnames)
        missing_columns = REQUIRED_COLUMNS - present_columns
        if missing_columns:
            for col in sorted(missing_columns):
                errors.append(
                    IngestError(
                        code="MISSING_COLUMN",
                        message=f"Required column '{col}' is absent from the uploaded file.",
                        details={"column": col},
                    )
                )
            return IngestResult(errors=errors)

        rows: list[RawCompoundRow] = []
        sample_id: Optional[str] = None
        row_count = 0

        for row_dict in reader:
            row_count += 1
            if row_count > MAX_CSV_ROWS:
                errors.append(
                    IngestError(
                        code="TOO_MANY_ROWS",
                        message=f"CSV exceeds the maximum of {MAX_CSV_ROWS} data rows.",
                    )
                )
                return IngestResult(errors=errors, warnings=warnings)

            if sample_id is None:
                sample_id = row_dict["sample_id"]

            compound_name = row_dict["compound_name"]

            # Check if compound is in the schema
            if schema.get_compound(compound_name) is None:
                warnings.append(
                    IngestWarning(
                        code="UNRECOGNISED_COMPOUND",
                        message=f"Compound '{compound_name}' not in Biomarker Schema; excluded from classification.",
                        details={"compound_name": compound_name},
                    )
                )
                continue

            try:
                retention_time = float(row_dict["retention_time"])
                peak_area = float(row_dict["peak_area"])
            except (ValueError, TypeError) as exc:
                warnings.append(
                    IngestWarning(
                        code="PARSE_ERROR",
                        message=f"Could not parse numeric values for compound '{compound_name}': {exc}",
                        details={"compound_name": compound_name},
                    )
                )
                continue

            if peak_area < 0:
                warnings.append(
                    IngestWarning(
                        code="NEGATIVE_PEAK_AREA",
                        message=f"Negative peak_area for compound '{compound_name}' ({peak_area}); treated as 0.",
                        details={"compound_name": compound_name, "peak_area": peak_area},
                    )
                )
                peak_area = 0.0

            rows.append(
                RawCompoundRow(
                    compound_name=compound_name,
                    retention_time=retention_time,
                    peak_area=peak_area,
                )
            )

        if sample_id is None:
            errors.append(
                IngestError(
                    code="EMPTY_FILE",
                    message="CSV file contains no data rows.",
                )
            )
            return IngestResult(errors=errors, warnings=warnings)

        if len(rows) < MIN_RECOGNISED_COMPOUNDS:
            errors.append(
                IngestError(
                    code="INSUFFICIENT_COMPOUNDS",
                    message=(
                        f"Only {len(rows)} recognised compound(s) found; "
                        f"at least {MIN_RECOGNISED_COMPOUNDS} are required for classification."
                    ),
                    details={"recognised_count": len(rows), "minimum": MIN_RECOGNISED_COMPOUNDS},
                )
            )
            return IngestResult(errors=errors, warnings=warnings)

        sample = RawSample(
            sample_id=sample_id,
            lab_id=lab_id,
            upload_timestamp=datetime.now(UTC),
            rows=rows,
        )

        return IngestResult(sample=sample, warnings=warnings)
