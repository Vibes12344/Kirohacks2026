# Requirements Document

## Introduction

PulmoBreath is a research-to-clinic translation platform for Idiopathic Pulmonary Fibrosis (IPF) diagnosis support. It ingests raw GC-MS (Gas Chromatography–Mass Spectrometry) breath sample data, normalises VOC (Volatile Organic Compound) measurements across laboratory baselines, runs the normalised profile through an AI classifier trained on a literature-derived IPF VOC panel, and produces a structured clinical risk report. The report has two audiences: a dense technical summary for pulmonologists and a single plain-language action sentence for GPs. The platform also provides a Monte Carlo cohort generator for synthetic ground-truth data, a local VOC Atlas for population-level baseline cross-validation, and an automated agent hook that fires on sample upload.

The core clinical problem PulmoBreath addresses is a ~2-year average delay in IPF diagnosis caused by the inaccessibility of raw GC-MS output to non-specialist clinicians. PulmoBreath acts as a translator, not a detector — converting expert-only lab data into a GP-actionable signal within the time constraints of a 10-minute appointment.

---

## Glossary

- **GC-MS**: Gas Chromatography–Mass Spectrometry — the analytical instrument that separates and identifies VOCs in a breath sample.
- **VOC**: Volatile Organic Compound — a gas-phase chemical measurable in exhaled breath that may serve as a disease biomarker.
- **IPF**: Idiopathic Pulmonary Fibrosis — a progressive, irreversible lung disease characterised by alveolar fibrosis.
- **VOC_Panel**: The curated set of 20 discriminating compounds derived from systematic review (Moor et al. and Journal of Breath Research) used as classifier features.
- **Biomarker_Schema**: The JSON schema file (`biomarker_schema.json`) that defines the structure, units, reference ranges, and pathway annotations for each compound in the VOC_Panel.
- **Cohort_Generator**: The Monte Carlo simulation script (`generate_cohort.py`) that produces a statistically valid synthetic IPF cohort from published means and standard deviations.
- **VOC_Atlas**: The local JSON/SQLite database of healthy-population baseline VOC levels (age-, sex-, and smoking-history-adjusted) derived from public whitepapers.
- **Classifier**: The AI model trained on the VOC_Panel that outputs an IPF risk score and confidence interval for a given breath profile.
- **Normaliser**: The component that adjusts raw VOC measurements from a patient sample against the submitting laboratory's calibration baseline before classification.
- **Clinical_Report**: The structured output document containing the Pulmonologist_Report and the GP_Flag.
- **Pulmonologist_Report**: The dense technical section of the Clinical_Report containing per-compound measurements, z-scores, pathway annotations, and classifier confidence.
- **GP_Flag**: The single plain-language action sentence in the Clinical_Report intended for a general practitioner.
- **Sample_Upload_Hook**: The automated agent hook that fires when a new breath sample file is uploaded to the platform.
- **Lipid_Peroxidation_Panel**: The subset of the VOC_Panel comprising saturated aldehydes (Hexanal, Nonanal) that are mechanistically linked to alveolar cell breakdown via lipid peroxidation.
- **GP**: General Practitioner — the primary-care physician who receives the GP_Flag.
- **HRCT**: High-Resolution Computed Tomography — the imaging modality used to confirm IPF diagnosis after a positive GP_Flag.
- **FeNO**: Fractional exhaled Nitric Oxide — an existing breath test that measures upper-airway inflammation but does not capture the alveolar zone relevant to IPF.
- **z-score**: A normalised deviation value expressing how many standard deviations a measurement lies from the population mean in the VOC_Atlas.

---

## Requirements

### Requirement 1: GC-MS Data Ingestion

**User Story:** As a lab technician, I want to upload a raw GC-MS output file, so that the platform can process the breath sample without requiring manual data transformation.

#### Acceptance Criteria

