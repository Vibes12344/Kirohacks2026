import type { RawRow } from '../types.ts'

/**
 * Parse a CSV string into an array of row objects.
 * Skips comment lines starting with '#'.
 */
export function parseCSV(text: string): RawRow[] {
  const lines = text.trim().split('\n').filter(l => !l.startsWith('#'))
  if (lines.length < 2) return []
  const headers = lines[0]!.split(',').map(h => h.trim())
  return lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim())
    const row: RawRow = {}
    headers.forEach((h, i) => { row[h] = values[i] })
    return row
  })
}

export interface CsvPreview {
  rows: number
  compounds: string[]
  sampleId: string | null
}

/**
 * Quick preview of a CSV file: row count, unique compounds, and sample ID.
 */
export function parseCsvPreview(text: string): CsvPreview {
  const lines = text.trim().split('\n').filter(l => l.trim())
  if (lines.length < 2) return { rows: 0, compounds: [], sampleId: null }
  const headers = lines[0]!.split(',').map(h => h.trim())
  const compIdx = headers.indexOf('compound_name')
  const sidIdx = headers.indexOf('sample_id')
  const compounds: string[] = []
  let sampleId: string | null = null
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]!.split(',').map(c => c.trim())
    if (compIdx >= 0 && cols[compIdx]) compounds.push(cols[compIdx]!)
    if (sidIdx >= 0 && cols[sidIdx] && !sampleId) sampleId = cols[sidIdx]!
  }
  return { rows: lines.length - 1, compounds: [...new Set(compounds)], sampleId }
}

/**
 * Get the age band string for a given age.
 */
export function getAgeBand(age: number): string {
  if (age < 20) return '<20'
  if (age < 30) return '20-29'
  if (age < 40) return '30-39'
  if (age < 50) return '40-49'
  if (age < 60) return '50-59'
  if (age < 70) return '60-69'
  return '70-79'
}
