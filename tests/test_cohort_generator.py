"""Tests for CohortGenerator — Tasks 10.1–10.4.

# Feature: pulmo-breath
# Property 3: Cohort Statistical Convergence
# Property 11: Cohort Size Invariant
# Property 12: Cohort Seed Reproducibility
# Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7
"""

from __future__ import annotations

import csv
import io
import math
import subprocess
import sys
from pathlib import Path

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from pulmobreath.cohort.cohort_generator import (
    CohortGenerator,
    ConfigurationError,
    load_config,
)
from pulmobreath.models import CohortConfig, CompoundStats

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_config(
    compounds: list[tuple[str, float, float, float, float]] | None = None,
) -> CohortConfig:
    """Build a minimal CohortConfig. Each tuple: (name, ipf_mean, ipf_std, h_mean, h_std)."""
    if compounds is None:
        compounds = [
            ("Hexanal", 4.2, 1.8, 1.5, 0.7),
            ("Nonanal", 3.8, 1.5, 1.2, 0.6),
        ]
    return CohortConfig(
        compounds=[
            CompoundStats(
                compound_name=name,
                ipf_mean=im, ipf_std=is_,
                healthy_mean=hm, healthy_std=hs,
            )
            for name, im, is_, hm, hs in compounds
        ],
        literature_sources=["Test source"],
    )


def _parse_csv(csv_content: str) -> list[dict]:
    """Parse CSV content (skipping comment lines) into a list of row dicts."""
    lines = [l for l in csv_content.splitlines() if not l.startswith("#")]
    reader = csv.DictReader(lines)
    return list(reader)


# ---------------------------------------------------------------------------
# Property 3: Cohort Statistical Convergence
# ---------------------------------------------------------------------------

@given(n=st.integers(min_value=30, max_value=500))
@settings(max_examples=50)
def test_property_3_cohort_statistical_convergence(n):
    """Property 3: |sample_mean - population_mean| <= 3 * (std / sqrt(N))."""
    config = _make_config([("Hexanal", 4.2, 1.8, 1.5, 0.7)])
    gen = CohortGenerator()
    csv_content = gen.generate(config, n, seed=42)
    rows = _parse_csv(csv_content)

    ipf_rows = [float(r["Hexanal"]) for r in rows if r["cohort_label"] == "IPF"]
    healthy_rows = [float(r["Hexanal"]) for r in rows if r["cohort_label"] == "healthy"]

    assert len(ipf_rows) == n
    assert len(healthy_rows) == n

    ipf_mean = sum(ipf_rows) / n
    healthy_mean = sum(healthy_rows) / n

    # 3-sigma convergence bound
    ipf_bound = 3 * (1.8 / math.sqrt(n))
    healthy_bound = 3 * (0.7 / math.sqrt(n))

    assert abs(ipf_mean - 4.2) <= ipf_bound, (
        f"IPF mean {ipf_mean:.4f} deviates from 4.2 by more than {ipf_bound:.4f}"
    )
    assert abs(healthy_mean - 1.5) <= healthy_bound, (
        f"Healthy mean {healthy_mean:.4f} deviates from 1.5 by more than {healthy_bound:.4f}"
    )


# ---------------------------------------------------------------------------
# Property 11: Cohort Size Invariant
# ---------------------------------------------------------------------------

@given(n=st.integers(min_value=1, max_value=1000))
@settings(max_examples=50)
def test_property_11_cohort_size_invariant(n):
    """Property 11: Output contains exactly N IPF rows and N healthy rows."""
    config = _make_config()
    gen = CohortGenerator()
    csv_content = gen.generate(config, n, seed=0)
    rows = _parse_csv(csv_content)

    ipf_count = sum(1 for r in rows if r["cohort_label"] == "IPF")
    healthy_count = sum(1 for r in rows if r["cohort_label"] == "healthy")

    assert ipf_count == n, f"Expected {n} IPF rows, got {ipf_count}"
    assert healthy_count == n, f"Expected {n} healthy rows, got {healthy_count}"


# ---------------------------------------------------------------------------
# Property 12: Cohort Seed Reproducibility
# ---------------------------------------------------------------------------

