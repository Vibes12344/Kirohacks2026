import { useState } from 'react'
import UploadPanel from '../components/UploadPanel.tsx'
import DualPanelView from '../components/DualPanelView.tsx'
import type { ClinicalReport, RawRow, UploadOptions } from '../types.ts'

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

interface DashboardPageProps {
  onNavigate: (path: string) => void
}

export default function DashboardPage({ onNavigate }: DashboardPageProps) {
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
      {/* Dashboard header */}
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="text-lg font-bold text-primary tracking-tight">PulmoBreath</span>
            <span className="hidden sm:block text-xs font-medium text-gray-400 uppercase tracking-wider">Dashboard</span>
          </div>
          <div className="flex items-center gap-3">
            {report && (
              <button
                onClick={() => { setReport(null); setRawData(null); setError(null) }}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
                New Analysis
              </button>
            )}
            <button
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
              </svg>
              Sign out
            </button>
          </div>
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
