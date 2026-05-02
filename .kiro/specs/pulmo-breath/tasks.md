# Implementation Plan: PulmoBreath

## Overview

Implement the PulmoBreath IPF diagnosis-support platform as a Python/FastAPI backend with a React/TypeScript frontend. The pipeline is built incrementally: schema and data layer first, then each processing stage (ingestion → normalisation → atlas → classification → report), then the API and hook layer, then the frontend. Property-based tests (Hypothesis) are placed immediately after the component they validate to catch regressions early.

---

## Tasks

- [x] 1. Biomarker Schema and pathway steering document
  - Validate and extend `data/biomarker_schema.json` so every VOC_Panel compound has all six required fields: `compound_name`, `cas_number`, `expected_direction`, `pathway_annotation`, `unit`, `literature_source`
  - Confirm Hexanal and Nonanal carry `pathway_annotation: "lipid peroxidation — saturated aldehyde"`
  - Validate the file against JSON Schema draft-07 using `jsonschema`
  - Update `pathway_logic.md` at the repo root to describe the lipid peroxidation mechanism linking Hexanal/Nonanal elevation to alveolar fibrosis, referencing the schema entries
  - Implement `pulmobreath/schema/biomarker_schema.py`: `BiomarkerSchema.load()`, `validate()`, `get_compound()`, `get_pathway_annotation()`, `is_lipid_peroxidation_panel()`
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 4.1, 4.4_

  - [x] 1.1 Write property test for schema validation (Property 13)
    - **Property 13: Schema Validation Rejects Incomplete Compounds**
    - Use `st.builds(CompoundDefinition, ...)` with randomly omitted required fields; assert validator accepts complete definitions and rejects any with missing/empty fields, returning a structured error
    - **Validates: Requirements 9.3, 9.5**

- [x] 2. VOC Atlas SQLite database and seed script
  - Create `mcp/seed_atlas.py`: read population baseline data (mean_ppb, std_ppb per compound × age_band × sex × smoking_status) from `data/biomarker_metadata.json` and insert into `data/voc_atlas.db` using the `atlas_baselines` schema defined in the design
  - Ensure all 20 VOC_Panel compounds are present across at least the strata: age bands 40-49, 50-59, 60-69; sex male/female/not-specified; smoking never/former/current
  - Add a `pytest` fixture that creates an in-memory SQLite atlas for tests
  - _Requirements: 3.1, 3.2_

- [x] 3. VOC Atlas MCP Server
  - Create `mcp/voc_atlas_server.py` using `fastmcp`; implement all four tools: `query_baseline`, `query_profile_zscores`, `list_compounds`, `get_atlas_metadata`
  - `query_baseline`: exact stratum match first; fall back to nearest stratum (minimise Hamming distance on age_band/sex/smoking_status); set `fallback_used = True` and record reason in result
  - `query_profile_zscores`: call `query_baseline` per compound, compute `z = (concentration - mean) / std`, return `CompoundZScore` list with `direction` annotation
  - `list_compounds`: return distinct compound names from `atlas_baselines`
  - `get_atlas_metadata`: return atlas version, source references, available strata count, last-updated timestamp
  - Write `.kiro/settings/mcp.json` with the `voc-atlas` server entry as specified in the design (command, args, env, autoApprove)
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 3.1 Write integration tests for MCP server tools
    - Test `query_baseline` returns correct mean/std for a known compound/stratum pair from the seeded atlas
    - Test `query_profile_zscores` z-scores match manual calculation for a synthetic profile
    - Test `list_compounds` returns all 20 VOC_Panel compound names
    - Test `get_atlas_metadata` returns version, source references, and available strata
    - Test fallback: querying an absent stratum returns nearest stratum and sets `fallback_used = True`
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 3.2 Write property test for MCP Atlas round-trip consistency (Property 16)
    - **Property 16: MCP Atlas Round-Trip Consistency**
    - Use `st.sampled_from(VOC_PANEL)` × `st.builds(PatientDemographics, ...)` to generate compound/stratum pairs; call `query_baseline`, then call `query_profile_zscores` with `concentration_ppb = mean_ppb`; assert returned z-score is 0.0 within floating-point tolerance
    - **Validates: Requirements 3.2, 3.4**

