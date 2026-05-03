import Logo from './Logo.tsx'

interface NavbarProps {
  onNavigate: (path: string) => void
  /** Optional right-side content (e.g. sign-in buttons, user info) */
  children?: React.ReactNode
  /** Whether the navbar is fixed/sticky. Defaults to false. */
  fixed?: boolean
  /** Optional subtitle shown next to the logo */
  subtitle?: string
}

export default function Navbar({ onNavigate, children, fixed = false, subtitle }: NavbarProps) {
  return (
    <nav
      className={`bg-white border-b border-gray-200 ${
        fixed ? 'fixed top-0 inset-x-0 z-50 bg-white/80 backdrop-blur-md border-gray-100' : ''
      }`}
    >
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('/')}
            className="hover:opacity-80 transition-opacity"
          >
            <Logo size="sm" />
          </button>
          {subtitle && (
            <span className="text-xs text-gray-400 ml-1">{subtitle}</span>
          )}
        </div>
        {children && <div className="flex items-center gap-3">{children}</div>}
      </div>
    </nav>
  )
}
