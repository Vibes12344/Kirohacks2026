import { directionConfig, type Direction } from '../../lib/constants.ts'

interface ZScoreBarProps {
  zscore: number
  direction: Direction
}

export default function ZScoreBar({ zscore, direction }: ZScoreBarProps) {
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
