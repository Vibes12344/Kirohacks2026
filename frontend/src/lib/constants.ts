/** Direction-based styling config used across compound visualizations. */
export const directionConfig = {
  'elevated':     { label: 'Elevated',     bg: 'bg-elevated-bg',      text: 'text-elevated',      ring: 'ring-red-200',   bar: 'bg-red-400' },
  'within-range': { label: 'Within Range', bg: 'bg-within-range-bg',  text: 'text-within-range',  ring: 'ring-green-200', bar: 'bg-green-400' },
  'reduced':      { label: 'Reduced',      bg: 'bg-reduced-bg',       text: 'text-reduced',       ring: 'ring-blue-200',  bar: 'bg-blue-400' },
} as const

export type Direction = keyof typeof directionConfig

/** Map Tailwind bar classes to hex colors for SVG rendering. */
export const barColorHex: Record<string, string> = {
  'bg-red-400':   '#f87171',
  'bg-green-400': '#4ade80',
  'bg-blue-400':  '#60a5fa',
}

/** Route path constants. */
export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  SIGNUP: '/signup',
  DASHBOARD: '/dashboard',
} as const
