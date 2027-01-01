import { api } from '../../lib/api'
import { useRemote } from '../../state/useRemote'

export function useDirectory() {
  return useRemote('directory', () => api.adminDirectory())
}