- [x] 4. Pydantic data models
  - Implement all Pydantic models in `pulmobreath/models.py`: `RawCompoundRow`, `RawSample`, `NormalisedCompound`, `NormalisedProfile`, `CompoundZScore`, `AtlasResult`, `ClassifierResult`, `LipidPeroxidationEntry`, `PulmonologistReport`, `GPFlag`, `ClinicalReport`, `CompoundDefinition`, `CompoundStats`, `CohortConfig`, `PatientDemographics`, `AuditEvent`, `UploadEvent`, `HookResult`, `IngestResult`, `IngestError`, `IngestWarning`, `NormalisationResult`
  - Ensure all models derive from `pydantic.BaseModel` and use strict field types matching the design
  - _Requirements: 3.6, 7.8_

  - [x] 4.1 Write property test for VOC Profile JSON round-trip (Property 1)
    - **Property 1: VOC Profile JSON Round-Trip**
    - Use `st.builds(NormalisedProfile, ...)` to generate arbitrary valid profiles; serialise to JSON via `.model_dump_json()` and deserialise via `NormalisedProfile.model_validate_json()`; assert compound names, concentration values, and units are identical
    - **Validates: Requirements 3.6**

  - [x] 4.2 Write property test for Clinical Report JSON round-trip (Property 4)
    - **Property 4: Clinical Report JSON Round-Trip**
    - Use `st.builds(ClinicalReport, ...)` to generate arbitrary valid reports; serialise and deserialise; assert risk score, GP_Flag text, and per-compound values are identical
    - **Validates: Requirements 7.8**

- [x] 5. Audit log
  - Implement `pulmobreath/audit/audit_log.py`: `AuditLog.record(event: AuditEvent)` appends a JSON line to a file-backed log; `AuditLog.query(sample_id: str)` returns all events for that sample
  - Ensure `record()` is append-only (never overwrites existing entries)
  - _Requirements: 2.5, 8.4_

  - [x] 5.1 Write unit tests for AuditLog
    - Test that `record()` appends without overwriting prior entries
    - Test that `query()` returns only events matching the given `sample_id`
    - Test that log file is valid JSONL after multiple `record()` calls
    - _Requirements: 2.5, 8.4_

- [x] 6. GCMSIngestor — CSV parsing and validation
  - Implement `pulmobreath/ingestion/gcms_ingestor.py`: `GCMSIngestor.ingest(file_path, schema)` parses CSV, validates required columns (`sample_id`, `compound_name`, `retention_time`, `peak_area`), matches compound names against `BiomarkerSchema`
  - Missing required column → return `IngestError` with column name, halt pipeline
  - Unrecognised compound → log warning, exclude from `RawSample.rows`, continue
  - Return `IngestResult` with `sample` and `errors`/`warnings` lists
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 6.1 Write unit tests for GCMSIngestor
    - Test missing column detection returns correct `IngestError` with column name
    - Test unrecognised compound is excluded from `RawSample` and a warning is recorded
    - Test valid CSV with all 20 VOC_Panel compounds produces a clean `IngestResult`
    - Test file with 500 compound rows is accepted and processed
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 7. VOCNormaliser — calibration and ppb conversion
  - Implement `pulmobreath/normalisation/voc_normaliser.py`: `VOCNormaliser.normalise(raw_sample, lab_registry, audit_log)` retrieves calibration baseline for `lab_id`, applies factor to each peak area, converts to ppb, records calibration factor + lab_id + timestamp in audit log
  - No calibration baseline for lab → return `NormalisationError` identifying lab as uncalibrated, halt
  - Calibration factor ≤ 0 → return `NormalisationError`, halt
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

  - [x] 7.1 Write property test for normalised profile completeness and units (Property 8)
    - **Property 8: Normalised Profile Completeness and Units**
    - Use `st.builds(RawSample, ...)` with all 20 VOC_Panel compounds present and a valid calibration baseline; assert `NormalisedProfile` contains exactly 20 `NormalisedCompound` entries and every entry has `unit = "ppb"`
    - **Validates: Requirements 2.4**

  - [x] 7.2 Write unit tests for VOCNormaliser
    - Test calibration factor is correctly applied to peak area
    - Test uncalibrated lab returns `NormalisationError` with lab identifier
    - Test zero/negative calibration factor returns `NormalisationError`
    - Test audit log entry contains calibration factor, lab_id, and timestamp
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

