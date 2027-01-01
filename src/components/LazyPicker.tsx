import { lazy, Suspense } from 'react'
import type { Loc } from './LocationPicker'
import { Skeleton } from './ui'

const Picker = lazy(() => import('./LocationPicker'))

/** The map code (Leaflet) loads only when a form that needs a location is opened. */
export default function LazyPicker(props: { value: Loc; onChange: (v: Loc) => void }) {
  return <Suspense fallback={<Skeleton className="h-72 w-full" />}><Picker {...props} /></Suspense>
}
