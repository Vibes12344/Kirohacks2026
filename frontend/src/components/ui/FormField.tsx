interface FormFieldProps {
  id: string
  label: string
  hint?: string
  children: React.ReactNode
}

export default function FormField({ id, label, hint, children }: FormFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-500 mb-1.5">
        {label}
      </label>
      {children}
      {hint && <p className="text-[0.65rem] text-gray-400 mt-1">{hint}</p>}
    </div>
  )
}
