# PulmoBreath

A research-to-clinic translation platform for Idiopathic Pulmonary Fibrosis (IPF) diagnosis support via GC-MS breath analysis.

PulmoBreath takes a raw GC-MS breath sample CSV, normalises VOC measurements against per-laboratory calibration baselines, scores the profile through a trained AI classifier, and produces a dual-audience clinical report: a dense technical breakdown for pulmonologists and a single plain-language action sentence for GPs. The goal is to compress the ~2-year average IPF diagnostic delay into a 30-second pipeline.

> **Research use only.** This is not a diagnostic device. All clinical decisions must be made by qualified healthcare professionals.

---

## How It Works

1. **Upload** a GC-MS CSV file with columns: `sample_id`, `compound_name`, `retention_time`, `peak_area`
2. **Validation** matches compounds against a 20-marker VOC panel defined in `biomarker_schema.json`
3. **Normalisation** applies per-laboratory calibration factors to convert peak areas to ppb concentrations
4. **Atlas Lookup** computes z-scores against healthy-population baselines (age, sex, smoking-adjusted) via the VOC Atlas MCP server
5. **Classification** scores the profile using a Random Forest classifier trained on Monte Carlo synthetic cohort data
6. **Report Generation** produces a GP flag (one sentence, one action) and a full pulmonologist report with per-compound z-scores, pathway annotations, and confidence intervals

The entire pipeline runs automatically on upload via the `SampleUploadHook`.

---

## Architecture

```
CSV Upload → GCMSIngestor → VOCNormaliser → BaselineLookup (MCP) → IPFClassifier → ClinicalReportBuilder
                                                    ↓
                                            VOC Atlas MCP Server
                                              (SQLite / JSON)
```

| Layer | Module | What it does |
|---|---|---|
| API | `pulmobreath/api/` | FastAPI endpoints for upload, report retrieval |
| Hook | `pulmobreath/hooks/` | Upload event dispatch, depth validation, audit logging |
| Ingestion | `pulmobreath/ingestion/` | CSV parsing, column validation, schema matching |
| Normalisation | `pulmobreath/normalisation/` | Per-lab calibration, ppb conversion |
| Atlas | `pulmobreath/atlas/` | MCP client for z-score computation against population baselines |
| Classification | `pulmobreath/classifier/` | Random Forest inference, confidence intervals |
| Report | `pulmobreath/report/` | Dual-audience report assembly (JSON + PDF) |
| Schema | `pulmobreath/schema/` | Biomarker schema loading and validation |
| Cohort | `pulmobreath/cohort/` | Monte Carlo synthetic cohort generation |
| Screening | `pulmobreath/screening/` | GP eligibility checklist and referral orders |
| Turnaround | `pulmobreath/turnaround/` | SLA tracking and breach detection |
| MCP Server | `mcp/voc_atlas_server.py` | VOC Atlas exposed as MCP tools |
| Frontend | `frontend/` | React + TypeScript + Tailwind dashboard |

---

## Getting Started

### Prerequisites

- Python 3.11+
- Node.js 18+ (and pnpm v10+)
- A Firebase project (for authentication)

### Backend Setup

```bash
# Create a virtual environment
python -m venv .venv
source .venv/bin/activate  # or .venv\Scripts\activate on Windows

# Install dependencies
pip install -e ".[dev]"

# Seed the VOC Atlas database
python mcp/seed_atlas.py

# Train the classifier (generates data/ipf_model.joblib)
python -m pulmobreath.classifier.train

# Start the API server
uvicorn pulmobreath.api.app:app --reload --port 8000
```

### Frontend Setup

```bash
cd frontend

# Install dependencies
pnpm install

# Copy the env example and fill in your Firebase config
cp .env.example .env

# Start the dev server (proxies /api to localhost:8000)
pnpm run dev
```

### Firebase Configuration

Copy `frontend/.env.example` to `frontend/.env` and fill in your Firebase project values:

```
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id
```

---

## Running Tests

```bash
# Run the full test suite
pytest

# Run a specific test file
pytest tests/test_ipf_classifier.py

# Run with verbose output
pytest -v
```

