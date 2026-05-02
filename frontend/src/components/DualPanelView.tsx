import { useState } from 'react'
import type { ClinicalReport, RawRow, CompoundZScore } from '../types.ts'

/* ── Cap warning icon with tooltip ── */
const CAP_TOOLTIP = 'This measurement was an extreme outlier and was capped to maintain model stability.'

function CapWarningIcon() {
  return (
    <span
      className="relative group inline-flex items-center"
      aria-label={CAP_TOOLTIP}
    >
      {/* Icon — amber-700 on white gives contrast ratio ~5.9:1, exceeding WCAG AA 4.5:1 */}
      <svg
        className="w-3.5 h-3.5 text-amber-700 shrink-0"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
          clipRule="evenodd"
        />
      </svg>
      {/* Tooltip */}
      <span
        role="tooltip"
        className={[
          'pointer-events-none absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2',
          'w-56 rounded-lg bg-gray-900 px-3 py-2 text-xs text-white leading-snug shadow-lg',
          'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
          'transition-opacity duration-150',
        ].join(' ')}
      >
        {CAP_TOOLTIP}
        {/* Arrow */}
        <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900" />
      </span>
    </span>
  )
}

/* ── Direction badge ── */
const directionConfig = {
  'elevated':     { label: 'Elevated',     bg: 'bg-elevated-bg',      text: 'text-elevated',      ring: 'ring-red-200',   bar: 'bg-red-400' },
  'within-range': { label: 'Within Range', bg: 'bg-within-range-bg',  text: 'text-within-range',  ring: 'ring-green-200', bar: 'bg-green-400' },
  'reduced':      { label: 'Reduced',      bg: 'bg-reduced-bg',       text: 'text-reduced',       ring: 'ring-blue-200',  bar: 'bg-blue-400' },
} as const

function DirectionBadge({ direction }: { direction: 'elevated' | 'within-range' | 'reduced' }) {
  const c = directionConfig[direction]
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ring-1 ${c.bg} ${c.text} ${c.ring}`}>
      {c.label}
    </span>
  )
}

/* ── Z-score bar ── */
function ZScoreBar({ zscore, direction }: { zscore: number; direction: 'elevated' | 'within-range' | 'reduced' }) {
  const maxZ = 4
  const pct = Math.min(Math.abs(zscore) / maxZ * 100, 100)
  const barColor = directionConfig[direction].bar
  return (
    <div className="flex items-center gap-2 w-28">
      <div className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
        <div className={`h-full rounded-full ${barColor} transition-all duration-500`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-mono text-gray-600 w-10 text-right">{zscore.toFixed(2)}</span>
    </div>
  )
}

/* ── Share helper ── */
function useShareLink(report: ClinicalReport) {
  const [state, setState] = useState<'idle' | 'confirm' | 'copied'>('idle')

  const handleClick = () => {
    if (state === 'idle') {
      // First click: show warning
      setState('confirm')
      // Auto-dismiss after 6 seconds if not confirmed
      setTimeout(() => setState(prev => prev === 'confirm' ? 'idle' : prev), 6000)
      return
    }

    if (state === 'confirm') {
      // Second click: actually copy
      const json = JSON.stringify(report)
      const bytes = new TextEncoder().encode(json)
      let binary = ''
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!)
      const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      const url = `${window.location.origin}${window.location.pathname}#/report/${b64}`

      const fallback = (text: string) => {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.left = '-9999px'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }

      const onSuccess = () => { setState('copied'); setTimeout(() => setState('idle'), 2500) }

      try {
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(url).then(onSuccess, () => { fallback(url); onSuccess() })
        } else { fallback(url); onSuccess() }
      } catch { fallback(url); onSuccess() }
    }
  }

  const dismiss = () => setState('idle')

  return { state, handleClick, dismiss }
}

/* ── Compound card (for compound grid view) ── */
function CompoundCard({ compound, selected, onClick, capped }: {
  compound: CompoundZScore
  selected: boolean
  onClick: () => void
  capped: boolean
}) {
  const cfg = directionConfig[compound.direction]
  return (
    <button
      onClick={onClick}
      className={`text-left rounded-xl border p-3 transition-all duration-200 ${
        selected
          ? 'border-primary bg-blue-50 shadow-md ring-2 ring-primary/20'
          : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm'
      }`}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-semibold text-gray-900 truncate">{compound.compound_name}</span>
        <div className="flex items-center gap-1">
          {capped && <CapWarningIcon />}
          <span className={`w-1.5 h-1.5 rounded-full ${cfg.bar}`} />
        </div>
      </div>
      <ZScoreBar zscore={compound.z_score} direction={compound.direction} />
    </button>
  )
}

