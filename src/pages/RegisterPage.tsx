import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { HandHeart, Store, Building2, MailCheck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PasswordField } from '../components/forms'
import { AuthLayout } from '../components/PublicChrome'
import { ErrorText, Muted } from '../components/ui'
import { DONOR_SUBTYPES, NGO_SUBTYPES } from '../lib/types'
import type { Role } from '../lib/types'
import { useAuth } from '../state/auth-context'

type Choice = Exclude<Role, 'admin'>
const CHOICES: { role: Choice; title: string; text: string; icon: LucideIcon }[] = [
  { role: 'donor', title: 'Restaurant / Donor', text: 'I have surplus food to share.', icon: Store },
  { role: 'ngo', title: 'NGO / Recipient', text: 'We feed people who need it.', icon: Building2 },
  { role: 'volunteer', title: 'Volunteer', text: 'I can collect and deliver.', icon: HandHeart },
]

export default function RegisterPage() {
  const { session, signUp } = useAuth()
  const [params] = useSearchParams()
  const [role, setRole] = useState<Choice>(CHOICES.find((c) => c.role === params.get('role'))?.role ?? 'donor')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [org, setOrg] = useState('')
  const [subtype, setSubtype] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  if (session) return <Navigate to="/app" replace />
  const isOrg = role !== 'volunteer'
  const subtypes = role === 'donor' ? DONOR_SUBTYPES : NGO_SUBTYPES

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    if (name.trim().length < 2) return setErr('Please enter your full name.')
    if (isOrg && org.trim().length < 2) return setErr(role === 'donor' ? 'Please enter your restaurant or business name.' : 'Please enter your organisation name.')
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Please enter a valid email address.')
    if (phone && !/^[+\d][\d\s-]{6,}$/.test(phone)) return setErr('Please enter a valid phone number, or leave it blank.')
    if (pw.length < 8) return setErr('Password must be at least 8 characters.')
    if (pw !== pw2) return setErr('The two passwords do not match.')
    setBusy(true)
    const profile: Record<string, string> = { phone: phone.trim() }
    if (isOrg) Object.assign(profile, { org_name: org.trim(), subtype: subtype || subtypes[0], city: city.trim() })
    const r = await signUp({ email, password: pw, fullName: name, role, profile })
    setBusy(false)
    if (r.error) return setErr(r.error)
    if (r.needsConfirmation) setSent(true)
    // Otherwise a session exists and this page redirects to the dashboard.
  }

  if (sent) {
    return (
      <AuthLayout title="Check your email" sub={`We sent a confirmation link to ${email}.`}>
        <div className="card flex gap-3 text-sm"><MailCheck className="mt-0.5 shrink-0 text-sage" /><div>Open the link, then sign in. Nothing in your inbox? Check spam, or wait a minute and register again.</div></div>
        <Link to="/login" className="btn mt-6">Go to sign in</Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Create your account" sub="Choose how you will use NEST. Restaurants, NGOs and volunteers are reviewed by an administrator before they can act." wide>
      <form onSubmit={submit} noValidate>
        <fieldset>
          <legend className="label !mt-0">I am joining as</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {CHOICES.map((c) => (
              <label key={c.role} className={`cursor-pointer rounded-2xl border p-3.5 transition duration-200 ${role === c.role ? 'border-sage bg-sage/10' : 'border-line hover:border-sage/50'}`}>
                <input type="radio" name="role" className="sr-only" checked={role === c.role} onChange={() => setRole(c.role)} />
                <c.icon size={20} className="text-sage" />
                <b className="mt-2 block text-sm text-ivory">{c.title}</b>
                <span className="text-xs text-mute">{c.text}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-x-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="name">Your full name</label>
            <input id="name" className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {isOrg && (
            <>
              <div>
                <label className="label" htmlFor="org">{role === 'donor' ? 'Restaurant / business name' : 'Organisation name'}</label>
                <input id="org" className="field" autoComplete="organization" value={org} onChange={(e) => setOrg(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="subtype">Type</label>
                <select id="subtype" className="field" value={subtype || subtypes[0]} onChange={(e) => setSubtype(e.target.value)}>
                  {subtypes.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            </>
          )}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" className="field" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="phone">Phone {isOrg ? '(optional)' : ''}</label>
            <input id="phone" className="field" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          {isOrg && (
            <div className="sm:col-span-2">
              <label className="label" htmlFor="city">City</label>
              <input id="city" className="field" autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
          )}
          <PasswordField id="pw" label="Password (8+ characters)" value={pw} onChange={setPw} autoComplete="new-password" />
          <PasswordField id="pw2" label="Confirm password" value={pw2} onChange={setPw2} autoComplete="new-password" />
        </div>
        <Muted className="mt-3">{isOrg ? 'You will pin your exact location on a map right after signing in.' : 'You will set your starting location right after signing in.'}</Muted>
        <ErrorText>{err}</ErrorText>
        <button type="submit" className="btn mt-6 w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        <Muted className="mt-4 text-center">Already registered? <Link to="/login" className="text-sage underline-offset-4 hover:underline">Sign in</Link></Muted>
      </form>
    </AuthLayout>
  )
}
