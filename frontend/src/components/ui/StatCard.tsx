interface StatCardProps {
  label: string
  value: string | React.ReactNode
  className?: string
}

export default function StatCard({ label, value, className = '' }: StatCardProps) {
  return (
    <div className={`bg-gray-50 rounded-lg px-3 py-2.5 text-center ${className}`}>
      <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">{label}</p>
      <p className="text-sm font-bold text-gray-900 mt-0.5">{value}</p>
    </div>
  )
}
