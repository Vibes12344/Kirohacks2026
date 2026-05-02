"""Monte Carlo Synthetic Cohort Generator for IPF classifier training."""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
from pathlib import Path

import numpy as np

from pulmobreath.models import CohortConfig, CompoundStats


class ConfigurationError(Exception):
    """Raised when cohort config is invalid."""
    pass


class CohortGenerator:
    """Generates synthetic IPF + healthy cohort data from published statistics."""

    def generate(
        self,
        config: CohortConfig,
        n: int,
        seed: int,
    ) -> str:
        """Generate a CSV string with N IPF + N healthy samples.

        Returns CSV content as a string. The seed is recorded in a comment header.
        """
        # Validate config
        for cs in config.compounds:
            if cs.ipf_std <= 0:
                raise ConfigurationError(
                    f"IPF standard deviation for '{cs.compound_name}' is {cs.ipf_std} "
                    f"(must be positive)."
                )
            if cs.healthy_std <= 0:
                raise ConfigurationError(
                    f"Healthy standard deviation for '{cs.compound_name}' is {cs.healthy_std} "
                    f"(must be positive)."
                )

        rng = np.random.default_rng(seed)

        compound_names = [cs.compound_name for cs in config.compounds]

        output = io.StringIO()
        # Metadata comment with seed
        output.write(f"# seed={seed}\n")
        output.write(f"# literature_sources={json.dumps(config.literature_sources)}\n")

        writer = csv.writer(output)
        header = ["patient_id", "cohort_label"] + compound_names
        writer.writerow(header)

        patient_counter = 0

        # Generate IPF samples
        for i in range(n):
            patient_counter += 1
            row = [f"P{patient_counter:06d}", "IPF"]
            for cs in config.compounds:
                value = float(rng.normal(cs.ipf_mean, cs.ipf_std))
                row.append(f"{value:.6f}")
            writer.writerow(row)

        # Generate healthy samples
        for i in range(n):
            patient_counter += 1
            row = [f"P{patient_counter:06d}", "healthy"]
            for cs in config.compounds:
                value = float(rng.normal(cs.healthy_mean, cs.healthy_std))
                row.append(f"{value:.6f}")
            writer.writerow(row)

        return output.getvalue()


def load_config(path: str) -> CohortConfig:
    """Load cohort config from a JSON file."""
    with open(path) as f:
        data = json.load(f)
    return CohortConfig(**data)


def main() -> None:
    """CLI entry point for cohort generation."""
    parser = argparse.ArgumentParser(description="Generate synthetic IPF cohort data")
    parser.add_argument("--config", required=True, help="Path to cohort config JSON")
    parser.add_argument("--n", type=int, required=True, help="Number of samples per cohort")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")
    parser.add_argument("--output", default="cohort.csv", help="Output CSV path")

    args = parser.parse_args()

    config = load_config(args.config)
    generator = CohortGenerator()

    try:
        csv_content = generator.generate(config, args.n, args.seed)
    except ConfigurationError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        sys.exit(1)

    Path(args.output).write_text(csv_content)
    print(f"Generated {args.n * 2} samples ({args.n} IPF + {args.n} healthy) -> {args.output}")


if __name__ == "__main__":
    main()
