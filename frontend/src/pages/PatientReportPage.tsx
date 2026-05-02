import { useState } from 'react'
import type { ClinicalReport } from '../types.ts'

interface PatientReportPageProps {
  report: ClinicalReport
  onNavigate: (path: string) => void
}

export default function PatientReportPage({ report, onNavigate }: PatientReportPageProps) {
  const [showDetails, setShowDetails] = useState(false)
  const gp = report.gp_flag
  const pulm = report.pulmonologist_report
  const referral = gp.threshold_met
  const riskPct = (pulm.risk_score * 100).toFixed(0)

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Nav */}
      <nav className="bg-white border-b border-gray-200 px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5" />
          </svg>
          <span className="text-sm font-bold text-primary">PulmoBreath</span>
          <span className="text-xs text-gray-400 ml-2">Patient Report</span>
        </div>
        <button
          onClick={() => onNavigate('/')}
          className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
        >
          Back to home
        </button>
      </nav>

      <main className="max-w-lg mx-auto px-6 py-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className={`inline-flex items-center justify-center w-16 h-16 rounded-full mb-4 ${
            referral ? 'bg-red-100' : 'bg-green-100'
          }`}>
            {referral ? (
              <svg className="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
              </svg>
            ) : (
              <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
              </svg>
            )}
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Your Breath Analysis Result</h1>
          <p className="text-sm text-gray-500 mt-1">
            Sample {report.sample_id} · {new Date(report.generated_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>

        {/* Main result card */}
        <div className={`rounded-2xl border-2 p-6 mb-6 ${
          referral
            ? 'bg-red-50 border-red-200'
            : 'bg-green-50 border-green-200'
        }`}>
          <p className={`text-xs font-bold uppercase tracking-widest mb-2 ${
            referral ? 'text-red-700' : 'text-green-700'
          }`}>
            {referral ? 'Action recommended' : 'No action needed'}
          </p>
          <p className={`text-lg font-semibold leading-relaxed ${
            referral ? 'text-red-900' : 'text-green-900'
          }`}>
            {gp.text}
          </p>
        </div>

        {/* Risk score visual */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4">Risk Assessment</p>
          <div className="flex items-center gap-4">
            <div className="relative w-20 h-20 shrink-0">
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 36 36">
                <path
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="#e5e7eb"
                  strokeWidth="3"
                />
                <path
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke={referral ? '#dc2626' : '#16a34a'}
                  strokeWidth="3"
                  strokeDasharray={`${pulm.risk_score * 100}, 100`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className={`text-lg font-bold ${referral ? 'text-red-600' : 'text-green-600'}`}>{riskPct}%</span>
              </div>
            </div>
            <div>
              <p className="text-sm text-gray-700 leading-relaxed">
                {Number(riskPct) >= 50
                  ? 'The analysis found patterns in your breath that may be associated with a lung condition called IPF. Your doctor may recommend further tests.'
                  : 'The analysis did not find significant patterns associated with IPF in your breath sample. Your doctor will advise on next steps.'}
              </p>
            </div>
          </div>
        </div>

        {/* What does this mean? */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden mb-6">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
          >
            <span className="text-sm font-semibold text-gray-900">What does this mean?</span>
            <svg className={`w-4 h-4 text-gray-400 transition-transform ${showDetails ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {showDetails && (
            <div className="px-6 pb-5 space-y-4 border-t border-gray-100 pt-4">
              <div className="flex items-start gap-3">
                <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-xs font-bold text-primary">1</span>
                <div>
                  <p className="text-sm font-medium text-gray-900">Breath sample analysis</p>
                  <p className="text-sm text-gray-500 mt-0.5">Your breath contains tiny amounts of chemicals called VOCs (volatile organic compounds). We measured 20 of these.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-xs font-bold text-primary">2</span>
                <div>
                  <p className="text-sm font-medium text-gray-900">Compared to healthy levels</p>
                  <p className="text-sm text-gray-500 mt-0.5">Each chemical was compared against what's normal for your age, sex, and smoking history.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-xs font-bold text-primary">3</span>
                <div>
                  <p className="text-sm font-medium text-gray-900">AI assessment</p>
                  <p className="text-sm text-gray-500 mt-0.5">A computer model looked at the overall pattern to estimate the likelihood of a condition called IPF (idiopathic pulmonary fibrosis).</p>
                </div>
              </div>
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3">
                <p className="text-xs text-amber-800">
                  <span className="font-semibold">Important:</span> This is a screening tool, not a diagnosis. Only your doctor can make a diagnosis based on this and other tests.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Next steps */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Next steps</p>
          <ul className="space-y-3">
            {referral ? (
              <>
                <li className="flex items-start gap-2.5 text-sm text-gray-700">
                  <svg className="w-4 h-4 text-primary shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                  Discuss this result with your GP at your next appointment
                </li>
                <li className="flex items-start gap-2.5 text-sm text-gray-700">
                  <svg className="w-4 h-4 text-primary shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                  Your doctor may refer you for a chest scan (HRCT)
                </li>
                <li className="flex items-start gap-2.5 text-sm text-gray-700">
                  <svg className="w-4 h-4 text-primary shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                  Keep a note of any symptoms: persistent cough, breathlessness
                </li>
              </>
            ) : (
              <>
                <li className="flex items-start gap-2.5 text-sm text-gray-700">
                  <svg className="w-4 h-4 text-green-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                  No immediate action is needed based on this result
                </li>
                <li className="flex items-start gap-2.5 text-sm text-gray-700">
                  <svg className="w-4 h-4 text-green-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                  Continue routine follow-up with your GP as scheduled
                </li>
                <li className="flex items-start gap-2.5 text-sm text-gray-700">
                  <svg className="w-4 h-4 text-green-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                  Report any new or worsening symptoms to your doctor
                </li>
              </>
            )}
          </ul>
        </div>

        {/* Footer disclaimer */}
        <div className="text-center">
          <p className="text-xs text-gray-400 leading-relaxed">
            This report was generated by PulmoBreath for research purposes only.
            It is not a medical diagnosis. Always consult your healthcare provider.
          </p>
          <p className="text-xs text-gray-300 mt-2">
            Report {report.report_id} · Model {pulm.model_version}
          </p>
        </div>
      </main>
    </div>
  )
}
