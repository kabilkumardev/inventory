import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiErrorMessage } from '../../services/api'
import {
  listRoles,
  listUsers,
  saveUser,
  type ApiUser,
  type RoleDto,
  type StaffUserDto,
  type StaffUserInput,
} from '../../services/inventoryApi'
import { can, canGrant } from '../../types/permissions'

interface UsersPageProps {
  currentUser: ApiUser | null
}

/** User Management: staff accounts that can sign in to the admin panel, with create / edit and role assignment. */
export default function UsersPage({ currentUser }: UsersPageProps) {
  const [query, setQuery] = useState('')
  const [roleId, setRoleId] = useState<number | ''>('')
  const [status, setStatus] = useState<'active' | 'inactive' | ''>('')
  const [page, setPage] = useState(1)
  const [users, setUsers] = useState<StaffUserDto[]>([])
  const [total, setTotal] = useState(0)
  const [roles, setRoles] = useState<RoleDto[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<StaffUserDto | 'new' | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const limit = 20
  const pages = Math.max(1, Math.ceil(total / limit))
  const canCreate = can(currentUser, 'users', 'create')
  const canEdit = can(currentUser, 'users', 'edit')

  useEffect(() => {
    listRoles().then(({ roles: list }) => setRoles(list)).catch((reason: unknown) => setError(apiErrorMessage(reason)))
  }, [])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      listUsers({ q: query.trim(), roleId, status, page, limit }).then((response) => {
        if (!active) return
        setUsers(response.data)
        setTotal(response.meta.total)
      }).catch((reason: unknown) => {
        if (active) setError(apiErrorMessage(reason))
      }).finally(() => {
        if (active) setLoading(false)
      })
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, roleId, status, page, reloadKey])

  const handleSaved = useCallback(() => {
    setEditing(null)
    setReloadKey((value) => value + 1)
  }, [])

  return (
    <section className="card">
      {canCreate ? <div className="page-actions"><button className="btn primary" type="button" onClick={() => setEditing('new')} disabled={!roles.length}>+ Add user</button></div> : null}
      <div className="sales-history-toolbar">
        <label>Search users<input value={query} onChange={(event) => { setPage(1); setQuery(event.target.value) }} placeholder="Name, email, phone or employee code" /></label>
        <label>Role<select value={roleId} onChange={(event) => { setPage(1); setRoleId(event.target.value ? Number(event.target.value) : '') }}>
          <option value="">All roles</option>
          {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
        </select></label>
        <label>Status<select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as 'active' | 'inactive' | '') }}>
          <option value="">All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select></label>
      </div>
      {error ? <div className="scan-err" role="alert">{error}</div> : null}
      <div className="sales-history-count muted small">{loading ? 'Loading users…' : `${total} user${total === 1 ? '' : 's'}`}</div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th className="num">Incentive</th><th>Status</th><th>Joined</th>{canEdit ? <th /> : null}</tr></thead>
          <tbody>{users.map((user) => (
            <tr key={user.id}>
              <td><b>{user.name}</b>{user.id === currentUser?.id ? <span className="muted small"> (you)</span> : null}{user.employeeCode ? <div className="muted small">{user.employeeCode}</div> : null}</td>
              <td>{user.email}</td>
              <td>{user.phone || '—'}</td>
              <td><span className={`pill ${user.role?.isSystem ? 'acc' : 'ok'}`}>{user.role?.name ?? '—'}</span></td>
              <td className="num">{Number(user.incentivePercent)}%</td>
              <td><span className={`pill ${user.isActive ? 'ok' : 'bad'}`}>{user.isActive ? 'Active' : 'Inactive'}</span></td>
              <td>{new Date(user.createdAt).toLocaleDateString('en-IN')}</td>
              {canEdit ? <td className="actions">{!user.role?.isSystem || currentUser?.role.isSystem
                ? <button className="btn sm" type="button" onClick={() => setEditing(user)}>Edit</button>
                : null}</td> : null}
            </tr>
          ))}</tbody>
        </table>
        {!loading && !users.length && !error ? <div className="empty">No users match these filters.</div> : null}
      </div>
      <div className="sales-history-pages">
        <button className="btn sm" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button>
        <span className="muted small">Page {page} of {pages}</span>
        <button className="btn sm" type="button" disabled={page >= pages || loading} onClick={() => setPage((value) => value + 1)}>Next</button>
      </div>
      {editing ? <UserModal user={editing === 'new' ? null : editing} roles={roles} currentUser={currentUser} onClose={() => setEditing(null)} onSaved={handleSaved} /> : null}
    </section>
  )
}

