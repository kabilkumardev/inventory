import { Link, NavLink } from 'react-router-dom'
import type { ApiUser } from '../services/inventoryApi'
<<<<<<< HEAD

const navigation: Array<{ path: string; label: string; roles: ApiUser['role'][] }> = [
  { path: 'dashboard', label: 'Dashboard', roles: ['admin'] },
  { path: 'products', label: 'Product Management', roles: ['admin', 'manager'] },
  { path: 'inventory', label: 'Inventory', roles: ['admin', 'manager', 'sales'] },
  { path: 'scan', label: 'Barcode Scan', roles: ['admin', 'manager', 'sales'] },
  { path: 'billing', label: 'Billing / POS', roles: ['admin', 'manager', 'sales'] },
  { path: 'sales', label: 'Sales History', roles: ['admin', 'manager', 'sales'] },
  { path: 'masters', label: 'Masters / Settings', roles: ['admin', 'manager'] },
  { path: 'users', label: 'Users', roles: ['admin'] },
]
=======
import { ADMIN_PAGES, can } from '../types/permissions'
>>>>>>> c5092a1 (admin users and price margin changes)

interface AdminSidebarProps {
  user: ApiUser | null
  scanMode: 'in' | 'out' | 'lookup'
  scannerHint?: string
  onLogout: () => void
}

export default function AdminSidebar({ user, scanMode, scannerHint, onLogout }: AdminSidebarProps) {
  const modeLabel: Record<AdminSidebarProps['scanMode'], string> = {
    in: 'Stock In (+)',
    out: 'Sale (−)',
    lookup: 'Lookup',
  }
  return (
    <aside className="side">
      <div className="brand"><div className="logo-mark">JK</div><div><b>Jaya Krishna</b><div className="muted small">{user ? `${user.name} · ${user.role.name}` : 'Admin'}</div></div></div>
      <nav>{ADMIN_PAGES.filter((item) => can(user, item.path)).map(({ path, label }) => (
        <NavLink key={path} to={`/admin/${path}`} className={({ isActive }) => isActive ? 'active' : ''}>{label}</NavLink>
      ))}</nav>
      <div className="side-foot">
        <div className="scan-ind">{scannerHint || <>Scanner mode: <b>{modeLabel[scanMode]}</b></>}</div>
        <Link className="btn sm" to="/store" target="_blank" rel="noreferrer">Open store ↗</Link>
        <button className="btn sm" onClick={onLogout}>Logout</button>
      </div>
    </aside>
  )
}
