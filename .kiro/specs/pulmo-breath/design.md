# Design Document — PulmoBreath

## Overview

PulmoBreath is a research-to-clinic translation platform for Idiopathic Pulmonary Fibrosis (IPF) diagnosis support. It accepts raw GC-MS breath sample files, normalises VOC measurements against per-laboratory calibration baselines, scores the normalised profile through a trained AI classifier, and produces a structured dual-audience Clinical Report — a dense technical section for pulmonologists and a single plain-language action sentence for GPs.

The platform is designed as a Python backend service (FastAPI) with a React frontend. The processing pipeline is deterministic and auditable: every transformation step is logged, every model invocation is version-stamped, and every output is serialisable to JSON for downstream integration.

### Key Design Goals

- **Auditability**: every pipeline step records its inputs, outputs, and timestamps in an append-only audit log.
- **Determinism**: the classifier must produce identical outputs for identical inputs; the cohort generator must be reproducible via a recorded seed.
- **Dual-audience output**: a single Clinical Report artefact serves both pulmonologists (technical detail) and GPs (one-sentence action).
- **Schema-driven validation**: the Biomarker Schema is the single source of truth for compound definitions, units, and pathway annotations.
- **Separation of concerns**: ingestion, normalisation, atlas lookup, classification, and report generation are independent, testable components.

---

## Architecture

The platform follows a layered pipeline architecture. Each layer has a single responsibility and communicates through well-defined data contracts (Pydantic models).

```mermaid
flowchart TD
    A[Lab Technician / GP / Pulmonologist] -->|Upload GC-MS CSV| B[API Layer\nFastAPI]
    B --> C[Sample Upload Hook\nEvent Dispatcher]
    C --> D[Ingestion & Validation\nGCMSIngestor]
    D --> E[Normaliser\nVOCNormaliser]
    E --> F[VOC Atlas\nBaselineLookup]
    F --> G[Classifier\nIPFClassifier]
    G --> H[Report Generator\nClinicalReportBuilder]
    H --> I[PDF Renderer\nWeasyPrint]
    H --> J[JSON Serialiser\nPydantic]
    I --> K[Clinical Report\nPDF + JSON]
    J --> K
    K --> L[Notification Service\nUser Alert]

    M[Biomarker Schema\nbiomarker_schema.json] -->|Validates compounds| D
    M -->|Pathway annotations| H
    N[Laboratory Registry\nSQLite] -->|Calibration baseline| E
    O[VOC Atlas\nSQLite / JSON] -->|Population baselines| F
    P[Cohort Generator\nMonte Carlo] -->|Synthetic training data| G
```

### Component Layers

| Layer | Module | Responsibility |
|---|---|---|
| API | `api/routes.py` | HTTP endpoints, file upload, user notification |
| Hook | `hooks/sample_upload_hook.py` | Event dispatch on upload, depth check, audit logging |
| Ingestion | `ingestion/gcms_ingestor.py` | CSV parsing, column validation, schema matching |
| Normalisation | `normalisation/voc_normaliser.py` | Per-lab calibration factor application, ppb conversion |
| Atlas | `atlas/baseline_lookup.py` | Demographic stratum lookup, z-score computation |
| Classification | `classifier/ipf_classifier.py` | Risk score + CI computation, deterministic inference |
| Report | `report/clinical_report_builder.py` | Dual-audience report assembly, PDF + JSON rendering |
| Schema | `schema/biomarker_schema.py` | Schema loading, validation, pathway annotation lookup |
| Cohort | `cohort/cohort_generator.py` | Monte Carlo synthetic cohort generation |
| Audit | `audit/audit_log.py` | Append-only structured event log |

---

## Components and Interfaces

### 1. GCMSIngestor

Responsible for parsing the uploaded CSV and producing a validated `RawSample`.