The test suite includes unit tests, integration tests, property-based tests (Hypothesis), and performance tests. There are 18 formal correctness properties validated across the pipeline, covering things like classifier determinism, JSON round-trip consistency, z-score computation correctness, and GP flag threshold logic.

---

## MCP Server

The VOC Atlas is exposed as a local MCP server using `fastmcp`. It provides four tools:

- `query_baseline` - healthy-population mean/std for a compound in a demographic stratum
- `query_profile_zscores` - batch z-score computation for a full VOC profile
- `list_compounds` - all compounds available in the atlas
- `get_atlas_metadata` - atlas version, sources, and available strata

The server is configured in `.kiro/settings/mcp.json` and can be queried by the pipeline, the Kiro agent, or agent hooks through a standard interface.

---

## Sample Data

The `data/` directory contains sample CSV files for testing:

| File | Description |
|---|---|
| `sample_breath.csv` | Standard 20-compound breath sample |
| `sample_breath_healthy.csv` | Healthy baseline profile |
| `sample_ipf_severe.csv` | High-risk IPF profile |
| `sample_ipf_borderline.csv` | Borderline risk profile |
| `sample_partial_panel.csv` | Incomplete panel (tests degraded confidence) |
| `sample_smoker_confound.csv` | Smoker confounding factors |
| `sample_young_female.csv` | Young female demographic |
| `sample_healthy_elderly.csv` | Elderly healthy baseline |

---

## Generating Synthetic Cohorts

```bash
# Generate 500 IPF + 500 healthy samples with a fixed seed
generate-cohort --n 500 --seed 42 --config data/cohort_config.json --output data/cohort.csv
```

The cohort generator samples from published IPF/healthy population statistics (Yamada et al. 2017, Moor et al. 2021) using Monte Carlo simulation. The seed is recorded in the output metadata for reproducibility.

---

## Project Structure

```
pulmobreath/           # Python backend
  api/                 # FastAPI routes and app
  atlas/               # VOC Atlas client (MCP-backed)
  audit/               # Append-only audit log
  classifier/          # IPF classifier (Random Forest)
  cohort/              # Monte Carlo cohort generator
  hooks/               # Sample upload hook
  ingestion/           # GC-MS CSV parser
  normalisation/       # Per-lab calibration
  report/              # Clinical report builder
  schema/              # Biomarker schema loader
  screening/           # GP screening checklist
  turnaround/          # SLA tracking
  models.py            # Pydantic data models
  pipeline.py          # Pipeline orchestrator

frontend/              # React + TypeScript + Tailwind
  src/
    components/        # DualPanelView, UploadPanel, etc.
    context/           # Firebase auth context
    pages/             # Landing, Login, Dashboard, Report
    lib/               # Firebase config, Firestore helpers

mcp/                   # MCP server
  voc_atlas_server.py  # VOC Atlas MCP tools
  seed_atlas.py        # Atlas database seeder

data/                  # Sample CSVs, schemas, databases
tests/                 # Unit, integration, property, performance tests
```

---

## Key Literature

- Yamada et al. 2017, *Lung* ([doi:10.1007/s00408-017-9979-3](https://link.springer.com/article/10.1007/s00408-017-9979-3))
- Moor et al. 2021, *European Respiratory Journal* ([doi:10.1183/13993003.02042-2020](https://erj.ersjournals.com/content/57/1/2002042))
- [Journal of Breath Research](https://iopscience.iop.org/journal/1752-7163)
- [Owlstone Breath Biopsy VOC Atlas](https://www.owlstonemedical.com/science-technology/breath-biopsy-voc-atlas/)

---

## Built With

- **Backend:** Python, FastAPI, Pydantic, scikit-learn, NumPy, Pandas, WeasyPrint
- **Frontend:** React, TypeScript, Tailwind CSS, Vite
- **Auth:** Firebase Authentication
- **Database:** SQLite (VOC Atlas, turnaround tracking)
- **MCP:** fastmcp (VOC Atlas server)
- **Testing:** pytest, Hypothesis (property-based testing)
- **Development:** [Kiro](https://kiro.dev) (spec-driven development, agent hooks, steering)

---

## License

MIT. See [LICENSE](LICENSE).
