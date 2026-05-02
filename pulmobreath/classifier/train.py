"""Train the IPF classifier on synthetic cohort data."""

from __future__ import annotations

import csv
import io
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier

from pulmobreath.cohort.cohort_generator import CohortGenerator, load_config
from pulmobreath.schema.biomarker_schema import VOC_PANEL_NAMES

DEFAULT_COHORT_SIZE = 500
DEFAULT_SEED = 42
DEFAULT_MODEL_PATH = "data/ipf_model.joblib"


def train_from_config(
    config_path: str = "data/cohort_config.json",
    cohort_size: int = DEFAULT_COHORT_SIZE,
    seed: int = DEFAULT_SEED,
    model_output_path: str = DEFAULT_MODEL_PATH,
) -> str:
    """Generate synthetic cohort and train a RandomForest classifier.

    Returns the path to the saved model.
    """
    config = load_config(config_path)
    generator = CohortGenerator()
    csv_content = generator.generate(config, cohort_size, seed)

    # Parse CSV
    lines = [line for line in csv_content.split("\n") if not line.startswith("#") and line.strip()]
    reader = csv.DictReader(io.StringIO("\n".join(lines)))

    X_rows = []
    y_rows = []

    for row in reader:
        features = [float(row[name]) for name in VOC_PANEL_NAMES]
        label = 1 if row["cohort_label"] == "IPF" else 0
        X_rows.append(features)
        y_rows.append(label)

    X = np.array(X_rows)
    y = np.array(y_rows)

    # Train with fixed random_state for determinism
    model = RandomForestClassifier(
        n_estimators=100,
        random_state=seed,
        n_jobs=-1,
    )
    model.fit(X, y)

    # Save model
    Path(model_output_path).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, model_output_path)

    return model_output_path


if __name__ == "__main__":
    path = train_from_config()
    print(f"Model saved to {path}")
