import { Link } from 'react-router-dom'

/** Clickable name that opens the administrator's profile + history view for that user. */
export default function UserLink({ id, name, sub }: { id: string | null | undefined; name: string | null | undefined; sub?: string }) {
  if (!id || !name) return <span className="text-mute">—</span>
  return (
    <Link to={`/app/users/${id}`} className="group inline-block text-ivory underline decoration-line decoration-1 underline-offset-4 transition hover:text-sage hover:decoration-sage">
      {name}
      {sub && <span className="block text-xs text-mute no-underline">{sub}</span>}
    </Link>
  )
}
