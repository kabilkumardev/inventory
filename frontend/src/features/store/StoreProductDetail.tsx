import { Link } from 'react-router-dom'
import type { Product, Variant } from '../../types/inventory'
import { colorFor } from '../../data/seedData'
import { isLow, money } from '../../utils/inventory'
import ProductCard from './ProductCard'
import ProductIllustration from '../../components/ProductIllustration'
import StoreHeader from './StoreHeader'

export interface StoreDetailSelection {
  color: string
  size: string
  material: string
}

interface StoreProductDetailProps {
  product: Product | null
  productId: string
  loading: boolean
  error: string
  category: string
  categories: Array<{ id: number; name: string; productCount: number }>
  bagCount: number
  selection: StoreDetailSelection | undefined
  quantity: number
  onCategoryChange: (category: string) => void
  onSelectionChange: (selection: StoreDetailSelection) => void
  onQuantityChange: (quantity: number) => void
  onAddToBag: (product: Product, variant: Variant, quantity: number) => void
  onProductOpen: (product: Product) => void
}

export default function StoreProductDetail({
  product, productId, loading, error, category, categories, bagCount, selection, quantity,
  onCategoryChange, onSelectionChange, onQuantityChange, onAddToBag, onProductOpen,
}: StoreProductDetailProps) {
  const header = <StoreHeader active={category} categories={categories} bagCount={bagCount} onCategoryChange={onCategoryChange} />
  if (loading) return <>{header}<main className="store"><div className="empty">Loading product…</div></main></>
  if (error) return <>{header}<main className="store"><div className="scan-err">{error}</div><Link to="/store">Back to store</Link></main></>
  if (!product || product.id !== productId) return <>{header}<main className="store"><div className="empty">Product not found. <Link to="/store">Back to store</Link></div></main></>

  const initial = product.variants.find((variant) => variant.stock > 0) || product.variants[0]
  const selectedVariant = product.variants.find((variant) => variant.color === selection?.color && variant.size === selection?.size && variant.material === selection?.material) || initial
  if (!selectedVariant) return null

  const colors = [...new Set(product.variants.map((variant) => variant.color))]
  const sizes = [...new Set(product.variants.map((variant) => variant.size))]
  const materials = [...new Set(product.variants.map((variant) => variant.material))]
  const choose = (key: keyof StoreDetailSelection, value: string) => {
    const next = { color: selectedVariant.color, size: selectedVariant.size, material: selectedVariant.material, [key]: value }
    const exact = product.variants.find((variant) => variant.color === next.color && variant.size === next.size && variant.material === next.material)
    const fallback = product.variants.find((variant) => variant[key] === value && (key === 'color' || variant.color === selectedVariant.color))
      || product.variants.find((variant) => variant[key] === value)
    const variant = exact || fallback
    if (variant) onSelectionChange({ color: variant.color, size: variant.size, material: variant.material })
    onQuantityChange(1)
  }
  const related = product.relatedProducts || []

  return (
    <>
      <StoreHeader active={product.type} categories={categories} bagCount={bagCount} onCategoryChange={onCategoryChange} />
      <main className="store">
        <nav className="crumbs"><Link to="/store" onClick={() => onCategoryChange('All')}>Store</Link> / <Link to="/store" onClick={() => onCategoryChange(product.type)}>{product.type}</Link> / {product.name}</nav>
        <div className="detail">
          <div className="gallery"><div className="img"><ProductIllustration type={product.type} color={selectedVariant.color} /></div></div>
          <div className="dinfo">
            <div className="muted">{product.brand}</div><h1>{product.name}</h1><div className="muted">{product.type} · {product.sub}</div>
            <div className="price">{money(selectedVariant.sellingPrice ?? product.price)} <span className="muted small" style={{ fontWeight: 400 }}>incl. of all taxes</span></div>
            <div className="opt"><div className="opt-l">Colour: <b>{selectedVariant.color}</b></div><div className="chips">{colors.map((color) => (
              <button key={color} className={`swatch ${selectedVariant.color === color ? 'active' : ''}`} style={{ background: colorFor(color) }} title={color} aria-label={color} onClick={() => choose('color', color)} />
            ))}</div></div>
            <div className="opt"><div className="opt-l">Size: <b>{selectedVariant.size}</b></div><div className="chips">{sizes.map((size) => {
              const available = product.variants.some((variant) => variant.color === selectedVariant.color && variant.size === size)
              return <button key={size} className={`chip ${selectedVariant.size === size ? 'active' : ''} ${available ? '' : 'na'}`} onClick={() => choose('size', size)}>{size}</button>
            })}</div></div>
            <div className="opt"><div className="opt-l">Material: <b>{selectedVariant.material}</b></div><div className="chips">{materials.map((material) => {
              const available = product.variants.some((variant) => variant.color === selectedVariant.color && variant.size === selectedVariant.size && variant.material === material)
              return <button key={material} className={`chip ${selectedVariant.material === material ? 'active' : ''} ${available ? '' : 'na'}`} onClick={() => choose('material', material)}>{material}</button>
            })}</div></div>
            <div>{selectedVariant.stock === 0 ? <span className="pill bad">Out of stock</span> : isLow(product, selectedVariant) ? <span className="pill warn">Hurry — only {selectedVariant.stock} left</span> : <span className="pill ok">In stock</span>}</div>
            <div className="buy"><div className="stepper"><button aria-label="Less" onClick={() => onQuantityChange(Math.max(1, quantity - 1))}>−</button><input value={quantity} readOnly aria-label="Quantity" /><button aria-label="More" onClick={() => onQuantityChange(Math.min(selectedVariant.stock, quantity + 1))}>+</button></div>
              <button className="btn primary lg" disabled={selectedVariant.stock === 0} onClick={() => onAddToBag(product, selectedVariant, quantity)}>Add to bag</button></div>
            <p>{product.desc}</p>
            <table className="specs"><tbody><tr><th>Product type</th><td>{product.type}</td></tr><tr><th>Brand</th><td>{product.brand}</td></tr>
              <tr><th>Sub category</th><td>{product.sub}</td></tr><tr><th>Size</th><td>{selectedVariant.size} <span className="muted small">({product.sizeSystem})</span></td></tr>
              <tr><th>Material</th><td>{selectedVariant.material}</td></tr><tr><th>SKU / Barcode</th><td><code>{selectedVariant.barcode}</code></td></tr></tbody></table>
          </div>
        </div>
        <h2>You may also like</h2><div className="pgrid">{related.map((item) => <ProductCard key={item.id} product={item} onOpen={onProductOpen} />)}</div>
      </main>
      <footer className="store-foot">© {new Date().getFullYear()} Vallalar Fast Fashion</footer>
    </>
  )
}
