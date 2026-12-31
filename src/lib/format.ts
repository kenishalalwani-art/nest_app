export const fmtTime = (t: string | number): string =>
  new Date(t).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })

/** Value for <input type="datetime-local"> in the user's local time zone. */
export function toLocalInput(t: number): string {
  const d = new Date(t - new Date(t).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

/** datetime-local value (local time) -> ISO string for the database. */
export const localInputToIso = (v: string): string => new Date(v).toISOString()

export const minutesLeft = (deadline: string | number, now: number): number => Math.round((new Date(deadline).getTime() - now) / 60_000)
