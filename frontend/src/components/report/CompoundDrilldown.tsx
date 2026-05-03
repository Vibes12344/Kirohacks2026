import { directionConfig, barColorHex } from '../../lib/constants.ts'
import type { CompoundZScore } from '../../types.ts'
import DirectionBadge from './DirectionBadge.tsx'

interface CompoundDrilldownProps {
  compound: CompoundZScore
  onBack: () => void
}

export default function CompoundDrilldown({ compound, onBack }: CompoundDrilldownProps) {
  const cfg = directionConfig[compound.direction]
  const maxZ = 4
  const pct = (compound.z_score / maxZ) * 50
  const barLeft = pct >= 0 ? 50 : 50 + pct
  const barWidth = Math.abs(pct)

  return (
    <div className="space-y-4 animate-fade-up">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary-light transition-colors">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
        </svg>
        Back to overview
      </button>

      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-xl font-bold text-gray-900">{compound.compound_name}</h4>
          <p className="text-xs text-gray-400 mt-0.5">Stratum: {compound.stratum_id}</p>
        </div>
        <DirectionBadge direction={compound.direction} />
      </div>

      <div className="flex items-center gap-6">
        <div className="text-center">
          <p className={`text-4xl font-extrabold tabular-nums ${cfg.text}`}>
            {compound.z_score >= 0 ? '+' : ''}{compound.z_score.toFixed(2)}
          </p>
          <p className="text-xs text-gray-400 mt-1">Z-Score</p>
        </div>
        <div className="flex-1 space-y-2">
          <div className="relative h-8 bg-gray-100 rounded-lg overflow-hidden">
            <div className="absolute inset-y-0 left-1/2 w-px bg-gray-300 z-10" />
            <div className="absolute inset-y-0 bg-green-50/80" style={{ left: `${50 - 12.5}%`, width: '25%' }} />
            <div className={`absolute inset-y-1.5 rounded ${cfg.bar} transition-all duration-700`} style={{ left: `${barLeft}%`, width: `${barWidth}%`, opacity: 0.85 }} />
            <div className={`absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full ${cfg.bar} border-2 border-white shadow-md z-20 transition-all duration-700`}
              style={{ left: `clamp(8px, ${50 + pct}% - 8px, calc(100% - 16px))` }}
            />
          </div>
          <div className="flex justify-between text-[0.55rem] text-gray-300">
            <span>-4σ</span><span>-2σ</span><span className="text-gray-500 font-semibold">0</span><span>+2σ</span><span>+4σ</span>
          </div>
        </div>
      </div>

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
          <path d="M 20 100 Q 60 100 100 90 Q 140 60 170 20 Q 200 0 200 0 Q 200 0 230 20 Q 260 60 300 90 Q 340 100 380 100" fill="none" stroke="#e5e7eb" strokeWidth="2" />
          <path d="M 20 100 Q 60 100 100 90 Q 140 60 170 20 Q 200 0 200 0 Q 200 0 230 20 Q 260 60 300 90 Q 340 100 380 100 L 380 100 L 20 100 Z" fill="#f9fafb" />
          <rect x="155" y="0" width="90" height="100" fill="#dcfce7" opacity="0.4" />
          <line x1="200" y1="0" x2="200" y2="105" stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />
          {[-2, -1, 1, 2].map(s => {
            const x = 200 + s * 45
            return <line key={s} x1={x} y1="95" x2={x} y2="105" stroke="#d1d5db" strokeWidth="1" />
          })}
          {(() => {
            const x = Math.min(Math.max(200 + (compound.z_score / maxZ) * 180, 25), 375)
            const barColor = barColorHex[cfg.bar] ?? '#94a3b8'
            return (
              <>
                <line x1={x} y1="0" x2={x} y2="100" stroke={barColor} strokeWidth="2" opacity="0.5" />
                <circle cx={x} cy="50" r="6" fill={barColor} stroke="white" strokeWidth="2" />
                <text x={x} y="115" textAnchor="middle" className="text-[0.5rem] fill-gray-500 font-semibold">Patient</text>
              </>
            )
          })()}
          <text x="200" y="115" textAnchor="middle" className="text-[0.45rem] fill-gray-400">μ</text>
          {[-2, -1, 1, 2].map(s => (
            <text key={s} x={200 + s * 45} y="115" textAnchor="middle" className="text-[0.4rem] fill-gray-300">{s > 0 ? '+' : ''}{s}σ</text>
          ))}
        </svg>
      </div>
    </div>
  )
}
