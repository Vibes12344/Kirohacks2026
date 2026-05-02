"""Train the IPF classifier on synthetic cohort data.

The classifier uses FEATURE_NAMES (the 15 clinically-weighted compounds) as its
feature set. This script generates a synthetic cohort from cohort_config.json,
extracts those 15 features, and trains a RandomForestClassifier that is then
saved to data/ipf_model.joblib and loaded by IPFClassifier at runtime.

Usage:
    python -m pulmobreath.classifier.train
    # or via the API startup (auto-trains if model file is missing/stale)
"""

from __future__ import annotations

import csv
import io
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import cross_val_score

from pulmobreath.classifier.ipf_classifier import FEATURE_NAMES
from pulmobreath.cohort.cohort_generator import CohortGenerator, load_config

DEFAULT_COHORT_SIZE = 1000   # 1000 IPF + 1000 healthy = 2000 samples
DEFAULT_SEED = 42
DEFAULT_MODEL_PATH = "data/ipf_model.joblib"


def train_from_config(
    config_path: str = "data/cohort_config.json",
    cohort_size: int = DEFAULT_COHORT_SIZE,
    seed: int = DEFAULT_SEED,
    model_output_path: str = DEFAULT_MODEL_PATH,
    verbose: bool = True,
) -> str:
    """Generate synthetic cohort and train a RandomForest classifier.

    Features are the 15 compounds in FEATURE_NAMES (matching the classifier).
    Returns the path to the saved model.
    """
    if verbose:
        print(f"Loading cohort config from {config_path}...")
    config = load_config(config_path)

    # Verify all 15 classifier features are present in the cohort config
    config_compound_names = {c.compound_name for c in config.compounds}
    missing = [f for f in FEATURE_NAMES if f not in config_compound_names]
    if missing:
        raise ValueError(
            f"cohort_config.json is missing compounds needed by the classifier: {missing}\n"
            f"Add these to cohort_config.json before training."
        )

    if verbose:
        print(f"Generating {cohort_size * 2} synthetic samples ({cohort_size} IPF + {cohort_size} healthy)...")
    generator = CohortGenerator()
    csv_content = generator.generate(config, cohort_size, seed)

    # Parse CSV — strip comment lines
    lines = [l for l in csv_content.split("\n") if not l.startswith("#") and l.strip()]
    reader = csv.DictReader(io.StringIO("\n".join(lines)))

    X_rows: list[list[float]] = []
    y_rows: list[int] = []

    for row in reader:
        # Only use the 15 FEATURE_NAMES — ignore extra columns in the cohort CSV
        try:
            features = [float(row[name]) for name in FEATURE_NAMES]
        except KeyError as e:
            raise ValueError(f"Cohort CSV missing expected feature column: {e}") from e
        label = 1 if row["cohort_label"] == "IPF" else 0
        X_rows.append(features)
        y_rows.append(label)

    X = np.array(X_rows)
    y = np.array(y_rows)

    if verbose:
        print(f"Training RandomForest on {len(X)} samples, {len(FEATURE_NAMES)} features...")
        print(f"Features: {FEATURE_NAMES}")

    model = RandomForestClassifier(
        n_estimators=200,
        max_depth=8,
        min_samples_leaf=5,
        random_state=seed,
        n_jobs=-1,
        class_weight="balanced",
    )
    model.fit(X, y)

    if verbose:
        # Quick cross-validation to report quality
        cv_scores = cross_val_score(model, X, y, cv=5, scoring="roc_auc")
        print(f"5-fold CV AUC: {cv_scores.mean():.3f} ± {cv_scores.std():.3f}")

        importances = sorted(
            zip(FEATURE_NAMES, model.feature_importances_),
            key=lambda x: x[1], reverse=True
        )
        print("\nTop feature importances:")
        for name, imp in importances[:8]:
            print(f"  {name:<25} {imp:.4f}")

    Path(model_output_path).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, model_output_path)

    if verbose:
        print(f"\nModel saved → {model_output_path}")

    return model_output_path


if __name__ == "__main__":
    path = train_from_config()
    print(f"\nDone. Model at: {path}")