@given(seed=st.integers(min_value=0, max_value=2**31 - 1))
@settings(max_examples=50)
def test_property_12_cohort_seed_reproducibility(seed):
    """Property 12: Same seed produces identical output; seed appears in metadata."""
    config = _make_config()
    gen = CohortGenerator()
    csv1 = gen.generate(config, 20, seed=seed)
    csv2 = gen.generate(config, 20, seed=seed)
    assert csv1 == csv2, "Same seed must produce identical output"
    assert f"seed={seed}" in csv1, "Seed must appear in CSV metadata comment"


# ---------------------------------------------------------------------------
# Unit tests for CohortGenerator
# ---------------------------------------------------------------------------

class TestConfigurationErrors:
    def test_zero_ipf_std_raises_configuration_error(self):
        config = _make_config([("Hexanal", 4.2, 0.0, 1.5, 0.7)])
        with pytest.raises(ConfigurationError) as exc_info:
            CohortGenerator().generate(config, 10, seed=0)
        assert "Hexanal" in str(exc_info.value)

    def test_negative_ipf_std_raises_configuration_error(self):
        config = _make_config([("Hexanal", 4.2, -1.0, 1.5, 0.7)])
        with pytest.raises(ConfigurationError) as exc_info:
            CohortGenerator().generate(config, 10, seed=0)
        assert "Hexanal" in str(exc_info.value)

    def test_zero_healthy_std_raises_configuration_error(self):
        config = _make_config([("Nonanal", 3.8, 1.5, 1.2, 0.0)])
        with pytest.raises(ConfigurationError) as exc_info:
            CohortGenerator().generate(config, 10, seed=0)
        assert "Nonanal" in str(exc_info.value)

    def test_negative_healthy_std_raises_configuration_error(self):
        config = _make_config([("Nonanal", 3.8, 1.5, 1.2, -0.5)])
        with pytest.raises(ConfigurationError):
            CohortGenerator().generate(config, 10, seed=0)


class TestSeedMetadata:
    def test_seed_recorded_in_csv_comment(self):
        config = _make_config()
        csv_content = CohortGenerator().generate(config, 5, seed=12345)
        assert "seed=12345" in csv_content

    def test_different_seeds_produce_different_output(self):
        config = _make_config()
        gen = CohortGenerator()
        csv1 = gen.generate(config, 50, seed=1)
        csv2 = gen.generate(config, 50, seed=2)
        assert csv1 != csv2


class TestCLI:
    def test_cli_n_50_produces_100_rows(self, tmp_path):
        """CLI --n 50 must produce exactly 100 data rows (50 IPF + 50 healthy)."""
        output_file = tmp_path / "cohort.csv"
        result = subprocess.run(
            [
                sys.executable, "-m", "pulmobreath.cohort.cohort_generator",
                "--config", "data/cohort_config.json",
                "--n", "50",
                "--seed", "42",
                "--output", str(output_file),
            ],
            capture_output=True,
            text=True,
        )
        assert result.returncode == 0, f"CLI failed: {result.stderr}"
        assert output_file.exists()
        rows = _parse_csv(output_file.read_text(encoding="utf-8"))
        assert len(rows) == 100

    def test_cli_output_has_correct_labels(self, tmp_path):
        output_file = tmp_path / "cohort.csv"
        subprocess.run(
            [
                sys.executable, "-m", "pulmobreath.cohort.cohort_generator",
                "--config", "data/cohort_config.json",
                "--n", "10",
                "--seed", "0",
                "--output", str(output_file),
            ],
            capture_output=True,
        )
        rows = _parse_csv(output_file.read_text(encoding="utf-8"))
        labels = {r["cohort_label"] for r in rows}
        assert labels == {"IPF", "healthy"}


class TestOutputStructure:
    def test_output_has_patient_id_column(self):
        config = _make_config()
        csv_content = CohortGenerator().generate(config, 5, seed=0)
        rows = _parse_csv(csv_content)
        assert all("patient_id" in r for r in rows)

    def test_output_has_cohort_label_column(self):
        config = _make_config()
        csv_content = CohortGenerator().generate(config, 5, seed=0)
        rows = _parse_csv(csv_content)
        assert all("cohort_label" in r for r in rows)

    def test_output_has_compound_columns(self):
        config = _make_config([("Hexanal", 4.2, 1.8, 1.5, 0.7)])
        csv_content = CohortGenerator().generate(config, 5, seed=0)
        rows = _parse_csv(csv_content)
        assert all("Hexanal" in r for r in rows)

    def test_load_config_from_real_file(self):
        config = load_config("data/cohort_config.json")
        assert len(config.compounds) > 0
