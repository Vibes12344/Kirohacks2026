import { useState, useRef, useCallback } from 'react'
import type { UploadOptions } from '../types.ts'

interface UploadPanelProps {
  onUpload: (files: File[], options: UploadOptions) => void
  loading: boolean
  error: string | null
  progress?: { current: number; total: number; fileName: string } | null
}

interface CsvPreview {
  rows: number
  compounds: string[]
  sampleId: string | null
}

interface FileEntry {
  file: File
  preview: CsvPreview | null
}

function parseCsvPreview(text: string): CsvPreview {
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

export default function UploadPanel({ onUpload, loading, error, progress }: UploadPanelProps) {
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [labId, setLabId] = useState('LAB-001')
  const [age, setAge] = useState(60)
  const [sex, setSex] = useState('not-specified')
  const [smoking, setSmoking] = useState('never')
  const [depth, setDepth] = useState(1.0)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const addFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(f => f.name.endsWith('.csv'))
    if (files.length === 0) return

    // Reject files over 10 MB
    const MAX_FILE_SIZE = 10 * 1024 * 1024
    const oversized = files.filter(f => f.size > MAX_FILE_SIZE)
    if (oversized.length > 0) {
      // Silently skip oversized files — they'd fail on the backend anyway
      const valid = files.filter(f => f.size <= MAX_FILE_SIZE)
      if (valid.length === 0) return
      files.length = 0
      files.push(...valid)
    }

    // Deduplicate by name
    const existing = new Set(entries.map(e => e.file.name))
    const newFiles = files.filter(f => !existing.has(f.name))
    const newEntries: FileEntry[] = await Promise.all(
      newFiles.map(async (file) => {
        const text = await file.text()
        return { file, preview: parseCsvPreview(text) }
      })
    )
    setEntries(prev => [...prev, ...newEntries])
  }, [entries])

  const removeFile = useCallback((idx: number) => {
    setEntries(prev => prev.filter((_, i) => i !== idx))
  }, [])

  const clearAll = useCallback(() => {
    setEntries([])
    if (fileRef.current) fileRef.current.value = ''
  }, [])

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault()
    if (entries.length === 0) return
    onUpload(entries.map(e => e.file), { labId, age, sex, smoking, depth })
  }, [entries, onUpload, labId, age, sex, smoking, depth])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    addFiles(e.dataTransfer.files)
  }, [addFiles])

  const openFilePicker = useCallback(() => fileRef.current?.click(), [])

  const hasFiles = entries.length > 0
  const step = !hasFiles ? 1 : 2

  return (
    <div className="max-w-2xl mx-auto">
      {/* Step indicator */}
      <div className="flex items-center justify-center gap-3 mb-8">
        {[
          { n: 1, label: 'Upload CSV' },
          { n: 2, label: 'Patient Details' },
        ].map((s) => (
          <div key={s.n} className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300 ${
              step >= s.n ? 'bg-primary text-white shadow-md shadow-primary/20' : 'bg-gray-100 text-gray-400'
            }`}>
              {step > s.n ? (
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
              ) : s.n}
            </div>
            <span className={`text-xs font-medium transition-colors ${step >= s.n ? 'text-gray-900' : 'text-gray-400'}`}>{s.label}</span>
            {s.n < 2 && <div className={`w-12 h-0.5 mx-1 rounded transition-colors ${step > s.n ? 'bg-primary' : 'bg-gray-200'}`} />}
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit}>
        {/* ── Drop zone ── */}
        <div
          className={`relative rounded-2xl border-2 border-dashed transition-all duration-300 cursor-pointer overflow-hidden ${
            hasFiles
              ? 'border-primary/30 bg-blue-50/20'
              : dragOver
                ? 'border-primary bg-blue-50 shadow-lg shadow-primary/10'
                : 'border-gray-300 bg-white hover:border-primary/40 hover:bg-gray-50/50'
          }`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={!hasFiles ? openFilePicker : undefined}
          role="button"
          tabIndex={0}
          aria-label="Upload CSV files"
          onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !hasFiles) openFilePicker() }}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            multiple
            hidden
            onChange={(e) => { if (e.target.files) addFiles(e.target.files) }}
          />

          {!hasFiles ? (
            <div className="p-12 text-center">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-100 to-blue-50 flex items-center justify-center mb-5 shadow-sm">
                <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
                </svg>
              </div>
              <p className="text-base font-semibold text-gray-800">Drop your GC-MS files here</p>
              <p className="text-sm text-gray-500 mt-1.5">
                or <span className="text-primary font-medium underline underline-offset-2 decoration-primary/30">browse files</span>
              </p>
              <p className="text-xs text-gray-400 mt-3">You can select multiple CSV files at once</p>
              <div className="mt-4 flex items-center justify-center gap-4 text-xs text-gray-400">
                <span className="flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                  </svg>
                  .csv format
                </span>
                <span className="w-px h-3 bg-gray-200" />
                <span>sample_id, compound_name, retention_time, peak_area</span>
              </div>
            </div>
          ) : (
            <div className="p-4">
              {/* File list header */}
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold text-gray-500">
                  {entries.length} file{entries.length > 1 ? 's' : ''} selected
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); openFilePicker() }}
                    className="text-xs font-medium text-primary hover:text-primary-light transition-colors"
                  >
                    + Add more
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); clearAll() }}
                    className="text-xs font-medium text-gray-400 hover:text-red-500 transition-colors"
                  >
                    Clear all
                  </button>
                </div>
              </div>

              {/* File entries */}
              <div className="space-y-2">
                {entries.map((entry, idx) => (
                  <div key={entry.file.name} className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 px-4 py-3">
                    {/* Icon */}
                    <div className="shrink-0 w-9 h-10 rounded-lg bg-gradient-to-br from-emerald-100 to-emerald-50 flex flex-col items-center justify-center border border-emerald-200">
                      <svg className="w-4 h-4 text-emerald-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                      </svg>
                      <span className="text-[0.4rem] font-bold text-emerald-600 uppercase">CSV</span>
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{entry.file.name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-gray-400">{(entry.file.size / 1024).toFixed(1)} KB</span>
                        {entry.preview && (
                          <>
                            {entry.preview.sampleId && (
                              <span className="text-xs font-mono text-primary">{entry.preview.sampleId}</span>
                            )}
                            <span className={`text-xs font-medium ${
                              (entry.preview.compounds.length) >= 15 ? 'text-emerald-600' : (entry.preview.compounds.length) >= 10 ? 'text-amber-600' : 'text-red-600'
                            }`}>
                              {entry.preview.compounds.length} compounds
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Processing indicator */}
                    {loading && progress && progress.current === idx + 1 && (
                      <svg className="animate-spin w-4 h-4 text-primary shrink-0" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    )}
                    {loading && progress && progress.current > idx + 1 && (
                      <svg className="w-4 h-4 text-green-500 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                      </svg>
                    )}

                    {/* Remove */}
                    {!loading && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); removeFile(idx) }}
                        className="shrink-0 w-6 h-6 rounded-full hover:bg-red-50 flex items-center justify-center text-gray-300 hover:text-red-500 transition-colors"
                        aria-label={`Remove ${entry.file.name}`}
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Patient & Lab details (step 2) ── */}
        <div className={`transition-all duration-500 overflow-hidden ${hasFiles ? 'max-h-[900px] opacity-100 mt-5' : 'max-h-0 opacity-0'}`}>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/60">
              <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                </svg>
                Patient &amp; Lab Details
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Applied to all {entries.length} sample{entries.length > 1 ? 's' : ''}
              </p>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <label htmlFor="lab-id" className="block text-xs font-medium text-gray-500 mb-1.5">Laboratory ID</label>
                <div className="relative">
                  <input id="lab-id" type="text" value={labId} onChange={(e) => setLabId(e.target.value)} className="input pl-9" />
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3" />
                  </svg>
                </div>
                <p className="text-[0.65rem] text-gray-400 mt-1">Calibration factor is looked up from the lab registry</p>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label htmlFor="patient-age" className="block text-xs font-medium text-gray-500 mb-1.5">Age</label>
                  <input id="patient-age" type="number" min={1} max={120} value={age} onChange={(e) => setAge(Number(e.target.value))} className="input text-center" />
                </div>
                <div>
                  <label htmlFor="patient-sex" className="block text-xs font-medium text-gray-500 mb-1.5">Sex</label>
                  <select id="patient-sex" value={sex} onChange={(e) => setSex(e.target.value)} className="input">
                    <option value="not-specified">Not specified</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="smoking-status" className="block text-xs font-medium text-gray-500 mb-1.5">Smoking</label>
                  <select id="smoking-status" value={smoking} onChange={(e) => setSmoking(e.target.value)} className="input">
                    <option value="never">Never</option>
                    <option value="former">Former</option>
                    <option value="current">Current</option>
                  </select>
                </div>
              </div>

              <div className="rounded-lg bg-blue-50/60 border border-blue-100 px-4 py-2.5 flex items-center gap-3">
                <svg className="w-4 h-4 text-primary/60 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
                </svg>
                <p className="text-xs text-primary/80">
                  Baseline stratum: <span className="font-semibold">{getAgeBand(age)}_{sex}_{smoking}</span>
                </p>
              </div>

              <button type="button" onClick={() => setShowAdvanced(!showAdvanced)} className="flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-gray-600 transition-colors">
                <svg className={`w-3 h-3 transition-transform ${showAdvanced ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                </svg>
                Advanced options
              </button>

              <div className={`overflow-hidden transition-all duration-300 ${showAdvanced ? 'max-h-32 opacity-100' : 'max-h-0 opacity-0'}`}>
                <div>
                  <label htmlFor="sample-depth" className="block text-xs font-medium text-gray-500 mb-1.5">Sample Fraction Depth</label>
                  <input id="sample-depth" type="range" min={0} max={2} step={0.01} value={depth} onChange={(e) => setDepth(Number(e.target.value))} className="w-full accent-primary" />
                  <div className="flex justify-between text-[0.6rem] text-gray-400 mt-1">
                    <span>0.0</span>
                    <span className="font-semibold text-gray-600">{depth.toFixed(2)}</span>
                    <span>2.0</span>
                  </div>
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-start gap-2" role="alert">
                  <svg className="w-4 h-4 text-red-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
                  </svg>
                  <div>
                    <p className="text-sm font-semibold text-red-800">Analysis failed</p>
                    <p className="text-sm text-red-700 mt-0.5">{error}</p>
                  </div>
                </div>
              )}

              {/* Progress bar for batch */}
              {loading && progress && entries.length > 1 && (
                <div>
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-1.5">
                    <span>Processing {progress.fileName}…</span>
                    <span>{progress.current} / {progress.total}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                    <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${(progress.current / progress.total) * 100}%` }} />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={entries.length === 0 || loading}
                className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-white bg-primary hover:bg-primary-light transition-all disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-primary/30 focus:ring-offset-2 shadow-md shadow-primary/15 hover:shadow-lg hover:shadow-primary/20"
              >
                {loading ? (
                  <span className="inline-flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Analyzing {progress ? `${progress.current} of ${progress.total}` : ''}…
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    Analyze {entries.length} sample{entries.length > 1 ? 's' : ''}
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                    </svg>
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}

function getAgeBand(age: number): string {
  if (age < 20) return '<20'
  if (age < 30) return '20-29'
  if (age < 40) return '30-39'
  if (age < 50) return '40-49'
  if (age < 60) return '50-59'
  if (age < 70) return '60-69'
  return '70-79'
}
