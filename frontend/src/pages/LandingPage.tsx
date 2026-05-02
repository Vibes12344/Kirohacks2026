interface LandingPageProps {
  onNavigate: (path: string) => void
}

export default function LandingPage({ onNavigate }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <nav className="fixed top-0 inset-x-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <span className="text-lg font-bold text-primary tracking-tight">PulmoBreath</span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate('/login')}
              className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors"
            >
              Sign in
            </button>
            <button
              onClick={() => onNavigate('/login')}
              className="px-4 py-2 text-sm font-semibold text-white bg-primary rounded-lg hover:bg-primary-light transition-colors"
            >
              Get Started
            </button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-40 pb-24 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-primary text-xs font-semibold mb-6 ring-1 ring-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            Research-to-Clinic Translation
          </div>
          <h1 className="text-5xl sm:text-6xl font-extrabold text-gray-900 tracking-tight leading-[1.1]">
            Breath analysis for
            <span className="text-primary"> IPF diagnosis</span> support
          </h1>
          <p className="mt-6 text-lg text-gray-500 leading-relaxed max-w-2xl mx-auto">
            PulmoBreath translates raw GC-MS breath sample data into actionable clinical
            reports — a dense technical summary for pulmonologists and a single plain-language
            sentence for GPs. Cut the ~2-year diagnostic delay.
          </p>
          <div className="mt-10 flex items-center justify-center gap-4">
            <button
              onClick={() => onNavigate('/login')}
              className="px-6 py-3 text-sm font-semibold text-white bg-primary rounded-xl hover:bg-primary-light transition-colors shadow-lg shadow-primary/20"
            >
              Open Dashboard
            </button>
            <a
              href="#features"
              className="px-6 py-3 text-sm font-semibold text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
            >
              Learn More ↓
            </a>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="border-y border-gray-100 bg-gray-50/50">
        <div className="max-w-5xl mx-auto px-6 py-12 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          {[
            { value: '20', label: 'VOC Biomarkers' },
            { value: '<30s', label: 'Processing Time' },
            { value: '2', label: 'Audience Reports' },
            { value: '95%', label: 'Confidence Interval' },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-3xl font-extrabold text-gray-900">{s.value}</p>
              <p className="text-sm text-gray-500 mt-1">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-4">How it works</h2>
          <p className="text-center text-gray-500 mb-16 max-w-xl mx-auto">
            From raw lab output to GP-actionable signal in four steps.
          </p>

          <div className="grid md:grid-cols-2 gap-6">
            <FeatureCard
              step="01"
              title="Upload GC-MS Data"
              description="Drop a CSV from any calibrated GC-MS instrument. The platform validates columns and matches compounds against the 20-marker VOC panel."
              icon={
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
              }
            />
            <FeatureCard
              step="02"
              title="Normalise & Cross-Validate"
              description="Per-laboratory calibration factors convert raw peak areas to ppb. Each compound is compared against the VOC Atlas for age-, sex-, and smoking-adjusted z-scores."
              icon={
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 0 0 6 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0 1 18 16.5h-2.25m-7.5 0h7.5m-7.5 0-1 3m8.5-3 1 3m0 0 .5 1.5m-.5-1.5h-9.5m0 0-.5 1.5" />
              }
            />
            <FeatureCard
              step="03"
              title="AI Risk Classification"
              description="A Random Forest classifier trained on Monte Carlo synthetic cohort data scores the profile. Deterministic inference with versioned model tracking."
              icon={
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" />
              }
            />
            <FeatureCard
              step="04"
              title="Dual-Audience Report"
              description="One report, two views. Pulmonologists get per-compound z-scores, pathway annotations, and confidence intervals. GPs get a single action sentence."
              icon={
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
              }
            />
          </div>
        </div>
      </section>

      {/* Pathway highlight */}
      <section className="py-20 px-6 bg-gray-50 border-y border-gray-100">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Lipid Peroxidation Pathway</h2>
          <p className="text-gray-500 max-w-2xl mx-auto mb-10">
            Hexanal and Nonanal — saturated aldehydes from alveolar cell membrane breakdown —
            are the mechanistic anchors of the IPF VOC panel. When both exceed 1.5 standard
            deviations, the report flags active lipid peroxidation of alveolar origin.
          </p>
          <div className="inline-flex gap-4">
            <div className="bg-white rounded-xl border border-gray-200 px-6 py-4 text-left shadow-sm">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Hexanal</p>
              <p className="text-sm text-gray-600 mt-1">CAS 66-25-1</p>
              <p className="text-xs text-red-600 font-semibold mt-2">↑ Elevated in IPF</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 px-6 py-4 text-left shadow-sm">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Nonanal</p>
              <p className="text-sm text-gray-600 mt-1">CAS 124-19-6</p>
              <p className="text-xs text-red-600 font-semibold mt-2">↑ Elevated in IPF</p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-6">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Ready to analyse?</h2>
          <p className="text-gray-500 mb-8">
            Upload a GC-MS breath sample and get a clinical risk report in under 30 seconds.
          </p>
          <button
            onClick={() => onNavigate('/login')}
            className="px-8 py-3.5 text-sm font-semibold text-white bg-primary rounded-xl hover:bg-primary-light transition-colors shadow-lg shadow-primary/20"
          >
            Sign in to Dashboard
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-100 py-8 px-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between text-xs text-gray-400">
          <span>© 2026 PulmoBreath — Research use only</span>
          <span>Built on literature from Moor et al. &amp; Journal of Breath Research</span>
        </div>
      </footer>
    </div>
  )
}

function FeatureCard({ step, title, description, icon }: {
  step: string
  title: string
  description: string
  icon: React.ReactNode
}) {
  return (
    <div className="group bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-md hover:border-gray-300 transition-all">
      <div className="flex items-start gap-4">
        <div className="shrink-0 w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            {icon}
          </svg>
        </div>
        <div>
          <p className="text-[0.65rem] font-bold text-gray-300 uppercase tracking-widest mb-1">{step}</p>
          <h3 className="text-sm font-semibold text-gray-900 mb-1.5">{title}</h3>
          <p className="text-sm text-gray-500 leading-relaxed">{description}</p>
        </div>
      </div>
    </div>
  )
}