1. THE Platform SHALL accept GC-MS output files in CSV format containing at minimum: sample identifier, compound name, retention time, and peak area columns.
2. WHEN a GC-MS file is uploaded, THE Platform SHALL validate that all required columns are present and that compound names match entries in the Biomarker_Schema.
3. IF a required column is missing from the uploaded file, THEN THE Platform SHALL return a structured error message identifying the missing column by name and halt processing.
4. IF a compound name in the uploaded file does not match any entry in the Biomarker_Schema, THEN THE Platform SHALL log the unrecognised compound, exclude it from classification, and continue processing the remaining compounds.
5. WHEN a GC-MS file is successfully validated, THE Sample_Upload_Hook SHALL automatically trigger the normalisation and classification pipeline without requiring manual user action.
6. THE Platform SHALL process a single breath sample file containing up to 500 compound rows within 30 seconds of upload completion.

---

### Requirement 2: VOC Normalisation Across Laboratories

**User Story:** As a clinical researcher, I want breath sample VOC measurements normalised against the submitting laboratory's calibration baseline, so that results are comparable across different GC-MS instruments and lab environments.

#### Acceptance Criteria

1. THE Normaliser SHALL apply a per-laboratory calibration factor to each raw peak area before passing measurements to the Classifier.
2. WHEN a sample is submitted, THE Normaliser SHALL retrieve the calibration baseline for the submitting laboratory from the platform's laboratory registry.
3. IF no calibration baseline exists for the submitting laboratory, THEN THE Normaliser SHALL reject the sample, return an error identifying the laboratory as uncalibrated, and halt classification.
4. THE Normaliser SHALL produce normalised VOC concentration values in parts-per-billion (ppb) units for all compounds in the VOC_Panel.
5. WHEN normalisation is complete, THE Normaliser SHALL record the calibration factor applied, the source laboratory identifier, and the normalisation timestamp in the sample audit log.

---

### Requirement 3: VOC Atlas Baseline Cross-Validation

**User Story:** As a clinical researcher, I want each patient's normalised VOC profile compared against healthy-population baselines, so that the clinical report includes statistically grounded deviation scores.

#### Acceptance Criteria

1. THE VOC_Atlas SHALL store healthy-population baseline VOC levels for each compound in the VOC_Panel, stratified by age band (decade), sex (male/female/not-specified), and smoking status (never/former/current).
2. WHEN a normalised VOC profile is ready, THE Platform SHALL query the VOC_Atlas to retrieve the matching baseline stratum using the patient's age, sex, and smoking history.
3. IF a patient's demographic stratum is absent from the VOC_Atlas, THEN THE Platform SHALL fall back to the nearest available stratum, record the fallback in the audit log, and annotate the Clinical_Report with a data-gap warning.
4. THE Platform SHALL compute a z-score for each VOC_Panel compound by comparing the patient's normalised concentration against the VOC_Atlas baseline mean and standard deviation for the matched stratum.
5. THE Pulmonologist_Report SHALL include the z-score, baseline mean, baseline standard deviation, and matched stratum identifier for every compound in the VOC_Panel.
6. FOR ALL valid normalised VOC profiles, serialising the profile to JSON and deserialising it SHALL produce a profile with identical compound names, concentration values, and units (round-trip property).

---

### Requirement 4: Lipid Peroxidation Pathway Analysis

**User Story:** As a pulmonologist, I want the clinical report to highlight the lipid peroxidation pathway markers specifically, so that I can assess the mechanistic evidence for alveolar fibrosis independently of the overall classifier score.

#### Acceptance Criteria

1. THE Platform SHALL identify Hexanal and Nonanal as members of the Lipid_Peroxidation_Panel within the Biomarker_Schema.
2. WHEN generating the Pulmonologist_Report, THE Platform SHALL include a dedicated Lipid Peroxidation section displaying the measured concentration, z-score, and directional annotation (elevated / within-range / reduced) for each compound in the Lipid_Peroxidation_Panel.
3. WHILE both Hexanal and Nonanal z-scores exceed 1.5, THE Platform SHALL annotate the Lipid Peroxidation section with the label "Consistent with active lipid peroxidation — alveolar origin suspected."
4. THE Biomarker_Schema SHALL record the mechanistic pathway annotation ("lipid peroxidation — saturated aldehyde") for Hexanal and Nonanal, linking each compound to the alveolar cell breakdown mechanism.
5. THE Platform SHALL apply the same pathway annotation logic to all other compounds in the VOC_Panel that have a defined pathway entry in the Biomarker_Schema.

