import { useState, type FocusEvent, type FormEvent } from 'react'
import type { Masters, Product, Variant } from '../types/inventory'
import type { ProductDraft } from '../types/productDraft'
<<<<<<< HEAD
import Modal from './shared/Modal'
import Button from './shared/Button'
=======
import NumberInput from './NumberInput'
>>>>>>> c5092a1 (admin users and price margin changes)

interface ProductEditorModalProps {
  product: Product | null
  masters: Masters
  onClose: () => void
  onSave: (draft: ProductDraft) => void
}

const defaultSizeSystem = (type: string, masters: Masters) => {
  const configured = masters.ids?.defaultSizeSystems[type]
  if (configured && masters.sizeSystems[configured]) return configured
  const preferred = type === 'Saree' ? 'Free Size' : type === 'Pants' ? 'Waist' : 'General'
  return masters.sizeSystems[preferred] ? preferred : Object.keys(masters.sizeSystems)[0] || ''
}

function blankVariant(masters: Masters, sizeSystem = 'General'): Variant {
  return {
    id: `variant-${Math.random().toString(36).slice(2, 10)}`,
    size: masters.sizeSystems[sizeSystem]?.[0] || '',
    color: masters.colors[0] || '',
    material: masters.materials[0] || '',
    stock: 0,
    sold: 0,
    barcode: '',
  }
}

function createDraft(product: Product | null, masters: Masters): ProductDraft {
  if (product) return structuredClone(product)
  const type = masters.types[0] || 'T-Shirt'
  const sizeSystem = defaultSizeSystem(type, masters)
  return {
    id: null,
    name: '',
    type,
    brand: masters.brands[0] || '',
    sub: masters.subcategories[type]?.[0] || '',
    sizeSystem,
    costPrice: 0,
    price: 500,
    desc: '',
    lowAt: 5,
    variants: [blankVariant(masters, sizeSystem)],
  }
}