```python
class GCMSIngestor:
    def ingest(self, file_path: str, schema: BiomarkerSchema) -> IngestResult:
        """
        Parse CSV, validate required columns, match compound names against schema.
        Returns IngestResult containing RawSample and list of warnings/errors.
        """

class IngestResult:
    sample: Optional[RawSample]
    errors: list[IngestError]       # missing columns, halts pipeline
    warnings: list[IngestWarning]   # unrecognised compounds, excluded but continue
```

Required CSV columns: `sample_id`, `compound_name`, `retention_time`, `peak_area`.

### 2. VOCNormaliser

Applies per-laboratory calibration factors and converts peak areas to ppb concentrations.

```python
class VOCNormaliser:
    def normalise(
        self,
        raw_sample: RawSample,
        lab_registry: LabRegistry,
        audit_log: AuditLog,
    ) -> NormalisationResult:
        """
        Retrieve calibration baseline for lab_id.
        Apply calibration factor to each peak area.
        Record factor, lab_id, and timestamp in audit log.
        Returns NormalisedProfile in ppb units.
        """
```

### 3. BaselineLookup (VOC Atlas)

Queries the VOC Atlas for the matching demographic stratum and computes z-scores.

```python
class BaselineLookup:
    def lookup(
        self,
        profile: NormalisedProfile,
        demographics: PatientDemographics,
        audit_log: AuditLog,
    ) -> AtlasResult:
        """
        Match stratum by age_band, sex, smoking_status.
        Fall back to nearest stratum if exact match absent; record fallback in audit log.
        Compute z-score per compound: (concentration - baseline_mean) / baseline_std.
        """
```

### 4. IPFClassifier

Scores the normalised VOC profile and returns a risk score with confidence interval.

```python
class IPFClassifier:
    model_version: str

    def predict(self, profile: NormalisedProfile) -> ClassifierResult:
        """
        Accept 20-compound normalised profile.
        Return risk_score in [0.0, 1.0] and 95% CI.
        Flag missing compounds; return degraded-confidence score if any missing.
        Deterministic: same input always produces same output.
        """
```

The classifier is a scikit-learn `RandomForestClassifier` with `random_state` fixed. The model is serialised with `joblib` and loaded at startup. The `model_version` string is embedded in every `ClassifierResult`.

### 5. ClinicalReportBuilder

Assembles the dual-audience Clinical Report from all upstream results.

```python
class ClinicalReportBuilder:
    def build(
        self,
        ingest_result: IngestResult,
        normalised_profile: NormalisedProfile,
        atlas_result: AtlasResult,
        classifier_result: ClassifierResult,
        schema: BiomarkerSchema,
    ) -> ClinicalReport:
        """
        Assemble Pulmonologist_Report and GP_Flag.
        Apply GP_Flag threshold logic (>= 0.7 → HRCT referral).
        Apply lipid peroxidation annotation logic.
        """
```

### 6. CohortGenerator

Monte Carlo synthetic cohort generator for classifier training data.

```python
class CohortGenerator:
    def generate(
        self,
        config: CohortConfig,
        n: int,
        seed: int,
    ) -> CohortResult:
        """
        Sample concentrations from N(mean, std) per compound per cohort label.
        Record seed in output metadata.
        Raise ConfigurationError if any std <= 0.
        """
```

### 7. BiomarkerSchema

Loads and validates `biomarker_schema.json`; provides compound lookups and pathway annotations.

```python
class BiomarkerSchema:
    def load(self, path: str) -> None: ...
    def validate(self) -> ValidationResult: ...
    def get_compound(self, name: str) -> Optional[CompoundDefinition]: ...
    def get_pathway_annotation(self, name: str) -> Optional[str]: ...
    def is_lipid_peroxidation_panel(self, name: str) -> bool: ...
```

### 8. SampleUploadHook

Event handler that fires on file upload, checks sample depth, and dispatches the pipeline.

