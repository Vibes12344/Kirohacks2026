import { directionConfig, type Direction } from '../../lib/constants.ts'

export default function DirectionBadge({ direction }: { direction: Direction }) {
  const c = directionConfig[direction]
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ring-1 ${c.bg} ${c.text} ${c.ring}`}>
      {c.label}
    </span>
  )
}
