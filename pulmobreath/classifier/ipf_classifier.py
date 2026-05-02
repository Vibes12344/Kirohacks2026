"""IPF Classifier — Random Forest trained on synthetic cohort data.

Coefficient directions are grounded in clinical literature:
  - Yamada et al. 2017: p-Cymene (negative), Acetoin (positive)
  - Moor et al. 2021: Proline, Allysine (collagen breakdown), Hexanal/Nonanal (lipid peroxidation)

The model is trained via pulmobreath/classifier/train.py and saved to data/ipf_model.joblib.
If the model file is absent, a fallback logistic regression with literature-constrained
coefficients is used (same behaviour as before, but clearly labelled as fallback).
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression

from pulmobreath.models import ClassifierResult, NormalisedProfile

MODEL_VERSION = "pulmobreath-rf-v3.0.0"
FALLBACK_MODEL_VERSION = "pulmobreath-lr-fallback-v2.0.0"
DEFAULT_MODEL_PATH = "data/ipf_model.joblib"

# ---------------------------------------------------------------------------
# Clinical coefficient directions (Yamada et al. 2017; Moor et al. 2021)
# These 15 compounds are the classifier's feature set.
# ---------------------------------------------------------------------------
CLINICAL_WEIGHTS: dict[str, float] = {
    "p-Cymene":         -0.82,   # Negative — decreases in IPF (Yamada 2017)
    "Acetoin":           0.65,   # Positive — increases in IPF (Yamada 2017)
    "Isoprene":          0.58,   # Positive — elevated in IPF breath (Moor 2021)
    "Proline":           0.74,   # Positive — collagen breakdown marker (Moor 2021)
    "Allysine":          0.69,   # Positive — collagen cross-link degradation (Moor 2021)
    "Hexanal":           0.55,   # Positive — lipid peroxidation
    "Nonanal":           0.50,   # Positive — lipid peroxidation
    "Heptanal":          0.42,   # Positive — lipid peroxidation
    "Octanal":           0.40,   # Positive — lipid peroxidation
    "Pentanal":          0.38,   # Positive — lipid peroxidation
    "Acetaldehyde":      0.35,   # Positive — oxidative stress
    "Acetone":           0.30,   # Positive — ketone body metabolism
    "Dimethyl sulfide":  0.28,   # Positive — sulfur amino acid metabolism
    "Cyclohexanone":     0.25,   # Positive — hepatic metabolism
    "Benzaldehyde":      0.22,   # Positive — aromatic amino acid oxidation
}

# Canonical feature order — must match training order in train.py
FEATURE_NAMES: list[str] = list(CLINICAL_WEIGHTS.keys())

# Home monitoring: FVC drop multiplier (>10% over 3 days → 1.5x risk)
FVC_DROP_THRESHOLD = 0.10
FVC_RISK_MULTIPLIER = 1.5

# Bootstrap CI settings
N_BOOTSTRAP = 200
BOOTSTRAP_SEED = 42


class ModelLoadError(Exception):
    """Raised when the model cannot be loaded."""
    pass


def _build_fallback_lr() -> LogisticRegression:
    """Build a LogisticRegression with clinically-constrained coefficients as fallback."""
    model = LogisticRegression(solver="lbfgs", max_iter=1000)
    model.classes_ = np.array([0, 1])
    model.coef_ = np.array([[CLINICAL_WEIGHTS[f] for f in FEATURE_NAMES]])
    model.intercept_ = np.array([-0.5])
    return model


class IPFClassifier:
    """Scores normalised VOC profiles for IPF risk.

    Loads a trained RandomForest from model_path if available.
    Falls back to a literature-constrained LogisticRegression if the model
    file is absent (e.g. first run before training).
    """

    def __init__(self, model_path: str = DEFAULT_MODEL_PATH) -> None:
        self._model_path = model_path
        self._using_fallback = False
        self._load_model()

    def _load_model(self) -> None:
        path = Path(self._model_path)
        if path.exists():
            try:
                self._model = joblib.load(path)
                self.model_version = MODEL_VERSION
                self._using_fallback = False
                return
            except Exception as e:
                # Corrupt or incompatible model file — fall through to fallback
                print(f"[IPFClassifier] Warning: could not load model from {path}: {e}")

        # Fallback: use literature-constrained logistic regression
        self._model = _build_fallback_lr()
        self.model_version = FALLBACK_MODEL_VERSION
        self._using_fallback = True
        print(
            f"[IPFClassifier] No trained model found at '{self._model_path}'. "
            "Using fallback logistic regression. Run: python -m pulmobreath.classifier.train"
        )

    def reload(self) -> None:
        """Reload the model from disk (useful after retraining)."""
        self._load_model()

    @property
    def using_fallback(self) -> bool:
        return self._using_fallback

    def predict(
        self,
        profile: NormalisedProfile,
        fvc_readings: list[float] | None = None,
    ) -> ClassifierResult:
        """Score a normalised VOC profile.

        Parameters
        ----------
        profile : NormalisedProfile
            Normalised compound concentrations (ppb).
        fvc_readings : list[float] | None
            Optional recent FVC values (litres) over the last 3 days
            for home-monitoring risk adjustment.
        """
        compound_map = {c.compound_name: c.concentration_ppb for c in profile.compounds}
        missing_compounds = [n for n in FEATURE_NAMES if n not in compound_map]
        degraded = len(missing_compounds) > 0

        feature_vector = np.array(
            [[compound_map.get(n, 0.0) for n in FEATURE_NAMES]]
        )

        # Primary risk score
        proba = self._model.predict_proba(feature_vector)[0]
        risk_score = float(proba[1])

        # Home monitoring: FVC drop > 10% over 3 days → 1.5x multiplier
        if fvc_readings and len(fvc_readings) >= 2:
            fvc_drop = (fvc_readings[0] - fvc_readings[-1]) / fvc_readings[0]
            if fvc_drop > FVC_DROP_THRESHOLD:
                risk_score = min(1.0, risk_score * FVC_RISK_MULTIPLIER)

        risk_score = max(0.0, min(1.0, risk_score))

        # Bootstrap 95% CI
        rng = np.random.RandomState(BOOTSTRAP_SEED)
        boot_scores = np.empty(N_BOOTSTRAP)

        if isinstance(self._model, RandomForestClassifier):
            # For RF: subsample trees to get CI
            trees = self._model.estimators_
            n_trees = len(trees)
            for i in range(N_BOOTSTRAP):
                indices = rng.choice(n_trees, size=max(1, n_trees // 2), replace=False)
                tree_probas = np.array([
                    trees[j].predict_proba(feature_vector)[0][1] for j in indices
                ])
                boot_scores[i] = tree_probas.mean()
        else:
            # For LR fallback: coefficient perturbation ±10%
            base_coef = self._model.coef_.copy()
            for i in range(N_BOOTSTRAP):
                noise = 1.0 + rng.uniform(-0.10, 0.10, size=base_coef.shape)
                self._model.coef_ = base_coef * noise
                boot_scores[i] = self._model.predict_proba(feature_vector)[0][1]
            self._model.coef_ = base_coef

        ci_lower = float(np.clip(np.percentile(boot_scores, 2.5), 0.0, 1.0))
        ci_upper = float(np.clip(np.percentile(boot_scores, 97.5), 0.0, 1.0))

        return ClassifierResult(
            sample_id=profile.sample_id,
            model_version=self.model_version,
            risk_score=risk_score,
            confidence_interval_95=(ci_lower, ci_upper),
            missing_compounds=missing_compounds,
            degraded_confidence=degraded,
            inference_timestamp=datetime.utcnow(),
        )
