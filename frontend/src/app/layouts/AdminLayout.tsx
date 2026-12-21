import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import AdminSidebar from './AdminSidebar'
import type { Mode } from '../../types/inventory'
import type { ApiUser } from '../../services/inventoryApi'
import { can } from '../../types/permissions'

const pageTitles: Record<string, string> = {
  dashboard: 'Dashboard',
  products: 'Product Management',
  inventory: 'Inventory',
  scan: 'Barcode Scan',
  billing: 'Billing / POS',
  sales: 'Sales History',
  masters: 'Masters / Settings',
  users: 'User Management',
  roles: 'Roles & Permissions',
  'no-access': 'No access',
}

export interface AdminLayoutProps {
  page: string
  scanMode: Mode
  user: ApiUser | null
  inventoryError: string
  inventoryLoading: boolean
  hasInventory: boolean
  onLogout: () => void
  onAddProduct: () => void
  onRetryInventory: () => void
  children: ReactNode
}

export default function AdminLayout({
  page, scanMode, user, inventoryError, inventoryLoading, hasInventory,
  onLogout, onAddProduct, onRetryInventory, children,
}: AdminLayoutProps) {
  const title = pageTitles[page] || pageTitles.dashboard

  return (
    <div className="admin">
      <AdminSidebar
        user={user}
        scanMode={scanMode}
        scannerHint={page === 'billing' ? 'POS scanner adds items to the bill' : page === 'sales' ? 'Completed invoices only' : undefined}
        onLogout={onLogout}
      />
      <main className="main">
        <div className="topbar"><div><h1>{title}</h1><div className="muted">{page === 'dashboard' ? 'Overall analytics for products, stock and sales' : page === 'billing' ? 'Scan items, take payment, and print customer receipts' : page === 'sales' ? 'Find completed invoices and reprint customer receipts' : page === 'users' ? 'Staff accounts that can sign in to the admin panel' : page === 'roles' ? 'Choose what each role can view, create and edit' : 'Manage products, stock and store lookup values'}</div></div>
          {page === 'dashboard' ? <div>{can(user, 'scan') ? <Link className="btn" to="/admin/scan">Scan barcode</Link> : null} {can(user, 'products', 'create') ? <button className="btn primary" onClick={onAddProduct}>+ Add product</button> : null}</div> : null}
        </div>
        {inventoryError ? <div className="scan-err">{inventoryError} <button className="btn sm" onClick={onRetryInventory}>Retry</button></div> : null}
        {inventoryLoading && !hasInventory ? <div className="empty">Loading inventory…</div> : children}
      </main>
    </div>
  )
}
