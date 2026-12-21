import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import type { ApiUser } from '../../services/inventoryApi'
import { can, type ModuleKey } from '../../types/permissions'

interface RoleRouteProps {
  user: ApiUser | null
  /** The module whose View privilege this page needs */
  module: ModuleKey
  redirectTo: string
  children: ReactNode
}

/** Shows the page only if the user's role can view its module. */
export default function RoleRoute({ user, module, redirectTo, children }: RoleRouteProps) {
  if (!can(user, module)) return <Navigate to={redirectTo} replace />
  return children
}
