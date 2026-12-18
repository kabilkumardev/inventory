import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import AdminSidebar from './AdminSidebar'
import type { Mode } from '../types/inventory'

const pageTitles: Record<string, string> = {
  dashboard: 'Dashboard',
  products: 'Product Management',
  inventory: 'Inventory',
  scan: 'Barcode Scan',
  billing: 'Billing / POS',
  sales: 'Sales History',
  masters: 'Masters / Settings',
  users: 'Users',
}

export interface AdminLayoutProps {
  page: string
  scanMode: Mode
  canManage: boolean
  role: 'admin' | 'manager' | 'sales'
  inventoryError: string
  inventoryLoading: boolean
  hasInventory: boolean
  onLogout: () => void
  onAddProduct: () => void
  onRetryInventory: () => void
  children: ReactNode
}

export default function AdminLayout({
  page, scanMode, canManage, role, inventoryError, inventoryLoading, hasInventory,
  onLogout, onAddProduct, onRetryInventory, children,
}: AdminLayoutProps) {
  const title = pageTitles[page] || pageTitles.dashboard

  return (
    <div className="admin">
      <AdminSidebar
        role={role}
        scanMode={scanMode}
        scannerHint={page === 'billing' ? 'POS scanner adds items to the bill' : page === 'sales' ? 'Completed invoices only' : undefined}
        onLogout={onLogout}
      />
      <main className="main">
        <div className="topbar"><div><h1>{title}</h1><div className="muted">{page === 'dashboard' ? 'Overall analytics for products, stock and sales' : page === 'billing' ? 'Scan items, take payment, and print customer receipts' : page === 'sales' ? 'Find completed invoices and reprint customer receipts' : 'Manage products, stock and store lookup values'}</div></div>
          {page === 'dashboard' ? <div><Link className="btn" to="/admin/scan">Scan barcode</Link> {canManage ? <button className="btn primary" onClick={onAddProduct}>+ Add product</button> : null}</div> : null}
        </div>
        {inventoryError ? <div className="scan-err">{inventoryError} <button className="btn sm" onClick={onRetryInventory}>Retry</button></div> : null}
        {inventoryLoading && !hasInventory ? <div className="empty">Loading inventory…</div> : children}
      </main>
    </div>
  )
}
