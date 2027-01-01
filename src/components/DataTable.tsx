import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { Empty } from './ui'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  /** Text used for search. Columns without it are not searched. */
  text?: (row: T) => string
  className?: string
}
export interface Filter<T> { label: string; get: (row: T) => string; options?: string[] }

/** Searchable, filterable, paginated table. The table scrolls inside its own container, never the page. */
export default function DataTable<T>({ rows, columns, filters = [], pageSize = 8, emptyTitle = 'Nothing here yet', emptyHint, searchLabel = 'Search', rowKey }: {
  rows: T[]; columns: Column<T>[]; filters?: Filter<T>[]; pageSize?: number; emptyTitle?: string; emptyHint?: string; searchLabel?: string; rowKey: (r: T) => string
}) {
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const [sel, setSel] = useState<Record<string, string>>({})
  const opts = useMemo(() => filters.map((f) => f.options ?? [...new Set(rows.map(f.get).filter(Boolean))].sort()), [filters, rows])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return rows.filter((r) => {
      if (filters.some((f) => sel[f.label] && f.get(r) !== sel[f.label])) return false
      if (!needle) return true
      return columns.some((c) => c.text?.(r).toLowerCase().includes(needle))
    })
  }, [rows, q, sel, filters, columns])

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const cur = Math.min(page, pages - 1)
  const slice = filtered.slice(cur * pageSize, cur * pageSize + pageSize)

  if (rows.length === 0) return <Empty title={emptyTitle} hint={emptyHint} />
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[12rem] flex-1">
          <span className="sr-only">{searchLabel}</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
          <input className="field !pl-9" placeholder={`${searchLabel}…`} value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} />
        </label>
        {filters.map((f, i) => (
          <label key={f.label} className="text-sm">
            <span className="sr-only">{f.label}</span>
            <select className="field !w-auto" value={sel[f.label] ?? ''} onChange={(e) => { setSel({ ...sel, [f.label]: e.target.value }); setPage(0) }}>
              <option value="">{f.label}: all</option>
              {opts[i].map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-surface text-xs uppercase tracking-wider text-mute">
            <tr>{columns.map((c) => <th key={c.key} scope="col" className={`px-4 py-3 font-medium ${c.className ?? ''}`}>{c.header}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {slice.map((r) => (
              <tr key={rowKey(r)} className="transition hover:bg-elev/60">
                {columns.map((c) => <td key={c.key} className={`px-4 py-3 align-top ${c.className ?? ''}`}>{c.render(r)}</td>)}
              </tr>
            ))}
            {slice.length === 0 && <tr><td colSpan={columns.length} className="px-4 py-8 text-center text-mute">No results match your search.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-mute">
        <span>{filtered.length} result{filtered.length === 1 ? '' : 's'}</span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous page" className="rounded-full border border-line p-1.5 hover:border-sage disabled:opacity-40" disabled={cur === 0} onClick={() => setPage(cur - 1)}><ChevronLeft size={14} /></button>
            <span>Page {cur + 1} of {pages}</span>
            <button type="button" aria-label="Next page" className="rounded-full border border-line p-1.5 hover:border-sage disabled:opacity-40" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}><ChevronRight size={14} /></button>
          </div>
        )}
      </div>
    </div>
  )
}
