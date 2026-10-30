import { Link } from 'react-router-dom'

const STEPS = [
  ['1 List', 'Donor posts surplus'],
  ['2 Match', 'Rules rank NGOs'],
  ['3 Accept', 'NGO confirms quantity'],
  ['4 Collect', 'Volunteer picks up'],
  ['5 Deliver', 'Handover code confirms'],
]

const ENTRY = [
  { to: '/donor', title: 'I have surplus food', text: 'Restaurants, hotels, canteens and event venues.' },
  { to: '/ngo', title: 'We need food', text: 'Verified NGOs, shelters and community kitchens.' },
  { to: '/volunteer', title: 'I can deliver', text: 'Pick up accepted donations and confirm handover.' },
  { to: '/admin', title: 'I run the network', text: 'Verify organisations and monitor deliveries.' },
]

export default function LandingPage() {
  return (
    <>
      <section className="-mx-4 mt-4 px-4 py-10 text-[#f6f1e4] sm:rounded-2xl" style={{ background: 'var(--hero)' }}>
        <div className="font-serif text-sm font-bold tracking-[0.12em] opacity-90">N.E.S.T.</div>
        <h1 className="mt-2 max-w-xl font-serif text-3xl font-bold leading-tight sm:text-4xl">
          Turning food surplus into nourishment for communities.
        </h1>
        <p className="mt-2 max-w-lg opacity-90">
          An intelligent network connecting surplus food with the organisations that need it most.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {STEPS.map(([t, s]) => (
            <div key={t} className="rounded-lg bg-white/10 px-3 py-2 text-[13px]">
              <b>{t}</b>
              <br />
              {s}
            </div>
          ))}
        </div>
      </section>

      <h2 className="mb-2 mt-8 font-serif text-xl font-bold text-forest">Choose a workspace (demo)</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {ENTRY.map((e) => (
          <Link key={e.to} to={e.to} className="card transition hover:border-teal">
            <div className="font-serif text-lg font-bold text-forest">{e.title}</div>
            <div className="mt-1 text-sm text-mute">{e.text}</div>
          </Link>
        ))}
      </div>

      <section className="card mt-6">
        <h2 className="font-serif text-lg font-bold text-forest">How matching works</h2>
        <p className="mt-1 text-sm text-mute">
          Eligibility is checked first (verified, accepts the category, dietary and cold-storage compatibility, capacity, and
          collection feasible in time). Eligible recipients are then scored 0–100 from urgency, distance, quantity, category
          and capacity. This is plain, explainable code: AI is only used to read donation text and, later, to put the computed
          result into words. It never sets a score and never overrides eligibility.
        </p>
      </section>
    </>
  )
}