- [x] 8. Checkpoint — core data pipeline
  - Ensure all tests pass for tasks 1–7, ask the user if questions arise.

- [x] 9. BaselineLookup (Atlas Client) — MCP-backed z-score computation
  - Implement `pulmobreath/atlas/baseline_lookup.py`: `BaselineLookup.__init__(mcp_client)` stores MCP client; `lookup(profile, demographics, audit_log)` calls `mcp.query_profile_zscores()`, records fallback usage and stratum match in audit log, returns `AtlasResult`
  - If no stratum available at all, raise `AtlasError` and halt classification
  - _Requirements: 3.2, 3.3, 3.4, 3.5_

  - [x] 9.1 Write property test for z-score computation correctness (Property 6)
    - **Property 6: Z-Score Computation Correctness**
    - Use `st.floats(allow_nan=False, allow_infinity=False)` for concentration, mean, and std (std > 0); assert computed z-score equals `(concentration - mean) / std` to floating-point precision
    - **Validates: Requirements 3.4**

  - [x] 9.2 Write unit tests for BaselineLookup
    - Test exact stratum match returns correct `AtlasResult` with `fallback_used = False`
    - Test absent stratum triggers fallback, sets `fallback_used = True`, and records fallback in audit log
    - Test absent stratum with no fallback available raises `AtlasError`
    - _Requirements: 3.2, 3.3_

- [x] 10. Monte Carlo CohortGenerator
  - Implement `pulmobreath/cohort/cohort_generator.py`: `CohortGenerator.generate(config, n, seed)` samples concentrations from `N(mean, std)` per compound per cohort label using `numpy.random.default_rng(seed)`, produces a `CohortResult` with a DataFrame of 2N rows (N IPF + N healthy), records seed in output metadata
  - `std ≤ 0` for any compound → raise `ConfigurationError` identifying the compound, halt
  - Expose as CLI script `generate_cohort.py` accepting `--n`, `--seed`, `--config`, `--output` arguments
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

  - [x] 10.1 Write property test for cohort statistical convergence (Property 3)
    - **Property 3: Cohort Statistical Convergence**
    - Use `st.integers(min_value=30, max_value=500)` for N; for each compound assert `|sample_mean - population_mean| ≤ 3 * (std / sqrt(N))`
    - **Validates: Requirements 6.7**

  - [x] 10.2 Write property test for cohort size invariant (Property 11)
    - **Property 11: Cohort Size Invariant**
    - Use `st.integers(min_value=1, max_value=1000)` for N; assert output contains exactly N rows labelled "IPF" and exactly N rows labelled "healthy"
    - **Validates: Requirements 6.4**

  - [x] 10.3 Write property test for cohort seed reproducibility (Property 12)
    - **Property 12: Cohort Seed Reproducibility**
    - Use `st.integers(min_value=0)` for seed S; run generator twice with same seed; assert output CSVs are byte-identical and seed S appears in metadata
    - **Validates: Requirements 6.6**

  - [x] 10.4 Write unit tests for CohortGenerator
    - Test zero-std raises `ConfigurationError` with compound name
    - Test negative-std raises `ConfigurationError`
    - Test seed is recorded in output CSV metadata
    - Test CLI `--n 50` produces exactly 100 rows (50 IPF + 50 healthy)
    - _Requirements: 6.4, 6.5, 6.6_

