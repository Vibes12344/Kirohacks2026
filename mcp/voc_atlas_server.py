"""VOC Atlas MCP Server — PulmoBreath Knowledge Bridge.

Exposes the local VOC Atlas SQLite database as a set of MCP tools that can be
called by the Kiro agent, agent hooks, and the ``BaselineLookup`` component.

This server demonstrates the architectural pattern for future live Owlstone
VOC Atlas integration without requiring access to the proprietary API.

Tools
-----
- ``query_baseline``         — return healthy-population baseline for one compound/stratum
- ``query_profile_zscores``  — batch z-score computation for a full VOC profile
- ``list_compounds``         — list all compound names present in the atlas
- ``get_atlas_metadata``     — return atlas version, source refs, strata count, last-updated

Configuration
-------------
Set the ``VOC_ATLAS_DB_PATH`` environment variable to override the default
database path (``data/voc_atlas.db``).  Set ``FASTMCP_LOG_LEVEL`` to control
log verbosity (default: ``ERROR`` in production).

Usage::

    python mcp/voc_atlas_server.py
    uvx python mcp/voc_atlas_server.py

The core tool functions (``query_baseline``, ``query_profile_zscores``,
``list_compounds``, ``get_atlas_metadata``) are importable and callable
directly without a running MCP server — useful for unit and integration tests.
Pass an open ``sqlite3.Connection`` as the ``conn`` keyword argument to inject
an in-memory database instead of opening the on-disk atlas.

"""

from __future__ import annotations

import os
import sqlite3
from typing import Any

# ---------------------------------------------------------------------------
# Database helpers
# ---------------------------------------------------------------------------

_DEFAULT_DB_PATH = "data/voc_atlas.db"


def _get_db_path() -> str:
    """Return the atlas database path from the environment or the default."""
    return os.environ.get("VOC_ATLAS_DB_PATH", _DEFAULT_DB_PATH)


def _connect() -> sqlite3.Connection:
    """Open a new SQLite connection (one per request — thread-safe)."""
    conn = sqlite3.connect(_get_db_path())
    conn.row_factory = sqlite3.Row
    return conn


# ---------------------------------------------------------------------------
# Hamming-distance fallback helpers
# ---------------------------------------------------------------------------

def _hamming_distance(
    a_age: str, a_sex: str, a_smoke: str,
    b_age: str, b_sex: str, b_smoke: str,
) -> int:
    """Count how many of the three demographic dimensions differ."""
    return (
        int(a_age != b_age)
        + int(a_sex != b_sex)
        + int(a_smoke != b_smoke)
    )


def _find_nearest_stratum(
    conn: sqlite3.Connection,
    compound_name: str,
    age_band: str,
    sex: str,
    smoking_status: str,
) -> sqlite3.Row | None:
    """Return the row with the smallest Hamming distance to the requested stratum.

    If multiple rows share the minimum distance the first one returned by
    SQLite (arbitrary but deterministic for a given database state) is used.
    """
    cursor = conn.execute(
        """
        SELECT compound_name, age_band, sex, smoking_status,
               mean_ppb, std_ppb, source_ref, stratum_id
        FROM   atlas_baselines
        WHERE  compound_name = ?
        """,
        (compound_name,),
    )
    rows = cursor.fetchall()
    if not rows:
        return None

    best_row = None
    best_dist = 4  # maximum possible Hamming distance is 3; start above that

    for row in rows:
        dist = _hamming_distance(
            age_band, sex, smoking_status,
            row["age_band"], row["sex"], row["smoking_status"],
        )
        if dist < best_dist:
            best_dist = dist
            best_row = row

    return best_row


# ---------------------------------------------------------------------------
# Direction annotation helper
# ---------------------------------------------------------------------------

def _direction(z_score: float) -> str:
    """Annotate a z-score with a clinical direction label.

    z > 1.0  → "elevated"
    z < -1.0 → "reduced"
    else     → "within-range"
    """
    if z_score > 1.0:
        return "elevated"
    if z_score < -1.0:
        return "reduced"
    return "within-range"


# ---------------------------------------------------------------------------
# Core tool functions (importable and callable without a running MCP server)
# ---------------------------------------------------------------------------

