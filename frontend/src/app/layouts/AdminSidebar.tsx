import { Link, NavLink } from 'react-router-dom'
import type { ApiUser } from '../../services/inventoryApi'
import { ADMIN_PAGES, can } from '../../types/permissions'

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
      <div className="brand"><img className="logo-mark" src="/vallalar-logo.png" alt="" /><div><b>Vallalar Fast Fashion</b><div className="muted small">{user ? `${user.name} · ${user.role.name}` : 'Admin'}</div></div></div>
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
