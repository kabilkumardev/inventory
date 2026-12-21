import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import type { ApiUser } from '../../services/inventoryApi'

interface PrivateRouteProps {
  session: boolean
  authLoading: boolean
  user: ApiUser | null
  children: ReactNode
}

export default function PrivateRoute({ session, authLoading, user, children }: PrivateRouteProps) {
  if (authLoading) return <div className="empty" role="status">Checking your access…</div>
  if (!session || !user) return <Navigate to="/login" replace />
  return children
}
