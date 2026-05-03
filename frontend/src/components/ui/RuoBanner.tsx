/**
 * Research Use Only disclaimer banner.
 * Used on LoginPage and SignupPage.
 */
export default function RuoBanner() {
  return (
    <div className="rounded-lg bg-blue-950/10 border border-blue-900/20 px-4 py-3 text-center">
      <p className="text-xs font-semibold text-blue-900 uppercase tracking-wider">
        Authorized Personnel Only
      </p>
      <p className="text-xs text-blue-800/70 mt-0.5">
        Research Use Only Prototype — Not for clinical decision-making
      </p>
    </div>
  )
}
