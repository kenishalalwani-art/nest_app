import DonationDetail from '../components/DonationDetail'
import DonationForm from '../components/DonationForm'
import { Empty, Muted, PageTitle, StatusChip } from '../components/ui'
import { fmtTime } from '../lib/format'
import { donationStatus } from '../lib/status'
import { useStore } from '../state/StoreProvider'

export default function DonorPage() {
  const { state, select } = useStore()
  const mine = state.dons.slice().reverse()
  const selected = state.dons.find((d) => d.id === state.selectedDonationId) ?? null

  return (
    <>
      <PageTitle title="Donor workspace" sub="List surplus food, review ranked recipients, approve the allocation and track delivery." />
      <div className="grid gap-4 md:grid-cols-2">
        <DonationForm />
        <div>
          <div className="card">
            <h2 className="font-serif text-lg font-bold text-forest">Your donations</h2>
            {mine.length === 0 ? (
              <Empty title="No donations yet" hint="Use the sample text, extract the fields, review them and submit." />
            ) : (
              <ul className="mt-2 space-y-2">
                {mine.map((x) => (
                  <li key={x.id}>
                    <button type="button" className="text-left font-semibold text-forest underline" onClick={() => select(x.id)}>
                      {x.food}
                    </button>{' '}
                    · {x.qty} {x.unit} <StatusChip status={donationStatus(x, state.allocs)} />
                    <Muted>Deadline {fmtTime(x.deadline)}</Muted>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {selected && <DonationDetail key={selected.id} donation={selected} />}
        </div>
      </div>
    </>
  )
}