- [x] 11. IPFClassifier — training, serialisation, and inference
  - Implement `pulmobreath/classifier/ipf_classifier.py`: `IPFClassifier.predict(profile)` loads a `joblib`-serialised `RandomForestClassifier` (fixed `random_state`), accepts a 20-compound `NormalisedProfile`, returns `ClassifierResult` with `risk_score`, `confidence_interval_95`, `missing_compounds`, `degraded_confidence`, `model_version`, `inference_timestamp`
  - Missing VOC_Panel compounds → set `degraded_confidence = True`, populate `missing_compounds`, still return a score
  - Implement `pulmobreath/classifier/train.py`: train on cohort CSV produced by `CohortGenerator`, serialise model with `joblib`, embed `model_version` string (e.g. `"rf-v1.0"`) in the saved artefact
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [x] 11.1 Write property test for classifier determinism (Property 2)
    - **Property 2: Classifier Determinism**
    - Use `st.builds(NormalisedProfile, ...)` to generate arbitrary valid profiles; call `predict()` twice with the same profile; assert `risk_score` and `confidence_interval_95` are identical
    - **Validates: Requirements 5.6**

  - [x] 11.2 Write property test for classifier risk score range invariant (Property 9)
    - **Property 9: Classifier Risk Score Range Invariant**
    - Use `st.builds(NormalisedProfile, ...)` (complete and degraded profiles); assert `risk_score` is in `[0.0, 1.0]` for every input
    - **Validates: Requirements 5.1**

  - [x] 11.3 Write property test for degraded confidence on missing compounds (Property 10)
    - **Property 10: Degraded Confidence on Missing Compounds**
    - Use `st.sets(st.sampled_from(VOC_PANEL), min_size=1)` to select compounds to omit; assert `ClassifierResult.degraded_confidence = True`, `missing_compounds` contains exactly the omitted names, and the resulting `ClinicalReport` contains a completeness warning
    - **Validates: Requirements 5.3**

  - [x] 11.4 Write unit tests for IPFClassifier
    - Test model version string is embedded in every `ClassifierResult`
    - Test `predict()` returns result within 5 seconds
    - Test `ModelLoadError` is raised if model file is absent at startup
    - _Requirements: 5.2, 5.5_

- [x] 12. Checkpoint — classifier and cohort pipeline
  - Ensure all tests pass for tasks 9–11, ask the user if questions arise.

- [x] 13. ClinicalReportBuilder — dual-audience report assembly
  - Implement `pulmobreath/report/clinical_report_builder.py`: `ClinicalReportBuilder.build(ingest_result, normalised_profile, atlas_result, classifier_result, schema)` assembles `PulmonologistReport` and `GPFlag`, applies GP_Flag threshold logic (`risk_score >= 0.7` → HRCT referral sentence), applies lipid peroxidation annotation logic (both Hexanal and Nonanal z-score > 1.5 → annotation string), includes all completeness and data-gap warnings
  - Render PDF output using `WeasyPrint`; render JSON output via Pydantic `.model_dump_json()`
  - Ensure `GPFlag.text` is exactly one sentence beginning with the correct prefix per threshold
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 4.2, 4.3, 4.5, 5.5_

  - [x] 13.1 Write property test for GP Flag threshold consistency (Property 5)
    - **Property 5: GP Flag Threshold Consistency**
    - Use `st.floats(min_value=0.0, max_value=1.0)` for `risk_score`; assert `GPFlag.text` begins with "This breath pattern is consistent with" and `threshold_met = True` when `risk_score >= 0.7`, and begins with "This breath pattern does not suggest" and `threshold_met = False` when `risk_score < 0.7`; assert text is exactly one sentence in both cases
    - **Validates: Requirements 7.3, 7.4, 7.5**

  - [x] 13.2 Write property test for lipid peroxidation annotation consistency (Property 7)
    - **Property 7: Lipid Peroxidation Annotation Consistency**
    - Use `st.builds(AtlasResult, ...)` with varying Hexanal and Nonanal z-scores; assert `lipid_peroxidation_annotation` equals "Consistent with active lipid peroxidation — alveolar origin suspected" if and only if both z-scores exceed 1.5
    - **Validates: Requirements 4.3**

  - [x] 13.3 Write property test for Pulmonologist Report field completeness (Property 15)
    - **Property 15: Pulmonologist Report Field Completeness**
    - Use `st.builds(ClinicalReport, ...)` for successfully classified samples; assert every VOC_Panel compound entry contains `compound_name`, `concentration_ppb`, `z_score`, `baseline_mean`, `baseline_std`, `stratum_id`, `pathway_annotation`; assert top-level fields `sample_id`, `submission_timestamp`, `lab_id`, `model_version`, `risk_score`, `confidence_interval_95`, `completeness_warnings`, `data_gap_warnings` are all present
    - **Validates: Requirements 3.5, 7.2, 5.5**

  - [x] 13.4 Write unit tests for ClinicalReportBuilder
    - Test GP_Flag sentence format for risk_score = 0.7 (boundary — should trigger HRCT referral)
    - Test GP_Flag sentence format for risk_score = 0.699 (below threshold)
    - Test lipid peroxidation section is present in `PulmonologistReport`
    - Test PDF and JSON outputs are both produced
    - Test report generation completes within 60 seconds for a standard profile
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_

