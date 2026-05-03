import { useState } from 'react'
import { directionConfig } from '../../lib/constants.ts'
import type { CompoundZScore } from '../../types.ts'

interface DeviationChartProps {
  compounds: CompoundZScore[]
  onDrill: (name: string) => void
}

export default function DeviationChart({ compounds, onDrill }: DeviationChartProps) {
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
