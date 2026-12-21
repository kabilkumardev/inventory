import type { Product } from '../../types/inventory'
import { colorFor } from '../../data/seedData'
import ProductIllustration from '../../components/ProductIllustration'
import { memo } from 'react'

const money = (amount: number) => `₹${Number(amount || 0).toLocaleString('en-IN')}`

interface ProductCardProps {
  product: Product
  onOpen: (product: Product) => void
}

function ProductCard({ product, onOpen }: ProductCardProps) {
  const stock = product.storeTotalStock ?? product.variants.reduce((total, variant) => total + variant.stock, 0)
  const imageVariant = product.variants.find((variant) => variant.stock > 0) || product.variants[0]
  const colors = product.storeColors ?? [...new Set(product.variants.map((variant) => variant.color))]
  const badge = product.storeInStock === false ? 'Sold out'
    : product.storeOnlyLeft !== undefined
      ? product.storeOnlyLeft !== null ? `Only ${product.storeOnlyLeft} left` : null
    : stock === 0 ? 'Sold out' : stock <= product.lowAt * 2 ? `Only ${stock} left` : null

  return (
    <button type="button" className="pcard product-card-button" onClick={() => onOpen(product)}>
      <div className="img">
        <ProductIllustration type={product.type} color={imageVariant?.color || product.storeDisplayColor || 'Blue'} />
        {badge ? <span className={`badge ${stock === 0 ? 'bad' : 'warn'}`}>{badge}</span> : null}
      </div>
      <div className="info">
        <div className="muted small">{product.brand}</div>
        <div className="pname">{product.name}</div>
        <div className="muted small">{product.sub}</div>
        <div className="prow"><b>{money(product.price)}</b><span className="dots">
          {colors.map((color) => <span key={color} className="dot" title={color} style={{ background: colorFor(color) }} />)}
        </span></div>
      </div>
    </button>
  )
}

export default memo(ProductCard)
