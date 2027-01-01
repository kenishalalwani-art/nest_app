import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, LogOut, Menu, X } from 'lucide-react'
import { api } from '../../lib/api'
import { fmtTime } from '../../lib/format'
import { useAuth } from '../../state/auth-context'
import { useWorkspace } from '../../state/workspace-context'
import Brand from '../Brand'
import { Avatar, Notice } from '../ui'
import { NAV, ROLE_LABEL } from './nav-config'

function Notifications() {
  const { ws, act } = useWorkspace()
  const [open, setOpen] = useState(false)
  const notes = ws?.notifications ?? []
  const unread = notes.filter((n) => !n.is_read).length
  return (
    <div className="relative">
      <button
        type="button" aria-label={`Notifications, ${unread} unread`} aria-expanded={open}
        className="relative rounded-full border border-line p-2.5 text-mute transition hover:border-sage hover:text-ink"
        onClick={() => { setOpen((o) => !o); if (!open && unread) void act(() => api.markNotificationsRead()) }}
      >
        <Bell size={18} />
        {unread > 0 && <span className="absolute -right-1 -top-1 min-w-[1.1rem] rounded-full bg-sage px-1 text-center text-[10px] font-semibold text-[#101210]">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 max-h-96 w-80 max-w-[85vw] animate-pop overflow-auto rounded-2xl border border-line bg-card p-2 shadow-2xl">
          {notes.length === 0 ? <div className="p-4 text-sm text-mute">No notifications yet.</div> : notes.map((n) => (
            <div key={n.id} className="rounded-xl p-3 hover:bg-elev">
              <div className="text-sm font-medium text-ivory">{n.title}</div>
              <div className="text-sm text-mute">{n.message}</div>
              <div className="mt-0.5 text-[11px] text-mute/80">{fmtTime(n.created_at)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function AppShell() {
  const { signOut } = useAuth()
  const { ws } = useWorkspace()
  const navigate = useNavigate()
  const loc = useLocation()
  const [drawer, setDrawer] = useState(false)
  const role = ws?.profile.role
  const items = role ? NAV[role] : []
  const title = items.find((i) => (i.end ? loc.pathname === i.to : loc.pathname.startsWith(i.to)))?.label ?? ''

  const status = ws?.organisation?.verification ?? ws?.volunteer?.verification
  const nav = (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-2">
      {items.map((i) => (
        <NavLink
          key={i.to} to={i.to} end={i.end} onClick={() => setDrawer(false)}
          className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition duration-200 ${isActive ? 'bg-sage/15 text-ivory' : 'text-mute hover:bg-elev hover:text-ink'}`}
        >
          {({ isActive }) => (
            <>
              <span className={`h-5 w-0.5 rounded-full transition ${isActive ? 'bg-sage' : 'bg-transparent'}`} />
              <i.icon size={18} className={isActive ? 'text-sage' : 'transition group-hover:translate-x-0.5'} />
              {i.label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
  const user = (
    <div className="border-t border-line p-3">
      <div className="flex items-center gap-3 rounded-xl p-2">
        <Avatar name={ws?.profile.full_name ?? '?'} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-ivory">{ws?.profile.full_name ?? '…'}</div>
          <div className="truncate text-xs text-mute">{role ? ROLE_LABEL[role] : ''}</div>
        </div>
      </div>
      <button type="button" onClick={() => void signOut().then(() => navigate('/'))} className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-mute transition hover:bg-elev hover:text-bad">
        <LogOut size={18} /> Sign out
      </button>
    </div>
  )

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-surface lg:flex">
        <div className="px-5 py-5"><Brand to="/app" /></div>
        {nav}
        {user}
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 animate-fade bg-black/60 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <aside className="relative flex h-full w-[18rem] max-w-[85vw] animate-slide flex-col border-r border-line bg-surface">
            <div className="flex items-center justify-between px-5 py-5">
              <Brand to="/app" />
              <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="rounded-full p-1.5 text-mute hover:bg-elev"><X size={18} /></button>
            </div>
            {nav}
            {user}
          </aside>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-cream/85 px-4 py-3 backdrop-blur-md sm:px-8">
          <button type="button" aria-label="Open menu" onClick={() => setDrawer(true)} className="rounded-full border border-line p-2.5 text-mute lg:hidden"><Menu size={18} /></button>
          <div className="min-w-0 flex-1 truncate font-serif text-lg text-ivory lg:text-mute">{title}</div>
          <Notifications />
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-8">
          {status === 'pending' && <Notice tone="warn"><b>Awaiting administrator approval.</b> You can finish setting up your profile now. Posting, receiving and accepting unlock once you are verified.</Notice>}
          {status === 'rejected' && <Notice tone="warn"><b>Your registration was not approved.</b> Update your details in Profile, or contact the NEST administrator.</Notice>}
          <div key={loc.pathname} className="animate-rise"><Outlet /></div>
        </main>
      </div>
    </div>
  )
}
