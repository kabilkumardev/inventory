import type { FormEventHandler } from 'react'
import { colorFor } from '../../data/seedData'
import type { Masters } from '../../types/inventory'

interface AdminMastersPageProps {
  masters: Masters
  canManage: boolean
  inputs: Record<string, string>
  onInputChange: (key: string, value: string) => void
  onSubmit: FormEventHandler<HTMLFormElement>
  onRemove: (key: string, value: string) => void
}

export default function AdminMastersPage({ masters, canManage, inputs, onInputChange, onSubmit, onRemove }: AdminMastersPageProps) {
  const masterBox = (title: string, key: string, list: string[]) => <div className="card" key={key}><h3>{title}</h3><div className="chips">
    {list.length ? list.map((value, index) => <span className="tag" key={`${value}-${index}`}>{key === 'colors' ? <span className="dot" style={{ background: colorFor(value) }} /> : null}{value}
      {canManage ? <button aria-label={`Remove ${value}`} onClick={() => onRemove(key, value)}>×</button> : null}</span>) : <span className="muted small">None yet</span>}
  </div>{canManage ? <form className="m-add" data-key={key} onSubmit={onSubmit}><input placeholder="Add new…" value={inputs[key] || ''} onChange={(event) => onInputChange(key, event.target.value)} /><button className="btn sm">Add</button></form> : null}</div>

  return <div className="mgrid">
    {masterBox('Product types', 'types', masters.types)}
    {masterBox('Product brands', 'brands', masters.brands)}
    {masters.types.map((type) => masterBox(`Sub categories — ${type}`, `sub:${type}`, masters.subcategories[type] || []))}
    {Object.entries(masters.sizeSystems).map(([system, sizes]) => masterBox(`Sizes — ${system}`, `size:${system}`, sizes))}
    {masterBox('Variant: Colours', 'colors', masters.colors)}
    {masterBox('Variant: Materials', 'materials', masters.materials)}
  </div>
}
