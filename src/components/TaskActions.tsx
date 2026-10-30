import { useState } from 'react'
import { confirmCollection, confirmDelivery, reportFailedDelivery } from '../lib/commands'
import type { Allocation } from '../lib/types'
import { useStore } from '../state/StoreProvider'
import { ErrorText } from './ui'

/** Collection / delivery controls. Delivery is confirmed only with the recipient's handover code. */
export default function TaskActions({ allocation: a }: { allocation: Allocation }) {
  const { run } = useStore()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (a.status === 'PICKUP ASSIGNED') {
    return (
      <div>
        <ErrorText>{error}</ErrorText>
        <button type="button" className="btn mt-2" onClick={() => setError(run((s, ctx) => confirmCollection(s, a.id, ctx)))}>
          Confirm collection
        </button>
      </div>
    )
  }
  if (a.status === 'COLLECTED') {
    return (
      <div>
        <label className="label" htmlFor={`c_${a.id}`}>Handover code from recipient</label>
        <input
          id={`c_${a.id}`}
          inputMode="numeric"
          maxLength={4}
          className="field max-w-[160px]"
          placeholder="4 digits"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap gap-2 pt-2">
          <button type="button" className="btn" onClick={() => setError(run((s, ctx) => confirmDelivery(s, a.id, code, ctx)))}>
            Confirm delivery
          </button>
          <button type="button" className="btn-danger" onClick={() => setError(run((s, ctx) => reportFailedDelivery(s, a.id, ctx)))}>
            Report failed delivery
          </button>
        </div>
      </div>
    )
  }
  return null
}
