/** Counts ISO timestamps per local day for the last `days` days (oldest first). Real data only. */
export function dailyCounts(times: string[], days: number): { label: string; count: number }[] {
  const out: { label: string; key: string; count: number }[] = []
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    out.push({ key: d.toDateString(), label: d.toLocaleDateString([], { day: 'numeric', month: 'short' }), count: 0 })
  }
  for (const t of times) {
    const hit = out.find((o) => o.key === new Date(t).toDateString())
    if (hit) hit.count++
  }
  return out.map(({ label, count }) => ({ label, count }))
}