export default function ProductEditorModal({ product, masters, onClose, onSave }: ProductEditorModalProps) {
  const [draft, setDraft] = useState(() => createDraft(product, masters))
  const sizeOptions = masters.sizeSystems[draft.sizeSystem] || []
  const subcategories = masters.subcategories[draft.type] || []
  const costPrice = draft.costPrice ?? 0
  const profit = draft.price - costPrice
  const marginPercent = draft.price > 0 ? (profit / draft.price) * 100 : 0
  // Select the current number on focus so typing replaces it instead of appending (no "0500")
  const selectAll = (event: FocusEvent<HTMLInputElement>) => event.currentTarget.select()
  const formatRupees = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

  const update = <K extends keyof ProductDraft>(field: K, value: ProductDraft[K]) => {
    setDraft((current) => ({ ...current, [field]: value }))
  }
  const updateVariant = (index: number, field: keyof Variant, value: string | number) => {
    setDraft((current) => ({
      ...current,
      variants: current.variants.map((variant, variantIndex) => variantIndex === index
        ? { ...variant, [field]: value }
        : variant),
    }))
  }
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSave(draft)
  }
  const changeType = (type: string) => {
    const sizeSystem = defaultSizeSystem(type, masters)
    const sizes = masters.sizeSystems[sizeSystem] || []
    setDraft((current) => ({
      ...current,
      type,
      sub: masters.subcategories[type]?.[0] || '',
      sizeSystem,
      variants: current.variants.map((variant) => ({ ...variant, size: sizes.includes(variant.size) ? variant.size : sizes[0] || '' })),
    }))
  }
  const changeSizeSystem = (sizeSystem: string) => {
    const sizes = masters.sizeSystems[sizeSystem] || []
    setDraft((current) => ({
      ...current,
      sizeSystem,
      variants: current.variants.map((variant) => ({ ...variant, size: sizes.includes(variant.size) ? variant.size : sizes[0] || '' })),
    }))
  }

  return (
    <Modal
      title={draft.id ? 'Edit product' : 'Add product'}
      onClose={onClose}
    >
        <form onSubmit={handleSubmit}>
          <div className="fgrid">
            <label className="span-all">Product name<input value={draft.name} onChange={(event) => update('name', event.target.value)} placeholder="e.g. Oxford Plain Shirt" required maxLength={160} /></label>
            <label>Product type<select value={draft.type} onChange={(event) => changeType(event.target.value)}>{masters.types.map((type) => <option key={type}>{type}</option>)}</select></label>
            <label>Product brand<select value={draft.brand} onChange={(event) => update('brand', event.target.value)}>{masters.brands.map((brand) => <option key={brand}>{brand}</option>)}</select></label>
            <label>Sub category<select value={draft.sub} onChange={(event) => update('sub', event.target.value)}>{subcategories.map((sub) => <option key={sub}>{sub}</option>)}</select></label>
            <label>Size system<select value={draft.sizeSystem} onChange={(event) => changeSizeSystem(event.target.value)}>{Object.keys(masters.sizeSystems).map((system) => <option key={system}>{system}</option>)}</select></label>
<<<<<<< HEAD
            <label>Price (₹)<input type="number" min="0.01" step="0.01" value={draft.price} onChange={(event) => update('price', Number(event.target.value))} required /></label>
            <label>Low-stock alert at (units)<input type="number" min="0" step="1" value={draft.lowAt} onChange={(event) => update('lowAt', Number(event.target.value))} /></label>
=======
            <label title="What you pay the wholesale dealer for one unit">Cost price (₹)<input type="number" min="0" step="0.01" value={costPrice || ''} placeholder="0" onFocus={selectAll} onChange={(event) => update('costPrice', Number(event.target.value))} /></label>
            <label title="What the customer pays for one unit">Selling price (₹)<input type="number" min="0" step="0.01" value={draft.price || ''} placeholder="0" onFocus={selectAll} onChange={(event) => update('price', Number(event.target.value))} required /></label>
            <label>Profit per unit<input readOnly tabIndex={-1} value={`${formatRupees(profit)}  (${marginPercent.toFixed(1)}% margin)`} className={profit < 0 ? 'neg' : 'pos'} aria-live="polite" /></label>
            <label>Low-stock alert at (units)<NumberInput value={draft.lowAt} onChange={(value) => update('lowAt', value)} /></label>
>>>>>>> c5092a1 (admin users and price margin changes)
            <label className="span-all">Description<textarea rows={2} value={draft.desc} onChange={(event) => update('desc', event.target.value)} /></label>
          </div>
          <h3 className="sect">Variants <span className="muted small">— each size / colour / material gets its own unique barcode</span></h3>
          <div className="table-wrap"><table className="vtable"><thead><tr><th>Size</th><th>Colour</th><th>Material</th><th>Stock</th><th>Barcode</th><th /></tr></thead>
            <tbody>{draft.variants.map((variant, index) => <tr key={variant.id}>
              <td><select value={variant.size} onChange={(event) => updateVariant(index, 'size', event.target.value)}>{sizeOptions.map((size) => <option key={size}>{size}</option>)}</select></td>
              <td><select value={variant.color} onChange={(event) => updateVariant(index, 'color', event.target.value)}>{masters.colors.map((color) => <option key={color}>{color}</option>)}</select></td>
              <td><select value={variant.material} onChange={(event) => updateVariant(index, 'material', event.target.value)}>{masters.materials.map((material) => <option key={material}>{material}</option>)}</select></td>
<<<<<<< HEAD
              <td><input type="number" min="0" step="1" value={variant.stock} onChange={(event) => updateVariant(index, 'stock', Math.max(0, Number(event.target.value)))} /></td>
              <td><input value={variant.barcode} onChange={(event) => updateVariant(index, 'barcode', event.target.value)} maxLength={60} placeholder="Auto-generate" /></td>
=======
              <td><NumberInput value={variant.stock} aria-label="Stock" onChange={(value) => updateVariant(index, 'stock', value)} /></td>
              <td><input value={variant.barcode} onChange={(event) => updateVariant(index, 'barcode', event.target.value)} placeholder="Auto-generate" /></td>
>>>>>>> c5092a1 (admin users and price margin changes)
              <td><button type="button" className="btn icon danger" onClick={() => setDraft((current) => ({ ...current, variants: current.variants.filter((_, variantIndex) => variantIndex !== index) }))} title="Remove variant">✕</button></td>
            </tr>)}</tbody>
          </table></div>
          <Button size="small" style={{ marginTop: 8 }} onClick={() => setDraft((current) => ({ ...current, variants: [...current.variants, blankVariant(masters, current.sizeSystem)] }))}>+ Add variant</Button>
          <div className="modal-foot"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">Save product</Button></div>
        </form>
    </Modal>
  )
}