```python
class SampleUploadHook:
    def on_upload(self, event: UploadEvent) -> HookResult:
        """
        Log upload event (file_name, user_id, timestamp).
        Check sample_fraction_depth >= config.min_depth_threshold.
        If below threshold: flag as insufficient, notify user, halt.
        Else: invoke normalisation pipeline within 5 seconds.
        Notify user on pipeline completion.
        """
```

### 9. AuditLog

Append-only structured event log.

```python
class AuditLog:
    def record(self, event: AuditEvent) -> None: ...
    def query(self, sample_id: str) -> list[AuditEvent]: ...
```

---

## Data Models

All models are defined as Pydantic `BaseModel` instances to enable JSON serialisation/deserialisation with schema validation.

### RawSample

```python
class RawCompoundRow(BaseModel):
    compound_name: str
    retention_time: float
    peak_area: float

class RawSample(BaseModel):
    sample_id: str
    lab_id: str
    upload_timestamp: datetime
    rows: list[RawCompoundRow]
```

### NormalisedProfile

```python
class NormalisedCompound(BaseModel):
    compound_name: str
    concentration_ppb: float
    calibration_factor: float
    unit: str = "ppb"

class NormalisedProfile(BaseModel):
    sample_id: str
    lab_id: str
    normalisation_timestamp: datetime
    compounds: list[NormalisedCompound]
```

### AtlasResult

```python
class CompoundZScore(BaseModel):
    compound_name: str
    z_score: float
    baseline_mean: float
    baseline_std: float
    stratum_id: str
    direction: Literal["elevated", "within-range", "reduced"]

class AtlasResult(BaseModel):
    sample_id: str
    matched_stratum: str
    fallback_used: bool
    z_scores: list[CompoundZScore]
```

### ClassifierResult

```python
class ClassifierResult(BaseModel):
    sample_id: str
    model_version: str
    risk_score: float          # [0.0, 1.0]
    confidence_interval_95: tuple[float, float]
    missing_compounds: list[str]
    degraded_confidence: bool
    inference_timestamp: datetime
```

### ClinicalReport

```python
class LipidPeroxidationEntry(BaseModel):
    compound_name: str
    concentration_ppb: float
    z_score: float
    direction: Literal["elevated", "within-range", "reduced"]

class PulmonologistReport(BaseModel):
    sample_id: str
    submission_timestamp: datetime
    lab_id: str
    model_version: str
    compounds: list[CompoundZScore]
    lipid_peroxidation_panel: list[LipidPeroxidationEntry]
    lipid_peroxidation_annotation: Optional[str]
    risk_score: float
    confidence_interval_95: tuple[float, float]
    completeness_warnings: list[str]
    data_gap_warnings: list[str]

class GPFlag(BaseModel):
    text: str                  # exactly one sentence
    threshold_met: bool        # True if risk_score >= 0.7

class ClinicalReport(BaseModel):
    report_id: str
    sample_id: str
    generated_at: datetime
    pulmonologist_report: PulmonologistReport
    gp_flag: GPFlag
```

### CompoundDefinition (Biomarker Schema)

```python
class CompoundDefinition(BaseModel):
    compound_name: str
    cas_number: Optional[str]
    expected_direction: Literal["elevated", "reduced", "unchanged"]
    pathway_annotation: str
    unit: str
    literature_source: str
```

### CohortConfig

```python
class CompoundStats(BaseModel):
    compound_name: str
    ipf_mean: float
    ipf_std: float
    healthy_mean: float
    healthy_std: float

class CohortConfig(BaseModel):
    compounds: list[CompoundStats]
    literature_sources: list[str]
```

### PatientDemographics

```python
class PatientDemographics(BaseModel):
    age: int
    sex: Literal["male", "female", "not-specified"]
    smoking_status: Literal["never", "former", "current"]
```

### AuditEvent

