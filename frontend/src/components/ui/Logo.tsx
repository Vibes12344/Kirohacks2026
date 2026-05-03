interface LogoProps {
  size?: 'sm' | 'md'
}

export default function Logo({ size = 'md' }: LogoProps) {
  const imgClass = size === 'sm' ? 'h-10 w-10' : 'h-14 w-14'
  const textClass = size === 'sm' ? 'text-sm' : 'text-lg'

  return (
    <div className="flex items-center gap-1">
      <img
        src="/ChatGPT_Image_May_2__2026__07_14_08_PM-removebg-preview.png"
        alt="PulmoBreath logo"
        className={`${imgClass} object-contain translate-y-0.5`}
      />
      <span className={`${textClass} font-bold text-primary tracking-tight`}>PulmoBreath</span>
    </div>
  )
}
