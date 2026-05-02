"""IPF Classifier — risk scoring with confidence intervals."""

from __future__ import annotations

from datetime import datetime

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier

from pulmobreath.models import ClassifierResult, NormalisedProfile
from pulmobreath.schema.biomarker_schema import VOC_PANEL_NAMES

MODEL_VERSION = "pulmobreath-rf-v1.0.0"


class ModelLoadError(Exception):
    """Raised when the model file cannot be loaded."""
    pass


class IPFClassifier:
    """Scores normalised VOC profiles for IPF risk.

    Uses a scikit-learn RandomForestClassifier with fixed random_state
    for deterministic inference.
    """

    def __init__(self, model_path: str | None = None) -> None:
        self.model_version = MODEL_VERSION
        self._model: RandomForestClassifier | None = None
        if model_path:
            self.load_model(model_path)

    def load_model(self, path: str) -> None:
        try:
            self._model = joblib.load(path)
        except Exception as exc:
            raise ModelLoadError(f"Failed to load model from '{path}': {exc}") from exc

    def set_model(self, model: RandomForestClassifier) -> None:
        """Directly set the model (useful for testing / training)."""
        self._model = model

    def predict(self, profile: NormalisedProfile) -> ClassifierResult:
        """Score a normalised VOC profile.

        Returns risk_score in [0.0, 1.0] with 95% CI.
        Deterministic: same input always produces same output.
        """
        if self._model is None:
            raise ModelLoadError("No model loaded. Call load_model() or set_model() first.")

        # Build feature vector in canonical VOC_PANEL order
        compound_map = {c.compound_name: c.concentration_ppb for c in profile.compounds}
        missing_compounds = [
            name for name in VOC_PANEL_NAMES if name not in compound_map
        ]
        degraded = len(missing_compounds) > 0

        # Fill missing with 0.0 (neutral) for prediction
        feature_vector = []
        for name in VOC_PANEL_NAMES:
            feature_vector.append(compound_map.get(name, 0.0))

        X = np.array([feature_vector])

        # Get probability estimates from each tree for CI
        tree_predictions = np.array(
            [tree.predict_proba(X)[0] for tree in self._model.estimators_]
        )

        # IPF class probability per tree (class index 1 = IPF)
        if tree_predictions.shape[1] >= 2:
            ipf_probs = tree_predictions[:, 1]
        else:
            ipf_probs = tree_predictions[:, 0]

        risk_score = float(np.mean(ipf_probs))
        # Clamp to [0, 1]
        risk_score = max(0.0, min(1.0, risk_score))

        # 95% CI from tree distribution
        ci_lower = float(np.percentile(ipf_probs, 2.5))
        ci_upper = float(np.percentile(ipf_probs, 97.5))
        ci_lower = max(0.0, min(1.0, ci_lower))
        ci_upper = max(0.0, min(1.0, ci_upper))

        return ClassifierResult(
            sample_id=profile.sample_id,
            model_version=self.model_version,
            risk_score=risk_score,
            confidence_interval_95=(ci_lower, ci_upper),
            missing_compounds=missing_compounds,
            degraded_confidence=degraded,
            inference_timestamp=datetime.utcnow(),
        )
