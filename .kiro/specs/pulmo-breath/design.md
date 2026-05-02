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
- **MCP Knowledge Bridge**: the VOC Atlas is exposed as a local MCP server so the agent and hooks can query population baselines through a standardised tool interface, demonstrating the architectural pattern for future live Owlstone Atlas integration.

---

## Architecture

The platform follows a layered pipeline architecture. Each layer has a single responsibility and communicates through well-defined data contracts (Pydantic models).

```mermaid
flowchart TD
    A[Lab Technician / GP / Pulmonologist] -->|Upload GC-MS CSV| B[API Layer\nFastAPI]
    B --> C[Sample Upload Hook\nEvent Dispatcher]
    C --> D[Ingestion & Validation\nGCMSIngestor]
    D --> E[Normaliser\nVOCNormaliser]
    E --> F[BaselineLookup\nAtlas Client]
    F -->|MCP tool call| MCP[VOC Atlas MCP Server\nmcp/voc_atlas_server.py]
    MCP -->|query_baseline\nquery_stratum\nlist_compounds| O[VOC Atlas\nSQLite / JSON]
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
    P[Cohort Generator\nMonte Carlo] -->|Synthetic training data| G
    AGENT[Kiro Agent / Hooks] -->|MCP tool calls| MCP
```

### Component Layers

| Layer | Module | Responsibility |
|---|---|---|
| API | `api/routes.py` | HTTP endpoints, file upload, user notification |
| Hook | `hooks/sample_upload_hook.py` | Event dispatch on upload, depth check, audit logging |
| Ingestion | `ingestion/gcms_ingestor.py` | CSV parsing, column validation, schema matching |
| Normalisation | `normalisation/voc_normaliser.py` | Per-lab calibration factor application, ppb conversion |
| **MCP Server** | **`mcp/voc_atlas_server.py`** | **Exposes VOC Atlas as MCP tools; queryable by agent, hooks, and BaselineLookup** |
| Atlas Client | `atlas/baseline_lookup.py` | Calls MCP tools to retrieve stratum baselines; computes z-scores |
| Classification | `classifier/ipf_classifier.py` | Risk score + CI computation, deterministic inference |
| Report | `report/clinical_report_builder.py` | Dual-audience report assembly, PDF + JSON rendering |
| Schema | `schema/biomarker_schema.py` | Schema loading, validation, pathway annotation lookup |
| Cohort | `cohort/cohort_generator.py` | Monte Carlo synthetic cohort generation |
| Audit | `audit/audit_log.py` | Append-only structured event log |
| **Screening** | **`screening/screening_service.py`** | **GP-facing eligibility checklist evaluation and referral order generation** |
| **Turnaround** | **`turnaround/turnaround_tracker.py`** | **SLA timestamp tracking, breach detection, and dashboard aggregation** |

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

### 3. VOC Atlas MCP Server

The VOC Atlas is exposed as a **local MCP server** (`mcp/voc_atlas_server.py`) using the `fastmcp` library. This is the Knowledge Bridge — it sits between the SQLite/JSON atlas data and any consumer (the `BaselineLookup` component, the Kiro agent, and agent hooks). It demonstrates the architectural pattern for future live Owlstone VOC Atlas integration without requiring access to the proprietary API.

The server is registered in `.kiro/settings/mcp.json` so Kiro can call its tools directly during agent-driven analysis.

**MCP Tools exposed:**

