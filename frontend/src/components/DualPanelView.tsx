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

/* ── Risk Gauge (donut) ── */
function RiskGauge({ score, size = 64 }: { score: number; size?: number }) {
  const pct = score * 100
  const isHigh = pct >= 50
  const color = isHigh ? '#dc2626' : '#16a34a'
  const r = 15.9155
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
        <circle cx="18" cy="18" r={r} fill="none" stroke="#e5e7eb" strokeWidth="3" />
        <circle cx="18" cy="18" r={r} fill="none" stroke={color} strokeWidth="3"
          strokeDasharray={`${pct} ${100 - pct}`} strokeLinecap="round"
          className="transition-all duration-1000"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-xs font-bold" style={{ color }}>{pct.toFixed(0)}%</span>
      </div>
    </div>
  )
}

/* ── VOC Radar Chart (SVG) with hover ── */
function VocRadarChart({ compounds, onDrill }: { compounds: CompoundZScore[]; onDrill: (name: string) => void }) {
  const [hovered, setHovered] = useState<number | null>(null)
  const sorted = [...compounds].sort((a, b) => Math.abs(b.z_score) - Math.abs(a.z_score))
  const items = sorted.slice(0, 10)
  const n = items.length
  if (n < 3) return null

  const cx = 200, cy = 190, maxR = 120, maxZ = 4
  const angleStep = (2 * Math.PI) / n
  const getPoint = (i: number, r: number) => ({
    x: cx + r * Math.cos(i * angleStep - Math.PI / 2),
    y: cy + r * Math.sin(i * angleStep - Math.PI / 2),
  })
  const baselineR = maxR * 0.5
  const rings = [0.25, 0.5, 0.75, 1.0]
  const patientPoints = items.map((c, i) => {
    const normalized = Math.max(0, Math.min(1, (c.z_score / maxZ + 1) / 2))
    return getPoint(i, normalized * maxR)
  })
  const patientPath = patientPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') + ' Z'
  const dotColorMap: Record<string, string> = { 'bg-red-400': '#f87171', 'bg-green-400': '#4ade80', 'bg-blue-400': '#60a5fa' }

  return (
    <svg viewBox="0 0 400 380" className="w-full max-w-lg mx-auto overflow-visible" aria-label="VOC radar chart">
      {rings.map((r) => (
        <polygon key={r} points={Array.from({ length: n }, (_, i) => getPoint(i, maxR * r)).map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#e5e7eb" strokeWidth="0.5" />
      ))}
      {items.map((_, i) => {
        const p = getPoint(i, maxR)
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={hovered === i ? '#1e40af' : '#e5e7eb'} strokeWidth={hovered === i ? 1 : 0.5} />
      })}
      <polygon points={Array.from({ length: n }, (_, i) => getPoint(i, baselineR)).map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.6" />
      <path d={patientPath} fill={hovered !== null ? 'rgba(30,64,175,0.15)' : 'rgba(30,64,175,0.08)'} stroke="#1e40af" strokeWidth="2" />
      {patientPoints.map((p, i) => {
        const c = items[i]!
        const color = dotColorMap[directionConfig[c.direction].bar] ?? '#94a3b8'
        const isActive = hovered === i
        return (
          <g key={i} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} onClick={() => onDrill(c.compound_name)} className="cursor-pointer">
            <circle cx={p.x} cy={p.y} r="14" fill="transparent" />
            <circle cx={p.x} cy={p.y} r={isActive ? 7 : 4} fill={color} stroke="white" strokeWidth={isActive ? 2.5 : 1.5} className="transition-all duration-150" />
          </g>
        )
      })}
      {items.map((c, i) => {
        const labelR = maxR + 16
        const p = getPoint(i, labelR)
        const angle = i * angleStep - Math.PI / 2
        const anchor = Math.abs(angle) < 0.1 || Math.abs(angle - Math.PI) < 0.1 ? 'middle' : angle > -Math.PI / 2 && angle < Math.PI / 2 ? 'start' : 'end'
        return (
          <text key={i} x={p.x} y={p.y} textAnchor={anchor} dominantBaseline="central"
            className={`text-[0.5rem] font-medium cursor-pointer transition-all ${hovered === i ? 'fill-gray-900 font-bold' : 'fill-gray-500'}`}
            onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} onClick={() => onDrill(c.compound_name)}
          >
            {c.compound_name.length > 12 ? c.compound_name.slice(0, 10) + '…' : c.compound_name}
          </text>
        )
      })}
      {hovered !== null && (() => {
        const c = items[hovered]!
        const p = patientPoints[hovered]!
        const tx = Math.min(Math.max(p.x, 70), 330)
        const ty = Math.max(p.y - 48, 10)
        return (
          <g className="pointer-events-none">
            <rect x={tx - 58} y={ty - 8} width="116" height="40" rx="6" fill="#111827" opacity="0.95" />
            <text x={tx} y={ty + 4} textAnchor="middle" className="text-[0.5rem] fill-white font-semibold">{c.compound_name}</text>
            <text x={tx} y={ty + 16} textAnchor="middle" className="text-[0.45rem] fill-gray-300">z={c.z_score.toFixed(2)} · {directionConfig[c.direction].label}</text>
            <text x={tx} y={ty + 25} textAnchor="middle" className="text-[0.4rem] fill-blue-300">Click to drill in →</text>
            <polygon points={`${tx - 4},${ty + 32} ${tx + 4},${ty + 32} ${tx},${ty + 38}`} fill="#111827" opacity="0.95" />
          </g>
        )
      })()}
    </svg>
  )
}

