import { directionConfig } from '../../lib/constants.ts'
import type { CompoundZScore } from '../../types.ts'
import CapWarningIcon from './CapWarningIcon.tsx'
import ZScoreBar from './ZScoreBar.tsx'

interface CompoundCardProps {
  compound: CompoundZScore
  selected: boolean
  onClick: () => void
  capped: boolean
}

export default function CompoundCard({ compound, selected, onClick, capped }: CompoundCardProps) {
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