```python
class AuditEvent(BaseModel):
    event_type: str
    sample_id: Optional[str]
    timestamp: datetime
    payload: dict[str, Any]
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: VOC Profile JSON Round-Trip

*For any* valid `NormalisedProfile`, serialising it to JSON and deserialising it SHALL produce a profile with identical compound names, concentration values, and units.

**Validates: Requirements 3.6**

---

### Property 2: Classifier Determinism

*For any* valid normalised VOC profile, submitting the same profile to the Classifier twice SHALL produce identical risk scores and confidence intervals.

**Validates: Requirements 5.6**

---

### Property 3: Cohort Statistical Convergence

*For any* valid `CohortConfig` and cohort size N ≥ 30, generating a cohort of size N and computing the per-compound sample mean SHALL produce a value within 3 standard errors of the configured population mean (i.e., `|sample_mean - population_mean| ≤ 3 * (std / sqrt(N))`).

**Validates: Requirements 6.7**

---

### Property 4: Clinical Report JSON Round-Trip

*For any* valid `ClinicalReport`, serialising it to JSON and deserialising it SHALL produce a report with identical risk score, GP_Flag text, and per-compound values.

**Validates: Requirements 7.8**

---

### Property 5: GP Flag Threshold Consistency

*For any* valid `ClassifierResult`, the generated `GPFlag` SHALL satisfy: if `risk_score >= 0.7` then `GPFlag.text` begins with "This breath pattern is consistent with" and `GPFlag.threshold_met` is `True`; if `risk_score < 0.7` then `GPFlag.text` begins with "This breath pattern does not suggest" and `GPFlag.threshold_met` is `False`. In both cases the text SHALL consist of exactly one sentence.

**Validates: Requirements 7.3, 7.4, 7.5**

---

### Property 6: Z-Score Computation Correctness

*For any* normalised compound concentration, baseline mean, and baseline standard deviation (std > 0), the computed z-score SHALL equal `(concentration - mean) / std` to floating-point precision.

**Validates: Requirements 3.4**

---

### Property 7: Lipid Peroxidation Annotation Consistency

*For any* `AtlasResult`, the `PulmonologistReport.lipid_peroxidation_annotation` SHALL equal "Consistent with active lipid peroxidation — alveolar origin suspected" if and only if both the Hexanal z-score and the Nonanal z-score exceed 1.5.

**Validates: Requirements 4.3**

---

### Property 8: Normalised Profile Completeness and Units

*For any* valid `RawSample` where all 20 VOC_Panel compounds are present and a calibration baseline exists for the submitting laboratory, the `NormalisedProfile` produced by the `VOCNormaliser` SHALL contain exactly 20 `NormalisedCompound` entries — one per VOC_Panel compound — and every entry SHALL have `unit = "ppb"`.

**Validates: Requirements 2.4**

---

### Property 9: Classifier Risk Score Range Invariant

*For any* valid normalised VOC profile (complete or degraded), the Classifier SHALL return a `risk_score` in the closed interval `[0.0, 1.0]`.

**Validates: Requirements 5.1**

---

### Property 10: Degraded Confidence on Missing Compounds

*For any* normalised VOC profile missing one or more VOC_Panel compounds, the `ClassifierResult` SHALL have `degraded_confidence = True`, the `missing_compounds` list SHALL contain exactly the names of the absent compounds, and the `ClinicalReport` SHALL contain a completeness warning.

**Validates: Requirements 5.3**

---

### Property 11: Cohort Size Invariant

*For any* valid `CohortConfig` and cohort size N ≥ 1, the `CohortGenerator` SHALL produce a CSV with exactly N rows labelled "IPF" and exactly N rows labelled "healthy", for a total of 2N patient rows.

**Validates: Requirements 6.4**

---

### Property 12: Cohort Seed Reproducibility

*For any* valid `CohortConfig`, cohort size N, and random seed S, running the `CohortGenerator` twice with the same seed SHALL produce byte-identical output CSVs, and the seed S SHALL appear in the output CSV metadata.

**Validates: Requirements 6.6**

---

### Property 13: Schema Validation Rejects Incomplete Compounds

*For any* proposed VOC_Panel compound definition, the `BiomarkerSchema` validator SHALL accept the definition if and only if all six required fields (`compound_name`, `cas_number`, `expected_direction`, `pathway_annotation`, `unit`, `literature_source`) are present and non-empty. Any definition missing one or more required fields SHALL be rejected with a structured validation error identifying the missing fields.

**Validates: Requirements 9.3, 9.5**

---

### Property 14: Audit Log Completeness on Upload

*For any* upload event (valid or invalid depth), the `SampleUploadHook` SHALL write an audit log entry containing the `file_name`, `user_id`, and `hook_invocation_timestamp` fields.

**Validates: Requirements 8.4**

---

### Property 15: Pulmonologist Report Field Completeness

*For any* successfully classified breath sample, the `PulmonologistReport` SHALL contain all of the following for every compound in the VOC_Panel: `compound_name`, `concentration_ppb`, `z_score`, `baseline_mean`, `baseline_std`, `stratum_id`, and `pathway_annotation`. The report SHALL also contain `sample_id`, `submission_timestamp`, `lab_id`, `model_version`, `risk_score`, `confidence_interval_95`, and lists for `completeness_warnings` and `data_gap_warnings`.

**Validates: Requirements 3.5, 7.2, 5.5**

---

## Error Handling

### Ingestion Errors

| Condition | Behaviour |
|---|---|
| Missing required CSV column | Return `IngestError` with column name; halt pipeline |
| Unrecognised compound name | Log warning; exclude compound; continue |
| File exceeds 500 rows | Accept and process; log row count |
| File not CSV | Return `IngestError`; halt pipeline |

### Normalisation Errors

| Condition | Behaviour |
|---|---|
| No calibration baseline for lab | Return `NormalisationError` identifying lab as uncalibrated; halt classification |
| Calibration factor is zero or negative | Return `NormalisationError`; halt |

### Atlas Errors

| Condition | Behaviour |
|---|---|
| Exact demographic stratum absent | Fall back to nearest stratum; record fallback in audit log; annotate report with data-gap warning |
| No stratum available at all | Return `AtlasError`; halt classification |

### Classifier Errors

| Condition | Behaviour |
|---|---|
| One or more VOC_Panel compounds missing | Return degraded-confidence score; flag missing compounds; annotate report with completeness warning |
| Model file not found at startup | Raise `ModelLoadError`; service fails to start |

### Cohort Generator Errors

| Condition | Behaviour |
|---|---|
| Published std ≤ 0 for any compound | Raise `ConfigurationError` identifying compound; halt execution |
| Config file missing or malformed | Raise `ConfigurationError`; halt execution |

### Schema Errors

| Condition | Behaviour |
|---|---|
| VOC_Panel update missing required fields | Reject update; return structured validation error |
| Schema file fails JSON Schema draft validation | Return structured validation error; reject change |

### Hook Errors

| Condition | Behaviour |
|---|---|
| Sample fraction depth below threshold | Flag sample as insufficient; notify user with measured depth and required minimum; halt pipeline |
| Pipeline does not complete within 60 s | Log timeout; notify user; mark sample as failed |

### General Error Response Format

All API errors return a structured JSON body:

```json
{
  "error_code": "MISSING_COLUMN",
  "message": "Required column 'peak_area' is absent from the uploaded file.",
  "details": { "column": "peak_area" }
}
```

---

## Testing Strategy

### Dual Testing Approach

Unit tests cover specific examples, edge cases, and error conditions. Property-based tests (using [Hypothesis](https://hypothesis.readthedocs.io/)) verify universal properties across randomly generated inputs. Both are required for comprehensive coverage.

### Property-Based Testing

The property-based testing library is **Hypothesis** (Python). Each property test is configured to run a minimum of 100 iterations.

Each test is tagged with a comment in the format:
`# Feature: pulmo-breath, Property {N}: {property_text}`

