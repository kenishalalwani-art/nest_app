export const fmtTime = (t: number): string =>
  new Date(t).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })

/** Value for <input type="datetime-local"> in the user's local time zone. */
export function toLocalInput(t: number): string {
  const d = new Date(t - new Date(t).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

/** Parse a datetime-local value as local time. */
export const fromLocalInput = (v: string): number => new Date(v).getTime()

/** Random 4-digit handover code (1000-9999) using the browser CSPRNG. */
export function newHandoverCode(): string {
  const buf = new Uint32Array(1)
  crypto.getRandomValues(buf)
  return String(1000 + (buf[0] % 9000))
}
