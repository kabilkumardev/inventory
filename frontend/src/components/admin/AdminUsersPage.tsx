import { useMemo, useState, type FormEvent } from 'react'
import type { ApiUser } from '../../services/inventoryApi'

interface UserRow extends ApiUser {
  phone: string
  employeeCode: string
  isActive: boolean
  incentivePercent: number
  lastLogin: string
}

const initialUsers: UserRow[] = [
  { id: 1, name: 'Administrator', email: 'admin@jkcs.local', phone: '9876543210', employeeCode: 'EMP001', role: 'admin', isActive: true, incentivePercent: 0, lastLogin: 'Today, 10:24 AM' },
  { id: 2, name: 'Store Manager', email: 'manager@jkcs.local', phone: '9876543211', employeeCode: 'EMP002', role: 'manager', isActive: true, incentivePercent: 2.5, lastLogin: 'Yesterday, 6:15 PM' },
  { id: 3, name: 'Sales Executive', email: 'sales@jkcs.local', phone: '9876543212', employeeCode: 'EMP003', role: 'sales', isActive: true, incentivePercent: 1.5, lastLogin: 'Today, 9:10 AM' },
]

export default function AdminUsersPage({ canManage }: { canManage: boolean }) {
  const [users, setUsers] = useState(initialUsers)
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<'all' | ApiUser['role']>('all')
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all')
  const [modalOpen, setModalOpen] = useState(false)

  const filteredUsers = useMemo(() => users.filter((user) => {
    const matchesQuery = `${user.name} ${user.email} ${user.phone} ${user.employeeCode}`
      .toLowerCase().includes(query.trim().toLowerCase())
    const matchesRole = role === 'all' || user.role === role
    const matchesStatus = status === 'all'
      || (status === 'active' ? user.isActive : !user.isActive)
    return matchesQuery && matchesRole && matchesStatus
  }), [users, query, role, status])

  const submitUser = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const nextRole = String(form.get('role')) as ApiUser['role']
    const name = String(form.get('name') || '').trim()
    const email = String(form.get('email') || '').trim()
    if (!name || !email) return

    setUsers((current) => [{
      id: Math.max(0, ...current.map((user) => user.id)) + 1,
      name,
      email,
      phone: String(form.get('phone') || '').trim(),
      employeeCode: String(form.get('employeeCode') || '').trim(),
      role: nextRole,
      isActive: true,
      incentivePercent: Number(form.get('incentivePercent') || 0),
      lastLogin: 'Never',
    }, ...current])
    event.currentTarget.reset()
    setModalOpen(false)
  }

  return (
    <>
      <div className="tiles users-summary">
        <div className="tile"><div className="label">Total users</div><div className="value">{users.length}</div></div>
        <div className="tile"><div className="label">Active users</div><div className="value">{users.filter((user) => user.isActive).length}</div></div>
        <div className="tile"><div className="label">Managers</div><div className="value">{users.filter((user) => user.role === 'manager').length}</div></div>
        <div className="tile"><div className="label">Sales staff</div><div className="value">{users.filter((user) => user.role === 'sales').length}</div></div>
      </div>

      <div className="card">
        <div className="toolbar users-toolbar">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, email, phone or employee code..."
            aria-label="Search users"
          />
          <select value={role} onChange={(event) => setRole(event.target.value as typeof role)} aria-label="Filter by role">
            <option value="all">All roles</option>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="sales">Sales</option>
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} aria-label="Filter by status">
            <option value="all">All status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          {canManage ? <button className="btn primary" type="button" onClick={() => setModalOpen(true)}>+ Add user</button> : null}
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Employee code</th>
                <th>Role</th>
                <th>Incentive</th>
                <th>Last login</th>
                <th>Status</th>
                {canManage ? <th className="actions">Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="user-cell">
                      <span className="user-avatar">{user.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span>
                      <div><b>{user.name}</b><div className="muted small">{user.email}</div><div className="muted small">{user.phone || 'No phone'}</div></div>
                    </div>
                  </td>
                  <td><code>{user.employeeCode || '-'}</code></td>
                  <td><span className={`role-pill role-${user.role}`}>{user.role}</span></td>
                  <td>{user.incentivePercent}%</td>
                  <td className="muted small">{user.lastLogin}</td>
                  <td><span className={`pill ${user.isActive ? 'ok' : 'bad'}`}>{user.isActive ? 'Active' : 'Inactive'}</span></td>
                  {canManage ? (
                    <td className="actions">
                      <button className="btn sm" type="button" onClick={() => setUsers((current) => current.map((item) => item.id === user.id ? { ...item, isActive: !item.isActive } : item))}>
                        {user.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
              {!filteredUsers.length ? <tr><td colSpan={canManage ? 7 : 6}><div className="empty">No users match your filters.</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen ? (
        <div className="modal-bg" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false) }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="add-user-title">
            <div className="modal-head"><h2 id="add-user-title">Add user</h2><button className="btn icon" type="button" onClick={() => setModalOpen(false)} aria-label="Close">✕</button></div>
            <form className="user-form" onSubmit={submitUser}>
              <label className="span-all">Full name<input name="name" required placeholder="Enter user name" /></label>
              <label>Email<input name="email" type="email" required placeholder="user@jkcs.local" /></label>
              <label>Phone<input name="phone" placeholder="Phone number" /></label>
              <label>Employee code<input name="employeeCode" placeholder="EMP004" /></label>
              <label>Role<select name="role" defaultValue="sales"><option value="admin">Admin</option><option value="manager">Manager</option><option value="sales">Sales</option></select></label>
              <label>Incentive %<input name="incentivePercent" type="number" min="0" max="100" step="0.1" defaultValue="0" /></label>
              <div className="modal-foot span-all">
                <button className="btn" type="button" onClick={() => setModalOpen(false)}>Cancel</button>
                <button className="btn primary" type="submit">Add user</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}
