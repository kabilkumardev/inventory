import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import type { ApiUser } from '../../services/inventoryApi'

interface PublicRouteProps {
  session: boolean
  authLoading: boolean
  user: ApiUser | null
  redirectTo: string
  children: ReactNode
}

export default function PublicRoute({ session, authLoading, user, redirectTo, children }: PublicRouteProps) {
  if (authLoading || (session && !user)) return <div className="empty" role="status">Checking your session…</div>
  if (session && user) return <Navigate to={redirectTo} replace />
  return children
}
