# Pathway Logic — Lipid Peroxidation and IPF

## Overview

This document describes the mechanistic pathway linking elevated saturated aldehydes in exhaled breath to alveolar fibrosis in Idiopathic Pulmonary Fibrosis (IPF). It serves as the human-readable companion to the machine-readable `biomarker_schema.json`.

## Lipid Peroxidation Mechanism

IPF is characterised by progressive fibrosis of the alveolar epithelium. The fibrotic process involves:

1. **Oxidative stress** in the alveolar zone generates reactive oxygen species (ROS).
2. ROS attack polyunsaturated fatty acids (PUFAs) in alveolar cell membranes.
3. This **lipid peroxidation** cascade breaks down membrane lipids into volatile aldehyde fragments.
4. These aldehydes are exhaled and detectable by GC-MS.

## Key Compounds: Hexanal and Nonanal

### Hexanal (CAS 66-25-1)

- **Biomarker Schema entry**: `compound_name: "Hexanal"`, `pathway_annotation: "lipid peroxidation — saturated aldehyde"`
- **Expected direction in IPF**: Elevated
- **Mechanism**: Hexanal is a 6-carbon saturated aldehyde produced by the peroxidation of omega-6 fatty acids (linoleic acid) in alveolar cell membranes. Elevated levels indicate active membrane breakdown.

### Nonanal (CAS 124-19-6)

- **Biomarker Schema entry**: `compound_name: "Nonanal"`, `pathway_annotation: "lipid peroxidation — saturated aldehyde"`
- **Expected direction in IPF**: Elevated
- **Mechanism**: Nonanal is a 9-carbon saturated aldehyde produced by the peroxidation of oleic acid in cell membranes. Its elevation correlates with the extent of alveolar epithelial damage.

## Annotation Logic

The platform applies the following annotation rule:

> **When both Hexanal and Nonanal z-scores exceed 1.5** (i.e., both are more than 1.5 standard deviations above the healthy-population mean), the Clinical Report annotates the Lipid Peroxidation section with:
>
> *"Consistent with active lipid peroxidation — alveolar origin suspected."*

This dual-marker threshold reduces false positives from single-compound dietary or environmental confounders.

## Other Pathway Annotations

All 20 compounds in the VOC Panel have pathway annotations defined in `biomarker_schema.json`. The platform applies the same annotation display logic to every compound: the pathway annotation from the schema is included in the Pulmonologist Report alongside the z-score and directional indicator.

## Literature References

- Moor et al. 2021 — Exhaled breath analysis by use of eNose technology for diagnosis of IPF
- Journal of Breath Research 2019 — VOC biomarkers in idiopathic pulmonary fibrosis