interface UserModalProps {
  user: StaffUserDto | null
  roles: RoleDto[]
  currentUser: ApiUser | null
  onClose: () => void
  onSaved: () => void
}

function UserModal({ user, roles, currentUser, onClose, onSaved }: UserModalProps) {
  // Only offer roles this user is allowed to hand out (the backend enforces the same rule)
  const assignable = roles.filter((role) => role.id === user?.roleId || canGrant(currentUser, role.permissions, role.isSystem))
  const defaultRole = assignable.find((role) => !role.isSystem) ?? assignable[0]
  const [form, setForm] = useState<StaffUserInput>(() => ({
    name: user?.name ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    employeeCode: user?.employeeCode ?? '',
    incentivePercent: Number(user?.incentivePercent ?? 0),
    roleId: user?.roleId ?? defaultRole?.id ?? 0,
    isActive: user?.isActive ?? true,
    password: '',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const isSelf = !!user && user.id === currentUser?.id
  const selectedRole = roles.find((role) => role.id === form.roleId)

  const update = <K extends keyof StaffUserInput>(field: K, value: StaffUserInput[K]) => setForm((current) => ({ ...current, [field]: value }))

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await saveUser(user?.id ?? null, form)
      onSaved()
    } catch (reason) {
      setError(apiErrorMessage(reason))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-bg" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="user-modal-title" style={{ maxWidth: 640 }}>
        <div className="modal-head"><h2 id="user-modal-title">{user ? `Edit ${user.name}` : 'Add user'}</h2><button className="btn icon" type="button" onClick={onClose} aria-label="Close">✕</button></div>
        <form onSubmit={(event) => { void handleSubmit(event) }}>
          <div className="fgrid">
            <label className="span-all">Full name<input value={form.name} onChange={(event) => update('name', event.target.value)} required maxLength={120} autoFocus /></label>
            <label>Email (used to sign in)<input type="email" value={form.email} onChange={(event) => update('email', event.target.value)} required maxLength={160} autoComplete="off" /></label>
            <label>{user ? 'New password' : 'Password'}<input type="password" value={form.password} onChange={(event) => update('password', event.target.value)} required={!user} minLength={8} maxLength={100} autoComplete="new-password" placeholder={user ? 'Leave blank to keep current' : 'At least 8 characters'} /></label>
            <label>Phone<input type="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} maxLength={20} /></label>
            <label>Employee code<input value={form.employeeCode} onChange={(event) => update('employeeCode', event.target.value)} maxLength={30} placeholder="e.g. EMP002" /></label>
            <label>Role<select value={form.roleId} onChange={(event) => update('roleId', Number(event.target.value))} disabled={isSelf} required>
              {assignable.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select></label>
            <label>Incentive (%)<input type="number" min="0" max="100" step="0.01" value={form.incentivePercent} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update('incentivePercent', Number(event.target.value))} /></label>
            {selectedRole?.description ? <div className="span-all muted small">{selectedRole.description}</div> : null}
            {isSelf ? <div className="span-all muted small">You can't change your own role or deactivate yourself.</div> : null}
            <label className="check span-all"><input type="checkbox" checked={form.isActive} disabled={isSelf} onChange={(event) => update('isActive', event.target.checked)} />Active (can sign in)</label>
          </div>
          {error ? <div className="scan-err form-error" role="alert">{error}</div> : null}
          <div className="modal-foot"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={saving}>{saving ? 'Saving…' : user ? 'Save changes' : 'Create user'}</button></div>
        </form>
      </div>
    </div>
  )
}
