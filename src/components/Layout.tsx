import { Link, NavLink, Outlet } from 'react-router-dom'
import { computeAlerts } from '../lib/status'
import { useStore } from '../state/StoreProvider'

const ROLES = [
  { to: '/donor', label: 'Donor' },
  { to: '/ngo', label: 'NGO / Recipient' },
  { to: '/volunteer', label: 'Volunteer' },
  { to: '/admin', label: 'Admin' },
]

export default function Layout() {
  const { state, now } = useStore()
  const alerts = computeAlerts(state, now)

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <Link to="/" className="font-serif text-lg font-bold tracking-[0.12em] text-forest">
            N.E.S.T.
          </Link>
          <nav aria-label="Demo role switcher" className="flex flex-wrap gap-1.5">
            {ROLES.map((r) => (
              <NavLink
                key={r.to}
                to={r.to}
                className={({ isActive }) =>
                  `rounded-full border px-3.5 py-1.5 text-sm transition ${
                    isActive ? 'border-btn bg-btn text-white' : 'border-line bg-card text-ink hover:bg-line'
                  }`
                }
              >
                {r.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-10">
        <div className="mt-4 rounded-lg border border-dashed border-teal bg-card px-3 py-2.5 text-[13px] text-mute">
          <b>Local demo (Phase 1).</b> Matching, eligibility, status workflow, alerts and analytics are real deterministic code
          running on demo data in this browser. <b>Not connected yet:</b> Supabase (auth, database, row-level security), Gemini
          (extraction uses a rule-based fallback; explanations are templates built from the real scores), Leaflet maps. The
          role switcher above is not authentication. Food safety is never certified by this app.
        </div>

        {alerts.length > 0 && (
          <div className="mt-3 space-y-1.5" role="status">
            {alerts.map((a, i) => (
              <div key={i} className="rounded border-l-4 border-warn bg-card px-3 py-2 text-[13px] text-ink">
                ⚠ {a.text}
              </div>
            ))}
          </div>
        )}

        <Outlet />

        <footer className="mt-10 border-t border-line pt-4 text-xs text-mute">
          Match weights (urgency 30, distance 25, quantity 20, category 15, capacity 10) are configurable design choices, not
          validated values. Travel time assumes 25 km/h plus 15 min handling. Seeded history and the forecast are simulated.
        </footer>
      </main>
    </div>
  )
}