```python
@mcp.tool()
def query_baseline(
    compound_name: str,
    age_band: str,          # e.g. "40-49", "50-59"
    sex: str,               # "male" | "female" | "not-specified"
    smoking_status: str,    # "never" | "former" | "current"
) -> BaselineResult:
    """
    Return the healthy-population baseline (mean, std, stratum_id) for a single
    compound in the specified demographic stratum.
    Falls back to nearest stratum if exact match absent; records fallback in result.
    """

@mcp.tool()
def query_profile_zscores(
    compounds: list[dict],  # [{"compound_name": str, "concentration_ppb": float}, ...]
    age_band: str,
    sex: str,
    smoking_status: str,
) -> list[CompoundZScore]:
    """
    Batch z-score computation for a full normalised VOC profile against the atlas.
    Returns one CompoundZScore per compound, including direction annotation.
    """

@mcp.tool()
def list_compounds() -> list[str]:
    """
    Return the list of all compound names present in the VOC Atlas.
    Used by the agent to verify atlas coverage against the VOC_Panel.
    """

@mcp.tool()
def get_atlas_metadata() -> AtlasMetadata:
    """
    Return atlas version, source whitepaper references, available strata,
    and last-updated timestamp.
    """
```

**MCP configuration** (`.kiro/settings/mcp.json`):

```json
{
  "mcpServers": {
    "voc-atlas": {
      "command": "uvx",
      "args": ["python", "mcp/voc_atlas_server.py"],
      "env": {
        "VOC_ATLAS_DB_PATH": "data/voc_atlas.db",
        "FASTMCP_LOG_LEVEL": "ERROR"
      },
      "disabled": false,
      "autoApprove": ["query_baseline", "query_profile_zscores", "list_compounds", "get_atlas_metadata"]
    }
  }
}
```

**Atlas data model** (SQLite schema):

```sql
CREATE TABLE atlas_baselines (
    id            INTEGER PRIMARY KEY,
    compound_name TEXT NOT NULL,
    age_band      TEXT NOT NULL,   -- "40-49", "50-59", etc.
    sex           TEXT NOT NULL,   -- "male", "female", "not-specified"
    smoking_status TEXT NOT NULL,  -- "never", "former", "current"
    mean_ppb      REAL NOT NULL,
    std_ppb       REAL NOT NULL,
    source_ref    TEXT NOT NULL,   -- whitepaper citation
    stratum_id    TEXT NOT NULL    -- composite key string for audit logging
);
```

The atlas is seeded from public Owlstone whitepapers and Journal of Breath Research population data. It is **not** a live connection to Owlstone's proprietary Atlas — it is a local knowledge base that proves the architectural pattern works end-to-end.

---

### 4. BaselineLookup (Atlas Client)

Queries the VOC Atlas **via MCP tool calls** (not direct SQLite) and computes z-scores. This decouples the pipeline from the storage layer — swapping the local atlas for a live Owlstone connection in future requires only updating the MCP server, not the client.

```python
class BaselineLookup:
    def __init__(self, mcp_client: MCPClient):
        self.mcp = mcp_client  # connects to voc-atlas MCP server

    def lookup(
        self,
        profile: NormalisedProfile,
        demographics: PatientDemographics,
        audit_log: AuditLog,
    ) -> AtlasResult:
        """
        Calls mcp.query_profile_zscores() with the full normalised profile
        and patient demographics.
        Records fallback usage and stratum match in audit log.
        Returns AtlasResult with z-scores, directions, and stratum metadata.
        """
```

### 5. IPFClassifier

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

### 6. ClinicalReportBuilder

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

### 7. CohortGenerator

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

### 8. BiomarkerSchema

Loads and validates `biomarker_schema.json`; provides compound lookups and pathway annotations.

```python
class BiomarkerSchema:
    def load(self, path: str) -> None: ...
    def validate(self) -> ValidationResult: ...
    def get_compound(self, name: str) -> Optional[CompoundDefinition]: ...
    def get_pathway_annotation(self, name: str) -> Optional[str]: ...
    def is_lipid_peroxidation_panel(self, name: str) -> bool: ...
```

### 9. SampleUploadHook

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

### 10. AuditLog

Append-only structured event log.

```python
class AuditLog:
    def record(self, event: AuditEvent) -> None: ...
    def query(self, sample_id: str) -> list[AuditEvent]: ...
```

