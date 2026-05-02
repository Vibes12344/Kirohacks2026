import { useState } from 'react'
import type { ClinicalReport, GPFlag as GPFlagType, RawRow } from '../types.ts'

/* ------------------------------------------------------------------ */
/*  Small reusable pieces                                              */
/* ------------------------------------------------------------------ */

const directionConfig = {
  'elevated':     { label: 'Elevated',     bg: 'bg-elevated-bg',      text: 'text-elevated',      ring: 'ring-red-200' },
  'within-range': { label: 'Within Range', bg: 'bg-within-range-bg',  text: 'text-within-range',  ring: 'ring-green-200' },
  'reduced':      { label: 'Reduced',      bg: 'bg-reduced-bg',       text: 'text-reduced',       ring: 'ring-blue-200' },
} as const

function DirectionBadge({ direction }: { direction: 'elevated' | 'within-range' | 'reduced' }) {
  const c = directionConfig[direction]
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ring-1 ${c.bg} ${c.text} ${c.ring}`}>
      {c.label}
    </span>
  )
}

function GPFlagBanner({ gpFlag }: { gpFlag: GPFlagType }) {
  const referral = gpFlag.threshold_met
  return (
    <div
      className={`rounded-xl p-5 border-2 ${
        referral
          ? 'bg-gp-referral-bg border-gp-referral'
          : 'bg-gp-routine-bg border-gp-routine'
      }`}
      role="alert"
      aria-live="polite"
    >
      <p className={`text-[0.65rem] font-bold uppercase tracking-widest mb-1.5 ${
        referral ? 'text-gp-referral' : 'text-gp-routine'
      }`}>
        GP Action
      </p>
      <p className={`text-base font-semibold leading-snug ${
        referral ? 'text-gp-referral' : 'text-gp-routine'
      }`}>
        {gpFlag.text}
      </p>
    </div>
  )
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-gray-50 rounded-lg px-4 py-3">
      <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-gray-400">{label}</p>
      <p className="text-lg font-bold text-gray-900 mt-0.5">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Main dual-panel component                                          */
/* ------------------------------------------------------------------ */

interface DualPanelViewProps {
  report: ClinicalReport
  rawData: RawRow[]
}

export default function DualPanelView({ report, rawData }: DualPanelViewProps) {
  const [selectedCompound, setSelectedCompound] = useState<string | null>(null)
  const pulm = report.pulmonologist_report

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-[1024px]">

      {/* ============ LEFT PANEL — Raw GC-MS ============ */}
      <section className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden" aria-label="Raw GC-MS data">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">Raw GC-MS Input</h2>
          <div className="flex gap-3 text-xs text-gray-400">
            <span>Sample <span className="font-mono font-medium text-gray-600">{report.sample_id}</span></span>
            <span>Lab <span className="font-mono font-medium text-gray-600">{pulm.lab_id}</span></span>
          </div>
        </div>

        <div className="overflow-auto max-h-[calc(100vh-16rem)]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-gray-50/95 backdrop-blur-sm">
              <tr>
                <th className="text-left px-6 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Compound</th>
                <th className="text-right px-6 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Retention Time</th>
                <th className="text-right px-6 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Peak Area</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rawData.map((row, i) => {
                const isSelected = selectedCompound === row.compound_name
                return (
                  <tr
                    key={i}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50 ring-2 ring-inset ring-primary/30'
                        : 'hover:bg-gray-50'
                    }`}
                    onClick={() => setSelectedCompound(row.compound_name ?? null)}
                    tabIndex={0}
                    role="button"
                    aria-pressed={isSelected}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setSelectedCompound(row.compound_name ?? null)
                    }}
                  >
                    <td className="px-6 py-2.5 font-medium text-gray-900">{row.compound_name}</td>
                    <td className="px-6 py-2.5 text-right font-mono text-gray-600">{row.retention_time}</td>
                    <td className="px-6 py-2.5 text-right font-mono text-gray-600">{Number(row.peak_area).toLocaleString()}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ============ RIGHT PANEL — Clinical Report ============ */}
      <section className="space-y-5" aria-label="Clinical report">

        {/* GP Flag */}
        <GPFlagBanner gpFlag={report.gp_flag} />

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-3">
          <StatCard
            label="Risk Score"
            value={`${(pulm.risk_score * 100).toFixed(1)}%`}
          />
          <StatCard
            label="95% CI"
            value={`${(pulm.confidence_interval_95[0] * 100).toFixed(1)}–${(pulm.confidence_interval_95[1] * 100).toFixed(1)}%`}
          />
          <StatCard
            label="Model"
            value={pulm.model_version.replace('pulmobreath-', '')}
          />
        </div>

        {/* Warnings */}
        {(pulm.completeness_warnings.length > 0 || pulm.data_gap_warnings.length > 0) && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-5 py-4 space-y-1" role="alert">
            {pulm.completeness_warnings.map((w, i) => (
              <p key={`cw-${i}`} className="text-sm text-amber-800">⚠️ {w}</p>
            ))}
            {pulm.data_gap_warnings.map((w, i) => (
              <p key={`dg-${i}`} className="text-sm text-amber-800">⚠️ {w}</p>
            ))}
          </div>
        )}

        {/* Lipid Peroxidation Panel */}
        {pulm.lipid_peroxidation_panel.length > 0 && (
          <div className="bg-amber-50/60 rounded-2xl border border-amber-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-amber-200/60">
              <h3 className="text-sm font-semibold text-gray-900">Lipid Peroxidation Panel</h3>
              {pulm.lipid_peroxidation_annotation && (
                <p className="text-sm font-semibold text-elevated mt-1">
                  {pulm.lipid_peroxidation_annotation}
                </p>
              )}
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-amber-100/40">
                  <th className="text-left px-5 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">Compound</th>
                  <th className="text-right px-5 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">ppb</th>
                  <th className="text-right px-5 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">Z-Score</th>
                  <th className="text-right px-5 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {pulm.lipid_peroxidation_panel.map((entry, i) => (
                  <tr key={i}>
                    <td className="px-5 py-2.5 font-medium text-gray-900">{entry.compound_name}</td>
                    <td className="px-5 py-2.5 text-right font-mono text-gray-600">{entry.concentration_ppb.toFixed(3)}</td>
                    <td className="px-5 py-2.5 text-right font-mono text-gray-600">{entry.z_score.toFixed(2)}</td>
                    <td className="px-5 py-2.5 text-right"><DirectionBadge direction={entry.direction} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Full compound table */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-900">Compound Analysis</h3>
          </div>
          <div className="overflow-auto max-h-[calc(100vh-32rem)]">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-50/95 backdrop-blur-sm">
                <tr>
                  <th className="text-left px-6 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Compound</th>
                  <th className="text-right px-6 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Z-Score</th>
                  <th className="text-right px-6 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Mean</th>
                  <th className="text-right px-6 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">SD</th>
                  <th className="text-right px-6 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pulm.compounds.map((c, i) => {
                  const isHighlighted = selectedCompound === c.compound_name
                  return (
                    <tr
                      key={i}
                      id={`zscore-${c.compound_name.replace(/\s+/g, '-')}`}
                      className={`transition-colors ${
                        isHighlighted
                          ? 'bg-blue-50 ring-2 ring-inset ring-primary/30'
                          : ''
                      }`}
                    >
                      <td className="px-6 py-2.5 font-medium text-gray-900">{c.compound_name}</td>
                      <td className="px-6 py-2.5 text-right font-mono text-gray-600">{c.z_score.toFixed(2)}</td>
                      <td className="px-6 py-2.5 text-right font-mono text-gray-400">{c.baseline_mean.toFixed(3)}</td>
                      <td className="px-6 py-2.5 text-right font-mono text-gray-400">{c.baseline_std.toFixed(3)}</td>
                      <td className="px-6 py-2.5 text-right"><DirectionBadge direction={c.direction} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  )
}
