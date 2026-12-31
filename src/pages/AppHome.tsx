import { Notice, Spinner } from '../components/ui'
import { useWorkspace } from '../state/workspace-context'
import AdminPage from './AdminPage'
import DonorPage from './DonorPage'
import NgoPage from './NgoPage'
import VolunteerPage from './VolunteerPage'

/** /app shows the dashboard that matches the signed-in user's role (set at registration, enforced by the database). */
export default function AppHome() {
  const { ws, loading, error } = useWorkspace()
  if (error && !ws) return <Notice tone="warn">Could not load your workspace: {error}</Notice>
  if (loading && !ws) return <Spinner />
  if (!ws) return <Spinner />
  switch (ws.profile.role) {
    case 'donor': return <DonorPage />
    case 'ngo': return <NgoPage />
    case 'volunteer': return <VolunteerPage />
    case 'admin': return <AdminPage />
  }
}