- [x] 14. SampleUploadHook — event dispatch and depth check
  - Implement `pulmobreath/hooks/sample_upload_hook.py`: `SampleUploadHook.on_upload(event)` logs upload event (file_name, user_id, hook_invocation_timestamp) to `AuditLog`, checks `sample_fraction_depth >= config.min_depth_threshold`, halts with user notification if below threshold, otherwise invokes normalisation pipeline within 5 seconds, notifies user on completion
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 14.1 Write property test for audit log completeness on upload (Property 14)
    - **Property 14: Audit Log Completeness on Upload**
    - Use `st.builds(UploadEvent, ...)` for both valid and insufficient-depth events; assert audit log entry always contains `file_name`, `user_id`, and `hook_invocation_timestamp` fields regardless of depth check outcome
    - **Validates: Requirements 8.4**

  - [x] 14.2 Write unit tests for SampleUploadHook
    - Test depth below threshold halts pipeline and notifies user with measured depth and required minimum
    - Test depth at or above threshold invokes normalisation pipeline
    - Test audit log entry is written for every upload event (valid and invalid)
    - Test user notification is sent on successful pipeline completion
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [x] 15. FastAPI routes and notification service
  - Implement `pulmobreath/api/routes.py`: `POST /upload` endpoint accepts multipart CSV upload, validates file type, invokes `SampleUploadHook`, returns `202 Accepted` with `sample_id`; `GET /report/{sample_id}` returns the `ClinicalReport` JSON; `GET /report/{sample_id}/pdf` streams the PDF
  - Implement notification service in `pulmobreath/api/app.py`: in-process event emitter that calls registered callbacks when pipeline completes or fails
  - Wire all components together in `pulmobreath/pipeline.py`: `run_pipeline(file_path, lab_id, demographics, audit_log)` orchestrates ingestor → normaliser → baseline_lookup → classifier → report_builder
  - _Requirements: 1.5, 1.6, 8.1, 8.5_

  - [x] 15.1 Write integration tests for the full pipeline
    - Test end-to-end: upload `data/sample_breath.csv` → `ClinicalReport` (PDF + JSON) produced within 60 seconds
    - Test upload of a file with a missing required column returns a structured `MISSING_COLUMN` error JSON
    - Test upload from an uncalibrated lab returns a structured `UNCALIBRATED_LAB` error JSON
    - _Requirements: 1.1, 1.3, 2.3, 7.6, 7.7_

- [x] 16. Checkpoint — backend pipeline complete
  - Ensure all tests pass for tasks 13–15, ask the user if questions arise.

- [x] 17. React frontend — dual-panel translation view
  - Update `frontend/src/components/DualPanelView.tsx`: left panel renders raw GC-MS compound rows from the uploaded CSV; right panel renders the `ClinicalReport` JSON response
  - Display `GPFlag.text` prominently at the top of the right panel (larger font, distinct colour meeting WCAG 2.1 AA contrast ratio ≥ 4.5:1 for normal text)
  - Implement compound row selection in the left panel: clicking a row highlights the corresponding z-score row in the right panel (use shared state or context)
  - Add colour-coded badges to each compound row in the right panel: green for "within-range", amber for "elevated", blue for "reduced" — all badge colours must meet WCAG 2.1 AA contrast requirements
  - Ensure layout is operable at 1024 px minimum width without horizontal scrolling (use CSS flexbox/grid with `min-width` constraints)
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

  - [x] 17.1 Write UI tests for the dual-panel view
    - Test dual-panel layout renders without horizontal scroll at 1024 px viewport width
    - Test GP_Flag is displayed at the top of the right panel
    - Test compound row selection in left panel highlights corresponding z-score row in right panel
    - Test colour-coded badges are present for each compound (elevated / within-range / reduced)
    - Test WCAG 2.1 Level AA colour contrast using axe-core automated tooling
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

