import { useState } from 'react'
import UploadPanel from './components/UploadPanel.tsx'
import DualPanelView from './components/DualPanelView.tsx'
import type { ClinicalReport, RawRow, UploadOptions } from './types.ts'

function parseCSV(text: string): RawRow[] {
  const lines = text.trim().split('\n').filter(l => !l.startsWith('#'))
  if (lines.length < 2) return []
  const headers = lines[0]!.split(',').map(h => h.trim())
  return lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim())
    const row: RawRow = {}
    headers.forEach((h, i) => {
      row[h] = values[i]
    })
    return row
  })
}

export default function App() {
  const [report, setReport] = useState<ClinicalReport | null>(null)
  const [rawData, setRawData] = useState<RawRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleUpload = async (file: File, options: UploadOptions) => {
    setError(null)
    setLoading(true)

    try {
      const text = await file.text()
      setRawData(parseCSV(text))

      const formData = new FormData()
      formData.append('file', file)
      formData.append('lab_id', options.labId)
      formData.append('patient_age', String(options.age))
      formData.append('patient_sex', options.sex)
      formData.append('patient_smoking', options.smoking)
      formData.append('sample_fraction_depth', String(options.depth))

      const res = await fetch('/api/upload', { method: 'POST', body: formData })

      if (!res.ok) {
        const err: { detail?: { message?: string } } = await res.json()
        throw new Error(err.detail?.message ?? 'Upload failed')
      }

      const data: ClinicalReport = await res.json()
      setReport(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-primary tracking-tight">
              PulmoBreath
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              IPF Diagnosis Support — GC-MS Breath Analysis
            </p>
          </div>
          {report && (
            <button
              onClick={() => { setReport(null); setRawData(null); setError(null) }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 focus:ring-offset-1"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
              </svg>
              New Analysis
            </button>
          )}
        </div>
      </header>

      {/* Content */}
      <main className="max-w-7xl mx-auto px-6 py-8">
        {!report ? (
          <UploadPanel onUpload={handleUpload} loading={loading} error={error} />
        ) : rawData ? (
          <DualPanelView report={report} rawData={rawData} />
        ) : null}
      </main>
    </div>
  )
}
