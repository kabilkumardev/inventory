import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiErrorMessage } from '../../services/api'
import { deleteRole, listRoles, saveRole, type ApiUser, type RoleDto, type RoleInput } from '../../services/inventoryApi'
import {
  ACTION_LABELS,
  can,
  emptyPermissions,
  PERMISSION_ACTIONS,
  type ModuleInfo,
  type ModuleKey,
  type PermissionAction,
  type PermissionMap,
} from '../../types/permissions'

interface RolesPageProps {
  currentUser: ApiUser | null
}

const shortAction: Record<PermissionAction, string> = { view: 'V', create: 'C', edit: 'E' }

/** Roles & Permissions: list roles and choose View / Create / Edit per module for each. */
export default function RolesPage({ currentUser }: RolesPageProps) {
  const [roles, setRoles] = useState<RoleDto[]>([])
  const [modules, setModules] = useState<ModuleInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<RoleDto | 'new' | null>(null)
  const canCreate = can(currentUser, 'roles', 'create')
  const canEdit = can(currentUser, 'roles', 'edit')

  const [reloadKey, setReloadKey] = useState(0)
  const reload = useCallback(() => {
    setLoading(true)
    setReloadKey((value) => value + 1)
  }, [])

  useEffect(() => {
    let active = true
    listRoles().then((result) => {
      if (!active) return
      setRoles(result.roles)
      setModules(result.modules)
      setError('')
    }).catch((reason: unknown) => {
      if (active) setError(apiErrorMessage(reason))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [reloadKey])

  const remove = async (role: RoleDto) => {
    if (!window.confirm(`Delete the role “${role.name}”?`)) return
    try {
      await deleteRole(role.id)
      reload()
    } catch (reason) {
      setError(apiErrorMessage(reason))
    }
  }

  /** "Products V C E · Billing V C" — the modules this role can at least view */
  const summary = (role: RoleDto) => {
    if (role.isSystem) return <span className="pill acc">Full access to everything</span>
    const granted = modules.filter((module) => role.permissions[module.key]?.view)
    if (!granted.length) return <span className="muted small">No access</span>
    return <div className="perm-summary">{granted.map((module) => (
      <span key={module.key} className="tag" title={PERMISSION_ACTIONS.filter((action) => role.permissions[module.key][action]).map((action) => ACTION_LABELS[action]).join(', ')}>
        {module.label} <b>{PERMISSION_ACTIONS.filter((action) => role.permissions[module.key][action]).map((action) => shortAction[action]).join(' ')}</b>
      </span>
    ))}</div>
  }

  return (
    <section className="card">
      {canCreate ? <div className="page-actions"><button className="btn primary" type="button" disabled={!modules.length} onClick={() => setEditing('new')}>+ Add role</button></div> : null}
      {error ? <div className="scan-err" role="alert">{error}</div> : null}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Role</th><th>Privileges <span className="muted">(V = View, C = Create, E = Edit)</span></th><th className="num">Users</th>{canEdit ? <th /> : null}</tr></thead>
          <tbody>{roles.map((role) => (
            <tr key={role.id}>
              <td><b>{role.name}</b>{role.id === currentUser?.role.id ? <span className="muted small"> (your role)</span> : null}{role.description ? <div className="muted small">{role.description}</div> : null}</td>
              <td>{summary(role)}</td>
              <td className="num">{role.userCount}</td>
              {canEdit ? <td className="actions">{role.isSystem ? <span className="muted small">Built in</span> : <>
                <button className="btn sm" type="button" onClick={() => setEditing(role)}>Edit</button>
                <button className="btn sm danger" type="button" disabled={role.userCount > 0} title={role.userCount ? 'Move its users to another role first' : undefined} onClick={() => { void remove(role) }}>Delete</button>
              </>}</td> : null}
            </tr>
          ))}</tbody>
        </table>
        {loading ? <div className="empty">Loading roles…</div> : null}
      </div>
      {editing ? <RoleModal role={editing === 'new' ? null : editing} modules={modules} currentUser={currentUser} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} /> : null}
    </section>
  )
}

interface RoleModalProps {
  role: RoleDto | null
  modules: ModuleInfo[]
  currentUser: ApiUser | null
  onClose: () => void
  onSaved: () => void
}

function RoleModal({ role, modules, currentUser, onClose, onSaved }: RoleModalProps) {
  const [form, setForm] = useState<RoleInput>(() => ({
    name: role?.name ?? '',
    description: role?.description ?? '',
    permissions: structuredClone(role?.permissions ?? emptyPermissions(modules.map((module) => module.key))),
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const offers = (module: ModuleInfo, action: PermissionAction) => module.hints[action] !== null
  // Non-administrators can only grant what they have themselves (the backend enforces the same rule)
  const grantable = (module: ModuleKey, action: PermissionAction) => can(currentUser, module, action)

  /** Create / Edit need View; removing View removes Create and Edit too. */
  const toggle = (module: ModuleKey, action: PermissionAction, on: boolean) => {
    setForm((current) => {
      const next: PermissionMap = structuredClone(current.permissions)
      const row = next[module] ?? { view: false, create: false, edit: false }
      row[action] = on
      if (on && action !== 'view') row.view = true
      if (!on && action === 'view') { row.create = false; row.edit = false }
      next[module] = row
      return { ...current, permissions: next }
    })
  }

  /** Header shortcut: tick or clear one privilege for every module that offers it. */
  const toggleColumn = (action: PermissionAction) => {
    const targets = modules.filter((module) => offers(module, action) && grantable(module.key, action))
    const allOn = targets.every((module) => form.permissions[module.key]?.[action])
    for (const module of targets) toggle(module.key, action, !allOn)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await saveRole(role?.id ?? null, form)
      onSaved()
    } catch (reason) {
      setError(apiErrorMessage(reason))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-bg" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="role-modal-title">
        <div className="modal-head"><h2 id="role-modal-title">{role ? `Edit role: ${role.name}` : 'Add role'}</h2><button className="btn icon" type="button" onClick={onClose} aria-label="Close">✕</button></div>
        <form onSubmit={(event) => { void handleSubmit(event) }}>
          <div className="fgrid">
            <label>Role name<input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required maxLength={60} placeholder="e.g. Cashier" autoFocus /></label>
            <label>Description<input value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} maxLength={255} placeholder="What this role is for" /></label>
          </div>
          <h3 className="sect">Module privileges <span className="muted small">— Create and Edit include View</span></h3>
          <div className="table-wrap"><table className="perm-table">
            <thead><tr><th>Module</th>{PERMISSION_ACTIONS.map((action) => (
              <th key={action} className="perm-col">{ACTION_LABELS[action]}<button type="button" onClick={() => toggleColumn(action)}>all / none</button></th>
            ))}</tr></thead>
            <tbody>{modules.map((module) => (
              <tr key={module.key}>
                <td><b>{module.label}</b><div className="perm-hint">{PERMISSION_ACTIONS.filter((action) => offers(module, action)).map((action) => `${ACTION_LABELS[action]}: ${module.hints[action]}`).join(' · ')}</div></td>
                {PERMISSION_ACTIONS.map((action) => (
                  <td key={action} className="perm-col">{offers(module, action) ? (
                    <label title={module.hints[action] ?? ''}>
                      <input
                        type="checkbox"
                        aria-label={`${module.label}: ${ACTION_LABELS[action]}`}
                        checked={!!form.permissions[module.key]?.[action]}
                        disabled={!grantable(module.key, action) && !form.permissions[module.key]?.[action]}
                        onChange={(event) => toggle(module.key, action, event.target.checked)}
                      />
                    </label>
                  ) : <span className="muted">—</span>}</td>
                ))}
              </tr>
            ))}</tbody>
          </table></div>
          {error ? <div className="scan-err form-error" role="alert">{error}</div> : null}
          <div className="modal-foot"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={saving}>{saving ? 'Saving…' : role ? 'Save role' : 'Create role'}</button></div>
        </form>
      </div>
    </div>
  )
}
