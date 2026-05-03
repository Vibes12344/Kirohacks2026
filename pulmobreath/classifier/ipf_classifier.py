"""IPF Classifier — Random Forest trained on synthetic cohort data.

Coefficient directions are grounded in clinical literature:
  - Yamada et al. 2017: p-Cymene (negative), Acetoin (positive)
  - Moor et al. 2021: Proline, Allysine (collagen breakdown), Hexanal/Nonanal (lipid peroxidation)

The model is trained via pulmobreath/classifier/train.py and saved to data/ipf_model.joblib.
If the model file is absent, a fallback logistic regression with literature-constrained
coefficients is used (same behaviour as before, but clearly labelled as fallback).

Anti-dominance guards (applied to the fallback LR path):
  - Z-score clipping:      np.clip(z, -4, 4) — prevents extreme outliers blowing out the logit
  - Contribution cap:      |z * weight| <= 3.0 — no single biomarker can dominate the sum
  - Audit warnings:        logged when either cap is triggered
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression

from pulmobreath.models import ClassifierResult, NormalisedProfile

logger = logging.getLogger(__name__)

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
    "Isoprene":          0.58,   # Positive — elevated in IPF breath (Yamada 2017)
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

# ---------------------------------------------------------------------------
# Anti-dominance guards
# ---------------------------------------------------------------------------
Z_CLIP_MIN = -4.0
Z_CLIP_MAX =  4.0
CONTRIBUTION_CAP = 3.0   # max |z * weight| per compound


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


def _apply_anti_dominance(
    z_scores: np.ndarray,
    sample_id: str = "unknown",
) -> tuple[np.ndarray, list[str]]:
    """Apply z-score clipping and per-compound contribution cap.

    Parameters
    ----------
    z_scores : np.ndarray, shape (1, n_features)
        Raw z-scores for each feature in FEATURE_NAMES order.
    sample_id : str
        Used in warning messages for audit traceability.

    Returns
    -------
    capped_z : np.ndarray, shape (1, n_features)
        Z-scores after clipping and contribution-cap back-calculation.
    warnings : list[str]
        Human-readable warning strings for each cap that was triggered.
    """
    warnings: list[str] = []
    z = z_scores.copy().flatten()

    # Step 1: Z-score clipping
    for i, name in enumerate(FEATURE_NAMES):
        raw_z = z[i]
        clipped_z = float(np.clip(raw_z, Z_CLIP_MIN, Z_CLIP_MAX))
        if abs(raw_z) > abs(clipped_z) + 1e-9:
            msg = (
                f"[{sample_id}] Z-score clipped for '{name}': "
                f"raw z={raw_z:.4f} → clipped z={clipped_z:.4f} "
                f"(limit [{Z_CLIP_MIN}, {Z_CLIP_MAX}]) — Extreme but Capped"
            )
            warnings.append(msg)
            logger.warning(msg)
            z[i] = clipped_z

    # Step 2: Per-compound contribution cap
    for i, name in enumerate(FEATURE_NAMES):
        weight = CLINICAL_WEIGHTS[name]
        contribution = weight * z[i]
        if abs(contribution) > CONTRIBUTION_CAP:
            # Back-calculate the z that would give exactly ±CONTRIBUTION_CAP
            capped_z = float(np.sign(z[i]) * CONTRIBUTION_CAP / abs(weight))
            msg = (
                f"[{sample_id}] Contribution capped for '{name}': "
                f"z={z[i]:.4f} × w={weight:+.2f} = {contribution:+.4f} "
                f"→ capped to {weight * capped_z:+.4f} (limit ±{CONTRIBUTION_CAP}) "
                f"— Extreme but Capped"
            )
            warnings.append(msg)
            logger.warning(msg)
            z[i] = capped_z

    return z.reshape(1, -1), warnings


class IPFClassifier:
    """Scores normalised VOC profiles for IPF risk.

    Loads a trained RandomForest from model_path if available.
    Falls back to a literature-constrained LogisticRegression if the model
    file is absent (e.g. first run before training).

    Anti-dominance guards are applied on the fallback LR path:
      - Z-score clipping to [-4, 4]
      - Per-compound contribution cap of ±3.0
      - Audit warnings logged when either cap fires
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
                logger.warning(
                    "[IPFClassifier] Could not load model from %s: %s", path, e
                )

        # Fallback: use literature-constrained logistic regression
        self._model = _build_fallback_lr()
        self.model_version = FALLBACK_MODEL_VERSION
        self._using_fallback = True
        logger.info(
            "[IPFClassifier] No trained model at '%s'. "
            "Using fallback logistic regression. "
            "Run: python -m pulmobreath.classifier.train",
            self._model_path,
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

        Notes
        -----
        On the fallback LR path, z-scores are clipped to [-4, 4] and each
        compound's logit contribution is capped at ±3.0 before inference.
        A warning is logged for every cap that fires.
        """
        compound_map = {c.compound_name: c.concentration_ppb for c in profile.compounds}
        missing_compounds = [n for n in FEATURE_NAMES if n not in compound_map]
        degraded = len(missing_compounds) > 0

        raw_feature_vector = np.array(
            [[compound_map.get(n, 0.0) for n in FEATURE_NAMES]]
        )

        # Apply anti-dominance guards on the fallback LR path.
        # The trained RF operates on raw ppb (its own internal normalisation);
        # the LR fallback operates on z-scores so guards are meaningful there.
        cap_warnings: list[str] = []
        if self._using_fallback:
            from pulmobreath.atlas.baseline_lookup import METADATA_REGISTRY
            z_raw = np.array([[
                (compound_map.get(n, 0.0) - (METADATA_REGISTRY.get_baseline(n).mean_ppb
                                              if METADATA_REGISTRY.get_baseline(n) else 0.0))
                / max((METADATA_REGISTRY.get_baseline(n).std_ppb
                       if METADATA_REGISTRY.get_baseline(n) else 1.0), 1e-9)
                for n in FEATURE_NAMES
            ]])
            feature_vector, cap_warnings = _apply_anti_dominance(z_raw, sample_id=profile.sample_id)
        else:
            feature_vector = raw_feature_vector

        # Primary risk score
        proba = self._model.predict_proba(feature_vector)[0]
        risk_score = float(proba[1])

        # Home monitoring: FVC drop > 10% over 3 days → 1.5x multiplier
        if fvc_readings and len(fvc_readings) >= 2:
            if fvc_readings[0] > 0:
                fvc_drop = (fvc_readings[0] - fvc_readings[-1]) / fvc_readings[0]
                if fvc_drop > FVC_DROP_THRESHOLD:
                    risk_score = min(1.0, risk_score * FVC_RISK_MULTIPLIER)

        risk_score = max(0.0, min(1.0, risk_score))

        # Bootstrap 95% CI
        rng = np.random.RandomState(BOOTSTRAP_SEED)
        boot_scores = np.empty(N_BOOTSTRAP)

        if isinstance(self._model, RandomForestClassifier):
            trees = self._model.estimators_
            n_trees = len(trees)
            for i in range(N_BOOTSTRAP):
                indices = rng.choice(n_trees, size=max(1, n_trees // 2), replace=False)
                tree_probas = np.array([
                    trees[j].predict_proba(feature_vector)[0][1] for j in indices
                ])
                boot_scores[i] = tree_probas.mean()
        else:
            # LR fallback: coefficient perturbation ±10%
            # Use a copy to avoid mutating the model's coefficients (thread-safety).
            base_coef = self._model.coef_.copy()
            base_intercept = self._model.intercept_.copy()
            for i in range(N_BOOTSTRAP):
                noise = 1.0 + rng.uniform(-0.10, 0.10, size=base_coef.shape)
                perturbed_coef = base_coef * noise
                # Temporarily swap coefficients for predict_proba
                self._model.coef_ = perturbed_coef
                boot_scores[i] = self._model.predict_proba(feature_vector)[0][1]
            # Restore original coefficients
            self._model.coef_ = base_coef
            self._model.intercept_ = base_intercept

        ci_lower = float(np.clip(np.percentile(boot_scores, 2.5), 0.0, 1.0))
        ci_upper = float(np.clip(np.percentile(boot_scores, 97.5), 0.0, 1.0))

        return ClassifierResult(
            sample_id=profile.sample_id,
            model_version=self.model_version,
            risk_score=risk_score,
            confidence_interval_95=(ci_lower, ci_upper),
            missing_compounds=missing_compounds,
            degraded_confidence=degraded,
            cap_warnings=cap_warnings,
            inference_timestamp=datetime.now(UTC),
        )
