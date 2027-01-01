import { Empty, PageSkeleton, PageTitle, StatusChip, Avatar } from '../../components/ui'
import DataTable from '../../components/DataTable'
import UserLink from '../../components/UserLink'
import { fmtTime } from '../../lib/format'
import type { Role } from '../../lib/types'
import { ROLE_LABEL } from '../../components/shell/nav-config'
import { VerifyActions } from './shared'
import { useDirectory } from './useDirectory'

const META: Record<string, { title: string; sub: string; role?: Role }> = {
  all: { title: 'Users', sub: 'Everyone registered on NEST. Click a name to open their profile and history.' },
  donor: { title: 'Restaurants', sub: 'Restaurants and other donors. Approve new registrations here.', role: 'donor' },
  ngo: { title: 'NGOs', sub: 'Recipient organisations. Only verified NGOs can receive food.', role: 'ngo' },
  volunteer: { title: 'Volunteers', sub: 'Volunteers are verified before they can accept deliveries.', role: 'volunteer' },
}

export default function AdminUsersPage({ kind }: { kind: 'all' | 'donor' | 'ngo' | 'volunteer' }) {
  const { data: dir, loading, error } = useDirectory()
  const m = META[kind]
  if (loading) return <PageSkeleton />
  if (!dir) return <Empty title="Could not load users" hint={error ?? undefined} />
  const rows = dir.users.filter((u) => (m.role ? u.role === m.role : true))
  return (
    <>
      <PageTitle title={m.title} sub={m.sub} />
      <DataTable
        rowKey={(u) => u.id} rows={rows} searchLabel={`Search ${m.title.toLowerCase()}`} emptyTitle={`No ${m.title.toLowerCase()} yet`}
        filters={[
          ...(kind === 'all' ? [{ label: 'Role', get: (u: (typeof rows)[number]) => ROLE_LABEL[u.role] }] : []),
          { label: 'Status', get: (u) => u.verification ?? 'no profile' },
        ]}
        columns={[
          { key: 'n', header: 'Name', render: (u) => (
            <div className="flex items-center gap-3"><Avatar name={u.org_name ?? u.name} size={34} square={u.role !== 'volunteer'} />
              <div><UserLink id={u.id} name={u.org_name ?? u.name} sub={u.org_name ? u.name : undefined} /></div></div>), text: (u) => `${u.name} ${u.org_name ?? ''} ${u.email ?? ''}` },
          ...(kind === 'all' ? [{ key: 'r', header: 'Role', render: (u: (typeof rows)[number]) => <span className="text-mute">{ROLE_LABEL[u.role]}</span> }] : []),
          { key: 'e', header: 'Email', render: (u) => <span className="text-mute">{u.email}</span>, text: (u) => u.email ?? '' },
          { key: 'j', header: 'Registered', render: (u) => <span className="text-mute">{fmtTime(u.created_at)}</span> },
          { key: 's', header: 'Status', render: (u) => (u.verification ? <StatusChip status={u.verification} /> : u.role === 'admin' ? <StatusChip status="admin" /> : <span className="text-xs text-mute">Profile not completed</span>) },
          { key: 'a', header: '', render: (u) => <VerifyActions user={u} /> },
        ]}
      />
    </>
  )
}