/* ── Drilldown Compound Detail ── */
function CompoundDrilldown({ compound, onBack }: { compound: CompoundZScore; onBack: () => void }) {
  const cfg = directionConfig[compound.direction]
  const maxZ = 4
  const pct = (compound.z_score / maxZ) * 50
  const barLeft = pct >= 0 ? 50 : 50 + pct
  const barWidth = Math.abs(pct)

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Back button */}
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary-light transition-colors">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
        </svg>
        Back to overview
      </button>

      {/* Compound header */}
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-xl font-bold text-gray-900">{compound.compound_name}</h4>
          <p className="text-xs text-gray-400 mt-0.5">Stratum: {compound.stratum_id}</p>
        </div>
        <DirectionBadge direction={compound.direction} />
      </div>

      {/* Big z-score display */}
      <div className="flex items-center gap-6">
        <div className="text-center">
          <p className={`text-4xl font-extrabold tabular-nums ${cfg.text}`}>
            {compound.z_score >= 0 ? '+' : ''}{compound.z_score.toFixed(2)}
          </p>
          <p className="text-xs text-gray-400 mt-1">Z-Score</p>
        </div>
        <div className="flex-1 space-y-2">
          {/* Large deviation bar */}
          <div className="relative h-8 bg-gray-100 rounded-lg overflow-hidden">
            <div className="absolute inset-y-0 left-1/2 w-px bg-gray-300 z-10" />
            <div className="absolute inset-y-0 bg-green-50/80" style={{ left: `${50 - 12.5}%`, width: '25%' }} />
            <div className={`absolute inset-y-1.5 rounded ${cfg.bar} transition-all duration-700`} style={{ left: `${barLeft}%`, width: `${barWidth}%`, opacity: 0.85 }} />
            {/* Marker dot */}
            <div className={`absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full ${cfg.bar} border-2 border-white shadow-md z-20 transition-all duration-700`}
              style={{ left: `clamp(8px, ${50 + pct}% - 8px, calc(100% - 16px))` }}
            />
          </div>
          <div className="flex justify-between text-[0.55rem] text-gray-300">
            <span>-4σ</span><span>-2σ</span><span className="text-gray-500 font-semibold">0</span><span>+2σ</span><span>+4σ</span>
          </div>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-gray-50 rounded-xl px-4 py-3 text-center">
          <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Baseline Mean</p>
          <p className="text-lg font-bold text-gray-900 font-mono mt-0.5">{compound.baseline_mean.toFixed(4)}</p>
          <p className="text-[0.55rem] text-gray-400">ppb</p>
        </div>
        <div className="bg-gray-50 rounded-xl px-4 py-3 text-center">
          <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Baseline SD</p>
          <p className="text-lg font-bold text-gray-900 font-mono mt-0.5">{compound.baseline_std.toFixed(4)}</p>
          <p className="text-[0.55rem] text-gray-400">ppb</p>
        </div>
        <div className={`rounded-xl px-4 py-3 text-center ${cfg.bg} ring-1 ${cfg.ring}`}>
          <p className={`text-[0.6rem] font-semibold uppercase tracking-wider ${cfg.text}`}>Status</p>
          <p className={`text-lg font-bold mt-0.5 ${cfg.text}`}>{cfg.label}</p>
          <p className={`text-[0.55rem] ${cfg.text} opacity-70`}>{compound.direction === 'elevated' ? 'Above baseline' : compound.direction === 'reduced' ? 'Below baseline' : 'Normal range'}</p>
        </div>
      </div>

      {/* Normal distribution visualization */}
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Distribution Position</p>
        <svg viewBox="0 0 400 120" className="w-full" aria-label={`${compound.compound_name} distribution`}>
          {/* Bell curve */}
          <path d="M 20 100 Q 60 100 100 90 Q 140 60 170 20 Q 200 0 200 0 Q 200 0 230 20 Q 260 60 300 90 Q 340 100 380 100" fill="none" stroke="#e5e7eb" strokeWidth="2" />
          <path d="M 20 100 Q 60 100 100 90 Q 140 60 170 20 Q 200 0 200 0 Q 200 0 230 20 Q 260 60 300 90 Q 340 100 380 100 L 380 100 L 20 100 Z" fill="#f9fafb" />
          {/* ±1σ shaded area */}
          <rect x="155" y="0" width="90" height="100" fill="#dcfce7" opacity="0.4" />
          {/* Center line (mean) */}
          <line x1="200" y1="0" x2="200" y2="105" stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />
          {/* σ markers */}
          {[-2, -1, 1, 2].map(s => {
            const x = 200 + s * 45
            return <line key={s} x1={x} y1="95" x2={x} y2="105" stroke="#d1d5db" strokeWidth="1" />
          })}
          {/* Patient marker */}
          {(() => {
            const x = Math.min(Math.max(200 + (compound.z_score / maxZ) * 180, 25), 375)
            const barColor = cfg.bar === 'bg-red-400' ? '#f87171' : cfg.bar === 'bg-green-400' ? '#4ade80' : '#60a5fa'
            return (
              <>
                <line x1={x} y1="0" x2={x} y2="100" stroke={barColor} strokeWidth="2" opacity="0.5" />
                <circle cx={x} cy="50" r="6" fill={barColor} stroke="white" strokeWidth="2" />
                <text x={x} y="115" textAnchor="middle" className="text-[0.5rem] fill-gray-500 font-semibold">Patient</text>
              </>
            )
          })()}
          {/* Axis labels */}
          <text x="200" y="115" textAnchor="middle" className="text-[0.45rem] fill-gray-400">μ</text>
          {[-2, -1, 1, 2].map(s => (
            <text key={s} x={200 + s * 45} y="115" textAnchor="middle" className="text-[0.4rem] fill-gray-300">{s > 0 ? '+' : ''}{s}σ</text>
          ))}
        </svg>
      </div>
    </div>
  )
}

