# Pathway Logic — Lipid Peroxidation and IPF

## Overview

This document describes the mechanistic pathway linking elevated saturated aldehydes in exhaled breath to alveolar fibrosis in Idiopathic Pulmonary Fibrosis (IPF). It serves as the human-readable companion to the machine-readable `data/biomarker_schema.json`.

The two primary lipid peroxidation markers in the VOC Panel are **Hexanal** and **Nonanal**. Both are defined in `data/biomarker_schema.json` with `pathway_annotation: "lipid peroxidation — saturated aldehyde"` and `expected_direction: "elevated"`, confirming their role as mechanistic indicators of alveolar cell breakdown.

---

## Lipid Peroxidation Mechanism

IPF is characterised by progressive fibrosis of the alveolar epithelium. The fibrotic process involves:

1. **Oxidative stress** in the alveolar zone generates reactive oxygen species (ROS).
2. ROS attack polyunsaturated fatty acids (PUFAs) in alveolar cell membranes.
3. This **lipid peroxidation** cascade breaks down membrane lipids into volatile aldehyde fragments.
4. These aldehydes are exhaled and detectable by GC-MS.

The accumulation of fibrotic tissue in the alveolar walls reduces gas exchange surface area and drives progressive respiratory failure. The lipid peroxidation aldehydes are therefore not merely correlates of IPF — they are direct chemical products of the alveolar destruction process.

---

## Key Compounds: Hexanal and Nonanal

### Hexanal (CAS 66-25-1)

- **Biomarker Schema entry** (`data/biomarker_schema.json`):
  - `compound_name: "Hexanal"`
  - `cas_number: "66-25-1"`
  - `pathway_annotation: "lipid peroxidation — saturated aldehyde"`
  - `expected_direction: "elevated"`
  - `unit: "ppb"`
  - `literature_source: "Moor et al. 2021; J Breath Res 2019"`
- **Mechanism**: Hexanal is a 6-carbon saturated aldehyde produced by the peroxidation of omega-6 fatty acids (linoleic acid) in alveolar cell membranes. Elevated levels indicate active membrane breakdown in the alveolar zone.

### Nonanal (CAS 124-19-6)

- **Biomarker Schema entry** (`data/biomarker_schema.json`):
  - `compound_name: "Nonanal"`
  - `cas_number: "124-19-6"`
  - `pathway_annotation: "lipid peroxidation — saturated aldehyde"`
  - `expected_direction: "elevated"`
  - `unit: "ppb"`
  - `literature_source: "Moor et al. 2021; J Breath Res 2019"`
- **Mechanism**: Nonanal is a 9-carbon saturated aldehyde produced by the peroxidation of oleic acid in cell membranes. Its elevation correlates with the extent of alveolar epithelial damage and the progression of fibrotic remodelling.

---

## Link to Alveolar Fibrosis

The co-elevation of Hexanal and Nonanal is mechanistically significant because:

- Both compounds arise from the same upstream process (ROS-driven PUFA peroxidation) but from different fatty acid substrates (linoleic acid → Hexanal; oleic acid → Nonanal).
- Their simultaneous elevation therefore indicates broad-spectrum membrane lipid peroxidation rather than a substrate-specific artefact.
- In the context of IPF, this pattern is consistent with the diffuse alveolar epithelial injury that drives fibroblast activation and subsequent collagen deposition — the hallmark of alveolar fibrosis.

---

## Annotation Logic

The platform applies the following annotation rule:

> **When both Hexanal and Nonanal z-scores exceed 1.5** (i.e., both are more than 1.5 standard deviations above the healthy-population mean), the Clinical Report annotates the Lipid Peroxidation section with:
>
> *"Consistent with active lipid peroxidation — alveolar origin suspected."*

This dual-marker threshold reduces false positives from single-compound dietary or environmental confounders (e.g., dietary linoleic acid intake can transiently elevate Hexanal without co-elevating Nonanal).

---

## Other Pathway Annotations

All compounds in the VOC Panel have pathway annotations defined in `data/biomarker_schema.json`. The platform applies the same annotation display logic to every compound: the `pathway_annotation` field from the schema is included in the Pulmonologist Report alongside the z-score and directional indicator.

Additional lipid peroxidation-related compounds in the panel include:

| Compound | `pathway_annotation` |
|---|---|
| Heptanal | `lipid peroxidation — aldehyde` |
| Octanal | `lipid peroxidation — aldehyde` |
| Pentanal | `lipid peroxidation — aldehyde` |
| Decanal | `lipid peroxidation — long-chain aldehyde` |
| 2-Pentylfuran | `lipid peroxidation — furan derivative` |

These compounds share the same upstream oxidative mechanism but are not part of the dual-marker Lipid Peroxidation Panel (Hexanal + Nonanal) used for the annotation threshold.

---

## Literature References

- Moor et al. 2021 — Exhaled breath analysis by use of eNose technology for diagnosis of IPF. *European Respiratory Journal*. DOI: 10.1183/13993003.02042-2020
- Journal of Breath Research 2019 — VOC biomarkers in idiopathic pulmonary fibrosis
- Yamada et al. 2017 — Volatile organic compounds in exhaled breath of idiopathic pulmonary fibrosis for discrimination from healthy controls. *Lung*. DOI: 10.1007/s00408-017-0042-5
