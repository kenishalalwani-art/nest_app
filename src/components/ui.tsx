import type { ReactNode } from 'react'
import { WEIGHT_LABELS } from '../lib/config'
import { fmtTime } from '../lib/format'
import type { RankRow, TimelineEvent } from '../lib/types'

export function StatusChip({ status }: { status: string }) {
  const tone = /FAIL|EXPIRED|REJECT|CANCEL/i.test(status)
    ? 'bg-bad text-white'
    : /DELIVERED|verified/i.test(status)
      ? 'bg-ok text-white'
      : /pending/i.test(status)
        ? 'bg-warn text-white'
        : 'bg-teal text-white'
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{status}</span>
}

export function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <b className="block font-serif text-2xl text-forest">{value}</b>
      <span className="text-xs text-mute">{label}</span>
    </div>
  )
}

export function Muted({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`text-sm text-mute ${className}`}>{children}</div>
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null
  return <div role="alert" className="mt-2 rounded-md border border-bad px-3 py-2 text-sm text-bad">{children}</div>
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn'; children: ReactNode }) {
  return (
    <div className={`my-3 rounded-lg border px-3 py-2.5 text-sm ${tone === 'warn' ? 'border-warn text-warn' : 'border-teal text-ink'}`}>
      {children}
    </div>
  )
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-4 py-6 text-center">
      <div className="text-sm font-medium text-ink">{title}</div>
      {hint && <div className="mt-1 text-sm text-mute">{hint}</div>}
    </div>
  )
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-3 mt-6">
      <h1 className="font-serif text-2xl font-bold text-forest">{title}</h1>
      {sub && <p className="mt-1 text-sm text-mute">{sub}</p>}
    </div>
  )
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return <div className="py-16 text-center text-sm text-mute" role="status">{label}</div>
}

export function Timeline({ entries }: { entries: TimelineEvent[] }) {
  if (!entries.length) return <Muted>No events yet.</Muted>
  return (
    <ol className="space-y-1">
      {entries.map((l, i) => (
        <li key={i} className="border-l-2 border-line pl-2 text-xs text-mute">
          {fmtTime(l.at)} · {l.actor} · <i>{l.what}</i>
        </li>
      ))}
    </ol>
  )
}

/** Per-factor score breakdown. Scores are computed in the database; this only displays them. */
export function ScoreBreakdown({ row }: { row: RankRow }) {
  return (
    <div className="my-2 grid grid-cols-5 gap-2">
      {WEIGHT_LABELS.map((f) => {
        const v = row[f.key] ?? 0
        return (
          <div key={f.key} className="text-[11px] text-mute">
            <b className="block text-sm text-ink">{Math.round(v)}</b>
            {f.label}
            <span className="block opacity-70">w {f.weight}%</span>
            <div className="mt-1 h-1.5 overflow-hidden rounded bg-line">
              <div className="h-full bg-teal" style={{ width: `${Math.max(0, Math.min(100, v))}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="mb-2">
      <div className="flex justify-between text-sm text-mute"><span>{label}</span><span>{value}</span></div>
      <div className="mt-0.5 h-2 overflow-hidden rounded bg-line">
        <div className="h-full bg-teal" style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }} />
      </div>
    </div>
  )
}