---

### 11. ScreeningService

Evaluates the GP-facing eligibility checklist and generates a `ReferralOrder` when all criteria are met. Designed to be completable in under 2 minutes with no more than 8 input fields.

```python
class ScreeningService:
    def evaluate(
        self,
        checklist: ScreeningChecklist,
        audit_log: AuditLog,
    ) -> ScreeningResult:
        """
        Evaluate all four eligibility criteria:
          1. age >= 40
          2. smoking_history is True OR occupational_exposure is True
          3. symptom_duration_months >= 3
          4. alternative_diagnosis_confirmed is False
        If all criteria met: generate ReferralOrder, log checklist event, return result with order.
        If any criterion fails: return result with failed_criteria list, no order generated.
        Always records checklist completion in audit log regardless of outcome.
        """

    def create_referral_order(
        self,
        checklist: ScreeningChecklist,
        urgency: Literal["standard", "urgent"],
    ) -> ReferralOrder:
        """
        Build a pre-populated ReferralOrder from checklist data.
        Notify laboratory within 60 seconds via notification service.
        """
```

### 12. TurnaroundTracker

Records `sample_collection_timestamp` and `report_delivery_timestamp` per sample, computes turnaround duration, enforces SLA thresholds, and exposes a 30-day dashboard aggregation.

```python
class TurnaroundTracker:
    def record_collection(self, sample_id: str, collected_at: datetime) -> None:
        """Persist sample_collection_timestamp for sample_id."""

    def record_delivery(self, sample_id: str, delivered_at: datetime) -> None:
        """
        Persist report_delivery_timestamp.
        Compute turnaround = delivered_at - collected_at.
        Check against SLA threshold (standard: 24 h, urgent: 4 h).
        If breached: emit SLABreachEvent to notification service and audit log.
        """

    def get_turnaround(self, sample_id: str) -> TurnaroundRecord:
        """Return the full TurnaroundRecord for a sample."""

    def get_dashboard(self, days: int = 30) -> TurnaroundDashboard:
        """
        Aggregate over the preceding `days` days:
          - median_turnaround_hours
          - p95_turnaround_hours
          - sla_breach_count
          - breach_rate_pct
        """
```

SLA thresholds are read from platform configuration:
- `standard_sla_hours: int = 24`
- `urgent_sla_hours: int = 4`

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

### ScreeningChecklist and ReferralOrder

```python
class ScreeningChecklist(BaseModel):
    patient_id: str
    gp_id: str
    lab_id: str
    age: int
    smoking_history: bool           # ever-smoker
    occupational_exposure: bool     # occupational dust/fume exposure
    symptom_duration_months: int    # unexplained breathlessness or dry cough
    alternative_diagnosis_confirmed: bool  # COPD / asthma / heart failure confirmed
    urgency: Literal["standard", "urgent"] = "standard"
    checklist_timestamp: datetime = Field(default_factory=datetime.utcnow)

class ScreeningResult(BaseModel):
    checklist: ScreeningChecklist
    eligible: bool
    failed_criteria: list[str]      # empty if eligible
    referral_order: Optional["ReferralOrder"] = None

class ReferralOrder(BaseModel):
    order_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    patient_id: str
    gp_id: str
    lab_id: str
    urgency: Literal["standard", "urgent"]
    created_at: datetime = Field(default_factory=datetime.utcnow)
    status: Literal["pending", "accepted", "rejected"] = "pending"
```

---

### TurnaroundRecord and TurnaroundDashboard

