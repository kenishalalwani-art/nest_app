import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BadgeCheck, Building2, HandHeart, KeyRound, ListChecks, Scale, Store, Truck } from 'lucide-react'
import { ArchArt, PublicFooter, PublicNav } from '../components/PublicChrome'
import { CountUp } from '../components/ui'
import { api } from '../lib/api'
import type { PublicImpact } from '../lib/types'
import { useAuth } from '../state/auth-context'

const STEPS = [
  ['List', 'A restaurant lists surplus food with quantity, diet, storage and a collection deadline.'],
  ['Match', 'Rules, not guesses, rank verified NGOs by urgency, distance, quantity, category and capacity.'],
  ['Accept', 'The donor approves the split. Each NGO accepts or declines its share.'],
  ['Collect', 'A verified volunteer, or the NGO itself, picks the food up before the deadline.'],
  ['Deliver', 'Handing over needs the NGO’s 4-digit code. Every step is recorded.'],
]

function Impact() {
  const [d, setD] = useState<PublicImpact | null>(null)
  useEffect(() => { api.publicImpact().then(setD, () => setD(null)) }, [])
  const items: [string, number | undefined][] = [
    ['Portions delivered', d?.portions_delivered], ['Deliveries completed', d?.deliveries_completed],
    ['Verified organisations', d?.verified_organisations], ['Verified volunteers', d?.verified_volunteers],
  ]
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line md:grid-cols-4" aria-label="Live network figures">
      {items.map(([label, v]) => (
        <div key={label} className="bg-card px-6 py-6">
          <div className="font-serif text-4xl text-ivory">{v === undefined ? '—' : <CountUp value={Number(v)} />}</div>
          <div className="mt-1 text-xs uppercase tracking-wider text-mute">{label}</div>
        </div>
      ))}
    </div>
  )
}

