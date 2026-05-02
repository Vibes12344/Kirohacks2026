/** Mirrors the Pydantic models from the Python backend. */

export interface CompoundZScore {
  compound_name: string
  z_score: number
  baseline_mean: number
  baseline_std: number
  stratum_id: string
  direction: 'elevated' | 'within-range' | 'reduced'
}

export interface LipidPeroxidationEntry {
  compound_name: string
  concentration_ppb: number
  z_score: number
  direction: 'elevated' | 'within-range' | 'reduced'
}

export interface PulmonologistReport {
  sample_id: string
  submission_timestamp: string
  lab_id: string
  model_version: string
  compounds: CompoundZScore[]
  lipid_peroxidation_panel: LipidPeroxidationEntry[]
  lipid_peroxidation_annotation: string | null
  risk_score: number
  confidence_interval_95: [number, number]
  completeness_warnings: string[]
  data_gap_warnings: string[]
}

export interface GPFlag {
  text: string
  threshold_met: boolean
}

export interface ClinicalReport {
  report_id: string
  sample_id: string
  generated_at: string
  pulmonologist_report: PulmonologistReport
  gp_flag: GPFlag
  cap_warnings?: string[]
}

export interface RawRow {
  sample_id?: string
  compound_name?: string
  retention_time?: string
  peak_area?: string
  [key: string]: string | undefined
}

export interface UploadOptions {
  labId: string
  age: number
  sex: string
  smoking: string
  depth: number
}

export interface APIErrorDetail {
  error_code: string
  message: string
  details: Record<string, unknown>
}
