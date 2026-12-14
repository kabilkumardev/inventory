import type { Product, Variant } from '../types/inventory'
import { isLow } from '../utils/inventory'

interface StatusPillProps {
  product: Product
  variant: Variant
}

export default function StatusPill({ product, variant }: StatusPillProps) {
  const status = variant.stock === 0 ? 'Out of stock' : isLow(product, variant) ? 'Low stock' : 'In stock'
  const kind = variant.stock === 0 ? 'bad' : isLow(product, variant) ? 'warn' : 'ok'
  return <span className={`pill ${kind}`}>{status}</span>
}
