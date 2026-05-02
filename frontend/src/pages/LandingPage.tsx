import { useEffect, useRef, useState } from 'react'

interface LandingPageProps {
  onNavigate: (path: string) => void
}

/* ── Scroll-reveal hook ── */
function useReveal() {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) { el.classList.add('visible'); obs.disconnect() } },
      { threshold: 0.15 }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return ref
}

/* ── Animated counter ── */
function AnimatedNumber({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting) return
      obs.disconnect()
      let start = 0
      const step = target / 40
      const timer = setInterval(() => {
        start = Math.min(start + step, target)
        setVal(Math.round(start))
        if (start >= target) clearInterval(timer)
      }, 30)
    }, { threshold: 0.5 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [target])
  return <span ref={ref}>{val}{suffix}</span>
}

/* ── Typewriter ── */
function Typewriter({ text, delay = 0 }: { text: string; delay?: number }) {
  const [displayed, setDisplayed] = useState('')
  const [started, setStarted] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) { setStarted(true); obs.disconnect() }
    }, { threshold: 0.5 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  useEffect(() => {
    if (!started) return
    let i = 0
    const timer = setTimeout(() => {
      const interval = setInterval(() => {
        i++
        setDisplayed(text.slice(0, i))
        if (i >= text.length) clearInterval(interval)
      }, 22)
      return () => clearInterval(interval)
    }, delay)
    return () => clearTimeout(timer)
  }, [started, text, delay])
  return (
    <span ref={ref} className="inline-block">
      {displayed}
      {displayed.length < text.length && (
        <span className="inline-block w-0.5 h-4 bg-current ml-0.5 animate-pulse" />
      )}
    </span>
  )
}

/* ── VOC bar chart (animated) ── */
const VOC_BARS = [
  { name: 'Hexanal',   ipf: 88, healthy: 32, color: '#dc2626' },
  { name: 'Nonanal',   ipf: 82, healthy: 28, color: '#ea580c' },
  { name: 'Heptanal',  ipf: 70, healthy: 24, color: '#d97706' },
  { name: 'Isoprene',  ipf: 60, healthy: 78, color: '#2563eb' },
  { name: 'p-Cymene',  ipf: 22, healthy: 72, color: '#7c3aed' },
]

