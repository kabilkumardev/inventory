import type { Product } from '../../types/inventory'
import ProductCard from '../ProductCard'
import StoreHeader from '../StoreHeader'

interface StorefrontPageProps {
  categories: Array<{ id: number; name: string; productCount: number }>
  brands: Array<{ id: number; name: string }>
  products: Product[]
  category: string
  brand: string
  query: string
  sort: string
  loading: boolean
  error: string
  bagCount: number
  onCategoryChange: (value: string) => void
  onBrandChange: (value: string) => void
  onQueryChange: (value: string) => void
  onSortChange: (value: string) => void
  onProductOpen: (product: Product) => void
}

export default function StorefrontPage({
  categories, brands, products, category, brand, query, sort, loading, error, bagCount,
  onCategoryChange, onBrandChange, onQueryChange, onSortChange, onProductOpen,
}: StorefrontPageProps) {
  const categoryNames = ['All', ...categories.map((item) => item.name)]

  return (
    <>
      <StoreHeader active={category} categories={categories} bagCount={bagCount} onCategoryChange={onCategoryChange} />
      <main className="store">
        {category === 'All' ? (
          <img className="store-banner" src="/vallalar-banner.png" alt="Vallalar Fast Fashion - Wear Better. Live Stylish." />
        ) : (
          <section className="hero"><h1>{category}</h1><p className="muted">Explore Vallalar Fast Fashion {category.toLowerCase()}.</p></section>
        )}
        <div className="store-tools">
          <div className="chips">{categoryNames.map((type) => <button key={type} className={`chip ${category === type ? 'active' : ''}`} onClick={() => onCategoryChange(type)}>{type}</button>)}</div>
          <div className="tools-right">
            <input aria-label="Search products" placeholder="Search products" value={query} onChange={(event) => onQueryChange(event.target.value)} />
            <select aria-label="Filter by brand" value={brand} onChange={(event) => onBrandChange(event.target.value)}>
              {['All', ...brands.map((item) => item.name)].map((item) => <option key={item} value={item}>{item === 'All' ? 'All brands' : item}</option>)}
            </select>
            <select aria-label="Sort products" value={sort} onChange={(event) => onSortChange(event.target.value)}>
              <option value="featured">Featured</option><option value="popular">Most popular</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option>
            </select>
          </div>
        </div>
        {error ? <div className="scan-err">{error}</div> : null}
        <div className="pgrid">{loading ? <div className="empty" style={{ gridColumn: '1 / -1' }}>Loading products…</div>
          : products.length ? products.map((product) => <ProductCard key={product.id} product={product} onOpen={onProductOpen} />)
            : <div className="empty" style={{ gridColumn: '1 / -1' }}>No products match your filters.</div>}</div>
      </main>
      <footer className="store-foot">© {new Date().getFullYear()} Vallalar Fast Fashion</footer>
    </>
  )
}