export default function LandingPage() {
  const { session } = useAuth()
  return (
    <div>
      <PublicNav />
      <section className="relative overflow-hidden">
        <div className="grain absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-14 sm:px-8 lg:grid-cols-[1.15fr_1fr] lg:pt-24">
          <div className="animate-rise">
            <div className="eyebrow mb-5">Food redistribution, made accountable</div>
            <h1 className="text-5xl leading-[1.05] text-ivory sm:text-6xl lg:text-7xl">Good food deserves a second destination.</h1>
            <p className="mt-6 max-w-xl text-lg text-mute">
              NEST connects food donors, NGOs and volunteers to reduce food waste and get surplus food to people who need it, with matching you can read and every handover confirmed.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {session ? (
                <Link to="/app" className="btn">Open my dashboard <ArrowRight size={16} /></Link>
              ) : (
                <>
                  <Link to="/register" className="btn">Register <ArrowRight size={16} /></Link>
                  <Link to="/login" className="btn-outline">Sign in</Link>
                </>
              )}
              <a href="#how" className="btn-outline border-transparent text-mute">See how it works</a>
            </div>
          </div>
          <ArchArt className="mx-auto w-full max-w-md animate-pop" />
        </div>
        <div className="relative mx-auto max-w-6xl px-4 pb-20 sm:px-8"><Impact /></div>
      </section>

      <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-8">
        <div className="eyebrow mb-3">How NEST works</div>
        <h2 className="max-w-2xl text-4xl text-ivory sm:text-5xl">From a tray of leftovers to a meal on a table.</h2>
        <ol className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-line bg-line md:grid-cols-5">
          {STEPS.map(([t, s], i) => (
            <li key={t} className="bg-card p-6 transition duration-300 hover:bg-elev">
              <div className="font-serif text-5xl text-sage/60">{i + 1}</div>
              <h3 className="mt-6 text-xl text-ivory">{t}</h3>
              <p className="mt-2 text-sm text-mute">{s}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-8">
        <div className="eyebrow mb-3">Three roles, one network</div>
        <div className="grid items-start gap-4 md:grid-cols-3">
          <Link to="/register?role=donor" className="card card-hover group min-h-[22rem] bg-gradient-to-b from-sage/15 to-card p-8">
            <Store className="text-sage" size={28} />
            <h3 className="mt-16 text-3xl text-ivory">Restaurants & donors</h3>
            <p className="mt-3 text-sm text-mute">List what is left in under a minute. See ranked, explainable recipient suggestions, adjust the split, and follow every portion to its destination.</p>
            <span className="mt-6 inline-flex items-center gap-1 text-sm text-sage">Join as a donor <ArrowRight size={14} className="transition group-hover:translate-x-1" /></span>
          </Link>
          <Link to="/register?role=ngo" className="card card-hover group bg-elev p-8 md:mt-12 md:min-h-[24rem]">
            <Building2 className="text-sage" size={28} />
            <h3 className="mt-16 text-3xl text-ivory">NGOs & recipients</h3>
            <p className="mt-3 text-sm text-mute">Post what you need and how urgently. Receive offers that fit your categories, storage and capacity, and confirm arrival with your own handover code.</p>
            <span className="mt-6 inline-flex items-center gap-1 text-sm text-sage">Join as an NGO <ArrowRight size={14} className="transition group-hover:translate-x-1" /></span>
          </Link>
          <Link to="/register?role=volunteer" className="card card-hover group min-h-[20rem] p-8">
            <HandHeart className="text-sage" size={28} />
            <h3 className="mt-12 text-3xl text-ivory">Volunteers</h3>
            <p className="mt-3 text-sm text-mute">Pick a nearby pickup, see the distance and the deadline, collect, and deliver. Your verified delivery history is yours.</p>
            <span className="mt-6 inline-flex items-center gap-1 text-sm text-sage">Join as a volunteer <ArrowRight size={14} className="transition group-hover:translate-x-1" /></span>
          </Link>
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-8 lg:grid-cols-2">
          <div>
            <div className="eyebrow mb-3">Mission</div>
            <h2 className="text-4xl text-ivory sm:text-5xl">Surplus and hunger exist side by side. The gap is logistics.</h2>
          </div>
          <div className="space-y-4 text-mute">
            <p>Good food is often discarded because no one can tell, quickly enough, who could use it, who can carry it, and whether it will arrive in time.</p>
            <p>NEST is the routing layer between those answers. It does not claim to make food safe: donors state what they prepared and when, organisations decide what they can accept, and the deadline is a logistics window, never a safety guarantee.</p>
            <p>The goal is simple and modest: fewer meals wasted, and the people who receive them treated with the same care as the people who give them.</p>
          </div>
        </div>
      </section>

      <section id="trust" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-8">
        <div className="eyebrow mb-3">Trust & verification</div>
        <h2 className="max-w-2xl text-4xl text-ivory sm:text-5xl">Nothing moves without a name attached.</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            [BadgeCheck, 'Verified before acting', 'Restaurants, NGOs and volunteers are approved by an administrator before they can list, receive or deliver.'],
            [Scale, 'Matching you can read', 'Eligibility is checked first, then a 0–100 score from five factors. The breakdown is shown, and AI never decides.'],
            [KeyRound, 'Code-confirmed handover', 'Only the receiving NGO sees the 4-digit code. Repeated wrong attempts lock the delivery and alert an admin.'],
            [ListChecks, 'A record of every step', 'Each status change is logged with time and actor, so any donation’s journey can be audited.'],
          ].map(([Icon, t, s]) => {
            const I = Icon as typeof Truck
            return (
              <div key={t as string} className="card card-hover">
                <I className="text-sage" size={22} />
                <h3 className="mt-5 text-lg text-ivory">{t as string}</h3>
                <p className="mt-2 text-sm text-mute">{s as string}</p>
              </div>
            )
          })}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-8">
        <div className="relative overflow-hidden rounded-[2rem] border border-line bg-gradient-to-br from-sage/25 via-card to-card px-8 py-16 text-center">
          <h2 className="mx-auto max-w-2xl text-4xl text-ivory sm:text-5xl">Have surplus, a need, or an hour to spare?</h2>
          <p className="mx-auto mt-4 max-w-lg text-mute">Join the network and make one more meal land where it is needed.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="btn">Create an account <ArrowRight size={16} /></Link>
            <Link to="/login" className="btn-outline">Sign in</Link>
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  )
}