function VocBarChart() {
  const [visible, setVisible] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver((entries) => { if (entries[0]?.isIntersecting) { setVisible(true); obs.disconnect() } }, { threshold: 0.3 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return (
    <div ref={ref} className="px-5 pb-5">
      <p className="text-[0.6rem] font-bold uppercase tracking-widest text-gray-400 mb-3">Key VOC levels vs healthy baseline</p>
      <div className="space-y-2">
        {VOC_BARS.map((b, i) => (
          <div key={b.name} className="flex items-center gap-2">
            <span className="text-[0.6rem] text-gray-500 w-16 shrink-0 text-right">{b.name}</span>
            <div className="flex-1 flex gap-1 h-4 items-end">
              {/* Healthy bar */}
              <div className="relative flex-1 bg-gray-100 rounded-sm overflow-hidden h-3">
                <div
                  className="absolute bottom-0 left-0 h-full rounded-sm bg-gray-300 transition-all duration-700"
                  style={{
                    width: visible ? `${b.healthy}%` : '0%',
                    transitionDelay: `${i * 80}ms`,
                  }}
                />
              </div>
              {/* IPF bar */}
              <div className="relative flex-1 bg-gray-100 rounded-sm overflow-hidden h-3">
                <div
                  className="absolute bottom-0 left-0 h-full rounded-sm transition-all duration-700"
                  style={{
                    width: visible ? `${b.ipf}%` : '0%',
                    backgroundColor: b.color,
                    transitionDelay: `${i * 80 + 200}ms`,
                    opacity: 0.85,
                  }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-4 mt-3">
        <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-gray-300" /><span className="text-[0.6rem] text-gray-400">Healthy</span></div>
        <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-red-500" /><span className="text-[0.6rem] text-gray-400">IPF</span></div>
      </div>
    </div>
  )
}

/* ── Molecule SVG background ── */
function MoleculeBackground() {
  const nodes = [
    { cx: 120, cy: 80,  r: 8,  delay: '0s' },
    { cx: 280, cy: 60,  r: 6,  delay: '0.8s' },
    { cx: 200, cy: 140, r: 10, delay: '1.6s' },
    { cx: 360, cy: 120, r: 7,  delay: '0.4s' },
    { cx: 80,  cy: 180, r: 5,  delay: '2s' },
    { cx: 440, cy: 80,  r: 9,  delay: '1.2s' },
    { cx: 320, cy: 200, r: 6,  delay: '0.6s' },
  ]
  const bonds = [
    [0,2],[1,2],[2,3],[2,6],[3,5],[4,2],[1,3]
  ]
  return (
    <svg className="absolute inset-0 w-full h-full opacity-10 pointer-events-none" viewBox="0 0 520 240" preserveAspectRatio="xMidYMid slice">
      {bonds.map(([a, b], i) => {
        const na = nodes[a ?? 0]!
        const nb = nodes[b ?? 0]!
        return (
          <line
            key={i}
            x1={na.cx} y1={na.cy}
            x2={nb.cx} y2={nb.cy}
            stroke="#1e40af" strokeWidth="1.5" strokeDasharray="4 3"
          />
        )
      })}
      {nodes.map((n, i) => (
        <circle
          key={i}
          cx={n.cx} cy={n.cy} r={n.r}
          fill="#1e40af"
          className="animate-float-node"
          style={{ animationDelay: n.delay }}
        />
      ))}
    </svg>
  )
}

/* ── Accordion item ── */
function AccordionItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-gray-200 last:border-0">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between py-5 text-left group"
        aria-expanded={open}
      >
        <span className="text-sm font-semibold text-gray-900 group-hover:text-primary transition-colors">{question}</span>
        <svg
          className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
        </svg>
      </button>
      <div className={`overflow-hidden transition-all duration-300 ${open ? 'max-h-60 pb-5' : 'max-h-0'}`}>
        <p className="text-sm text-gray-500 leading-relaxed">{answer}</p>
      </div>
    </div>
  )
}

/* ── Pipeline step visualizer ── */
function PipelineVisualizer() {
  const [activeStep, setActiveStep] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) { setStarted(true); obs.disconnect() }
    }, { threshold: 0.3 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  useEffect(() => {
    if (!started) return
    const timer = setInterval(() => {
      setActiveStep(prev => (prev + 1) % 5)
    }, 2000)
    return () => clearInterval(timer)
  }, [started])

  const steps = [
    { label: 'CSV Upload', icon: '📄', detail: 'sample_breath.csv received', color: 'bg-blue-500' },
    { label: 'Validation', icon: '✓', detail: '20/20 compounds matched', color: 'bg-emerald-500' },
    { label: 'Normalization', icon: '⚗', detail: 'LAB-001 · factor 0.001', color: 'bg-violet-500' },
    { label: 'Classification', icon: '🧠', detail: 'RF model v3.0 · 200 trees', color: 'bg-amber-500' },
    { label: 'Report', icon: '📋', detail: 'GP flag + pulmonologist view', color: 'bg-red-500' },
  ]

  return (
    <div ref={ref} className="flex items-center gap-0 overflow-x-auto py-4">
      {steps.map((s, i) => (
        <div key={s.label} className="flex items-center">
          <div className={`relative flex flex-col items-center transition-all duration-500 ${i <= activeStep ? 'opacity-100' : 'opacity-30'}`}>
            {/* Pulse ring on active */}
            {i === activeStep && (
              <span className={`absolute top-0 w-12 h-12 rounded-full ${s.color} animate-pulse-ring`} />
            )}
            <div className={`relative z-10 w-12 h-12 rounded-full flex items-center justify-center text-lg transition-all duration-300 ${
              i <= activeStep ? `${s.color} text-white shadow-lg` : 'bg-gray-100 text-gray-400'
            }`}>
              {s.icon}
            </div>
            <p className={`mt-2 text-[0.65rem] font-semibold uppercase tracking-wider transition-colors ${
              i <= activeStep ? 'text-gray-900' : 'text-gray-300'
            }`}>{s.label}</p>
            <p className={`text-[0.6rem] transition-colors mt-0.5 ${
              i === activeStep ? 'text-gray-500' : 'text-transparent'
            }`}>{s.detail}</p>
          </div>
          {i < steps.length - 1 && (
            <div className={`w-12 h-0.5 mx-1 transition-all duration-500 ${
              i < activeStep ? s.color : 'bg-gray-200'
            }`} />
          )}
        </div>
      ))}
    </div>
  )
}

/* ── VOC Panel Explorer ── */
const VOC_PANEL_DATA = [
  { name: 'Hexanal',         cas: '66-25-1',   pathway: 'Lipid peroxidation',       direction: 'elevated' as const,     weight: 0.55 },
  { name: 'Nonanal',         cas: '124-19-6',  pathway: 'Lipid peroxidation',       direction: 'elevated' as const,     weight: 0.50 },
  { name: 'Proline',         cas: '147-85-3',  pathway: 'Collagen breakdown',       direction: 'elevated' as const,     weight: 0.74 },
  { name: 'Allysine',        cas: '1962-83-0', pathway: 'Collagen cross-linking',   direction: 'elevated' as const,     weight: 0.69 },
  { name: 'Acetoin',         cas: '513-86-0',  pathway: 'Pyruvate metabolism',      direction: 'elevated' as const,     weight: 0.65 },
  { name: 'Isoprene',        cas: '78-79-5',   pathway: 'Mevalonate pathway',       direction: 'elevated' as const,     weight: 0.58 },
  { name: 'p-Cymene',        cas: '99-87-6',   pathway: 'Monoterpene metabolism',   direction: 'reduced' as const,      weight: 0.82 },
  { name: 'Heptanal',        cas: '111-71-7',  pathway: 'Lipid peroxidation',       direction: 'elevated' as const,     weight: 0.42 },
  { name: 'Pentanal',        cas: '110-62-3',  pathway: 'Lipid peroxidation',       direction: 'elevated' as const,     weight: 0.38 },
  { name: 'Acetaldehyde',    cas: '75-07-0',   pathway: 'Oxidative stress',         direction: 'elevated' as const,     weight: 0.35 },
  { name: 'Dimethyl sulfide',cas: '75-18-3',   pathway: 'Sulfur amino acid',        direction: 'elevated' as const,     weight: 0.28 },
  { name: 'Benzaldehyde',    cas: '100-52-7',  pathway: 'Aromatic oxidation',       direction: 'elevated' as const,     weight: 0.22 },
]

function VocPanelExplorer() {
  const [selected, setSelected] = useState<number | null>(null)
  const compound = selected !== null ? VOC_PANEL_DATA[selected] : null

  return (
    <div className="grid md:grid-cols-2 gap-6">
      {/* Grid of compounds */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {VOC_PANEL_DATA.map((v, i) => (
          <button
            key={v.name}
            onClick={() => setSelected(selected === i ? null : i)}
            className={`relative px-2 py-3 rounded-xl text-left transition-all duration-200 border ${
              selected === i
                ? 'bg-primary text-white border-primary shadow-lg scale-105'
                : 'bg-white text-gray-700 border-gray-200 hover:border-primary/40 hover:shadow-sm'
            }`}
          >
            <p className={`text-[0.6rem] font-bold uppercase tracking-wider ${selected === i ? 'text-blue-200' : 'text-gray-400'}`}>
              {v.direction === 'elevated' ? '↑' : '↓'}
            </p>
            <p className="text-xs font-semibold mt-0.5 truncate">{v.name}</p>
            {/* Weight bar */}
            <div className="mt-2 h-1 rounded-full bg-gray-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${selected === i ? 'bg-white/60' : v.direction === 'elevated' ? 'bg-red-400' : 'bg-blue-400'}`}
                style={{ width: `${v.weight * 100}%` }}
              />
            </div>
          </button>
        ))}
      </div>

      {/* Detail panel */}
      <div className={`rounded-2xl border p-6 transition-all duration-300 ${
        compound ? 'bg-white border-primary/20 shadow-md' : 'bg-gray-50 border-gray-200'
      }`}>
        {compound ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Selected Compound</p>
              <h4 className="text-xl font-bold text-gray-900 mt-1">{compound.name}</h4>
              <p className="text-xs text-gray-400 font-mono mt-0.5">CAS {compound.cas}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-gray-50 rounded-lg px-3 py-2.5">
                <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Pathway</p>
                <p className="text-xs font-semibold text-gray-900 mt-0.5">{compound.pathway}</p>
              </div>
              <div className="bg-gray-50 rounded-lg px-3 py-2.5">
                <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">In IPF</p>
                <p className={`text-xs font-semibold mt-0.5 ${compound.direction === 'elevated' ? 'text-red-600' : 'text-blue-600'}`}>
                  {compound.direction === 'elevated' ? '↑ Elevated' : '↓ Decreased'}
                </p>
              </div>
              <div className="bg-gray-50 rounded-lg px-3 py-2.5">
                <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Clinical Weight</p>
                <p className="text-xs font-semibold text-gray-900 mt-0.5">{compound.weight.toFixed(2)}</p>
              </div>
              <div className="bg-gray-50 rounded-lg px-3 py-2.5">
                <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-gray-400">Importance</p>
                <div className="flex items-center gap-1.5 mt-1">
                  {[...Array(5)].map((_, j) => (
                    <div key={j} className={`w-3 h-3 rounded-full ${j < Math.round(compound.weight * 5) ? 'bg-primary' : 'bg-gray-200'}`} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center py-8">
            <svg className="w-10 h-10 text-gray-300 mb-3" fill="none" viewBox="0 0 24 24" strokeWidth={1.2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.042 21.672 13.684 16.6m0 0-2.51 2.225.569-9.47 5.227 7.917-3.286-.672ZM12 2.25V4.5m5.834.166-1.591 1.591M20.25 10.5H18M7.757 14.743l-1.59 1.59M6 10.5H3.75m4.007-4.243-1.59-1.59" />
            </svg>
            <p className="text-sm text-gray-400">Click a compound to explore</p>
            <p className="text-xs text-gray-300 mt-1">12 clinically-weighted biomarkers</p>
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Main page ── */
export default function LandingPage({ onNavigate }: LandingPageProps) {
  const statsRef = useReveal()
  const featuresRef = useReveal()
  const pathwayRef = useReveal()
  const ctaRef = useReveal()
  const comparisonRef = useReveal()
  const pipelineRef = useReveal()
  const panelRef = useReveal()
  const faqRef = useReveal()

  return (
    <div className="min-h-screen bg-white overflow-x-hidden">

      {/* ── Nav ── */}
      <nav className="fixed top-0 inset-x-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg className="w-6 h-6 text-primary" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5" />
            </svg>
            <span className="text-lg font-bold text-primary tracking-tight">PulmoBreath</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => onNavigate('/login')} className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors">
              Sign in
            </button>
            <button onClick={() => onNavigate('/login')} className="px-4 py-2 text-sm font-semibold text-white bg-primary rounded-lg hover:bg-primary-light transition-colors shadow-sm">
              Get Started
            </button>
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="relative pt-32 pb-20 px-6 overflow-hidden">
        {/* Animated mesh blobs */}
        <div className="absolute -top-32 -left-32 w-[600px] h-[600px] rounded-full bg-blue-100/60 blur-3xl animate-mesh-drift pointer-events-none" />
        <div className="absolute -bottom-20 -right-20 w-[500px] h-[500px] rounded-full bg-red-50/80 blur-3xl animate-mesh-drift pointer-events-none" style={{ animationDelay: '-4s' }} />

        <div className="relative max-w-6xl mx-auto grid lg:grid-cols-2 gap-16 items-center">
          {/* Left */}
          <div className="animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-primary text-xs font-semibold mb-6 ring-1 ring-blue-200">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Research-to-Clinic Translation
            </div>
            <h1 className="text-5xl sm:text-6xl font-extrabold text-gray-900 tracking-tight leading-[1.1]">
              One sentence.<br />
              <span className="text-primary">The right action.</span>
            </h1>
            <p className="mt-6 text-lg text-gray-500 leading-relaxed">
              PulmoBreath turns a raw GC-MS breath sample into a single, actionable clinical
              flag for GPs — and a full compound-level report for pulmonologists — in under
              30 seconds. Cut the ~2-year IPF diagnostic delay.
            </p>
            <div className="mt-10 flex items-center gap-4">
              <button
                onClick={() => onNavigate('/login')}
                className="group relative px-6 py-3 text-sm font-semibold text-white bg-primary rounded-xl hover:bg-primary-light transition-colors shadow-lg shadow-primary/20 overflow-hidden"
              >
                <span className="relative z-10">Open Dashboard</span>
                <span className="absolute inset-0 animate-shimmer opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
              <a href="#how-it-works" className="px-6 py-3 text-sm font-semibold text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors">
                How it works ↓
              </a>
            </div>

            {/* Trust badges */}
            <div className="mt-10 flex items-center gap-6 text-xs text-gray-400">
              <a href="https://link.springer.com/article/10.1007/s00408-017-9979-3" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-gray-600 transition-colors">
                <svg className="w-3.5 h-3.5 text-green-500" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 0 1 0 1.414l-8 8a1 1 0 0 1-1.414 0l-4-4a1 1 0 0 1 1.414-1.414L8 12.586l7.293-7.293a1 1 0 0 1 1.414 0Z" clipRule="evenodd" /></svg>
                Yamada et al. 2017
              </a>
              <a href="https://erj.ersjournals.com/content/57/1/2002042" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-gray-600 transition-colors">
                <svg className="w-3.5 h-3.5 text-green-500" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 0 1 0 1.414l-8 8a1 1 0 0 1-1.414 0l-4-4a1 1 0 0 1 1.414-1.414L8 12.586l7.293-7.293a1 1 0 0 1 1.414 0Z" clipRule="evenodd" /></svg>
                Moor et al. 2021
              </a>
              <span className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-green-500" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 0 1 0 1.414l-8 8a1 1 0 0 1-1.414 0l-4-4a1 1 0 0 1 1.414-1.414L8 12.586l7.293-7.293a1 1 0 0 1 1.414 0Z" clipRule="evenodd" /></svg>
                Research use only
              </span>
            </div>
          </div>

          {/* Right: animated dashboard card */}
          <div className="relative flex justify-center lg:justify-end animate-fade-up" style={{ animationDelay: '0.2s' }}>
            <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
              {/* Card header */}
              <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between bg-gray-50/60">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Analysis complete</span>
                </div>
                <span className="text-xs font-mono text-gray-400">SAMPLE-0042</span>
              </div>

              {/* GP Flag with typewriter */}
              <div className="p-5 pb-3">
                <div className="rounded-xl p-4 border-2 bg-gp-referral-bg border-gp-referral">
                  <p className="text-[0.65rem] font-bold uppercase tracking-widest mb-1.5 text-gp-referral">GP Action</p>
                  <p className="text-sm font-semibold leading-snug text-gp-referral min-h-[3rem]">
                    <Typewriter
                      text="Refer for HRCT — VOC profile consistent with early-stage IPF (risk 78%, 95% CI 71–84%)."
                      delay={800}
                    />
                  </p>
                </div>

                {/* Mini stats */}
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    { label: 'Risk Score', value: '78.2%' },
                    { label: '95% CI',     value: '71–84%' },
                    { label: 'VOCs',       value: '14 / 20' },
                  ].map((s) => (
                    <div key={s.label} className="bg-gray-50 rounded-lg px-2 py-2 text-center">
                      <p className="text-[0.55rem] font-semibold uppercase tracking-wider text-gray-400">{s.label}</p>
                      <p className="text-xs font-bold text-gray-900 mt-0.5">{s.value}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Animated VOC bar chart */}
              <VocBarChart />

              {/* Audience toggle */}
              <div className="px-5 pb-4 flex gap-2">
                <span className="flex-1 text-center py-1.5 rounded-lg bg-primary text-white text-xs font-semibold">GP View</span>
                <span className="flex-1 text-center py-1.5 rounded-lg bg-gray-100 text-gray-500 text-xs font-medium">Pulmonologist View</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Stats strip ── */}
      <section ref={statsRef as React.RefObject<HTMLElement>} className="section-reveal border-y border-gray-100 bg-gray-50/50">
        <div className="max-w-5xl mx-auto px-6 py-14 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          {[
            { target: 20,  suffix: '',  label: 'VOC Biomarkers',    prefix: '' },
            { target: 30,  suffix: 's', label: 'Processing Time',   prefix: '<' },
            { target: 2,   suffix: '',  label: 'Audience Reports',  prefix: '' },
            { target: 95,  suffix: '%', label: 'Confidence Level',  prefix: '' },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-4xl font-extrabold text-gray-900 tabular-nums">
                {s.prefix}<AnimatedNumber target={s.target} suffix={s.suffix} />
              </p>
              <p className="text-sm text-gray-500 mt-1">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── How it works ── */}
      <section
        id="how-it-works"
        ref={featuresRef as React.RefObject<HTMLElement>}
        className="section-reveal py-24 px-6"
      >

      {/* ── Before / After comparison ── */}
      </section>
      <section
        ref={comparisonRef as React.RefObject<HTMLElement>}
        className="section-reveal py-20 px-6"
      >
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <span className="inline-block px-3 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold ring-1 ring-amber-200 mb-4">The Problem</span>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">~2 years to diagnose IPF</h2>
            <p className="text-gray-500 max-w-xl mx-auto">The average IPF patient sees 3+ specialists over 2 years before diagnosis. PulmoBreath compresses the signal into 30 seconds.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Before */}
            <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-gray-300 flex items-center justify-center text-xs font-bold text-white">✕</span>
                <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider">Traditional pathway</h3>
              </div>
              {[
                { time: 'Month 0',  text: 'GP notices persistent cough', color: 'bg-gray-300' },
                { time: 'Month 3',  text: 'Referral to respiratory physician', color: 'bg-gray-300' },
                { time: 'Month 8',  text: 'Spirometry + chest X-ray', color: 'bg-gray-300' },
                { time: 'Month 14', text: 'HRCT scan ordered', color: 'bg-amber-400' },
                { time: 'Month 18', text: 'Multidisciplinary team review', color: 'bg-amber-400' },
                { time: 'Month 24', text: 'IPF diagnosis confirmed', color: 'bg-red-400' },
              ].map((s) => (
                <div key={s.time} className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${s.color} shrink-0`} />
                  <span className="text-xs font-mono text-gray-400 w-16 shrink-0">{s.time}</span>
                  <span className="text-sm text-gray-600">{s.text}</span>
                </div>
              ))}
              <div className="pt-3 border-t border-gray-200">
                <p className="text-xs text-gray-400">Average time to diagnosis: <span className="font-bold text-gray-600">~2 years</span></p>
              </div>
            </div>

            {/* After */}
            <div className="rounded-2xl border-2 border-primary/30 bg-blue-50/30 p-6 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-xs font-bold text-white">✓</span>
                <h3 className="text-sm font-bold text-primary uppercase tracking-wider">With PulmoBreath</h3>
              </div>
              {[
                { time: '0:00', text: 'GP uploads breath sample CSV', color: 'bg-primary' },
                { time: '0:05', text: 'VOC panel validated (20 compounds)', color: 'bg-primary' },
                { time: '0:12', text: 'Normalized against VOC Atlas', color: 'bg-primary' },
                { time: '0:20', text: 'Random Forest classification', color: 'bg-primary' },
                { time: '0:25', text: 'GP flag generated', color: 'bg-emerald-500' },
                { time: '0:30', text: '"Refer for HRCT" — actionable in one sentence', color: 'bg-emerald-500' },
              ].map((s) => (
                <div key={s.time} className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${s.color} shrink-0`} />
                  <span className="text-xs font-mono text-primary/60 w-16 shrink-0">{s.time}</span>
                  <span className="text-sm text-gray-700">{s.text}</span>
                </div>
              ))}
              <div className="pt-3 border-t border-primary/20">
                <p className="text-xs text-primary/60">Time to actionable signal: <span className="font-bold text-primary">30 seconds</span></p>
              </div>
            </div>
          </div>

          {/* Disclaimer */}
          <div className="mt-8 rounded-xl bg-amber-50 border border-amber-200 px-5 py-4 flex items-start gap-3">
            <svg className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
            </svg>
            <div>
              <p className="text-sm font-semibold text-amber-900">Important disclaimer</p>
              <p className="text-xs text-amber-800 leading-relaxed mt-0.5">
                PulmoBreath is a screening and decision-support tool — not a diagnostic device. Results are intended to supplement, not replace, standard clinical testing including HRCT, pulmonary function tests, and multidisciplinary team review. All clinical decisions must be made by qualified healthcare professionals. Do not use this tool as the sole basis for diagnosis or treatment.
              </p>
            </div>
          </div>
        </div>
      </section>
      <section
        ref={pipelineRef as React.RefObject<HTMLElement>}
        className="section-reveal py-16 px-6 border-y border-gray-100 bg-gray-50/50"
      >
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <span className="inline-block px-3 py-1 rounded-full bg-violet-50 text-violet-700 text-xs font-semibold ring-1 ring-violet-200 mb-4">Live Preview</span>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Watch the pipeline run</h2>
            <p className="text-sm text-gray-500">Each sample flows through five deterministic stages.</p>
          </div>
          <div className="flex justify-center">
            <PipelineVisualizer />
          </div>
        </div>
      </section>

      {/* ── How it works (original) ── */}
      <section
        id="how-it-works"
        ref={featuresRef as React.RefObject<HTMLElement>}
        className="section-reveal py-24 px-6"
      >
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-primary text-xs font-semibold ring-1 ring-blue-200 mb-4">Pipeline</span>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">How it works</h2>
            <p className="text-gray-500 max-w-xl mx-auto">From raw lab output to GP-actionable signal in four steps.</p>
          </div>

          {/* Steps with connector line */}
          <div className="relative grid md:grid-cols-2 gap-6">
            <div className="hidden md:block absolute top-8 left-1/2 -translate-x-1/2 w-px h-[calc(100%-4rem)] bg-gradient-to-b from-blue-200 via-blue-100 to-transparent pointer-events-none" />
            <FeatureCard step="01" title="Upload GC-MS Data"
              description="Drop a CSV from any calibrated GC-MS instrument. The platform validates columns and matches compounds against the 20-marker VOC panel."
              icon={<path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />}
            />
            <FeatureCard step="02" title="Normalize & Cross-Validate"
              description="Per-laboratory calibration factors convert raw peak areas to ppb. Each compound is compared against the VOC Atlas for age-, sex-, and smoking-adjusted z-scores."
              icon={<path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 0 0 6 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0 1 18 16.5h-2.25m-7.5 0h7.5m-7.5 0-1 3m8.5-3 1 3m0 0 .5 1.5m-.5-1.5h-9.5m0 0-.5 1.5" />}
            />
            <FeatureCard step="03" title="AI Risk Classification"
              description="A Random Forest classifier trained on Monte Carlo synthetic cohort data scores the profile. Deterministic inference with versioned model tracking."
              icon={<path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" />}
            />
            <FeatureCard step="04" title="Dual-Audience Report"
              description="One report, two views. Pulmonologists get per-compound z-scores, pathway annotations, and confidence intervals. GPs get a single action sentence."
              icon={<path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />}
            />
          </div>
        </div>
      </section>

      {/* ── Pathway section with molecule background ── */}
      <section
        ref={pathwayRef as React.RefObject<HTMLElement>}
        className="section-reveal relative py-20 px-6 bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-900 overflow-hidden"
      >
        <MoleculeBackground />
        <div className="relative max-w-4xl mx-auto text-center">
          <span className="inline-block px-3 py-1 rounded-full bg-white/10 text-blue-200 text-xs font-semibold ring-1 ring-white/20 mb-6">Mechanistic Anchor</span>
          <h2 className="text-2xl font-bold text-white mb-4">Lipid Peroxidation Pathway</h2>
          <p className="text-blue-200 max-w-2xl mx-auto mb-10 leading-relaxed">
            Hexanal and Nonanal — saturated aldehydes from alveolar cell membrane breakdown —
            are the mechanistic anchors of the IPF VOC panel. When both exceed 1.5 standard
            deviations, the report flags active lipid peroxidation of alveolar origin.
          </p>

          {/* Compound cards */}
          <div className="flex flex-wrap justify-center gap-4 mb-10">
            {[
              { name: 'Hexanal',  cas: '66-25-1',  z: '+2.3σ', pathway: 'Lipid peroxidation' },
              { name: 'Nonanal',  cas: '124-19-6', z: '+1.9σ', pathway: 'Lipid peroxidation' },
              { name: 'Heptanal', cas: '111-71-7', z: '+1.6σ', pathway: 'Aldehyde oxidation' },
            ].map((c) => (
              <div key={c.name} className="bg-white/10 backdrop-blur-sm rounded-xl border border-white/20 px-5 py-4 text-left hover:bg-white/15 transition-colors">
                <p className="text-xs font-bold text-blue-200 uppercase tracking-wider">{c.name}</p>
                <p className="text-xs text-blue-300/70 mt-0.5">CAS {c.cas}</p>
                <p className="text-lg font-bold text-red-300 mt-2">{c.z}</p>
                <p className="text-[0.65rem] text-blue-300/60 mt-0.5">{c.pathway}</p>
              </div>
            ))}
          </div>

          {/* Pathway flow diagram */}
          <div className="inline-flex items-center gap-2 flex-wrap justify-center text-xs text-blue-300">
            {['Oxidative stress', '→', 'Membrane lipid peroxidation', '→', 'Aldehyde release', '→', 'Exhaled VOC elevation', '→', 'IPF signal'].map((s, i) => (
              <span key={i} className={s === '→' ? 'text-blue-500' : 'bg-white/10 px-2.5 py-1 rounded-full border border-white/10'}>
                {s}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── VOC Panel Explorer ── */}
      <section
        ref={panelRef as React.RefObject<HTMLElement>}
        className="section-reveal py-24 px-6"
      >
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold ring-1 ring-emerald-200 mb-4">Biomarkers</span>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Explore the VOC panel</h2>
            <p className="text-gray-500 max-w-xl mx-auto">Click any compound to see its clinical pathway, direction in IPF, and classifier weight.</p>
          </div>
          <VocPanelExplorer />
        </div>
      </section>

      {/* ── Use cases ── */}
      <section className="py-24 px-6 border-y border-gray-100 bg-gradient-to-b from-gray-50/80 to-white overflow-hidden">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-primary text-xs font-semibold ring-1 ring-blue-200 mb-4">Use Cases</span>
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Built for real workflows</h2>
            <p className="text-gray-500 max-w-lg mx-auto">From 10-minute GP triage to longitudinal research — one platform, every audience.</p>
          </div>

          {/* Bento grid */}
          <div className="grid grid-cols-1 md:grid-cols-6 gap-4">

            {/* GP Triage — large card */}
            <div className="md:col-span-4 relative bg-gradient-to-br from-primary to-blue-700 rounded-2xl p-7 text-white overflow-hidden group">
              <div className="absolute -right-8 -bottom-8 w-40 h-40 rounded-full bg-white/10 group-hover:scale-110 transition-transform duration-500" />
              <div className="absolute right-12 bottom-12 w-20 h-20 rounded-full bg-white/5" />
              <div className="relative">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center mb-4">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                  </svg>
                </div>
                <h3 className="text-lg font-bold mb-2">10-Minute GP Triage</h3>
                <p className="text-blue-100 text-sm leading-relaxed max-w-sm">
                  Upload a breath sample, get a one-sentence action: <span className="font-semibold text-white">"Refer for HRCT"</span> or <span className="font-semibold text-white">"Routine follow-up."</span> No interpretation needed — share the patient view link directly.
                </p>
                <div className="mt-5 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/15 text-xs font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  Average time: 28 seconds
                </div>
              </div>
            </div>

            {/* Pulmonologist — tall card */}
            <div className="md:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 flex flex-col hover:shadow-lg hover:border-primary/20 transition-all duration-300">
              <div className="w-10 h-10 rounded-xl bg-violet-50 flex items-center justify-center mb-4 text-violet-600">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3" />
                </svg>
              </div>
              <h3 className="text-sm font-bold text-gray-900 mb-2">Pulmonologist Deep Dive</h3>
              <p className="text-sm text-gray-500 leading-relaxed flex-1">
                Full compound z-scores, lipid peroxidation panel, pathway annotations, and 95% confidence intervals.
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {['Z-Scores', 'Pathways', 'CI 95%', 'Lipid Panel'].map(t => (
                  <span key={t} className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-600 text-[0.6rem] font-semibold">{t}</span>
                ))}
              </div>
            </div>

            {/* Research — medium card */}
            <div className="md:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-lg hover:border-primary/20 transition-all duration-300">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center mb-4 text-emerald-600">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
                </svg>
              </div>
              <h3 className="text-sm font-bold text-gray-900 mb-2">Research Cohorts</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Generate synthetic IPF/healthy cohorts from published statistics. Monte Carlo sampling with configurable seeds.
              </p>
            </div>

            {/* Home Monitoring — medium card */}
            <div className="md:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-lg hover:border-primary/20 transition-all duration-300">
              <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center mb-4 text-amber-600">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
                </svg>
              </div>
              <h3 className="text-sm font-bold text-gray-900 mb-2">Home Monitoring</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                FVC readings from home spirometry. A &gt;10% drop over 3 days triggers a 1.5× risk multiplier.
              </p>
            </div>

            {/* Treatment Follow-up — medium card */}
            <div className="md:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-lg hover:border-primary/20 transition-all duration-300">
              <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center mb-4 text-sky-600">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12c0-1.232-.046-2.453-.138-3.662a4.006 4.006 0 0 0-3.7-3.7 48.678 48.678 0 0 0-7.324 0 4.006 4.006 0 0 0-3.7 3.7c-.017.22-.032.441-.046.662M19.5 12l3-3m-3 3-3-3m-12 3c0 1.232.046 2.453.138 3.662a4.006 4.006 0 0 0 3.7 3.7 48.656 48.656 0 0 0 7.324 0 4.006 4.006 0 0 0 3.7-3.7c.017-.22.032-.441.046-.662M4.5 12l3 3m-3-3-3 3" />
                </svg>
              </div>
              <h3 className="text-sm font-bold text-gray-900 mb-2">Treatment Follow-up</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Compare pre- and post-antifibrotic profiles side by side. Upload multiple samples and track aldehyde reduction.
              </p>
            </div>

            {/* Multi-Lab — wide bottom card */}
            <div className="md:col-span-6 bg-gradient-to-r from-gray-900 to-gray-800 rounded-2xl p-7 text-white relative overflow-hidden group">
              <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-primary/20 to-transparent pointer-events-none" />
              <div className="relative flex flex-col sm:flex-row items-start sm:items-center gap-6">
                <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349M3.75 21V9.349m0 0a3.001 3.001 0 0 0 3.75-.615A2.993 2.993 0 0 0 9.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 0 0 2.25 1.016c.896 0 1.7-.393 2.25-1.015a3.001 3.001 0 0 0 3.75.614m-16.5 0a3.004 3.004 0 0 1-.621-4.72l1.189-1.19A1.5 1.5 0 0 1 5.378 3h13.243a1.5 1.5 0 0 1 1.06.44l1.19 1.189a3 3 0 0 1-.621 4.72M6.75 18h3.75a.75.75 0 0 0 .75-.75V13.5a.75.75 0 0 0-.75-.75H6.75a.75.75 0 0 0-.75.75v3.75c0 .414.336.75.75.75Z" />
                  </svg>
                </div>
                <div className="flex-1">
                  <h3 className="text-base font-bold mb-1">Multi-Lab Calibration</h3>
                  <p className="text-gray-300 text-sm leading-relaxed max-w-xl">
                    Per-laboratory calibration factors normalize peak areas from any GC-MS instrument to the same ppb scale. Register new labs in seconds — the VOC Atlas handles the rest.
                  </p>
                </div>
                <div className="flex gap-3 shrink-0">
                  {['LAB-001', 'LAB-002', 'LAB-003'].map(lab => (
                    <div key={lab} className="px-3 py-2 rounded-lg bg-white/10 border border-white/10 text-center">
                      <p className="text-[0.55rem] font-semibold text-gray-400 uppercase tracking-wider">{lab}</p>
                      <p className="text-xs font-bold text-white mt-0.5">0.001×</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section
        ref={faqRef as React.RefObject<HTMLElement>}
        className="section-reveal py-24 px-6"
      >
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-14">
            <span className="inline-block px-3 py-1 rounded-full bg-gray-100 text-gray-600 text-xs font-semibold ring-1 ring-gray-200 mb-4">FAQ</span>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Common questions</h2>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 px-6 divide-y divide-gray-200">
            <AccordionItem
              question="Is PulmoBreath a diagnostic tool?"
              answer="No. PulmoBreath is a research-to-clinic translation platform. It generates decision-support flags based on VOC biomarker analysis, but all clinical decisions must be made by qualified healthcare professionals. It is not a replacement for HRCT, biopsy, or multidisciplinary team review."
            />
            <AccordionItem
              question="What GC-MS instruments are supported?"
              answer="Any calibrated GC-MS instrument that can export CSV with columns: sample_id, compound_name, retention_time, and peak_area. Per-laboratory calibration factors are registered in the system to normalize peak areas to ppb concentrations."
            />
            <AccordionItem
              question="How is the classifier trained?"
              answer="A Random Forest classifier is trained on Monte Carlo synthetic cohort data generated from published IPF/healthy population statistics (Yamada et al. 2017 — doi:10.1007/s00408-017-9979-3, Moor et al. 2021 — doi:10.1183/13993003.02042-2020). The model uses 15 clinically-weighted VOC features with deterministic inference and versioned model tracking."
            />
            <AccordionItem
              question="What is the lipid peroxidation panel?"
              answer="Hexanal and Nonanal are saturated aldehydes produced by oxidative breakdown of alveolar cell membranes. When both exceed 1.5 standard deviations above the healthy baseline, the system flags active lipid peroxidation — a mechanistic hallmark of IPF."
            />
            <AccordionItem
              question="Can I compare multiple samples?"
              answer="Yes. The dashboard uses a tab-based interface. Each analysis opens in its own tab, so you can switch between results without losing any data. Tabs show the sample ID, timestamp, and a red/green dot indicating the GP flag status."
            />
            <AccordionItem
              question="What about data privacy?"
              answer="All processing happens on your local deployment. No patient data is transmitted to external servers. The platform is designed for on-premise or private cloud deployment in compliance with institutional data governance policies."
            />
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section
        ref={ctaRef as React.RefObject<HTMLElement>}
        className="section-reveal relative py-28 px-6 overflow-hidden"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-blue-50 to-white pointer-events-none" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full bg-blue-100/40 blur-3xl pointer-events-none" />
        <div className="relative max-w-2xl mx-auto text-center">
          <h2 className="text-4xl font-extrabold text-gray-900 mb-4 tracking-tight">Ready to analyze?</h2>
          <p className="text-gray-500 mb-10 text-lg">
            Upload a GC-MS breath sample and get a clinical risk report in under 30 seconds.
          </p>
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={() => onNavigate('/login')}
              className="group relative px-8 py-4 text-sm font-semibold text-white bg-primary rounded-xl hover:bg-primary-light transition-colors shadow-xl shadow-primary/25 overflow-hidden"
            >
              <span className="relative z-10 flex items-center gap-2">
                Sign in to Dashboard
                <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                </svg>
              </span>
              <span className="absolute inset-0 animate-shimmer opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          </div>
          <p className="mt-6 text-xs text-gray-400">Research use only · Not for clinical decision-making without expert review</p>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-gray-200 bg-gray-50 py-12 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="grid sm:grid-cols-3 gap-8 mb-8">
            {/* Brand */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5" />
                </svg>
                <span className="text-sm font-bold text-primary">PulmoBreath</span>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">
                Research-to-clinic translation platform for IPF diagnosis support via GC-MS breath analysis.
              </p>
            </div>
            {/* Literature */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Literature</p>
              <ul className="space-y-1.5 text-xs text-gray-400">
                <li><a href="https://link.springer.com/article/10.1007/s00408-017-9979-3" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors underline decoration-gray-300 underline-offset-2">Yamada et al. 2017 — Lung</a></li>
                <li><a href="https://erj.ersjournals.com/content/57/1/2002042" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors underline decoration-gray-300 underline-offset-2">Moor et al. 2021 — Eur Respir J</a></li>
                <li><a href="https://iopscience.iop.org/journal/1752-7163" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors underline decoration-gray-300 underline-offset-2">Journal of Breath Research</a></li>
                <li><a href="https://www.owlstonemedical.com/science-technology/breath-biopsy-voc-atlas/" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors underline decoration-gray-300 underline-offset-2">Owlstone Breath Biopsy VOC Atlas</a></li>
              </ul>
            </div>
            {/* Technical */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Technical</p>
              <ul className="space-y-1.5 text-xs text-gray-400">
                <li>20-compound VOC panel</li>
                <li>Random Forest classifier (v3.0)</li>
                <li>Monte Carlo synthetic cohorts</li>
                <li>Per-laboratory calibration</li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-200 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-400">
            <span>© 2026 PulmoBreath — Research use only. Not for clinical decision-making.</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

/* ── Feature card ── */
function FeatureCard({ step, title, description, icon }: {
  step: string; title: string; description: string; icon: React.ReactNode
}) {
  return (
    <div className="group bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-lg hover:border-primary/30 hover:-translate-y-1 transition-all duration-300">
      <div className="flex items-start gap-4">
        <div className="shrink-0 w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors duration-300">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">{icon}</svg>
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