| Property | Test Module | Hypothesis Strategy |
|---|---|---|
| P1: VOC Profile JSON Round-Trip | `tests/test_normaliser_roundtrip.py` | `st.builds(NormalisedProfile, ...)` |
| P2: Classifier Determinism | `tests/test_classifier_determinism.py` | `st.builds(NormalisedProfile, ...)` |
| P3: Cohort Statistical Convergence | `tests/test_cohort_convergence.py` | `st.integers(min_value=30, max_value=500)` |
| P4: Clinical Report JSON Round-Trip | `tests/test_report_roundtrip.py` | `st.builds(ClinicalReport, ...)` |
| P5: GP Flag Threshold Consistency | `tests/test_gp_flag_threshold.py` | `st.floats(min_value=0.0, max_value=1.0)` |
| P6: Z-Score Computation Correctness | `tests/test_zscore.py` | `st.floats(allow_nan=False, allow_infinity=False)` |
| P7: Lipid Peroxidation Annotation | `tests/test_lipid_annotation.py` | `st.builds(AtlasResult, ...)` |
| P8: Normalised Profile Completeness | `tests/test_normaliser_completeness.py` | `st.builds(RawSample, ...)` |
| P9: Classifier Risk Score Range | `tests/test_classifier_range.py` | `st.builds(NormalisedProfile, ...)` |
| P10: Degraded Confidence | `tests/test_classifier_degraded.py` | `st.sets(st.sampled_from(VOC_PANEL), min_size=1)` |
| P11: Cohort Size Invariant | `tests/test_cohort_size.py` | `st.integers(min_value=1, max_value=1000)` |
| P12: Cohort Seed Reproducibility | `tests/test_cohort_seed.py` | `st.integers(min_value=0)` |
| P13: Schema Validation | `tests/test_schema_validation.py` | `st.builds(CompoundDefinition, ...)` with missing fields |
| P14: Audit Log Completeness | `tests/test_audit_log.py` | `st.builds(UploadEvent, ...)` |
| P15: Pulmonologist Report Completeness | `tests/test_report_completeness.py` | `st.builds(ClinicalReport, ...)` |