def query_baseline(
    compound_name: str,
    age_band: str,
    sex: str,
    smoking_status: str,
    *,
    conn: sqlite3.Connection | None = None,
) -> dict[str, Any]:
    """Return the healthy-population baseline for a single compound/stratum.

    Performs an exact demographic stratum match first.  If no exact match
    exists, falls back to the nearest available stratum (minimising Hamming
    distance across age_band, sex, and smoking_status).

    Parameters
    ----------
    compound_name:
        Name of the VOC compound (must match an entry in the atlas).
    age_band:
        Decade age band, e.g. ``"40-49"``, ``"50-59"``, ``"60-69"``.
    sex:
        ``"male"``, ``"female"``, or ``"not-specified"``.
    smoking_status:
        ``"never"``, ``"former"``, or ``"current"``.
    conn:
        Optional open ``sqlite3.Connection``.  If provided, the function uses
        this connection instead of opening the on-disk atlas.  The caller is
        responsible for closing the connection.  Useful for injecting an
        in-memory database in tests.

    Returns
    -------
    dict
        Keys: ``compound_name``, ``age_band``, ``sex``, ``smoking_status``,
        ``mean_ppb``, ``std_ppb``, ``source_ref``, ``stratum_id``,
        ``fallback_used``, ``fallback_reason``.
    """
    _owns_conn = conn is None
    if _owns_conn:
        conn = _connect()

    try:
        # 1. Attempt exact match
        cursor = conn.execute(
            """
            SELECT compound_name, age_band, sex, smoking_status,
                   mean_ppb, std_ppb, source_ref, stratum_id
            FROM   atlas_baselines
            WHERE  compound_name    = ?
              AND  age_band         = ?
              AND  sex              = ?
              AND  smoking_status   = ?
            LIMIT 1
            """,
            (compound_name, age_band, sex, smoking_status),
        )
        row = cursor.fetchone()

        fallback_used = False
        fallback_reason: str | None = None

        if row is None:
            # 2. Fall back to nearest stratum
            row = _find_nearest_stratum(conn, compound_name, age_band, sex, smoking_status)
            if row is None:
                raise ValueError(
                    f"No baseline data found for compound '{compound_name}' in the atlas."
                )
            fallback_used = True
            fallback_reason = (
                f"Exact stratum ({age_band}/{sex}/{smoking_status}) absent; "
                f"fell back to nearest stratum ({row['age_band']}/{row['sex']}/{row['smoking_status']}) "
                f"with Hamming distance "
                f"{_hamming_distance(age_band, sex, smoking_status, row['age_band'], row['sex'], row['smoking_status'])}."
            )

        return {
            "compound_name":  row["compound_name"],
            "age_band":       row["age_band"],
            "sex":            row["sex"],
            "smoking_status": row["smoking_status"],
            "mean_ppb":       row["mean_ppb"],
            "std_ppb":        row["std_ppb"],
            "source_ref":     row["source_ref"],
            "stratum_id":     row["stratum_id"],
            "fallback_used":  fallback_used,
            "fallback_reason": fallback_reason,
        }
    finally:
        if _owns_conn:
            conn.close()


def query_profile_zscores(
    compounds: list[dict],
    age_band: str,
    sex: str,
    smoking_status: str,
    *,
    conn: sqlite3.Connection | None = None,
) -> list[dict[str, Any]]:
    """Batch z-score computation for a full normalised VOC profile.

    For each compound in ``compounds``, calls ``query_baseline`` to retrieve
    the healthy-population baseline for the given demographic stratum, then
    computes ``z = (concentration - mean) / std`` and annotates the direction.

    Parameters
    ----------
    compounds:
        List of dicts, each with keys ``compound_name`` (str) and
        ``concentration_ppb`` (float).
    age_band:
        Decade age band, e.g. ``"40-49"``.
    sex:
        ``"male"``, ``"female"``, or ``"not-specified"``.
    smoking_status:
        ``"never"``, ``"former"``, or ``"current"``.
    conn:
        Optional open ``sqlite3.Connection`` for test injection.

    Returns
    -------
    list[dict]
        One dict per compound with keys: ``compound_name``, ``z_score``,
        ``baseline_mean``, ``baseline_std``, ``stratum_id``, ``direction``,
        ``fallback_used``.
    """
    results: list[dict[str, Any]] = []

    for entry in compounds:
        compound_name: str = entry["compound_name"]
        concentration_ppb: float = float(entry["concentration_ppb"])

        baseline = query_baseline(
            compound_name=compound_name,
            age_band=age_band,
            sex=sex,
            smoking_status=smoking_status,
            conn=conn,
        )

        mean_ppb: float = baseline["mean_ppb"]
        std_ppb: float = baseline["std_ppb"]

        if std_ppb == 0.0:
            raise ValueError(
                f"Baseline std_ppb is zero for compound '{compound_name}' "
                f"in stratum '{baseline['stratum_id']}'; cannot compute z-score."
            )

        z_score: float = (concentration_ppb - mean_ppb) / std_ppb

        results.append(
            {
                "compound_name":  compound_name,
                "z_score":        z_score,
                "baseline_mean":  mean_ppb,
                "baseline_std":   std_ppb,
                "stratum_id":     baseline["stratum_id"],
                "direction":      _direction(z_score),
                "fallback_used":  baseline["fallback_used"],
            }
        )

    return results