/* ── Tab button ── */
function TabButton({ active, onClick, children, count }: {
  active: boolean; onClick: () => void; children: React.ReactNode; count?: number
}) {
  return (
    <button
      onClick={onClick}
      className={`relative px-4 py-2.5 text-xs font-semibold transition-colors border-b-2 ${
        active
          ? 'border-primary text-primary'
          : 'border-transparent text-gray-400 hover:text-gray-600'
      }`}
    >
      {children}
      {count !== undefined && (
        <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[0.6rem] font-bold ${
          active ? 'bg-primary/10 text-primary' : 'bg-gray-100 text-gray-400'
        }`}>{count}</span>
      )}
    </button>
  )
}

/* ── Main component ── */
interface DualPanelViewProps {
  report: ClinicalReport
  rawData: RawRow[]
}

export default function DualPanelView({ report, rawData }: DualPanelViewProps) {
  const [tab, setTab] = useState<'summary' | 'compounds' | 'raw'>('summary')
  const [selectedCompound, setSelectedCompound] = useState<string | null>(null)
  const { state: shareState, handleClick: shareClick, dismiss: shareDismiss } = useShareLink(report)

  const pulm = report.pulmonologist_report
  const referral = report.gp_flag.threshold_met
  const flagColor = referral ? 'text-gp-referral' : 'text-gp-routine'
  const flagBorder = referral ? 'border-gp-referral' : 'border-gp-routine'
  const flagBg = referral ? 'bg-gp-referral-bg' : 'bg-gp-routine-bg'
  const elevatedCount = pulm.compounds.filter(c => c.direction !== 'within-range').length

  // Derive the set of compound names that were capped, by parsing cap_warnings
  const cappedCompounds = new Set<string>(
    (report.cap_warnings ?? []).flatMap((w) => {
      const match = w.match(/for '([^']+)'/)
      return match ? [match[1]!] : []
    })
  )

  const selectedData = pulm.compounds.find(c => c.compound_name === selectedCompound)

  return (
    <div className="space-y-5 max-w-5xl mx-auto">

      {/* ── GP Flag hero ── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        {/* Header bar */}
        <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between bg-gray-50/60">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Analysis complete</span>
            </div>
            <span className="hidden sm:block text-xs text-gray-300">|</span>
            <span className="hidden sm:block text-xs font-mono text-gray-400">
              {report.sample_id} · {pulm.lab_id}
            </span>
          </div>
          <button
            onClick={shareClick}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              shareState === 'copied'
                ? 'bg-green-100 text-green-700 ring-1 ring-green-300'
                : shareState === 'confirm'
                  ? 'bg-amber-100 text-amber-700 ring-1 ring-amber-300 animate-pulse'
                  : 'bg-white text-gray-600 hover:text-primary ring-1 ring-gray-200 hover:ring-primary/30'
            }`}
          >
            {shareState === 'copied' ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
                Copied
              </>
            ) : shareState === 'confirm' ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
                </svg>
                Click again to confirm
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z" />
                </svg>
                Share
              </>
            )}
          </button>
        </div>

        {/* Flag + stats */}
        <div className="p-5">
          {/* Share warning */}
          {shareState === 'confirm' && (
            <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-3" role="alert">
              <svg className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
              </svg>
              <div className="flex-1">
                <p className="text-sm font-semibold text-amber-900">This link contains sensitive medical data</p>
                <p className="text-xs text-amber-700 mt-0.5 leading-relaxed">
                  Only share with the patient or their authorized representative. Anyone with this link can view the full report. Do not share with untrusted parties.
                </p>
              </div>
              <button
                onClick={shareDismiss}
                className="shrink-0 w-5 h-5 rounded-full hover:bg-amber-200 flex items-center justify-center text-amber-400 hover:text-amber-600 transition-colors"
                aria-label="Dismiss"
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}
          <div className={`rounded-xl p-5 border-2 ${flagBg} ${flagBorder}`}>
            <p className={`text-[0.65rem] font-bold uppercase tracking-widest mb-1.5 ${flagColor}`}>GP Action</p>
            <p className={`text-base font-semibold leading-snug ${flagColor}`}>{report.gp_flag.text}</p>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2">
            <div className="bg-gray-50 rounded-lg px-3 py-2.5 text-center">
              <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Risk</p>
              <p className="text-sm font-bold text-gray-900 mt-0.5">{(pulm.risk_score * 100).toFixed(1)}%</p>
            </div>
            <div className="bg-gray-50 rounded-lg px-3 py-2.5 text-center">
              <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">95% CI</p>
              <p className="text-sm font-bold text-gray-900 mt-0.5">
                {(pulm.confidence_interval_95[0] * 100).toFixed(1)}–{(pulm.confidence_interval_95[1] * 100).toFixed(1)}%
              </p>
            </div>
            <div className="bg-gray-50 rounded-lg px-3 py-2.5 text-center">
              <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Flagged</p>
              <p className="text-sm font-bold text-gray-900 mt-0.5">{elevatedCount} / {pulm.compounds.length}</p>
            </div>
            <div className="bg-gray-50 rounded-lg px-3 py-2.5 text-center">
              <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Model</p>
              <p className="text-sm font-bold text-gray-900 mt-0.5 truncate">{pulm.model_version.replace('pulmobreath-', '')}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Tab bar ── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="flex border-b border-gray-100 px-2">
          <TabButton active={tab === 'summary'} onClick={() => setTab('summary')}>Summary</TabButton>
          <TabButton active={tab === 'compounds'} onClick={() => setTab('compounds')} count={pulm.compounds.length}>Compounds</TabButton>
          <TabButton active={tab === 'raw'} onClick={() => setTab('raw')} count={rawData.length}>Raw Data</TabButton>
        </div>

        <div className="p-5">
          {/* ── Summary tab ── */}
          {tab === 'summary' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Clinical Summary</h3>
                <p className="text-sm text-gray-600 leading-relaxed">
                  The breath VOC profile has been processed against the {pulm.compounds.length}-marker IPF panel.
                  The GP action flag reflects the classifier output at the 95% confidence level.
                  {elevatedCount > 0
                    ? ` ${elevatedCount} compound${elevatedCount > 1 ? 's' : ''} showed deviation from the healthy baseline.`
                    : ' All compounds are within the expected healthy range.'}
                </p>
              </div>

              {/* Warnings */}
              {(pulm.completeness_warnings.length > 0 || pulm.data_gap_warnings.length > 0) && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 space-y-1" role="alert">
                  {pulm.completeness_warnings.map((w, i) => (
                    <p key={`cw-${i}`} className="text-sm text-amber-800 flex items-start gap-2">
                      <span className="shrink-0">⚠️</span> {w}
                    </p>
                  ))}
                  {pulm.data_gap_warnings.map((w, i) => (
                    <p key={`dg-${i}`} className="text-sm text-amber-800 flex items-start gap-2">
                      <span className="shrink-0">⚠️</span> {w}
                    </p>
                  ))}
                </div>
              )}

              {/* Cap warnings banner */}
              {cappedCompounds.size > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3" role="alert">
                  <p className="text-xs font-bold text-amber-800 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <CapWarningIcon />
                    Extreme Outlier Capping Applied
                  </p>
                  <p className="text-sm text-amber-800 leading-relaxed">
                    {cappedCompounds.size} compound{cappedCompounds.size > 1 ? 's' : ''} ({Array.from(cappedCompounds).join(', ')}) produced
                    extreme z-scores that were capped to maintain model stability. The risk score reflects
                    the capped values. Look for the <span className="font-semibold">⚠</span> icon in the Compounds tab.
                  </p>
                </div>
              )}

              {pulm.lipid_peroxidation_annotation && (
                <div className="rounded-xl bg-amber-50/60 border border-amber-200 p-4">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Lipid Peroxidation</p>
                  <p className="text-sm font-semibold text-elevated">{pulm.lipid_peroxidation_annotation}</p>
                  {pulm.lipid_peroxidation_panel.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-3">
                      {pulm.lipid_peroxidation_panel.map((entry) => (
                        <div key={entry.compound_name} className="bg-white rounded-lg border border-amber-200 px-3 py-2">
                          <p className="text-xs font-semibold text-gray-900">{entry.compound_name}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs font-mono text-gray-500">{entry.concentration_ppb.toFixed(3)} ppb</span>
                            <span className="text-xs text-gray-300">·</span>
                            <ZScoreBar zscore={entry.z_score} direction={entry.direction} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Quick compound overview */}
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Compound Overview</p>
                <div className="flex flex-wrap gap-1.5">
                  {pulm.compounds.map((c) => {
                    const cfg = directionConfig[c.direction]
                    return (
                      <span
                        key={c.compound_name}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs ring-1 ${cfg.bg} ${cfg.text} ${cfg.ring}`}
                      >
                        <span className={`w-1 h-1 rounded-full ${cfg.bar}`} />
                        {c.compound_name}
                      </span>
                    )
                  })}
                </div>
              </div>

              <p className="text-xs text-gray-400 pt-2 border-t border-gray-100">
                Generated: {new Date(pulm.submission_timestamp).toLocaleString()} · Model: {pulm.model_version}
              </p>
            </div>
          )}

          {/* ── Compounds tab ── */}
          {tab === 'compounds' && (
            <div className="space-y-5">
              {/* Compound grid */}
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">
                  Click a compound for details
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {pulm.compounds.map((c) => (
                    <CompoundCard
                      key={c.compound_name}
                      compound={c}
                      selected={selectedCompound === c.compound_name}
                      capped={cappedCompounds.has(c.compound_name)}
                      onClick={() => setSelectedCompound(
                        selectedCompound === c.compound_name ? null : c.compound_name
                      )}
                    />
                  ))}
                </div>
              </div>

              {/* Selected compound detail */}
              {selectedData && (
                <div className="rounded-xl border border-primary/20 bg-blue-50/30 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-base font-bold text-gray-900">{selectedData.compound_name}</h4>
                    <DirectionBadge direction={selectedData.direction} />
                  </div>
                  <div className="grid grid-cols-4 gap-3">
                    <div>
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Z-Score</p>
                      <p className="text-lg font-bold text-gray-900">{selectedData.z_score.toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Baseline Mean</p>
                      <p className="text-lg font-bold text-gray-900">{selectedData.baseline_mean.toFixed(3)}</p>
                    </div>
                    <div>
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Baseline SD</p>
                      <p className="text-lg font-bold text-gray-900">{selectedData.baseline_std.toFixed(3)}</p>
                    </div>
                    <div>
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Stratum</p>
                      <p className="text-sm font-mono font-bold text-gray-900 mt-1">{selectedData.stratum_id}</p>
                    </div>
                  </div>
                  {/* Visual z-score position */}
                  <div>
                    <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">Position relative to baseline</p>
                    <div className="relative h-6 bg-gray-100 rounded-full overflow-hidden">
                      <div className="absolute inset-y-0 left-1/2 w-px bg-gray-300" />
                      <div className="absolute inset-y-0 left-1/4 w-px bg-gray-200 opacity-50" />
                      <div className="absolute inset-y-0 left-3/4 w-px bg-gray-200 opacity-50" />
                      <div
                        className={`absolute top-1 bottom-1 w-3 rounded-full ${directionConfig[selectedData.direction].bar} shadow-sm transition-all duration-500`}
                        style={{
                          left: `clamp(4px, calc(50% + ${selectedData.z_score / 4 * 50}% - 6px), calc(100% - 16px))`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[0.55rem] text-gray-400 mt-1">
                      <span>-4σ</span>
                      <span>0</span>
                      <span>+4σ</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Full table */}
              <div className="overflow-auto rounded-xl border border-gray-200">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Compound</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Z-Score</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider hidden sm:table-cell">Mean</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider hidden sm:table-cell">SD</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {pulm.compounds.map((c, i) => (
                      <tr
                        key={i}
                        className={`cursor-pointer transition-colors ${
                          selectedCompound === c.compound_name ? 'bg-blue-50' : 'hover:bg-gray-50'
                        }`}
                        onClick={() => setSelectedCompound(selectedCompound === c.compound_name ? null : c.compound_name)}
                      >
                        <td className="px-4 py-2.5 font-medium text-gray-900">
                          <span className="inline-flex items-center gap-1.5">
                            {c.compound_name}
                            {cappedCompounds.has(c.compound_name) && <CapWarningIcon />}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <ZScoreBar zscore={c.z_score} direction={c.direction} />
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-gray-400 hidden sm:table-cell">{c.baseline_mean.toFixed(3)}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-gray-400 hidden sm:table-cell">{c.baseline_std.toFixed(3)}</td>
                        <td className="px-4 py-2.5 text-right"><DirectionBadge direction={c.direction} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Raw Data tab ── */}
          {tab === 'raw' && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  GC-MS Input · {rawData.length} rows
                </p>
                <div className="flex gap-2 text-xs text-gray-400">
                  <span>Sample <span className="font-mono font-medium text-gray-600">{report.sample_id}</span></span>
                  <span>Lab <span className="font-mono font-medium text-gray-600">{pulm.lab_id}</span></span>
                </div>
              </div>
              <div className="overflow-auto rounded-xl border border-gray-200 max-h-[60vh]">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-gray-50/95 backdrop-blur-sm">
                    <tr>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Compound</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Retention Time</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Peak Area</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {rawData.map((row, i) => {
                      const match = pulm.compounds.find(c => c.compound_name === row.compound_name)
                      return (
                        <tr key={i} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-2.5 font-medium text-gray-900">{row.compound_name}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-gray-500">{row.retention_time}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-gray-500">{Number(row.peak_area).toLocaleString()}</td>
                          <td className="px-4 py-2.5 text-right">
                            {match ? <DirectionBadge direction={match.direction} /> : (
                              <span className="text-xs text-gray-300">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