/* ── Horizontal Deviation Chart with hover + drill ── */
function DeviationChart({ compounds, onDrill }: { compounds: CompoundZScore[]; onDrill: (name: string) => void }) {
  const [hovered, setHovered] = useState<string | null>(null)
  const maxZ = 4
  const sorted = [...compounds].sort((a, b) => Math.abs(b.z_score) - Math.abs(a.z_score))

  return (
    <div className="space-y-1">
      {sorted.map((c) => {
        const cfg = directionConfig[c.direction]
        const pct = (c.z_score / maxZ) * 50
        const barLeft = pct >= 0 ? 50 : 50 + pct
        const barWidth = Math.abs(pct)
        const isActive = hovered === c.compound_name

        return (
          <div
            key={c.compound_name}
            className={`flex items-center gap-2 rounded-lg px-1 py-0.5 transition-all duration-150 cursor-pointer ${isActive ? 'bg-blue-50 ring-1 ring-primary/20' : 'hover:bg-gray-50'}`}
            onMouseEnter={() => setHovered(c.compound_name)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onDrill(c.compound_name)}
          >
            <span className={`text-[0.6rem] w-24 shrink-0 text-right truncate transition-colors ${isActive ? 'text-gray-900 font-semibold' : 'text-gray-500'}`} title={c.compound_name}>
              {c.compound_name}
            </span>
            <div className="flex-1 relative h-5 bg-gray-50 rounded">
              <div className="absolute inset-y-0 left-1/2 w-px bg-gray-300 z-10" />
              <div className="absolute inset-y-0 bg-green-50 rounded" style={{ left: `${50 - 12.5}%`, width: '25%' }} />
              <div className={`absolute inset-y-1 rounded-sm ${cfg.bar} transition-all duration-300`} style={{ left: `${barLeft}%`, width: `${barWidth}%`, opacity: isActive ? 1 : 0.65 }} />
              {isActive && (
                <div className="absolute z-20 -top-8 px-2 py-1 rounded bg-gray-900 text-white text-[0.55rem] font-mono whitespace-nowrap shadow-lg pointer-events-none"
                  style={{ left: `${barLeft + barWidth / 2}%`, transform: 'translateX(-50%)' }}>
                  z={c.z_score.toFixed(2)} · Click to drill in
                </div>
              )}
            </div>
            <span className={`text-[0.6rem] font-mono w-10 text-right transition-colors ${isActive ? cfg.text + ' font-bold' : cfg.text}`}>
              {c.z_score >= 0 ? '+' : ''}{c.z_score.toFixed(1)}σ
            </span>
          </div>
        )
      })}
      <div className="flex items-center gap-2 mt-1">
        <span className="w-24 shrink-0" />
        <div className="flex-1 flex justify-between text-[0.5rem] text-gray-300 px-0.5">
          <span>-4σ</span><span>-2σ</span><span>0</span><span>+2σ</span><span>+4σ</span>
        </div>
        <span className="w-10" />
      </div>
    </div>
  )
}

