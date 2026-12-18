import { useEffect, useState, type FormEventHandler } from 'react'
import { colorFor } from '../../data/seedData'
import type { Masters } from '../../types/inventory'
import { validInteger } from '../../utils/validation'

interface AdminMastersPageProps {
  masters: Masters
  canCreate: boolean
  canEdit: boolean
  inputs: Record<string, string>
  onInputChange: (key: string, value: string) => void
  onSubmit: FormEventHandler<HTMLFormElement>
  onRemove: (key: string, value: string) => void
  onSaveLabelSettings: (widthMm: number, heightMm: number) => Promise<void>
}

<<<<<<< HEAD
export default function AdminMastersPage({ masters, canManage, inputs, onInputChange, onSubmit, onRemove, onSaveLabelSettings }: AdminMastersPageProps) {
  const [labelWidth, setLabelWidth] = useState(masters.barcodeLabel.widthMm)
  const [labelHeight, setLabelHeight] = useState(masters.barcodeLabel.heightMm)
  const [labelError, setLabelError] = useState('')

  useEffect(() => {
    setLabelWidth(masters.barcodeLabel.widthMm)
    setLabelHeight(masters.barcodeLabel.heightMm)
  }, [masters.barcodeLabel.widthMm, masters.barcodeLabel.heightMm])

=======
export default function AdminMastersPage({ masters, canCreate, canEdit, inputs, onInputChange, onSubmit, onRemove }: AdminMastersPageProps) {
>>>>>>> c5092a1 (admin users and price margin changes)
  const masterBox = (title: string, key: string, list: string[]) => <div className="card" key={key}><h3>{title}</h3><div className="chips">
    {list.length ? list.map((value, index) => <span className="tag" key={`${value}-${index}`}>{key === 'colors' ? <span className="dot" style={{ background: masters.colorHex?.[value] || colorFor(value) }} /> : null}{value}
      {canEdit ? <button aria-label={`Remove ${value}`} onClick={() => onRemove(key, value)}>×</button> : null}</span>) : <span className="muted small">None yet</span>}
  </div>{canCreate ? <form className={key === 'colors' ? 'm-add m-color-add' : 'm-add'} data-key={key} onSubmit={onSubmit}>
    {key === 'colors' ? <>
      <label className="m-color-name"><span className="muted small">Color name</span><input aria-label="Color name" placeholder="e.g. Teal" value={inputs[key] || ''} onChange={(event) => onInputChange(key, event.target.value)} /></label>
      <label className="m-color-picker"><span className="muted small">Color</span><input aria-label="Choose color" type="color" value={inputs['colors:hex'] || '#2e5aac'} onChange={(event) => onInputChange('colors:hex', event.target.value)} /></label>
    </> : <input placeholder="Add new…" value={inputs[key] || ''} onChange={(event) => onInputChange(key, event.target.value)} />}
    <button className="btn sm">Add</button></form> : null}</div>

  return <>
    {canManage ? <div className="card barcode-label-master">
      <h3>Barcode label size</h3>
      <p className="muted small">LP46 Lite custom PDF and print size</p>
      <form onSubmit={(event) => {
        event.preventDefault()
        const widthError = validInteger(labelWidth, 'Width', 20, 300)
        const heightError = validInteger(labelHeight, 'Height', 20, 300)
        const error = widthError || heightError
        setLabelError(error)
        if (error) return
        void onSaveLabelSettings(labelWidth, labelHeight)
      }}>
        <div className="barcode-label-fields">
          <label>Width (mm)<input type="number" min="20" max="300" value={labelWidth} onChange={(event) => setLabelWidth(Number(event.target.value) || 20)} /></label>
          <label>Height (mm)<input type="number" min="20" max="300" value={labelHeight} onChange={(event) => setLabelHeight(Number(event.target.value) || 20)} /></label>
        </div>
        {labelError ? <div className="field-error" role="alert">{labelError}</div> : null}
        <button className="btn primary sm" type="submit">Save label size</button>
      </form>
    </div> : null}
    <div className="mgrid">
      {masterBox('Product types', 'types', masters.types)}
      {masterBox('Product brands', 'brands', masters.brands)}
      {masters.types.map((type) => masterBox(`Sub categories — ${type}`, `sub:${type}`, masters.subcategories[type] || []))}
      {Object.entries(masters.sizeSystems).map(([system, sizes]) => masterBox(`Sizes — ${system}`, `size:${system}`, sizes))}
      {masterBox('Variant: Colours', 'colors', masters.colors)}
      {masterBox('Variant: Materials', 'materials', masters.materials)}
    </div>
  </>
}
