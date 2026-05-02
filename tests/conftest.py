"""Shared pytest fixtures for the PulmoBreath test suite."""

from __future__ import annotations

import sqlite3

import pytest

# Import the seeding helpers from the seed script so the fixture reuses
# exactly the same DDL and data generation logic.
import sys
from pathlib import Path

# Ensure the repo root is on sys.path so ``mcp.seed_atlas`` is importable
# when tests are run from any working directory.
_REPO_ROOT = Path(__file__).parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from mcp.seed_atlas import (  # noqa: E402
    AGE_BANDS,
    SEXES,
    SMOKING_STATUSES,
    VOC_PANEL,
    seed_connection,
)


@pytest.fixture()
def atlas_db() -> sqlite3.Connection:
    """Return an in-memory SQLite connection seeded with VOC Atlas baselines.

    The database is created fresh for each test that requests this fixture,
    ensuring full test isolation.  The connection is closed automatically
    after the test completes.

    The fixture seeds all 20 VOC_Panel compounds across the required strata:
    - Age bands: 40-49, 50-59, 60-69
    - Sex: male, female, not-specified
    - Smoking status: never, former, current

    Usage::

        def test_something(atlas_db):
            row = atlas_db.execute(
                "SELECT mean_ppb FROM atlas_baselines "
                "WHERE compound_name = ? AND age_band = ? AND sex = ? AND smoking_status = ?",
                ("Hexanal", "50-59", "male", "never"),
            ).fetchone()
            assert row is not None

    """
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    seed_connection(conn)
    yield conn
    conn.close()


@pytest.fixture()
def atlas_db_raw() -> sqlite3.Connection:
    """Like ``atlas_db`` but without ``row_factory`` set (plain tuple rows)."""
    conn = sqlite3.connect(":memory:")
    seed_connection(conn)
    yield conn
    conn.close()