/* ── Main component ── */
interface DualPanelViewProps {
  report: ClinicalReport
  rawData: RawRow[]
}

export default function DualPanelView({ report, rawData }: DualPanelViewProps) {
  const [tab, setTab] = useState<'summary' | 'compounds' | 'raw' | 'lab-report'>('summary')
  const [selectedCompound, setSelectedCompound] = useState<string | null>(null)
  const [drilledCompound, setDrilledCompound] = useState<string | null>(null)
  const [chartMode, setChartMode] = useState<'radar' | 'bars'>('radar')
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

          <div className="mt-4 flex items-start gap-4">
            <RiskGauge score={pulm.risk_score} size={72} />
            <div className="flex-1 grid grid-cols-3 gap-2">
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
      </div>

      {/* ── Tab bar ── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="flex border-b border-gray-100 px-2">
          <TabButton active={tab === 'summary'} onClick={() => setTab('summary')}>Summary</TabButton>
          <TabButton active={tab === 'compounds'} onClick={() => setTab('compounds')} count={pulm.compounds.length}>Compounds</TabButton>
          <TabButton active={tab === 'raw'} onClick={() => setTab('raw')} count={rawData.length}>Raw Data</TabButton>
          <TabButton active={tab === 'lab-report'} onClick={() => setTab('lab-report')}>Lab Report</TabButton>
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

              {/* VOC Profile — single chart with toggle + drilldown */}
              {drilledCompound && pulm.compounds.find(c => c.compound_name === drilledCompound) ? (
                /* ── Drilldown view ── */
                <div className="rounded-2xl border-2 border-primary/20 bg-gradient-to-br from-blue-50/50 to-white p-6 shadow-sm">
                  <CompoundDrilldown
                    compound={pulm.compounds.find(c => c.compound_name === drilledCompound)!}
                    onBack={() => setDrilledCompound(null)}
                  />
                </div>
              ) : (
                /* ── Overview chart ── */
                <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
                  {/* Chart header with toggle */}
                  <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-gray-900">VOC Profile — Patient vs Baseline</p>
                      <p className="text-[0.6rem] text-gray-400 mt-0.5">Click any compound to see details</p>
                    </div>
                    <div className="flex items-center bg-gray-100 rounded-lg p-0.5">
                      <button
                        onClick={() => setChartMode('radar')}
                        className={`px-2.5 py-1 rounded-md text-[0.6rem] font-semibold transition-all ${
                          chartMode === 'radar' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'
                        }`}
                      >
                        Radar
                      </button>
                      <button
                        onClick={() => setChartMode('bars')}
                        className={`px-2.5 py-1 rounded-md text-[0.6rem] font-semibold transition-all ${
                          chartMode === 'bars' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'
                        }`}
                      >
                        Bars
                      </button>
                    </div>
                  </div>

                  <div className="p-4">
                    {chartMode === 'radar' ? (
                      <div>
                        <VocRadarChart compounds={pulm.compounds} onDrill={setDrilledCompound} />
                        <div className="flex items-center justify-center gap-4 mt-2 text-[0.6rem] text-gray-400">
                          <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-primary rounded" />Patient</span>
                          <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 border-t border-dashed border-gray-400" />Baseline</span>
                        </div>
                      </div>
                    ) : (
                      <DeviationChart compounds={pulm.compounds} onDrill={setDrilledCompound} />
                    )}
                  </div>
                </div>
              )}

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

          {/* ── Lab Report tab ── */}
          {tab === 'lab-report' && (
            <div className="space-y-0" id="lab-report-content">
              {/* Print button */}
              <div className="flex items-center justify-between mb-5 print:hidden">
                <p className="text-xs text-gray-400">Dense technical report for specialist review</p>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors ring-1 ring-gray-200"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m0 0a48.159 48.159 0 0 1 12.5 0m-12.5 0V3.375c0-.621.504-1.125 1.125-1.125h9.25c.621 0 1.125.504 1.125 1.125v6.059" />
                  </svg>
                  Print Report
                </button>
              </div>

              {/* Report document */}
              <div className="border border-gray-200 rounded-xl bg-white print:border-0 print:rounded-none">
                {/* Header */}
                <div className="px-6 py-5 border-b border-gray-200 bg-gray-50/60 print:bg-white">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">PulmoBreath — VOC Profile Report</h2>
                      <p className="text-xs text-gray-500 mt-0.5">Idiopathic Pulmonary Fibrosis Screening Panel</p>
                    </div>
                    <div className="text-right text-xs text-gray-500">
                      <p>Report ID: <span className="font-mono font-medium text-gray-700">{report.report_id}</span></p>
                      <p>Generated: {new Date(report.generated_at).toLocaleString()}</p>
                    </div>
                  </div>
                </div>

                {/* Metadata grid */}
                <div className="px-6 py-4 border-b border-gray-100">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div>
                      <p className="font-semibold text-gray-400 uppercase tracking-wider">Sample ID</p>
                      <p className="font-mono font-medium text-gray-900 mt-0.5">{report.sample_id}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-gray-400 uppercase tracking-wider">Laboratory</p>
                      <p className="font-mono font-medium text-gray-900 mt-0.5">{pulm.lab_id}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-gray-400 uppercase tracking-wider">Model Version</p>
                      <p className="font-mono font-medium text-gray-900 mt-0.5">{pulm.model_version}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-gray-400 uppercase tracking-wider">Submission</p>
                      <p className="font-mono font-medium text-gray-900 mt-0.5">{new Date(pulm.submission_timestamp).toLocaleString()}</p>
                    </div>
                  </div>
                </div>

                {/* Classification result */}
                <div className="px-6 py-4 border-b border-gray-100">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Classification Result</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="bg-gray-50 rounded-lg px-3 py-2.5">
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Risk Score</p>
                      <p className="text-base font-bold text-gray-900 mt-0.5 font-mono">{(pulm.risk_score * 100).toFixed(2)}%</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg px-3 py-2.5">
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">95% CI</p>
                      <p className="text-base font-bold text-gray-900 mt-0.5 font-mono">
                        [{(pulm.confidence_interval_95[0] * 100).toFixed(2)}, {(pulm.confidence_interval_95[1] * 100).toFixed(2)}]%
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg px-3 py-2.5">
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">GP Flag</p>
                      <p className={`text-sm font-bold mt-0.5 ${referral ? 'text-red-700' : 'text-green-700'}`}>
                        {referral ? 'REFERRAL' : 'ROUTINE'}
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg px-3 py-2.5">
                      <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Compounds Flagged</p>
                      <p className="text-base font-bold text-gray-900 mt-0.5 font-mono">{elevatedCount} / {pulm.compounds.length}</p>
                    </div>
                  </div>
                  <div className={`mt-3 rounded-lg px-4 py-2.5 border text-sm ${referral ? 'bg-red-50 border-red-200 text-red-900' : 'bg-green-50 border-green-200 text-green-900'}`}>
                    <span className="font-semibold">Action: </span>{report.gp_flag.text}
                  </div>
                </div>

                {/* Warnings */}
                {(pulm.completeness_warnings.length > 0 || pulm.data_gap_warnings.length > 0 || cappedCompounds.size > 0) && (
                  <div className="px-6 py-4 border-b border-gray-100">
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Warnings</h3>
                    <ul className="space-y-1 text-xs text-amber-800">
                      {pulm.completeness_warnings.map((w, i) => <li key={`cw-${i}`}>⚠ {w}</li>)}
                      {pulm.data_gap_warnings.map((w, i) => <li key={`dg-${i}`}>⚠ {w}</li>)}
                      {cappedCompounds.size > 0 && (
                        <li>⚠ Extreme outlier capping applied to: {Array.from(cappedCompounds).join(', ')}</li>
                      )}
                    </ul>
                  </div>
                )}

                {/* Lipid Peroxidation Panel */}
                {pulm.lipid_peroxidation_panel.length > 0 && (
                  <div className="px-6 py-4 border-b border-gray-100">
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Lipid Peroxidation Panel</h3>
                    {pulm.lipid_peroxidation_annotation && (
                      <p className="text-xs font-semibold text-red-700 mb-2">{pulm.lipid_peroxidation_annotation}</p>
                    )}
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="text-left py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Compound</th>
                          <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Conc. (ppb)</th>
                          <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Z-Score</th>
                          <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Direction</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {pulm.lipid_peroxidation_panel.map((e, i) => (
                          <tr key={i}>
                            <td className="py-1.5 font-medium text-gray-900">{e.compound_name}</td>
                            <td className="py-1.5 text-right font-mono text-gray-700">{e.concentration_ppb.toFixed(4)}</td>
                            <td className="py-1.5 text-right font-mono text-gray-700">{e.z_score.toFixed(3)}</td>
                            <td className="py-1.5 text-right"><DirectionBadge direction={e.direction} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Full VOC Profile Table */}
                <div className="px-6 py-4 border-b border-gray-100">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Complete VOC Profile ({pulm.compounds.length} compounds)</h3>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-left py-1.5 font-semibold text-gray-500 uppercase tracking-wider">#</th>
                        <th className="text-left py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Compound</th>
                        <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Z-Score</th>
                        <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Baseline μ</th>
                        <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Baseline σ</th>
                        <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Stratum</th>
                        <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Direction</th>
                        <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Flag</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {pulm.compounds.map((c, i) => (
                        <tr key={i} className={c.direction !== 'within-range' ? 'bg-red-50/30' : ''}>
                          <td className="py-1.5 text-gray-400 font-mono">{i + 1}</td>
                          <td className="py-1.5 font-medium text-gray-900">
                            {c.compound_name}
                            {cappedCompounds.has(c.compound_name) && <span className="text-amber-600 ml-1" title="Capped">⚠</span>}
                          </td>
                          <td className="py-1.5 text-right font-mono text-gray-700">{c.z_score.toFixed(3)}</td>
                          <td className="py-1.5 text-right font-mono text-gray-500">{c.baseline_mean.toFixed(4)}</td>
                          <td className="py-1.5 text-right font-mono text-gray-500">{c.baseline_std.toFixed(4)}</td>
                          <td className="py-1.5 text-right font-mono text-gray-500 text-[0.6rem]">{c.stratum_id}</td>
                          <td className="py-1.5 text-right"><DirectionBadge direction={c.direction} /></td>
                          <td className="py-1.5 text-right">
                            {c.direction !== 'within-range' ? (
                              <span className="text-red-600 font-bold">●</span>
                            ) : (
                              <span className="text-gray-300">○</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Raw GC-MS Input */}
                <div className="px-6 py-4 border-b border-gray-100">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Raw GC-MS Input ({rawData.length} rows)</h3>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-left py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Compound</th>
                        <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">RT (min)</th>
                        <th className="text-right py-1.5 font-semibold text-gray-500 uppercase tracking-wider">Peak Area</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {rawData.map((row, i) => (
                        <tr key={i}>
                          <td className="py-1 font-medium text-gray-900">{row.compound_name}</td>
                          <td className="py-1 text-right font-mono text-gray-500">{row.retention_time}</td>
                          <td className="py-1 text-right font-mono text-gray-500">{Number(row.peak_area).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 text-xs text-gray-400 space-y-1">
                  <p>This report is generated by PulmoBreath for research purposes only. It is not a medical diagnosis.</p>
                  <p>Literature: Yamada et al. 2017 (doi:10.1007/s00408-017-9979-3) · Moor et al. 2021 (doi:10.1183/13993003.02042-2020)</p>
                  <p>Contaminant filter: Owlstone Breath Biopsy VOC Atlas · Classifier: {pulm.model_version}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
