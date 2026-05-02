import { useState, useRef } from 'react'
import type { UploadOptions } from '../types.ts'

interface UploadPanelProps {
  onUpload: (file: File, options: UploadOptions) => void
  loading: boolean
  error: string | null
}

export default function UploadPanel({ onUpload, loading, error }: UploadPanelProps) {
  const [file, setFile] = useState<File | null>(null)
  const [labId, setLabId] = useState('LAB-001')
  const [age, setAge] = useState(60)
  const [sex, setSex] = useState('not-specified')
  const [smoking, setSmoking] = useState('never')
  const [depth, setDepth] = useState(1.0)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return
    onUpload(file, { labId, age, sex, smoking, depth })
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const dropped = e.dataTransfer.files[0]
    if (dropped?.name.endsWith('.csv')) {
      setFile(dropped)
    }
  }

  const openFilePicker = () => fileRef.current?.click()

  return (
    <div className="max-w-xl mx-auto">
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        {/* Drop zone */}
        <div
          className={`
            relative p-10 text-center cursor-pointer transition-all border-b border-gray-200
            ${dragOver
              ? 'bg-blue-50 border-b-blue-300'
              : 'bg-gray-50/50 hover:bg-gray-50'
            }
          `}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={openFilePicker}
          role="button"
          tabIndex={0}
          aria-label="Upload CSV file"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') openFilePicker()
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            hidden
            onChange={(e) => {
              const selected = e.target.files?.[0]
              if (selected) setFile(selected)
            }}
          />

          <div className="mx-auto w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center mb-4">
            <svg className="w-6 h-6 text-primary" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
            </svg>
          </div>

          {file ? (
            <div>
              <p className="text-sm font-semibold text-primary">{file.name}</p>
              <p className="text-xs text-gray-400 mt-1">{(file.size / 1024).toFixed(1)} KB — click to change</p>
            </div>
          ) : (
            <div>
              <p className="text-sm font-medium text-gray-700">
                Drop a GC-MS CSV file here, or <span className="text-primary underline underline-offset-2">browse</span>
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Required columns: sample_id, compound_name, retention_time, peak_area
              </p>
            </div>
          )}
        </div>

        {/* Form fields */}
        <div className="p-6 space-y-5">
          <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider">
            Patient &amp; Lab Details
          </h2>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Laboratory ID" htmlFor="lab-id">
              <input
                id="lab-id"
                type="text"
                value={labId}
                onChange={(e) => setLabId(e.target.value)}
                className="input"
              />
            </Field>

            <Field label="Patient Age" htmlFor="patient-age">
              <input
                id="patient-age"
                type="number"
                min={1}
                max={120}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="input"
              />
            </Field>

            <Field label="Sex" htmlFor="patient-sex">
              <select
                id="patient-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value)}
                className="input"
              >
                <option value="not-specified">Not specified</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </Field>

            <Field label="Smoking Status" htmlFor="smoking-status">
              <select
                id="smoking-status"
                value={smoking}
                onChange={(e) => setSmoking(e.target.value)}
                className="input"
              >
                <option value="never">Never</option>
                <option value="former">Former</option>
                <option value="current">Current</option>
              </select>
            </Field>

            <Field label="Sample Fraction Depth" htmlFor="sample-depth" className="col-span-2">
              <input
                id="sample-depth"
                type="number"
                step="0.01"
                min={0}
                max={2}
                value={depth}
                onChange={(e) => setDepth(Number(e.target.value))}
                className="input"
              />
            </Field>
          </div>

          {/* Error */}
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800" role="alert">
              <span className="font-semibold">Error:</span> {error}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={!file || loading}
            className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-primary hover:bg-primary-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-primary/30 focus:ring-offset-1"
          >
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Processing…
              </span>
            ) : (
              'Analyse Sample'
            )}
          </button>
        </div>
      </form>
    </div>
  )
}

function Field({ label, htmlFor, className, children }: {
  label: string
  htmlFor: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-gray-500 mb-1.5">
        {label}
      </label>
      {children}
    </div>
  )
}
