import { useState, useCallback } from 'react'
import UploadPanel from '../components/UploadPanel.tsx'
import DualPanelView from '../components/DualPanelView.tsx'
import { useAuth } from '../context/AuthContext.tsx'
import { saveReport } from '../lib/firestore.ts'
import type { ClinicalReport, RawRow, UploadOptions } from '../types.ts'

function parseCSV(text: string): RawRow[] {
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

interface Session {
  id: string
  label: string
  report: ClinicalReport
  rawData: RawRow[]
}

interface DashboardPageProps {
  onNavigate: (path: string) => void
}

export default function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { currentUser, logout } = useAuth()
  const [sessions, setSessions] = useState<Session[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [uploadOpen, setUploadOpen] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [progress, setProgress] = useState<{ current: number; total: number; fileName: string } | null>(null)

  const activeSession = sessions.find(s => s.id === activeId) ?? null

  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await logout()
      onNavigate('/')
    } catch {
      setSigningOut(false)
    }
  }

  const handleUpload = async (files: File[], options: UploadOptions) => {
    setError(null)
    setLoading(true)
    setProgress(null)

    const newSessions: Session[] = []
    let lastId: string | null = null

    for (let i = 0; i < files.length; i++) {
      const file = files[i]!
      setProgress({ current: i + 1, total: files.length, fileName: file.name })

      try {
        // Read the file ONCE into memory — avoids the "file could not be read"
        // permission error that occurs when the same File object is accessed
        // multiple times after the file picker has been dismissed.
        const buffer = await file.arrayBuffer()
        const text = new TextDecoder('utf-8').decode(buffer)
        const rawData = parseCSV(text)

        // Re-create a Blob from the already-read buffer so FormData doesn't
        // need to re-open the original file handle.
        const blob = new Blob([buffer], { type: 'text/csv' })
        const formData = new FormData()
        formData.append('file', blob, file.name)
        formData.append('lab_id', options.labId)
        formData.append('patient_age', String(options.age))
        formData.append('patient_sex', options.sex)
        formData.append('patient_smoking', options.smoking)
        formData.append('sample_fraction_depth', String(options.depth))

        const res = await fetch('/api/upload', { method: 'POST', body: formData })

        if (!res.ok) {
          const err: { detail?: { message?: string } } = await res.json()
          throw new Error(`${file.name}: ${err.detail?.message ?? 'Upload failed'}`)
        }

        const report: ClinicalReport = await res.json()

        // Persist to Firestore — owner_id is set automatically from auth.currentUser.
        // Use a timeout so a hanging Firestore write can't block the upload loop.
        try {
          await Promise.race([
            saveReport(report),
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error('Firestore save timed out')), 10_000),
            ),
          ])
        } catch (firestoreErr) {
          console.warn('[DashboardPage] Firestore save failed (non-fatal):', firestoreErr)
        }

        const id = crypto.randomUUID()
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        const label = `${report.sample_id} · ${time}`

        const session: Session = { id, label, report, rawData }
        newSessions.push(session)
        lastId = id

        // Add each session as it completes so tabs appear progressively
        setSessions(prev => [...prev, session])
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        setError(prev => prev ? `${prev}\n${msg}` : msg)
        // Continue processing remaining files
      }
    }

    if (lastId) {
      setActiveId(lastId)
      setUploadOpen(false)
    }

    setLoading(false)
    setProgress(null)
  }

  const closeSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setSessions(prev => {
      const next = prev.filter(s => s.id !== id)
      if (activeId === id) {
        const idx = prev.findIndex(s => s.id === id)
        const fallback = next[idx] ?? next[idx - 1] ?? null
        setActiveId(fallback?.id ?? null)
        if (!fallback) setUploadOpen(true)
      }
      return next
    })
  }

  const openNewUpload = useCallback(() => {
    setActiveId(null)
    setUploadOpen(true)
    setError(null)
  }, [])

  const hasTabs = sessions.length > 0

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-200 shadow-sm shrink-0">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <button
              onClick={() => onNavigate('/')}
              className="flex items-center gap-1 text-lg font-bold text-primary tracking-tight hover:text-primary-light transition-colors cursor-pointer"
            >
              <img src="/ChatGPT_Image_May_2__2026__07_14_08_PM-removebg-preview.png" alt="PulmoBreath logo" className="h-10 w-10 object-contain" />
              PulmoBreath
            </button>
            <button
              onClick={() => { setActiveId(null); setUploadOpen(true); setError(null) }}
              className="hidden sm:block text-xs font-medium text-gray-400 uppercase tracking-wider hover:text-primary transition-colors cursor-pointer"
            >
              Dashboard
            </button>
          </div>
          <div className="flex items-center gap-3">
            {currentUser?.email && (
              <span className="hidden sm:block text-xs text-slate-400 font-mono truncate max-w-[180px]">
                {currentUser.email}
              </span>
            )}
            <button
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
              </svg>
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* ── Tab bar ── */}
      {hasTabs && (
        <div className="bg-white border-b border-gray-200 shrink-0">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex items-end gap-0.5 overflow-x-auto">
              {sessions.map(s => {
                const isActive = activeId === s.id && !uploadOpen
                return (
                  <button
                    key={s.id}
                    onClick={() => { setActiveId(s.id); setUploadOpen(false) }}
                    className={`group relative flex items-center gap-2 px-4 py-3 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                      isActive
                        ? 'border-primary text-primary bg-blue-50/40'
                        : 'border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-50'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      s.report.gp_flag.threshold_met ? 'bg-red-500' : 'bg-green-500'
                    }`} />
                    <span className="max-w-[160px] truncate">{s.label}</span>
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={`Close ${s.label}`}
                      onClick={(e) => closeSession(s.id, e)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') closeSession(s.id, e as unknown as React.MouseEvent) }}
                      className="ml-1 w-4 h-4 rounded flex items-center justify-center text-gray-400 opacity-0 group-hover:opacity-100 hover:bg-gray-200 hover:text-gray-700 transition-all"
                    >
                      <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                      </svg>
                    </span>
                  </button>
                )
              })}

              <button
                onClick={openNewUpload}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs font-medium border-b-2 transition-colors ${
                  uploadOpen
                    ? 'border-primary text-primary bg-blue-50/40'
                    : 'border-transparent text-gray-400 hover:text-gray-700 hover:bg-gray-50'
                }`}
                aria-label="New analysis"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
                New
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Content ── */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        {uploadOpen || !activeSession ? (
          <UploadPanel onUpload={handleUpload} loading={loading} error={error} progress={progress} />
        ) : (
          <DualPanelView report={activeSession.report} rawData={activeSession.rawData} />
        )}
      </main>
    </div>
  )
}
