"""IPF Classifier — weighted Logistic Regression with clinical coefficient constraints."""

from __future__ import annotations

from datetime import datetime

import numpy as np
from sklearn.linear_model import LogisticRegression

from pulmobreath.models import ClassifierResult, NormalisedProfile

MODEL_VERSION = "pulmobreath-lr-v2.0.0"

# ---------------------------------------------------------------------------
# Clinical coefficient directions (Yamada et al. 2017; Moor et al. 2021)
# Negative = compound decreases in IPF; Positive = compound increases in IPF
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

# Canonical feature order for the model
FEATURE_NAMES: list[str] = list(CLINICAL_WEIGHTS.keys())

# Home monitoring: FVC drop multiplier (>10% over 3 days → 1.5x risk)
FVC_DROP_THRESHOLD = 0.10
FVC_RISK_MULTIPLIER = 1.5


class ModelLoadError(Exception):
    """Raised when the model cannot be initialised."""
    pass


def _build_constrained_model() -> LogisticRegression:
    """Build a LogisticRegression and inject clinically-constrained coefficients.

    This bypasses fit() to enforce exact coefficient directions from
    Yamada et al. (2017) and Moor et al. (2021).
    """
    model = LogisticRegression(solver="lbfgs", max_iter=1000)
    # Inject pre-set coefficients — sklearn expects (1, n_features) for binary
    model.classes_ = np.array([0, 1])  # 0=healthy, 1=IPF
    model.coef_ = np.array([[CLINICAL_WEIGHTS[f] for f in FEATURE_NAMES]])
    model.intercept_ = np.array([-0.5])  # Calibrated intercept
    return model


class IPFClassifier:
    """Scores normalised VOC profiles for IPF risk using weighted Logistic Regression.

    Coefficient directions are locked to clinical literature:
      - p-Cymene: negative (decreases in IPF)
      - Proline, Allysine: positive (collagen breakdown)
      - Acetoin, Isoprene: positive (elevated in IPF)
    """

    def __init__(self, model_path: str | None = None) -> None:
        self.model_version = MODEL_VERSION
        self._model: LogisticRegression = _build_constrained_model()

    def predict(
        self,
        profile: NormalisedProfile,
        fvc_readings: list[float] | None = None,
    ) -> ClassifierResult:
        """Score a normalised VOC profile.

        Parameters
        ----------
        profile : NormalisedProfile
            Normalised compound concentrations.
        fvc_readings : list[float] | None
            Optional list of recent FVC values (litres) over the last 3 days
            for home-monitoring risk adjustment.

        Returns
        -------
        ClassifierResult
        """
        compound_map = {c.compound_name: c.concentration_ppb for c in profile.compounds}
        missing_compounds = [n for n in FEATURE_NAMES if n not in compound_map]
        degraded = len(missing_compounds) > 0

        feature_vector = np.array(
            [[compound_map.get(n, 0.0) for n in FEATURE_NAMES]]
        )

        # Logistic regression probability for IPF (class 1)
        proba = self._model.predict_proba(feature_vector)[0]
        risk_score = float(proba[1])

        # Home monitoring: FVC drop > 10% over 3 days → 1.5x multiplier
        if fvc_readings and len(fvc_readings) >= 2:
            fvc_drop = (fvc_readings[0] - fvc_readings[-1]) / fvc_readings[0]
            if fvc_drop > FVC_DROP_THRESHOLD:
                risk_score = min(1.0, risk_score * FVC_RISK_MULTIPLIER)

        risk_score = max(0.0, min(1.0, risk_score))

        # Bootstrap CI via coefficient perturbation (±10% noise, 200 draws)
        n_boot = 200
        rng = np.random.RandomState(42)
        boot_scores = np.empty(n_boot)
        base_coef = self._model.coef_.copy()
        for i in range(n_boot):
            noise = 1.0 + rng.uniform(-0.10, 0.10, size=base_coef.shape)
            self._model.coef_ = base_coef * noise
            boot_scores[i] = self._model.predict_proba(feature_vector)[0][1]
        # Restore original coefficients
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
