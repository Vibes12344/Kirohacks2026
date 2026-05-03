interface RiskGaugeProps {
  score: number
  size?: number
}

export default function RiskGauge({ score, size = 64 }: RiskGaugeProps) {
  const pct = score * 100
  const isHigh = pct >= 50
  const color = isHigh ? '#dc2626' : '#16a34a'
  const r = 15.9155

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
        <circle cx="18" cy="18" r={r} fill="none" stroke="#e5e7eb" strokeWidth="3" />
        <circle
          cx="18" cy="18" r={r} fill="none" stroke={color} strokeWidth="3"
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