- [x] 18. Performance tests
  - Write `tests/test_performance.py` with four timed assertions:
    - Single sample file with 500 compound rows processed within 30 s (Requirement 1.6)
    - Classifier returns result within 5 s of profile submission (Requirement 5.2)
    - Full Clinical Report generated within 60 s of validated normalised profile (Requirement 7.7)
    - Hook invokes normalisation pipeline within 5 s of upload (Requirement 8.1)
  - _Requirements: 1.6, 5.2, 7.7, 8.1_

- [x] 19. Final checkpoint — full test suite
  - Ensure all tests pass (unit, property-based, integration, performance), ask the user if questions arise.

- [ ] 20. Pydantic models for screening and turnaround
  - Add to `pulmobreath/models.py`: `ScreeningChecklist`, `ScreeningResult`, `ReferralOrder`, `TurnaroundRecord`, `SLABreachEvent`, `TurnaroundDashboard`, `TurnaroundError`
  - Ensure all models derive from `pydantic.BaseModel` with strict field types matching the design
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 12.1, 12.2, 12.3_

- [ ] 21. ScreeningService — eligibility checklist and referral order
  - Implement `pulmobreath/screening/screening_service.py`: `ScreeningService.evaluate(checklist, audit_log)` evaluates all four criteria (age ≥ 40, smoking/exposure, symptom duration ≥ 3 months, no confirmed alternative diagnosis), generates `ReferralOrder` when eligible, records checklist event in audit log regardless of outcome
  - Implement `ScreeningService.create_referral_order(checklist, urgency)` returning a pre-populated `ReferralOrder`
  - Add `POST /screening/evaluate` and `POST /screening/referral` API endpoints to `pulmobreath/api/routes.py`
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_

  - [ ] 21.1 Write property test for screening eligibility determinism (Property 17)
    - **Property 17: Screening Eligibility Determinism**
    - Use `st.builds(ScreeningChecklist, ...)` with arbitrary valid inputs; evaluate the checklist twice with identical inputs; assert `eligible` and `failed_criteria` are identical both times
    - **Validates: Requirements 11.2, 11.3**

  - [ ] 21.2 Write unit tests for ScreeningService
    - Test all four criteria individually: age < 40 → `failed_criteria` contains `"age"`
    - Test no smoking history AND no occupational exposure → `failed_criteria` contains `"smoking_or_exposure"`
    - Test symptom duration < 3 months → `failed_criteria` contains `"symptom_duration"`
    - Test alternative diagnosis confirmed → `failed_criteria` contains `"alternative_diagnosis"`
    - Test all criteria met → `eligible=True`, `referral_order` is populated with correct patient/GP/lab IDs
    - Test audit log entry is written for every checklist evaluation (eligible and ineligible)
    - Test `POST /screening/evaluate` returns 200 with `ScreeningResult` JSON
    - Test `POST /screening/referral` returns 201 with `ReferralOrder` JSON when eligible
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_

