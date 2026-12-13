import Barcode from './Barcode'
import type { Product } from '../types/inventory'
import type { BarcodeLabelDto } from '../services/inventoryApi'
import Code39Barcode from './Code39Barcode'

interface BarcodeLabelsModalProps {
  product: Product
  labels: BarcodeLabelDto[]
  loading: boolean
  error: string
  onClose: () => void
}

const money = (amount: number) => `₹${Number(amount || 0).toLocaleString('en-IN')}`

export default function BarcodeLabelsModal({ product, labels, loading, error, onClose }: BarcodeLabelsModalProps) {
  return (
    <div className="modal-bg" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="labels-title">
        <div className="modal-head"><h2 id="labels-title">Barcode labels — {product.name}</h2><button className="btn icon" onClick={onClose} aria-label="Close">✕</button></div>
        {loading ? <div className="empty">Loading labels…</div> : error ? <div className="scan-err">{error}</div> : (
          <div className="labels">{labels.map((item) => (
            <div className="label-box" key={item.variantId}><b>{item.brand || product.brand} · {item.name}</b><div>{item.variant}</div><Barcode value={item.barcode} height={44} /><div className="lp">{money(Number(item.price))}</div></div>
          ))}</div>
        )}
        <div className="modal-foot"><button className="btn" onClick={onClose}>Close</button><button className="btn primary" disabled={loading || Boolean(error) || !labels.length} onClick={() => window.print()}>Print labels</button></div>
      </div>
    </div>
  )

 
}
