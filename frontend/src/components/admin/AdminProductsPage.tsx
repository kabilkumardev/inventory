import { colorFor } from '../../data/seedData'
import type { Product } from '../../types/inventory'
import { money, totalStock } from '../../utils/inventory'
import ProductIllustration from '../ProductIllustration'

interface AdminProductsPageProps {
  products: Product[]
  types: string[]
  canManage: boolean
  query: string
  type: string
  onQueryChange: (value: string) => void
  onTypeChange: (value: string) => void
  onAdd: () => void
  onEdit: (product: Product) => void
  onLabels: (product: Product) => void
  onDelete: (product: Product) => void
}

export default function AdminProductsPage({
  products, types, canManage, query, type, onQueryChange, onTypeChange, onAdd, onEdit, onLabels, onDelete,
}: AdminProductsPageProps) {
  const normalizedQuery = query.trim().toLowerCase()
  const visibleProducts = products.filter((product) => (type === 'All' || product.type === type)
    && (!normalizedQuery || [product.name, product.brand, product.sub, product.type, ...product.variants.map((variant) => variant.barcode)].join(' ').toLowerCase().includes(normalizedQuery)))

  return (
    <div className="card"><div className="toolbar">
      <input placeholder="Search name, brand, sub category or barcode…" value={query} onChange={(event) => onQueryChange(event.target.value)} />
      <select value={type} onChange={(event) => onTypeChange(event.target.value)}>{['All', ...types].map((item) => <option key={item}>{item}</option>)}</select>
      {canManage ? <button className="btn primary" onClick={onAdd}>+ Add product</button> : null}
    </div>
      <div className="table-wrap"><table><thead><tr><th>Product</th><th>Type</th><th>Brand</th><th>Sizes</th><th>Variants</th><th className="num">Price</th><th className="num">Stock</th><th /></tr></thead><tbody>
        {visibleProducts.length ? visibleProducts.map((product) => <tr key={product.id}>
          <td><div className="pcell"><div className="thumb"><ProductIllustration type={product.type} color={product.variants[0]?.color || 'Blue'} /></div><div><b>{product.name}</b><div className="muted small">{product.sub}</div></div></div></td>
          <td>{product.type}</td><td>{product.brand}</td><td>{product.sizeSystem}<div className="muted small">{[...new Set(product.variants.map((variant) => variant.size))].join(', ')}</div></td>
          <td><span className="dots">{[...new Set(product.variants.map((variant) => variant.color))].map((color) => <span className="dot" key={color} title={color} style={{ background: colorFor(color) }} />)}</span><div className="muted small">{[...new Set(product.variants.map((variant) => variant.material))].join(', ')}</div></td>
          <td className="num">{money(product.price)}</td><td className="num">{totalStock(product)}<div className="muted small">{product.variants.length} barcodes</div></td>
          <td className="actions">{canManage ? <button className="btn sm" onClick={() => onEdit(product)}>Edit</button> : null}<button className="btn sm" onClick={() => onLabels(product)}>Barcodes</button>{canManage ? <button className="btn sm danger" onClick={() => onDelete(product)}>Delete</button> : null}</td>
        </tr>) : <tr><td colSpan={8} className="empty">No products found</td></tr>}
      </tbody></table></div>
    </div>
  )
}
