import type { InventoryData, Product, StockMove, Variant } from '../../types/inventory'
import { isLow, labelVariant, money } from '../../utils/inventory'
import ProductIllustration from '../ProductIllustration'
import StatusPill from '../StatusPill'
import StockCountInput from '../StockCountInput'

type InventoryRow = { product: Product; variant: Variant }

interface AdminInventoryPageProps {
  inventory: InventoryData
  allVariants: InventoryRow[]
  canManage: boolean
  inventoryType: string
  inventoryQuery: string
  inventoryFilter: string
  decreaseReason: StockMove['reason']
  onTypeChange: (value: string) => void
  onQueryChange: (value: string) => void
  onFilterChange: (value: string) => void
  onDecreaseReasonChange: (value: StockMove['reason']) => void
  onChangeStock: (variant: Variant, delta: number, reason: StockMove['reason']) => void
  onSaveStockCount: (variant: Variant, value: string) => void
}

export default function AdminInventoryPage({
  inventory, allVariants, canManage, inventoryType, inventoryQuery, inventoryFilter, decreaseReason,
  onTypeChange, onQueryChange, onFilterChange, onDecreaseReasonChange, onChangeStock, onSaveStockCount,
}: AdminInventoryPageProps) {
  const rows = allVariants.filter(({ product, variant }) =>
    (inventoryType === 'All' || product.type === inventoryType)
    && (inventoryFilter === 'all' || (inventoryFilter === 'low' && isLow(product, variant)) || (inventoryFilter === 'out' && variant.stock === 0))
    && `${product.name} ${product.brand} ${variant.barcode} ${labelVariant(variant)}`.toLowerCase().includes(inventoryQuery.trim().toLowerCase()))
  const types = ['All', ...inventory.masters.types]

  return (
    <>
      <div className="tiles">{types.map((type) => {
        const variants = type === 'All' ? allVariants : allVariants.filter(({ product }) => product.type === type)
        const report = inventory.summary?.find((item) => item.name === type)
        const lowCount = report?.lowCount ?? variants.filter(({ product, variant }) => isLow(product, variant)).length
        return <button key={type} className={`tile tile-btn ${inventoryType === type ? 'active' : ''}`} onClick={() => onTypeChange(type)}>
          <div className="label">{type === 'All' ? 'All products' : type}</div><div className="value">{report?.units ?? variants.reduce((sum, item) => sum + item.variant.stock, 0)}</div>
          <div className="muted small">{report?.skus ?? variants.length} SKUs · <span className={lowCount ? 'warn-t' : ''}>{lowCount} low</span></div>
        </button>
      })}</div>
      <div className="grid-main">
        <div className="card"><div className="toolbar">
          <input placeholder="Search product, variant or barcode…" value={inventoryQuery} onChange={(event) => onQueryChange(event.target.value)} />
          <select value={inventoryFilter} onChange={(event) => onFilterChange(event.target.value)}><option value="all">All stock</option><option value="low">Low stock only</option><option value="out">Out of stock</option></select>
          {canManage ? <label className="inline">“−” records as <select value={decreaseReason} onChange={(event) => onDecreaseReasonChange(event.target.value as StockMove['reason'])}><option>Sale</option><option>Damaged</option><option>Adjustment</option></select></label> : null}
        </div>
          <div className="table-wrap"><table><thead><tr><th>Product</th><th>Variant</th><th>Barcode</th><th className="num">Sold</th><th>Stock</th><th>Status</th></tr></thead><tbody>
            {rows.length ? rows.map(({ product, variant }) => <tr key={variant.id}>
              <td><b>{product.name}</b><div className="muted small">{product.brand} · {product.type}</div></td><td>{labelVariant(variant)}</td><td><code>{variant.barcode}</code></td><td className="num">{variant.sold}</td>
              <td>{canManage ? <div className="stepper"><button aria-label="Decrease stock" onClick={() => onChangeStock(variant, -1, decreaseReason)}>−</button><StockCountInput key={variant.stock} stock={variant.stock} onCommit={(value) => onSaveStockCount(variant, value)} /><button aria-label="Increase stock" onClick={() => onChangeStock(variant, 1, 'Stock In')}>+</button></div>
                : <div className="stepper"><button aria-label="Record one sale" onClick={() => onChangeStock(variant, -1, 'Sale')}>−</button><span>{variant.stock}</span></div>}</td>
              <td><StatusPill product={product} variant={variant} /></td>
            </tr>) : <tr><td colSpan={6} className="empty">Nothing matches</td></tr>}
          </tbody></table></div>
        </div>
        <div className="stack"><div className="card"><h3>Low stock list</h3>{inventory.lowStock?.length ? <ul className="list">{inventory.lowStock.map((item) => <li key={item.variantId}>
          <div className="thumb"><ProductIllustration type={item.category || ''} color={item.label.split(' / ')[1] || 'Blue'} /></div><div className="grow"><b>{item.name}</b><div className="muted small">{item.label} · {item.barcode}</div></div>
          <span className={`pill ${item.stockQty === 0 ? 'bad' : 'warn'}`}>{item.stockQty === 0 ? 'Out' : `${item.stockQty} left`}</span>
        </li>)}</ul> : <div className="empty">All stock levels are healthy.</div>}</div><div className="card"><h3>Most selling</h3><ul className="list">{(inventory.topSelling || []).map((product, index) => <li key={product.productId}><span className="rank-n">{index + 1}</span><div className="grow"><b>{product.name}</b><div className="muted small">{product.brand || '—'} · {money(product.revenue)}</div></div><b>{product.unitsSold} <span className="muted small">sold</span></b></li>)}</ul></div></div>
      </div>
    </>
  )
}