```python
class TurnaroundRecord(BaseModel):
    sample_id: str
    urgency: Literal["standard", "urgent"]
    sample_collection_timestamp: datetime
    report_delivery_timestamp: Optional[datetime] = None
    turnaround_hours: Optional[float] = None   # None until delivery recorded
    sla_threshold_hours: int                   # 24 or 4
    sla_breached: bool = False

class SLABreachEvent(BaseModel):
    sample_id: str
    urgency: Literal["standard", "urgent"]
    elapsed_hours: float
    sla_threshold_hours: int
    detected_at: datetime = Field(default_factory=datetime.utcnow)

class TurnaroundDashboard(BaseModel):
    period_days: int
    median_turnaround_hours: float
    p95_turnaround_hours: float
    sla_breach_count: int
    breach_rate_pct: float
    generated_at: datetime = Field(default_factory=datetime.utcnow)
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

### Property 16: MCP Atlas Round-Trip Consistency

*For any* compound in the VOC_Panel and any valid demographic stratum, calling `query_baseline` via the MCP server and then calling `query_profile_zscores` with a concentration equal to the returned `mean_ppb` SHALL produce a z-score of exactly 0.0 (within floating-point tolerance).

**Validates: Requirements 3.2, 3.4 — confirms MCP tool outputs are internally consistent with the z-score formula**

---

### Property 17: Screening Eligibility Determinism

*For any* `ScreeningChecklist`, evaluating the checklist twice with identical inputs SHALL produce identical `eligible` and `failed_criteria` outputs.

**Validates: Requirements 11.2, 11.3**

---

### Property 18: Turnaround Duration Non-Negativity

*For any* `TurnaroundRecord` where both `sample_collection_timestamp` and `report_delivery_timestamp` are recorded, the computed `turnaround_hours` SHALL be ≥ 0.0.

**Validates: Requirements 12.8**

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

### Screening Errors

| Condition | Behaviour |
|---|---|
| One or more eligibility criteria not met | Return `ScreeningResult` with `eligible=False` and `failed_criteria` list; do not generate `ReferralOrder` |
| Patient age < 40 | Include `"age"` in `failed_criteria` |
| No smoking history and no occupational exposure | Include `"smoking_or_exposure"` in `failed_criteria` |
| Symptom duration < 3 months | Include `"symptom_duration"` in `failed_criteria` |
| Alternative diagnosis confirmed | Include `"alternative_diagnosis"` in `failed_criteria` |

### Turnaround Errors

| Condition | Behaviour |
|---|---|
| `report_delivery_timestamp` before `sample_collection_timestamp` | Reject with `TurnaroundError`; do not persist negative duration |
| SLA threshold breached | Emit `SLABreachEvent`; alert operator and laboratory; record in audit log |
| `sample_collection_timestamp` missing at delivery time | Log warning; record delivery timestamp; mark turnaround as uncomputable |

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
| P16: MCP Atlas Round-Trip Consistency | `tests/test_mcp_atlas_roundtrip.py` | `st.sampled_from(VOC_PANEL)` × `st.builds(PatientDemographics, ...)` |
| P17: Screening Eligibility Determinism | `tests/test_screening_determinism.py` | `st.builds(ScreeningChecklist, ...)` |
| P18: Turnaround Duration Non-Negativity | `tests/test_turnaround_nonneg.py` | `st.datetimes()` pairs where delivery ≥ collection |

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
- **Screening**: eligibility criteria evaluation, referral order generation, failed-criteria reporting, audit log entries.
- **Turnaround**: timestamp recording, duration computation, SLA breach detection, dashboard aggregation.

### Integration Tests

- End-to-end pipeline: upload CSV → Clinical Report (PDF + JSON) within 60 s.
- **MCP server**: `query_baseline` returns correct mean/std for a known compound/stratum pair from the seeded atlas.
- **MCP server**: `query_profile_zscores` returns a z-score list matching manual calculation for a synthetic profile.
- **MCP server**: `list_compounds` returns all 20 VOC_Panel compounds.
- **MCP server**: `get_atlas_metadata` returns version, source references, and available strata.
- **MCP fallback**: querying an absent stratum returns the nearest available stratum and sets `fallback_used = True`.
- Laboratory registry: calibration baseline retrieval from SQLite.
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
