import { Link } from 'react-router-dom'
import { useAuth } from '../state/auth-context'

const STEPS = [
  ['1 List', 'Donor posts surplus'],
  ['2 Match', 'Rules rank NGOs'],
  ['3 Accept', 'NGO confirms quantity'],
  ['4 Collect', 'Volunteer picks up'],
  ['5 Deliver', 'Handover code confirms'],
]
const ROLES = [
  { role: 'donor', title: 'I have surplus food', text: 'Restaurants, hotels, canteens, hostels and event venues list surplus and approve who receives it.' },
  { role: 'ngo', title: 'We need food', text: 'Verified NGOs, shelters and community kitchens post needs and accept matched offers.' },
  { role: 'volunteer', title: 'I can deliver', text: 'Pick up accepted donations and confirm the handover with a code.' },
]

export default function LandingPage() {
  const { session } = useAuth()
  return (
    <>
      <section className="-mx-4 mt-4 px-4 py-12 text-[#f6f1e4] sm:rounded-2xl" style={{ background: 'var(--hero)' }}>
        <div className="font-serif text-sm font-bold tracking-[0.12em] opacity-90">N.E.S.T.</div>
        <h1 className="mt-2 max-w-xl font-serif text-3xl font-bold leading-tight sm:text-4xl">Turning food surplus into nourishment for communities.</h1>
        <p className="mt-2 max-w-lg opacity-90">An intelligent network connecting surplus food with the organisations that need it most.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {session ? (
            <Link to="/app" className="rounded-md bg-[#f6f1e4] px-5 py-2.5 text-sm font-semibold text-[#1f4d3a]">Open my dashboard</Link>
          ) : (
            <>
              <Link to="/register" className="rounded-md bg-[#f6f1e4] px-5 py-2.5 text-sm font-semibold text-[#1f4d3a]">Create an account</Link>
              <Link to="/login" className="rounded-md border border-[#f6f1e4] px-5 py-2.5 text-sm font-semibold">Sign in</Link>
            </>
          )}
        </div>
        <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {STEPS.map(([t, s]) => (
            <div key={t} className="rounded-lg bg-white/10 px-3 py-2 text-[13px]"><b>{t}</b><br />{s}</div>
          ))}
        </div>
      </section>

      <h2 className="mb-2 mt-8 font-serif text-xl font-bold text-forest">Who is it for?</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {ROLES.map((r) => (
          <Link key={r.role} to={`/register?role=${r.role}`} className="card transition hover:border-teal">
            <div className="font-serif text-lg font-bold text-forest">{r.title}</div>
            <div className="mt-1 text-sm text-mute">{r.text}</div>
          </Link>
        ))}
      </div>

      <section className="card mt-6">
        <h2 className="font-serif text-lg font-bold text-forest">How matching works</h2>
        <p className="mt-1 text-sm text-mute">
          Eligibility is checked first: the organisation is verified, accepts the food category, is compatible on vegetarian and cold-storage needs,
          has capacity, and can collect before the deadline. Eligible recipients are then scored 0 to 100 from urgency, distance, quantity, category
          and capacity. This is plain, explainable code that runs in the database. AI may help read donation text, but it never sets a score and
          never overrides eligibility.
        </p>
      </section>
      <section className="card mt-4">
        <h2 className="font-serif text-lg font-bold text-forest">Trust and safety</h2>
        <ul className="mt-1 list-disc pl-5 text-sm text-mute">
          <li>Every NGO and volunteer is verified by an administrator before they can receive food or accept tasks.</li>
          <li>Delivery is confirmed with a 4-digit handover code that only the receiving organisation can see.</li>
          <li>Every status change is recorded with the time and who made it.</li>
          <li>The collection deadline is not a food-safety expiry, and N.E.S.T. never certifies food as safe.</li>
        </ul>
      </section>
    </>
  )
}
