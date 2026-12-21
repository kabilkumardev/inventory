import { Suspense, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import AdminLayout, { type AdminLayoutProps } from '../layouts/AdminLayout'
import type { ApiUser } from '../../services/inventoryApi'
import PrivateRoute from './PrivateRoute'
import PublicRoute from './PublicRoute'
import RoleRoute from './RoleRoute'
import { ADMIN_PAGES, homePath, type ModuleKey } from '../../types/permissions'

interface AppRouterProps {
  session: boolean
  authLoading: boolean
  user: ApiUser | null
  loginPage: ReactNode
  storePage: ReactNode
  storeProductPage: ReactNode
  adminPages: Record<ModuleKey, ReactNode>
  adminLayoutProps: Omit<AdminLayoutProps, 'page' | 'children'>
}

const pageFallback = <div className="empty" role="status">Loading page…</div>

export default function AppRouter({
  session, authLoading, user, loginPage, storePage, storeProductPage, adminPages, adminLayoutProps,
}: AppRouterProps) {
  const location = useLocation()
  const page = location.pathname.split('/').filter(Boolean)[1] || 'dashboard'
  const adminHome = homePath(user)

  return (
    <div id="app">
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={
          <PublicRoute session={session} authLoading={authLoading} user={user} redirectTo={adminHome}>
            <Suspense fallback={<div className="empty" role="status">Loading sign-in…</div>}>{loginPage}</Suspense>
          </PublicRoute>
        } />
        <Route path="/store" element={<Suspense fallback={<div className="empty" role="status">Loading store…</div>}>{storePage}</Suspense>} />
        <Route path="/store/p/:productId" element={<Suspense fallback={<div className="empty" role="status">Loading product…</div>}>{storeProductPage}</Suspense>} />
        <Route path="/admin" element={
          <PrivateRoute session={session} authLoading={authLoading} user={user}>
            <AdminLayout {...adminLayoutProps} page={page}>
              <Suspense fallback={pageFallback}><Outlet /></Suspense>
            </AdminLayout>
          </PrivateRoute>
        }>
          <Route index element={<Navigate to={adminHome} replace />} />
          {ADMIN_PAGES.map(({ path }) => (
            <Route key={path} path={path} element={<RoleRoute user={user} module={path} redirectTo={adminHome}>{adminPages[path]}</RoleRoute>} />
          ))}
          <Route path="no-access" element={<div className="empty">Your role does not have access to any page yet. Ask an administrator to give your role some privileges.</div>} />
          <Route path="*" element={<Navigate to={adminHome} replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </div>
  )
}