---

### Requirement 5: AI Classifier — IPF Risk Scoring

**User Story:** As a clinical researcher, I want the platform to score a breath profile against the IPF VOC panel using a trained classifier, so that the risk assessment is reproducible and evidence-based rather than subjective.

#### Acceptance Criteria

1. THE Classifier SHALL accept a normalised VOC profile containing concentration values for all 20 compounds in the VOC_Panel and output an IPF risk score in the range [0.0, 1.0] and a 95% confidence interval.
2. WHEN a normalised VOC profile is submitted to the Classifier, THE Classifier SHALL return a risk score and confidence interval within 5 seconds.
3. IF one or more VOC_Panel compounds are missing from the submitted profile, THEN THE Classifier SHALL return a degraded-confidence score, flag the missing compounds by name, and annotate the Clinical_Report with a completeness warning.
4. THE Classifier SHALL be trained exclusively on synthetic cohort data produced by the Cohort_Generator, with no use of real patient data during the initial training phase.
5. THE Classifier SHALL expose a versioned model identifier in every Clinical_Report so that results can be traced to the exact model version that produced them.
6. FOR ALL valid normalised VOC profiles, submitting the same profile to the Classifier twice SHALL produce identical risk scores and confidence intervals (determinism property).

---

### Requirement 6: Monte Carlo Synthetic Cohort Generation

**User Story:** As a data scientist, I want to generate a statistically valid synthetic IPF cohort from published literature parameters, so that the Classifier can be trained on ground-truth-modelled data without requiring access to real patient records.

#### Acceptance Criteria

1. THE Cohort_Generator SHALL read published mean and standard deviation values for each VOC_Panel compound from a configuration file referencing Moor et al. and Journal of Breath Research sources.
2. WHEN executed, THE Cohort_Generator SHALL produce a CSV file containing one row per synthetic patient, with columns for patient identifier, cohort label (IPF / healthy), and a concentration value for each VOC_Panel compound.
3. THE Cohort_Generator SHALL generate concentration values by sampling from a normal distribution parameterised by the published mean and standard deviation for each compound and cohort label.
4. WHEN a cohort size N is specified as a command-line argument, THE Cohort_Generator SHALL produce exactly N IPF samples and N healthy samples.
5. IF a published standard deviation for a compound is zero or negative, THEN THE Cohort_Generator SHALL raise a configuration error identifying the compound and halt execution.
6. THE Cohort_Generator SHALL record the random seed used for each run in the output CSV metadata so that cohort generation is reproducible.
7. FOR ALL valid configuration inputs, generating a cohort of size N and computing the per-compound sample mean SHALL produce a value within 3 standard errors of the configured population mean (statistical convergence property).

---

### Requirement 7: Clinical Report Generation — Dual-Audience Output

**User Story:** As a platform operator, I want the system to produce a single Clinical_Report containing both a technical pulmonologist section and a plain-language GP action sentence, so that both clinical audiences receive the information they need from one output artefact.

#### Acceptance Criteria

1. THE Platform SHALL generate a Clinical_Report for every successfully classified breath sample, containing both the Pulmonologist_Report and the GP_Flag as distinct sections.
2. THE Pulmonologist_Report SHALL include: sample identifier, submission timestamp, laboratory identifier, model version, per-compound normalised concentrations, z-scores, pathway annotations, IPF risk score, 95% confidence interval, and any completeness or data-gap warnings.
3. THE GP_Flag SHALL consist of exactly one sentence in plain English, beginning with either "This breath pattern is consistent with" or "This breath pattern does not suggest", followed by a clinical action recommendation.
4. WHEN the Classifier risk score is 0.7 or above, THE Platform SHALL set the GP_Flag to a sentence recommending referral for HRCT.
5. WHEN the Classifier risk score is below 0.7, THE Platform SHALL set the GP_Flag to a sentence indicating that the breath pattern does not meet the threshold for IPF referral and recommending routine follow-up.
6. THE Platform SHALL render the Clinical_Report in both PDF and JSON formats, with the JSON format conforming to the Biomarker_Schema structure.
7. THE Platform SHALL complete Clinical_Report generation within 60 seconds of receiving a validated, normalised VOC profile.
8. FOR ALL valid Clinical_Reports, serialising the report to JSON and deserialising it SHALL produce a report with identical risk score, GP_Flag text, and per-compound values (round-trip property).

