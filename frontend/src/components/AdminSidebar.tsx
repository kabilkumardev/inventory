import type { ReactNode } from 'react'

const navigation = [
  ['dashboard', 'Dashboard'],
  ['products', 'Product Management'],
  ['inventory', 'Inventory'],
  ['scan', 'Barcode Scan'],
  ['masters', 'Masters / Settings'],
]

interface AdminSidebarProps {
  page: string
  scanMode: 'in' | 'sale' | 'lookup'
  onLogout: () => void
}

export default function AdminSidebar({ page, scanMode, onLogout }: AdminSidebarProps) {
  const modeLabel: Record<AdminSidebarProps['scanMode'], string> = {
    in: 'Stock In (+)',
    sale: 'Sale (−)',
    lookup: 'Lookup',
  }
  const links: ReactNode[] = navigation.map(([key, label]) => (
    <a key={key} href={`#/admin/${key}`} className={page === key ? 'active' : ''}>{label}</a>
  ))

  return (
    <aside className="side">
      <div className="brand"><div className="logo-mark">JK</div><div><b>Jaya Krishna</b><div className="muted small">Admin</div></div></div>
      <nav>{links}</nav>
      <div className="side-foot">
        <div className="scan-ind">Scanner mode: <b>{modeLabel[scanMode]}</b></div>
        <a className="btn sm" href="#/store" target="_blank" rel="noreferrer">Open store ↗</a>
        <button className="btn sm" onClick={onLogout}>Logout</button>
      </div>
    </aside>
  )
}
