import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtTime } from '../lib/format'
import { useAuth } from '../state/auth-context'
import { useWorkspace } from '../state/workspace-context'

const ROLE_LABEL = { donor: 'Donor', ngo: 'NGO / Recipient', volunteer: 'Volunteer', admin: 'Admin' } as const

function Bell() {
  const { ws, act } = useWorkspace()
  const [open, setOpen] = useState(false)
  const notes = ws?.notifications ?? []
  const unread = notes.filter((n) => !n.is_read).length
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Notifications, ${unread} unread`}
        className="relative rounded-full border border-line bg-card px-3 py-1.5 text-sm hover:bg-line"
        onClick={() => {
          setOpen((o) => !o)
          if (!open && unread) void act(() => api.markNotificationsRead())
        }}
      >
        Alerts
        {unread > 0 && <span className="ml-1.5 rounded-full bg-bad px-1.5 text-xs text-white">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 max-h-96 w-80 max-w-[90vw] overflow-auto rounded-lg border border-line bg-card p-2 shadow-lg">
          {notes.length === 0 ? (
            <div className="p-3 text-sm text-mute">No notifications yet.</div>
          ) : (
            notes.map((n) => (
              <div key={n.id} className="border-b border-line p-2 last:border-0">
                <div className="text-sm font-medium text-ink">{n.title}</div>
                <div className="text-sm text-mute">{n.message}</div>
                <div className="text-xs text-mute">{fmtTime(n.created_at)}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default function Layout() {
  const { session, signOut } = useAuth()
  const { ws } = useWorkspace()
  const navigate = useNavigate()
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-full border px-3.5 py-1.5 text-sm transition ${isActive ? 'border-btn bg-btn text-white' : 'border-line bg-card text-ink hover:bg-line'}`

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <Link to="/" className="font-serif text-lg font-bold tracking-[0.12em] text-forest">N.E.S.T.</Link>
          <nav className="flex flex-1 flex-wrap items-center gap-1.5" aria-label="Main">
            {session ? (
              <>
                <NavLink to="/app" end className={link}>{ws ? ROLE_LABEL[ws.profile.role] : 'Dashboard'}</NavLink>
                <NavLink to="/app/settings" className={link}>Settings</NavLink>
              </>
            ) : (
              <NavLink to="/" end className={link}>Home</NavLink>
            )}
          </nav>
          {session ? (
            <div className="flex items-center gap-2">
              <Bell />
              <button type="button" className="btn-outline" onClick={() => void signOut().then(() => navigate('/'))}>Sign out</button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login" className="btn-outline">Sign in</Link>
              <Link to="/register" className="btn">Create account</Link>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-12">
        <Outlet />
        <footer className="mt-12 border-t border-line pt-4 text-xs text-mute">
          N.E.S.T. connects surplus food with verified organisations. Match weights (urgency 30, distance 25, quantity 20, category 15,
          capacity 10) are design choices, not validated values. Travel time assumes 25 km/h plus 15 min handling. N.E.S.T. never certifies
          that food is safe to eat.
        </footer>
      </main>
    </div>
  )
}
