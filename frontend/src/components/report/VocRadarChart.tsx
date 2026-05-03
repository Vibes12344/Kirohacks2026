import { useState } from 'react'
import { directionConfig, barColorHex } from '../../lib/constants.ts'
import type { CompoundZScore } from '../../types.ts'

interface VocRadarChartProps {
  compounds: CompoundZScore[]
  onDrill: (name: string) => void
}

export default function VocRadarChart({ compounds, onDrill }: VocRadarChartProps) {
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
        const color = barColorHex[directionConfig[c.direction].bar] ?? '#94a3b8'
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