### Unit Tests

Unit tests focus on:

- **Ingestion**: missing column detection, unrecognised compound exclusion, valid CSV parsing.
- **Normalisation**: calibration factor application, uncalibrated lab rejection, ppb unit output.
- **Atlas**: exact stratum match, fallback stratum selection, z-score formula correctness.
- **Classifier**: degraded-confidence path (missing compounds), model version embedding.
- **Report**: GP_Flag sentence format, lipid peroxidation section presence, dual-format output.
- **Cohort Generator**: zero-std error, seed recording, exact N IPF + N healthy rows.
- **Schema**: required-field validation, JSON Schema draft conformance.
- **Hook**: depth threshold enforcement, audit log entries, user notification trigger.

### Integration Tests

- End-to-end pipeline: upload CSV → Clinical Report (PDF + JSON) within 60 s.
- Laboratory registry: calibration baseline retrieval from SQLite.
- VOC Atlas: stratum query and fallback from SQLite.
- Audit log: all pipeline events recorded and queryable by sample ID.

### Performance Tests

- Single sample file with 500 compound rows processed within 30 s (Requirement 1.6).
- Classifier returns result within 5 s of profile submission (Requirement 5.2).
- Full Clinical Report generated within 60 s of validated normalised profile (Requirement 7.7).
- Hook invokes normalisation pipeline within 5 s of upload (Requirement 8.1).

### UI Tests

- Dual-panel layout renders without horizontal scroll at 1024 px width.
- GP_Flag displayed prominently at top of right panel.
- Compound row selection in left panel highlights corresponding z-score row in right panel.
- Colour-coded badges present for each compound (elevated / within-range / reduced).
- WCAG 2.1 Level AA colour contrast verified with automated tooling (axe-core); full validation requires manual testing with assistive technologies and expert accessibility review.