---

### Requirement 8: Sample Upload Agent Hook

**User Story:** As a lab technician, I want the analysis pipeline to start automatically when I upload a breath sample, so that I do not need to manually trigger each processing step.

#### Acceptance Criteria

1. WHEN a new breath sample file is uploaded to the platform, THE Sample_Upload_Hook SHALL automatically invoke the normalisation pipeline within 5 seconds of upload completion.
2. THE Sample_Upload_Hook SHALL verify that the uploaded file's sample fraction depth meets the minimum threshold defined in the platform configuration before invoking the Classifier.
3. IF the sample fraction depth is below the minimum threshold, THEN THE Sample_Upload_Hook SHALL halt the pipeline, flag the sample as insufficient, and notify the submitting user with the measured depth and the required minimum.
4. THE Sample_Upload_Hook SHALL log the upload event, the file name, the submitting user identifier, and the hook invocation timestamp to the platform audit log.
5. WHEN the full pipeline completes successfully, THE Sample_Upload_Hook SHALL notify the submitting user that the Clinical_Report is available, including the sample identifier and report location.

---

### Requirement 9: Biomarker Schema and Pathway Steering Document

**User Story:** As a developer, I want a machine-readable Biomarker_Schema and a human-readable pathway steering document, so that the VOC panel definition is the single source of truth for both the platform logic and the clinical narrative.

#### Acceptance Criteria

1. THE Biomarker_Schema SHALL define every compound in the VOC_Panel with the following fields: compound name, CAS number (where available), expected direction in IPF (elevated / reduced / unchanged), mechanistic pathway annotation, unit of measurement, and literature source reference.
2. THE Biomarker_Schema SHALL be stored as a JSON file at the path `biomarker_schema.json` and SHALL be valid against a published JSON Schema draft.
3. THE Platform SHALL reject any VOC_Panel update that introduces a compound without all required Biomarker_Schema fields populated.
4. THE pathway steering document (`pathway_logic.md`) SHALL describe in plain language the lipid peroxidation mechanism linking Hexanal and Nonanal elevation to alveolar fibrosis, and SHALL reference the corresponding Biomarker_Schema entries.
5. WHEN the Biomarker_Schema is updated, THE Platform SHALL validate the updated schema against the JSON Schema draft before accepting the change, and SHALL return a structured validation error if the schema is non-conformant.

---

### Requirement 10: UI — Dual-Panel Translation View

**User Story:** As a GP or pulmonologist, I want a side-by-side view showing the raw lab data alongside the clean clinical report, so that I can understand the translation the platform has performed and trust the output.

#### Acceptance Criteria

1. THE Platform SHALL render a dual-panel UI layout with the raw GC-MS input data displayed in the left panel and the Clinical_Report displayed in the right panel.
2. THE Platform SHALL display the GP_Flag prominently at the top of the right panel in a font size and colour that distinguishes it from the technical content below.
3. WHEN a user selects a compound row in the left panel, THE Platform SHALL highlight the corresponding z-score row in the Pulmonologist_Report section of the right panel.
4. THE Platform SHALL display a visual indicator (colour-coded badge) for each compound in the Pulmonologist_Report indicating whether the measurement is elevated, within range, or reduced relative to the VOC_Atlas baseline.
5. THE Platform SHALL be operable on a screen with a minimum width of 1024 pixels without horizontal scrolling.
6. THE Platform SHALL meet WCAG 2.1 Level AA colour contrast requirements for all text elements in the Clinical_Report panel.
