import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import type { ApiUser } from '../services/inventoryApi'

interface RoleRouteProps {
  user: ApiUser | null
  allow: ApiUser['role'][]
  redirectTo: string
  children: ReactNode
}

export default function RoleRoute({ user, allow, redirectTo, children }: RoleRouteProps) {
  if (!user || !allow.includes(user.role)) return <Navigate to={redirectTo} replace />
  return children
}
