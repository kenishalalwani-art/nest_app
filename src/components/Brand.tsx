import { Link } from 'react-router-dom'

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M12 42c0-11 9-20 20-20s20 9 20 20" fill="none" stroke="#9DBE9F" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M19 46c0-7 6-13 13-13s13 6 13 13" fill="none" stroke="#F2F0E8" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="32" cy="50" r="4" fill="#9DBE9F" />
    </svg>
  )
}

export default function Brand({ to = '/', compact = false, hideTaglineOnPhone = false }: { to?: string; compact?: boolean; hideTaglineOnPhone?: boolean }) {
  return (
    <Link to={to} className="flex items-center gap-2.5" aria-label="NEST home">
      <Mark />
      {!compact && (
        <span className="leading-none">
          <span className="block font-serif text-xl font-semibold tracking-[0.14em] text-ivory">NEST</span>
          <span className={`${hideTaglineOnPhone ? 'hidden sm:block' : 'block'} whitespace-nowrap text-[8px] uppercase tracking-[0.14em] text-mute`}>Nourishment Equity Supply Network</span>
        </span>
      )}
    </Link>
  )
}