def list_compounds(
    *,
    conn: sqlite3.Connection | None = None,
) -> list[str]:
    """Return the distinct compound names present in the VOC Atlas.

    Used by the agent to verify atlas coverage against the VOC_Panel.

    Parameters
    ----------
    conn:
        Optional open ``sqlite3.Connection`` for test injection.

    Returns
    -------
    list[str]
        Sorted list of compound names.
    """
    _owns_conn = conn is None
    if _owns_conn:
        conn = _connect()

    try:
        cursor = conn.execute(
            "SELECT DISTINCT compound_name FROM atlas_baselines ORDER BY compound_name"
        )
        return [row[0] for row in cursor.fetchall()]
    finally:
        if _owns_conn:
            conn.close()


def get_atlas_metadata(
    *,
    conn: sqlite3.Connection | None = None,
) -> dict[str, Any]:
    """Return provenance and coverage metadata for the VOC Atlas.

    Parameters
    ----------
    conn:
        Optional open ``sqlite3.Connection`` for test injection.

    Returns
    -------
    dict
        Keys: ``version``, ``source_refs``, ``available_strata``,
        ``last_updated``.
    """
    _owns_conn = conn is None
    if _owns_conn:
        conn = _connect()

    try:
        strata_count: int = conn.execute(
            "SELECT COUNT(*) FROM atlas_baselines"
        ).fetchone()[0]

        source_refs_rows = conn.execute(
            "SELECT DISTINCT source_ref FROM atlas_baselines ORDER BY source_ref"
        ).fetchall()
        source_refs: list[str] = [row[0] for row in source_refs_rows]

    finally:
        if _owns_conn:
            conn.close()

    return {
        "version":          "1.0.0",
        "source_refs":      source_refs,
        "available_strata": strata_count,
        "last_updated":     "2024-01-01T00:00:00Z",
    }


# ---------------------------------------------------------------------------
# MCP server registration (only when fastmcp is available)
# ---------------------------------------------------------------------------

def _build_mcp_server():
    """Build and return a FastMCP server with all four tools registered."""
    from fastmcp import FastMCP  # noqa: PLC0415

    _mcp = FastMCP(
        name="voc-atlas",
        instructions=(
            "Query the PulmoBreath VOC Atlas for healthy-population baseline VOC "
            "levels stratified by age band, sex, and smoking status.  Use "
            "query_baseline for a single compound, query_profile_zscores for a "
            "full breath profile, list_compounds to enumerate atlas coverage, and "
            "get_atlas_metadata for provenance information."
        ),
    )

    @_mcp.tool()
    def _query_baseline(
        compound_name: str,
        age_band: str,
        sex: str,
        smoking_status: str,
    ) -> dict[str, Any]:
        """Return the healthy-population baseline for a single compound/stratum."""
        return query_baseline(compound_name, age_band, sex, smoking_status)

    @_mcp.tool()
    def _query_profile_zscores(
        compounds: list[dict],
        age_band: str,
        sex: str,
        smoking_status: str,
    ) -> list[dict[str, Any]]:
        """Batch z-score computation for a full normalised VOC profile."""
        return query_profile_zscores(compounds, age_band, sex, smoking_status)

    @_mcp.tool()
    def _list_compounds() -> list[str]:
        """Return the distinct compound names present in the VOC Atlas."""
        return list_compounds()

    @_mcp.tool()
    def _get_atlas_metadata() -> dict[str, Any]:
        """Return provenance and coverage metadata for the VOC Atlas."""
        return get_atlas_metadata()

    return _mcp


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    mcp = _build_mcp_server()
    mcp.run()