- [ ] 22. TurnaroundTracker — SLA timestamp tracking and breach detection
  - Implement `pulmobreath/turnaround/turnaround_tracker.py`: `TurnaroundTracker.record_collection(sample_id, collected_at)`, `record_delivery(sample_id, delivered_at)` (computes duration, checks SLA, emits `SLABreachEvent` if breached), `get_turnaround(sample_id)`, `get_dashboard(days=30)`
  - Persist `TurnaroundRecord` entries to a SQLite table `turnaround_records` in `data/turnaround.db`
  - Wire `record_collection` into the `SampleUploadHook` (called when upload event is received with a `sample_collection_timestamp`)
  - Wire `record_delivery` into the notification service (called when `ClinicalReport` is delivered to GP)
  - Add `GET /turnaround/{sample_id}` and `GET /turnaround/dashboard` API endpoints
  - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_

  - [ ] 22.1 Write property test for turnaround duration non-negativity (Property 18)
    - **Property 18: Turnaround Duration Non-Negativity**
    - Use `st.datetimes()` to generate `collection` and `delivery` timestamps where `delivery >= collection`; assert computed `turnaround_hours >= 0.0`
    - Also assert that attempting to record a delivery timestamp before collection raises `TurnaroundError`
    - **Validates: Requirements 12.8**

  - [ ] 22.2 Write unit tests for TurnaroundTracker
    - Test `record_collection` persists timestamp and is retrievable via `get_turnaround`
    - Test `record_delivery` computes correct `turnaround_hours` for a known collection/delivery pair
    - Test standard SLA breach (turnaround > 24 h) emits `SLABreachEvent` with correct fields
    - Test urgent SLA breach (turnaround > 4 h) emits `SLABreachEvent` with `sla_threshold_hours=4`
    - Test delivery before collection raises `TurnaroundError`
    - Test `get_dashboard` returns correct median, p95, breach count, and breach rate for a known set of records
    - Test `GET /turnaround/{sample_id}` returns `TurnaroundRecord` JSON
    - Test `GET /turnaround/dashboard` returns `TurnaroundDashboard` JSON with all required fields
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_

- [ ] 23. React frontend — screening checklist and turnaround status
  - Add `frontend/src/pages/ScreeningPage.tsx`: render the 8-field `ScreeningChecklist` form (age, smoking history, occupational exposure, symptom duration, alternative diagnosis, patient ID, GP ID, urgency); submit to `POST /screening/evaluate`; display `ScreeningResult` — show `ReferralOrder` confirmation on success or plain-language failed-criteria list on failure
  - Add `frontend/src/pages/TurnaroundPage.tsx`: render the turnaround dashboard (`TurnaroundDashboard`) showing median, p95, breach count, and breach rate for the last 30 days; add a sample lookup field that calls `GET /turnaround/{sample_id}` and displays the `TurnaroundRecord`
  - Add navigation links to both pages in `frontend/src/App.tsx`
  - Ensure both pages meet WCAG 2.1 Level AA contrast requirements
  - _Requirements: 11.1, 11.2, 11.3, 11.6, 12.7_

  - [ ] 23.1 Write UI tests for screening and turnaround pages
    - Test `ScreeningPage` renders all 8 fields
    - Test submitting a passing checklist displays a `ReferralOrder` confirmation with order ID
    - Test submitting a failing checklist displays plain-language failed-criteria explanation and no order ID
    - Test `TurnaroundPage` renders dashboard with median, p95, breach count, and breach rate
    - Test sample lookup field calls correct API and displays `TurnaroundRecord`
    - Test WCAG 2.1 Level AA colour contrast on both pages using axe-core
    - _Requirements: 11.1, 11.2, 11.3, 11.6, 12.7_

- [ ] 24. Final checkpoint — Requirements 11 & 12
  - Ensure all tests pass for tasks 20–23, ask the user if questions arise.

---

## Notes

- Sub-tasks marked with `*` are optional and can be skipped for a faster MVP; core implementation tasks are never optional.
- Each task references specific requirements for traceability.
- Property-based tests use Hypothesis with a minimum of 100 iterations per property; each test file is tagged with `# Feature: pulmo-breath, Property N: <property_text>`.
- The MCP server (`mcp/voc_atlas_server.py`) must be running before any `BaselineLookup` or integration tests execute; use the `pytest-subprocess` or a `conftest.py` fixture to start it in tests.
- The classifier model artefact must be generated by running `pulmobreath/classifier/train.py` before the classifier tests can run; add a `conftest.py` fixture that trains a minimal model if none exists.
- WeasyPrint requires system-level font and Cairo dependencies; document the setup step in `pyproject.toml` extras.
