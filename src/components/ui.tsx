import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { WEIGHT_LABELS } from '../lib/config'
import { fmtTime } from '../lib/format'
import type { RankRow, TimelineEvent } from '../lib/types'

/* ------------------------------------------------------------------ status */
const TONES: [RegExp, string][] = [
  [/FAIL|EXPIRED|REJECT|CANCEL|rejected/i, 'bg-bad/15 text-bad'],
  [/DELIVERED|verified|ok|completed/i, 'bg-ok/15 text-ok'],
  [/pending|LISTED|MATCHED/i, 'bg-warn/15 text-warn'],
]
export function StatusChip({ status }: { status: string }) {
  const tone = TONES.find(([re]) => re.test(status))?.[1] ?? 'bg-sage/15 text-sage'
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium first-letter:uppercase ${tone}`}>{status.toLowerCase()}</span>
}

/* ------------------------------------------------------------------ motion helpers */
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Counts up to `value` once on mount and whenever the value changes. Instant with reduced motion. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(reduced() ? value : 0)
  const from = useRef(0)
  useEffect(() => {
    if (reduced()) {
      const id = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(id)
    }
    const start = performance.now()
    const a = from.current
    let raf = 0
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 700)
      const v = Math.round(a + (value - a) * (1 - Math.pow(1 - p, 3)))
      setShown(v)
      if (p < 1) raf = requestAnimationFrame(step)
      else from.current = value
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <>{shown.toLocaleString()}</>
}

/* ------------------------------------------------------------------ basics */
export function Stat({ value, label, hint, icon }: { value: ReactNode; label: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="card card-hover flex animate-rise flex-col justify-between">
      <div className="flex min-h-[2.25rem] items-start justify-between gap-2 text-mute">
        <span className="text-xs uppercase tracking-wider">{label}</span>
        {icon}
      </div>
      <b className="mt-2 block font-serif text-3xl font-medium text-ivory">{typeof value === 'number' ? <CountUp value={value} /> : value}</b>
      {hint && <span className="text-xs text-mute">{hint}</span>}
    </div>
  )
}

export function Muted({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`text-sm text-mute ${className}`}>{children}</div>
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null
  return <div role="alert" className="mt-3 animate-fade rounded-xl border border-bad/50 bg-bad/10 px-3.5 py-2.5 text-sm text-bad">{children}</div>
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn'; children: ReactNode }) {
  return (
    <div className={`my-3 rounded-xl border px-4 py-3 text-sm ${tone === 'warn' ? 'border-warn/40 bg-warn/10 text-warn' : 'border-sage/30 bg-sage/10 text-ink'}`}>
      {children}
    </div>
  )
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-5 py-10 text-center">
      <div className="font-serif text-lg text-ivory">{title}</div>
      {hint && <div className="mx-auto mt-1 max-w-sm text-sm text-mute">{hint}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PageTitle({ title, sub, action, eyebrow }: { title: string; sub?: string; action?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 mt-2 flex flex-wrap items-end justify-between gap-3 animate-rise">
      <div>
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        <h1 className="text-3xl text-ivory sm:text-4xl">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-sm text-mute">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xl text-ivory">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="py-16 text-center text-sm text-mute">
      <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-line border-t-sage" />
      {label}
    </div>
  )
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
      </div>
      <Skeleton className="h-64" />
    </div>
  )
}

export function Avatar({ name, size = 40, square = false }: { name: string; size?: number; square?: boolean }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'
  return (
    <span
      aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={`inline-flex shrink-0 items-center justify-center bg-elev font-serif text-sage ring-1 ring-line ${square ? 'rounded-xl' : 'rounded-full'}`}
    >{initials}</span>
  )
}

export function Timeline({ entries }: { entries: TimelineEvent[] }) {
  if (!entries.length) return <Muted>No events yet.</Muted>
  return (
    <ol className="space-y-2">
      {entries.map((l, i) => (
        <li key={i} className="relative border-l border-line pl-4 text-sm">
          <span className="absolute -left-[3px] top-2 h-1.5 w-1.5 rounded-full bg-sage" />
          <span className="text-ink">{l.what}</span>
          <div className="text-xs text-mute">{fmtTime(l.at)} · {l.actor}</div>
        </li>
      ))}
    </ol>
  )
}

/** Per-factor score breakdown. Scores are computed in the database; this only displays them. */
export function ScoreBreakdown({ row }: { row: RankRow }) {
  return (
    <div className="my-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
      {WEIGHT_LABELS.map((f) => {
        const v = row[f.key] ?? 0
        return (
          <div key={f.key} className="text-[11px] text-mute">
            <b className="block font-serif text-lg text-ivory">{Math.round(v)}</b>
            {f.label} <span className="opacity-70">· {f.weight}%</span>
            <div className="mt-1 h-1 overflow-hidden rounded bg-line"><div className="h-full bg-sage transition-all duration-500" style={{ width: `${Math.max(0, Math.min(100, v))}%` }} /></div>
          </div>
        )
      })}
    </div>
  )
}

export function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="mb-2.5">
      <div className="flex justify-between text-sm text-mute"><span>{label}</span><span className="text-ink">{value}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded bg-line"><div className="h-full bg-sage transition-all duration-700" style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }} /></div>
    </div>
  )
}

/* ------------------------------------------------------------------ tabs + modal */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.id} role="tab" type="button" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm transition ${value === t.id ? 'border-sage text-ivory' : 'border-transparent text-mute hover:text-ink'}`}
        >
          {t.label}{t.count != null && <span className="ml-1.5 rounded-full bg-elev px-1.5 text-[11px] text-mute">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm animate-fade sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg animate-pop overflow-auto rounded-t-3xl border border-line bg-card p-6 sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl text-ivory">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-1.5 text-mute hover:bg-elev hover:text-ink"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
