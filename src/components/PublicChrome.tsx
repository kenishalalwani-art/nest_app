import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../state/auth-context'
import Brand from './Brand'

export function PublicNav() {
  const { session } = useAuth()
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-cream/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
        <Brand hideTaglineOnPhone />
        <nav className="flex items-center gap-2" aria-label="Main">
          <a href="/#how" className="hidden px-3 text-sm text-mute transition hover:text-ink md:inline">How it works</a>
          <a href="/#trust" className="hidden px-3 text-sm text-mute transition hover:text-ink md:inline">Trust</a>
          {session ? (
            <Link to="/app" className="btn btn-sm">Open dashboard</Link>
          ) : (
            <>
              <Link to="/login" className="btn-outline btn-sm">Sign in</Link>
              <Link to="/register" className="btn btn-sm">Register</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Brand />
          <p className="mt-4 max-w-sm text-sm text-mute">Connecting surplus food with verified organisations, through matching you can read and verify.</p>
        </div>
        <div className="text-sm">
          <div className="eyebrow mb-3">Join</div>
          <ul className="space-y-2 text-mute">
            <li><Link className="hover:text-ink" to="/register?role=donor">As a restaurant or donor</Link></li>
            <li><Link className="hover:text-ink" to="/register?role=ngo">As an NGO or recipient</Link></li>
            <li><Link className="hover:text-ink" to="/register?role=volunteer">As a volunteer</Link></li>
            <li><Link className="hover:text-ink" to="/login">Sign in</Link></li>
          </ul>
        </div>
        <div className="text-sm text-mute">
          <div className="eyebrow mb-3">Please note</div>
          NEST never certifies that food is safe to eat. Collection deadlines are logistics windows, not food-safety expiry dates. Match weights are design choices and are shown openly.
        </div>
      </div>
      <div className="border-t border-line py-4 text-center text-xs text-mute">© {new Date().getFullYear()} NEST · Nourishment Equity Supply Network</div>
    </footer>
  )
}

/** Split layout for sign-in, registration and password reset. */
export function AuthLayout({ title, sub, children, wide = false }: { title: string; sub: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1fr_1.05fr]">
      <aside className="relative hidden overflow-hidden border-r border-line bg-surface lg:block">
        <div className="grain absolute inset-0" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Brand />
          <div>
            <ArchArt className="mx-auto mb-10 w-full max-w-sm" />
            <h2 className="max-w-md font-serif text-4xl leading-tight text-ivory">Less waste. More nourishment. One connected community.</h2>
            <p className="mt-4 max-w-md text-sm text-mute">Restaurants list what is left. Verified NGOs say what they need. Volunteers close the distance. Every step is recorded.</p>
          </div>
          <div className="text-xs text-mute">Explainable matching · Verified organisations · Handover-code delivery</div>
        </div>
      </aside>
      <main className="flex min-h-screen flex-col px-4 py-6 sm:px-10">
        <div className="lg:hidden"><Brand hideTaglineOnPhone /></div>
        <div className={`m-auto w-full ${wide ? 'max-w-xl' : 'max-w-md'} animate-rise py-8`}>
          <h1 className="text-4xl text-ivory">{title}</h1>
          <p className="mb-6 mt-2 text-sm text-mute">{sub}</p>
          {children}
        </div>
      </main>
    </div>
  )
}

/** Decorative arch composition in the logo's language. Pure SVG, no external images. */
export function ArchArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 360" className={className} role="img" aria-label="Concentric arches like a nest">
      <defs>
        <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9DBE9F" stopOpacity=".55" /><stop offset="1" stopColor="#9DBE9F" stopOpacity=".05" /></linearGradient>
        <linearGradient id="g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F2F0E8" stopOpacity=".9" /><stop offset="1" stopColor="#F2F0E8" stopOpacity=".55" /></linearGradient>
      </defs>
      <path d="M40 340V170a160 160 0 0 1 320 0v170z" fill="url(#g1)" />
      <path d="M90 340V180a110 110 0 0 1 220 0v160z" fill="#1D241F" stroke="#2E372F" />
      <path d="M140 340V190a60 60 0 0 1 120 0v150z" fill="url(#g2)" />
      <circle cx="200" cy="120" r="26" fill="#9DBE9F" />
      <path d="M20 340h360" stroke="#2E372F" strokeWidth="2" />
    </svg>
  )
}
