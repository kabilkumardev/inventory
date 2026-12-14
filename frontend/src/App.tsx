import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import AdminSidebar from './components/AdminSidebar'
import BarcodeLabelsModal from './components/BarcodeLabelsModal'
import ProductCard from './components/ProductCard'
import ProductEditorModal from './components/ProductEditorModal'
import ProductIllustration from './components/ProductIllustration'
import StockCountInput from './components/StockCountInput'
import useBarcodeScanner from './hooks/useBarcodeScanner'
import { colorFor } from './data/seedData'
import useInventory from './hooks/useInventory'
import type { Mode, Product, ScanLog, ScanResult, StockMove, Variant } from './types/inventory'
import type { ProductDraft } from './types/productDraft'
import {
  ApiError,
  apiErrorMessage,
  apiRequest,
  clearAuthToken,
  getAuthToken,
  setAuthToken,
} from './services/api'
import {
  adjustInventory,
  createMaster,
  deleteMaster as deleteMasterApi,
  deleteProduct as deleteProductApi,
  getDashboard,
  getProductLabels,
  getStoreProduct,
  listStoreBrands,
  listStoreCategories,
  listStoreProducts,
  saveProduct as saveProductApi,
  scanInventory,
  setInventoryStock,
  type ApiUser,
  type BarcodeLabelDto,
  type DashboardDto,
} from './services/inventoryApi'
import './App.css'

const STORE_NAME = 'Jaya Krishna'
const money = (amount: number) => `₹${Number(amount || 0).toLocaleString('en-IN')}`
const labelVariant = (variant: Variant) => [variant.size, variant.color, variant.material].filter(Boolean).join(' / ')
const totalStock = (product: Product) => product.variants.reduce((total, variant) => total + variant.stock, 0)
const isLow = (product: Product, variant: Variant) => variant.stock <= (variant.lowStockThreshold ?? product.lowAt)
const routes = [
  ['dashboard', 'Dashboard'],
  ['products', 'Product Management'],
  ['inventory', 'Inventory'],
  ['scan', 'Barcode Scan'],
  ['masters', 'Masters / Settings'],
]

interface ToastMessage {
  id: number
  message: string
  kind: 'ok' | 'bad' | ''
}

interface DetailSelection {
  color: string
  size: string
  material: string
}

function getAge(timestamp: number): string {
  const seconds = (Date.now() - timestamp) / 1000
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}

function StatusPill({ product, variant }: { product: Product; variant: Variant }) {
  const status = variant.stock === 0 ? 'Out of stock' : isLow(product, variant) ? 'Low stock' : 'In stock'
  const kind = variant.stock === 0 ? 'bad' : isLow(product, variant) ? 'warn' : 'ok'
  return <span className={`pill ${kind}`}>{status}</span>
}

function playScanBeep(success: boolean): void {
  if (!window.AudioContext) return

  let context: AudioContext | undefined
  try {
    context = new window.AudioContext()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const duration = success ? 0.12 : 0.24
    oscillator.type = 'sine'
    oscillator.frequency.value = success ? 880 : 260
    gain.gain.setValueAtTime(0.06, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.onended = () => { void context?.close() }
    oscillator.start()
    oscillator.stop(context.currentTime + duration)
  } catch (error) {
    console.warn('Could not play the barcode scan sound.', error)
    if (context) void context.close()
  }
}

function App() {
  const [route, setRoute] = useState(window.location.hash || '#/login')
  const [session, setSession] = useState(() => Boolean(getAuthToken()))
  const [user, setUser] = useState<ApiUser | null>(null)
  const { inventory, loading: inventoryLoading, error: inventoryError, refresh: refreshInventory } = useInventory(session)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [modal, setModal] = useState<{ type: 'product'; product: Product | null } | { type: 'labels'; product: Product } | null>(null)
  const [labels, setLabels] = useState<BarcodeLabelDto[]>([])
  const [labelsLoading, setLabelsLoading] = useState(false)
  const [labelsError, setLabelsError] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [dashboard, setDashboard] = useState<DashboardDto | null>(null)
  const [dashboardError, setDashboardError] = useState('')
  const [storeCategories, setStoreCategories] = useState<Array<{ id: number; name: string; productCount: number }>>([])
  const [storeBrands, setStoreBrands] = useState<Array<{ id: number; name: string }>>([])
  const [storeProducts, setStoreProducts] = useState<Product[]>([])
  const [storeProduct, setStoreProduct] = useState<Product | null>(null)
  const [storeLoading, setStoreLoading] = useState(false)
  const [storeError, setStoreError] = useState('')
  const [storeDetailLoading, setStoreDetailLoading] = useState(false)
  const [storeDetailError, setStoreDetailError] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [productType, setProductType] = useState('All')
  const [inventoryQuery, setInventoryQuery] = useState('')
  const [inventoryType, setInventoryType] = useState('All')
  const [inventoryFilter, setInventoryFilter] = useState('all')
  const [decreaseReason, setDecreaseReason] = useState<StockMove['reason']>('Sale')
  const [scanMode, setScanMode] = useState<Mode>('lookup')
  const [scanQty, setScanQty] = useState(1)
  const [scanCode, setScanCode] = useState('')
  const [lastScan, setLastScan] = useState<ScanResult | { barcode: string; error: string } | null>(null)
  const [scanLog, setScanLog] = useState<ScanLog[]>([])
  const [scanLoading, setScanLoading] = useState(false)
  const [scanFlash, setScanFlash] = useState<'success' | 'error' | null>(null)
  const [storeCategory, setStoreCategory] = useState('All')
  const [storeBrand, setStoreBrand] = useState('All')
  const [storeQuery, setStoreQuery] = useState('')
  const [storeSort, setStoreSort] = useState('featured')
  const [bag, setBag] = useState(0)
  const [selection, setSelection] = useState<Record<string, DetailSelection>>({})
  const [quantity, setQuantity] = useState(1)
  const [masterInputs, setMasterInputs] = useState<Record<string, string>>({})
  const [storeFiltersReady, setStoreFiltersReady] = useState(false)
  const scanModeRef = useRef(scanMode)
  const scanQtyRef = useRef(scanQty)
  const scanInputRef = useRef<HTMLInputElement>(null)
  const lastScanAttemptRef = useRef<{ barcode: string; at: number } | null>(null)
  const scanSessionRef = useRef(0)
  const modalOpen = modal !== null

  const [routeBase, routePage, routeId] = route.replace(/^#\/?/, '').split('/')
  const page = routeBase || 'login'
  const adminPage = routePage || 'dashboard'
  const canManage = user?.role === 'admin' || user?.role === 'manager'

  useEffect(() => {
    const updateRoute = () => setRoute(window.location.hash || '#/login')
    window.addEventListener('hashchange', updateRoute)
    return () => window.removeEventListener('hashchange', updateRoute)
  }, [])

  useEffect(() => {
    const expireSession = () => {
      scanSessionRef.current += 1
      setUser(null)
      setSession(false)
      setLastScan(null)
      setScanLog([])
      setScanLoading(false)
      setScanFlash(null)
      lastScanAttemptRef.current = null
      setLoginError('Your session expired. Please sign in again.')
      window.location.hash = '#/login'
    }
    window.addEventListener('jk-auth-expired', expireSession)
    return () => window.removeEventListener('jk-auth-expired', expireSession)
  }, [])

  useEffect(() => {
    if (!getAuthToken()) return
    let active = true
    apiRequest<{ user: ApiUser }>('/auth/me').then((response) => {
      if (active) setUser(response.user)
    }).catch((error: unknown) => {
      if (!active) return
      if (error instanceof ApiError && error.status === 401) {
        clearAuthToken()
        setSession(false)
        setUser(null)
        setLoginError('Your session expired. Please sign in again.')
      } else {
        setSession(false)
        setLoginError(`Could not validate your saved session: ${apiErrorMessage(error)}`)
      }
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (page === 'admin' && !session) window.location.hash = '#/login'
    else if (page === 'login' && session) window.location.hash = '#/admin/dashboard'
  }, [page, session])

  useEffect(() => {
    if (!session || page !== 'admin' || adminPage !== 'dashboard') return
    let active = true
    getDashboard().then((data) => {
      if (active) {
        setDashboard(data)
        setDashboardError('')
      }
    }).catch((error: unknown) => {
      if (active) setDashboardError(apiErrorMessage(error))
    })
    return () => { active = false }
  }, [session, page, adminPage])

  useEffect(() => {
    if (page !== 'store') return
    let active = true
    Promise.all([listStoreCategories(), listStoreBrands()]).then(([categories, brands]) => {
      if (!active) return
      setStoreCategories(categories)
      setStoreBrands(brands)
      setStoreFiltersReady(true)
    }).catch((error: unknown) => {
      if (active) setStoreError(apiErrorMessage(error))
    })
    return () => { active = false }
  }, [page])

  useEffect(() => {
    if (page !== 'store' || adminPage === 'p' || !storeFiltersReady) return
    let active = true
    setStoreLoading(true)
    setStoreError('')
    const categoryId = storeCategories.find((category) => category.name === storeCategory)?.id
    const brandId = storeBrands.find((brand) => brand.name === storeBrand)?.id
    const sort = storeSort === 'low' ? 'price_asc' : storeSort === 'high' ? 'price_desc' : storeSort as 'featured' | 'popular'
    listStoreProducts({ categoryId, brandId, q: storeQuery.trim(), sort }).then((products) => {
      if (active) setStoreProducts(products)
    }).catch((error: unknown) => {
      if (active) setStoreError(apiErrorMessage(error))
    }).finally(() => {
      if (active) setStoreLoading(false)
    })
    return () => { active = false }
  }, [page, adminPage, storeFiltersReady, storeCategories, storeBrands, storeCategory, storeBrand, storeQuery, storeSort])

  useEffect(() => {
    if (page !== 'store' || adminPage !== 'p' || !routeId) return
    let active = true
    setStoreDetailLoading(true)
    setStoreDetailError('')
    setStoreProduct(null)
    getStoreProduct(routeId).then((product) => {
      if (active) setStoreProduct(product)
    }).catch((error: unknown) => {
      if (active) setStoreDetailError(apiErrorMessage(error))
    }).finally(() => {
      if (active) setStoreDetailLoading(false)
    })
    return () => { active = false }
  }, [page, adminPage, routeId])

  useEffect(() => {
    document.body.classList.toggle('noscroll', modalOpen)
    return () => document.body.classList.remove('noscroll')
  }, [modalOpen])

  useEffect(() => {
    if (!modalOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModal(null)
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [modalOpen])

  useEffect(() => { scanModeRef.current = scanMode }, [scanMode])
  useEffect(() => { scanQtyRef.current = scanQty }, [scanQty])
  useEffect(() => {
    if (!scanFlash) return
    const timer = window.setTimeout(() => setScanFlash(null), 420)
    return () => window.clearTimeout(timer)
  }, [scanFlash])
  useEffect(() => {
    if (user?.role === 'sales') {
      setScanMode('out')
      setDecreaseReason('Sale')
    }
  }, [user])

  const notify = (message: string, kind: ToastMessage['kind'] = '') => {
    const id = Date.now() + Math.random()
    setToasts((current) => [...current, { id, message, kind }])
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 2800)
  }

  const syncAfterWrite = async () => {
    const refreshed = await refreshInventory()
    if (!refreshed) {
      notify('The change reached the API, but inventory refresh failed. Use Retry to reload.', 'bad')
      return false
    }
    if (page === 'admin' && adminPage === 'dashboard') {
      try {
        setDashboard(await getDashboard())
        setDashboardError('')
      } catch (error) {
        setDashboardError(apiErrorMessage(error))
      }
    }
    return true
  }

  const handleScan = async (rawCode: string, mode = scanMode, qty = scanQty) => {
    const code = rawCode.trim()
    if (!code) return

    const now = Date.now()
    const previous = lastScanAttemptRef.current
    if (previous?.barcode === code && now - previous.at < 300) return
    lastScanAttemptRef.current = { barcode: code, at: now }

    const scanSession = scanSessionRef.current
    setScanLoading(true)
    setScanFlash(null)
    try {
      const entry = await scanInventory(code, mode, qty)
      if (scanSession !== scanSessionRef.current) return
      setLastScan(entry)
      setScanLoading(false)
      setScanFlash('success')
      playScanBeep(true)
      const logEntry: ScanLog = {
        id: `${entry.ts}-${Math.random()}`,
        ts: entry.ts,
        barcode: entry.barcode,
        productName: entry.name,
        mode: entry.mode,
        qty: entry.qty,
        stock: entry.stock,
        status: 'success',
      }
      setScanLog((current) => [logEntry, ...current].slice(0, 40))
      if (mode !== 'lookup' && !await syncAfterWrite()) return
      notify(mode === 'lookup'
        ? `${entry.name} · ${entry.stock} in stock`
        : `${entry.name}: ${entry.before} → ${entry.after}`, 'ok')
    } catch (error) {
      if (scanSession !== scanSessionRef.current) return
      const message = error instanceof ApiError && error.status === 404
        ? `No product found for ${code}`
        : error instanceof ApiError && [400, 409].includes(error.status) && /insufficient|not enough/i.test(error.message)
          ? 'Insufficient stock'
          : apiErrorMessage(error)
      const ts = Date.now()
      setLastScan({ barcode: code, error: message })
      setScanFlash('error')
      playScanBeep(false)
      const logEntry: ScanLog = {
        id: `${ts}-${Math.random()}`,
        ts,
        barcode: code,
        productName: error instanceof ApiError && error.status === 404 ? 'Unknown product' : 'Scan failed',
        mode,
        qty,
        stock: null,
        status: 'failed',
        message,
      }
      setScanLog((current) => [logEntry, ...current].slice(0, 40))
      notify(message, 'bad')
    } finally {
      setScanLoading(false)
      setScanCode('')
      window.requestAnimationFrame(() => scanInputRef.current?.focus())
    }
  }

  useBarcodeScanner({
    onScan: (code) => {
      if (!session || page !== 'admin' || modalOpen) return
      void handleScan(code, scanModeRef.current, scanQtyRef.current)
    },
  })

  const allVariants = useMemo(
    () => inventory.inventoryRows || inventory.products.flatMap((product) => product.variants.map((variant) => ({ product, variant }))),
    [inventory.inventoryRows, inventory.products],
  )

  const closeModal = () => setModal(null)
  const openNewProduct = () => setModal({ type: 'product', product: null })
  const openLabels = async (product: Product) => {
    setModal({ type: 'labels', product })
    setLabels([])
    setLabelsError('')
    setLabelsLoading(true)
    try {
      if (!product.apiId) throw new Error('This product is missing its API identifier.')
      setLabels(await getProductLabels(product.apiId))
    } catch (error) {
      setLabelsError(apiErrorMessage(error))
    } finally {
      setLabelsLoading(false)
    }
  }

  const saveProduct = async (draft: ProductDraft) => {
    if (!draft.name.trim()) return notify('Please enter a product name.', 'bad')
    if (!(draft.price > 0)) return notify('Price must be greater than 0.', 'bad')
    if (!draft.variants.length) return notify('Add at least one variant.', 'bad')

    const combinations = new Set<string>()
    for (const variant of draft.variants) {
      const combination = [variant.size, variant.color, variant.material].join('|')
      if (combinations.has(combination)) return notify(`Duplicate variant: ${labelVariant(variant)}`, 'bad')
      combinations.add(combination)
    }

    const usedCodes = new Set<string>()
    for (const variant of draft.variants) {
      const code = variant.barcode.trim()
      if (!code) continue
      if (usedCodes.has(code.toLowerCase())) return notify(`Barcode ${code} is used twice in this product.`, 'bad')
      usedCodes.add(code.toLowerCase())
      const existing = inventory.products.flatMap((item) => item.variants.map((itemVariant) => ({ product: item, variant: itemVariant })))
        .find(({ variant: itemVariant }) => itemVariant.barcode.toLowerCase() === code.toLowerCase())
      if (existing && existing.variant.id !== variant.id) return notify(`Barcode ${code} already belongs to ${existing.product.name}.`, 'bad')
      variant.barcode = code
    }

    try {
      const payload: Product = { ...draft, id: draft.id || '', name: draft.name.trim() }
      const saved = await saveProductApi(payload, inventory.masters)
      const refreshed = await syncAfterWrite()
      closeModal()
      if (refreshed) notify(`Saved “${saved.name}”`, 'ok')
    } catch (error) {
      notify(apiErrorMessage(error), 'bad')
    }
  }

  const deleteProduct = async (product: Product) => {
    if (!window.confirm(`Delete “${product.name}” and all its variants?`)) return
    try {
      if (!product.apiId) throw new Error('This product is missing its API identifier.')
      await deleteProductApi(product.apiId)
      if (await syncAfterWrite()) notify('Product deleted', 'ok')
    } catch (error) {
      notify(apiErrorMessage(error), 'bad')
    }
  }

  const saveStockCount = async (variant: Variant, value: string) => {
    const target = Math.max(0, Number.parseInt(value, 10) || 0)
    if (target === variant.stock) return
    try {
      if (!variant.apiId) throw new Error('This variant is missing its API identifier.')
      await setInventoryStock(variant.apiId, target)
      if (await syncAfterWrite()) notify('Stock count updated', 'ok')
    } catch (error) {
      notify(apiErrorMessage(error), 'bad')
    }
  }

  const changeStock = async (variant: Variant, delta: number, reason: StockMove['reason']) => {
    try {
      if (reason === 'Sale') await adjustInventory(variant.barcode, delta, 'sale')
      else if (reason === 'Stock In') await adjustInventory(variant.barcode, delta, 'stock_in')
      else if (reason === 'Damaged') await adjustInventory(variant.barcode, delta, 'damaged')
      else await adjustInventory(variant.barcode, delta, 'adjustment')
      if (await syncAfterWrite()) notify('Inventory updated', 'ok')
    } catch (error) {
      notify(apiErrorMessage(error), 'bad')
    }
  }

  const getMasterList = (key: string): string[] => {
    if (key.startsWith('sub:')) return inventory.masters.subcategories[key.slice(4)] || []
    if (key.startsWith('size:')) return inventory.masters.sizeSystems[key.slice(5)] || []
    return inventory.masters[key as keyof typeof inventory.masters] as string[]
  }

  const submitMaster = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const key = event.currentTarget.dataset.key || ''
    const value = masterInputs[key]?.trim()
    if (!key || !value) return
    const list = getMasterList(key)
    if (list.some((item) => item.toLowerCase() === value.toLowerCase())) return notify('Already exists', 'bad')
    const kind = key === 'types' ? 'categories'
      : key === 'brands' ? 'brands'
        : key === 'colors' ? 'colors'
          : key === 'materials' ? 'materials'
            : key.startsWith('sub:') ? 'sub-categories' : 'sizes'
    try {
      await createMaster(kind, value, inventory.masters, key)
      const refreshed = await syncAfterWrite()
      setMasterInputs((current) => ({ ...current, [key]: '' }))
      if (refreshed) notify(`Added “${value}”`, 'ok')
    } catch (error) {
      notify(apiErrorMessage(error), 'bad')
    }
  }

  const removeMaster = async (key: string, value: string) => {
    const ids = inventory.masters.ids
    const id = key === 'types' ? ids?.categories[value]
      : key === 'brands' ? ids?.brands[value]
        : key === 'colors' ? ids?.colors[value]
          : key === 'materials' ? ids?.materials[value]
            : key.startsWith('sub:') ? ids?.subcategories[key.slice(4)]?.[value]
              : ids?.sizes[key.slice(5)]?.[value]
    const kind = key === 'types' ? 'categories'
      : key === 'brands' ? 'brands'
        : key === 'colors' ? 'colors'
          : key === 'materials' ? 'materials'
            : key.startsWith('sub:') ? 'sub-categories' : 'sizes'
    if (!id) return notify(`Could not find the API identifier for “${value}”. Refresh and try again.`, 'bad')
    try {
      await deleteMasterApi(kind, id)
      if (await syncAfterWrite()) notify(`Removed “${value}”`, 'ok')
    } catch (error) {
      notify(apiErrorMessage(error), 'bad')
    }
  }

  const StoreHeader = ({ active = storeCategory }: { active?: string }) => (
    <header className="store-head"><div className="in">
      <a href="#/store" className="brand" onClick={() => setStoreCategory('All')}><div className="logo-mark">JK</div><b>{STORE_NAME}</b></a>
      <nav className="store-nav">{['All', ...storeCategories.map((category) => category.name)].map((type) => (
        <a key={type} href="#/store" className={active === type ? 'active' : ''} onClick={() => setStoreCategory(type)}>{type === 'All' ? 'All products' : type}</a>
      ))}</nav>
      <div className="grow" /><span className="bag">Bag ({bag})</span><a className="btn sm" href="#/login">Admin</a>
    </div></header>
  )

  const renderStore = () => (
    <>
      <StoreHeader />
      <main className="store">
        <section className="hero"><h1>{storeCategory === 'All' ? 'New season, every day' : storeCategory}</h1><p className="muted">Sarees, shirts, t-shirts and pants from the brands you love.</p></section>
        <div className="store-tools">
          <div className="chips">{['All', ...storeCategories.map((category) => category.name)].map((type) => <button key={type} className={`chip ${storeCategory === type ? 'active' : ''}`} onClick={() => setStoreCategory(type)}>{type}</button>)}</div>
          <div className="tools-right">
            <input aria-label="Search products" placeholder="Search products" value={storeQuery} onChange={(event) => setStoreQuery(event.target.value)} />
            <select aria-label="Filter by brand" value={storeBrand} onChange={(event) => setStoreBrand(event.target.value)}>
              {['All', ...storeBrands.map((brand) => brand.name)].map((item) => <option key={item} value={item}>{item === 'All' ? 'All brands' : item}</option>)}
            </select>
            <select aria-label="Sort products" value={storeSort} onChange={(event) => setStoreSort(event.target.value)}>
              <option value="featured">Featured</option><option value="popular">Most popular</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option>
            </select>
          </div>
        </div>
        {storeError ? <div className="scan-err">{storeError}</div> : null}
        <div className="pgrid">{storeLoading ? <div className="empty" style={{ gridColumn: '1 / -1' }}>Loading products…</div>
          : storeProducts.length ? storeProducts.map((product) => <ProductCard key={product.id} product={product} onOpen={(item) => { window.location.hash = `#/store/p/${item.id}` }} />)
            : <div className="empty" style={{ gridColumn: '1 / -1' }}>No products match your filters.</div>}</div>
      </main>
      <footer className="store-foot">© {new Date().getFullYear()} {STORE_NAME}</footer>
    </>
  )

  const renderDetail = (productId: string) => {
    const product = storeProduct
    if (storeDetailLoading) return <><StoreHeader /><main className="store"><div className="empty">Loading product…</div></main></>
    if (storeDetailError) return <><StoreHeader /><main className="store"><div className="scan-err">{storeDetailError}</div><a href="#/store">Back to store</a></main></>
    if (!product || product.id !== productId) return <><StoreHeader /><main className="store"><div className="empty">Product not found. <a href="#/store">Back to store</a></div></main></>
    const active = selection[product.id]
    const initial = product.variants.find((variant) => variant.stock > 0) || product.variants[0]
    const selectedVariant = product.variants.find((variant) => variant.color === active?.color && variant.size === active?.size && variant.material === active?.material) || initial
    if (!selectedVariant) return null
    const colors = [...new Set(product.variants.map((variant) => variant.color))]
    const sizes = [...new Set(product.variants.map((variant) => variant.size))]
    const materials = [...new Set(product.variants.map((variant) => variant.material))]
    const related = product.relatedProducts || []
    const choose = (key: keyof DetailSelection, value: string) => {
      const next = { color: selectedVariant.color, size: selectedVariant.size, material: selectedVariant.material, [key]: value }
      const exact = product.variants.find((variant) => variant.color === next.color && variant.size === next.size && variant.material === next.material)
      const fallback = product.variants.find((variant) => variant[key] === value && (key === 'color' || variant.color === selectedVariant.color))
        || product.variants.find((variant) => variant[key] === value)
      const variant = exact || fallback
      if (variant) setSelection((current) => ({ ...current, [product.id]: { color: variant.color, size: variant.size, material: variant.material } }))
      setQuantity(1)
    }
    return (
      <>
        <StoreHeader active={product.type} />
        <main className="store">
          <nav className="crumbs"><a href="#/store" onClick={() => setStoreCategory('All')}>Store</a> / <a href="#/store" onClick={() => setStoreCategory(product.type)}>{product.type}</a> / {product.name}</nav>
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
              <div className="buy"><div className="stepper"><button aria-label="Less" onClick={() => setQuantity((value) => Math.max(1, value - 1))}>−</button><input value={quantity} readOnly aria-label="Quantity" /><button aria-label="More" onClick={() => setQuantity((value) => Math.min(selectedVariant.stock, value + 1))}>+</button></div>
                <button className="btn primary lg" disabled={selectedVariant.stock === 0} onClick={() => { setBag((value) => value + quantity); notify(`Added ${quantity} × ${product.name} (${labelVariant(selectedVariant)}) to bag`, 'ok') }}>Add to bag</button></div>
              <p>{product.desc}</p>
              <table className="specs"><tbody><tr><th>Product type</th><td>{product.type}</td></tr><tr><th>Brand</th><td>{product.brand}</td></tr>
                <tr><th>Sub category</th><td>{product.sub}</td></tr><tr><th>Size</th><td>{selectedVariant.size} <span className="muted small">({product.sizeSystem})</span></td></tr>
                <tr><th>Material</th><td>{selectedVariant.material}</td></tr><tr><th>SKU / Barcode</th><td><code>{selectedVariant.barcode}</code></td></tr></tbody></table>
            </div>
          </div>
          <h2>You may also like</h2><div className="pgrid">{related.map((item) => <ProductCard key={item.id} product={item} onOpen={(next) => { window.location.hash = `#/store/p/${next.id}` }} />)}</div>
        </main>
        <footer className="store-foot">© {new Date().getFullYear()} {STORE_NAME}</footer>
      </>
    )
  }

  const renderLogin = () => (
    <div className="login-wrap"><div className="card login">
      <div className="brand"><div className="logo-mark">JK</div><div><b>{STORE_NAME}</b><div className="muted small">Inventory Admin Panel</div></div></div>
      <h2>Sign in</h2>
      <form onSubmit={async (event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const email = String(data.get('email')).trim().toLowerCase()
        setLoginLoading(true)
        setLoginError('')
        try {
          const response = await apiRequest<{ token: string; user: ApiUser }>('/auth/login', {
            method: 'POST',
            body: { email, password: String(data.get('password')) },
            authenticated: false,
          })
          setAuthToken(response.token)
          setUser(response.user)
          setSession(true)
          window.location.hash = '#/admin/dashboard'
        } catch (error) {
          setLoginError(apiErrorMessage(error))
        } finally {
          setLoginLoading(false)
        }
      }}>
        <label>Email<input type="email" name="email" required placeholder="you@store.com" autoComplete="username" /></label>
        <label>Password<input type="password" name="password" required placeholder="••••••••" autoComplete="current-password" /></label>
        <button className="btn primary block" disabled={loginLoading}>{loginLoading ? 'Signing in…' : 'Sign in'}</button><div className="err">{loginError}</div>
      </form>
      <div className="hint">Demo login — <b>admin@jkcs.local</b> / <b>Admin@123</b></div>
      <a href="#/store">→ Visit the customer store</a>
    </div></div>
  )

  const renderDashboard = () => {
    if (!dashboard) return <div className={dashboardError ? 'scan-err' : 'empty'}>{dashboardError || 'Loading dashboard…'}</div>
    const report = dashboard
    const tiles = [
      ['Products', report.tiles.products, `${report.tiles.variants} variants / barcodes`, ''],
      ['Units in stock', report.tiles.units.toLocaleString('en-IN'), 'across all categories', ''],
      ['Stock value', money(report.tiles.stockValue), 'at selling price', ''],
      ['Units sold', report.tiles.unitsSold.toLocaleString('en-IN'), 'lifetime', ''],
      ['Revenue', money(report.tiles.revenue), 'lifetime', ''],
      ['Low stock', report.tiles.lowStock, 'variants at / below alert', 'warn'],
      ['Out of stock', report.tiles.outOfStock, 'variants', 'bad'],
    ]
    const maxStock = Math.max(1, ...report.stockByCategory.map((item) => item.units))
    const maxRevenue = Math.max(1, ...report.revenueByCategory.map((item) => item.revenue))
    const maxBrandRevenue = Math.max(1, ...report.revenueByBrand.map((item) => item.revenue))
    const maxDailyRevenue = Math.max(1, ...report.sales.days.map((item) => item.revenue))
    const maxSold = Math.max(1, ...report.topProducts.map((item) => item.unitsSold))
    const reasonLabel = (reason: string) => reason === 'stock_in' || reason === 'opening' ? 'Stock In'
      : reason === 'sale' ? 'Sale' : reason === 'return' ? 'Return'
        : reason === 'damaged' ? 'Damaged' : 'Adjustment'
    return (
      <>
        {dashboardError ? <div className="scan-err">{dashboardError} <button className="btn sm" onClick={async () => {
          try {
            setDashboard(await getDashboard())
            setDashboardError('')
          } catch (error) {
            setDashboardError(apiErrorMessage(error))
          }
        }}>Retry</button></div> : null}
        <div className="tiles">{tiles.map(([title, number, note, style]) => <div key={title} className={`tile ${style}`}><div className="label">{title}</div><div className="value">{number}</div><div className="muted small">{note}</div></div>)}</div>
        <div className="grid2">
          <div className="card"><h3>Sales — last 7 days <span className="muted small">· {money(report.sales.totalRevenue)}</span></h3>
            <div className="vbars">{report.sales.days.map((item) => <div className="col" key={item.date} title={`${money(item.revenue)} · ${item.units} units`}>
              <span className="small muted">{item.units}</span><div className="bar" style={{ height: `${Math.max(2, Math.round(item.revenue / maxDailyRevenue * 120))}px` }} />
              <span className="small">{new Date(`${item.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short' })}</span>
            </div>)}</div><div className="muted small" style={{ marginTop: 6 }}>Bar height = revenue · number = units sold</div>
          </div>
          <div className="card"><h3>Stock by category</h3>{report.stockByCategory.map((item) => <div className="hbar" key={`stock-${item.name}`}><span>{item.name}</span><div className="track"><div className="fill" style={{ width: `${Math.max(2, item.units / maxStock * 100)}%` }} /></div><span className="hv">{item.units} units</span></div>)}
            <h3 style={{ marginTop: 20 }}>Revenue by category</h3>{report.revenueByCategory.map((item) => <div className="hbar" key={`revenue-${item.id}`}><span>{item.name}</span><div className="track"><div className="fill alt" style={{ width: `${Math.max(2, item.revenue / maxRevenue * 100)}%` }} /></div><span className="hv">{money(item.revenue)}</span></div>)}
          </div>
          <div className="card"><h3>Most selling products</h3><ul className="list">{report.topProducts.map((product, index) => {
            return <li key={product.productId}><span className="rank-n">{index + 1}</span><div className="grow"><b>{product.name}</b><div className="muted small">{product.brand || '—'} · {money(product.revenue)}</div><div className="track"><div className="fill" style={{ width: `${product.unitsSold / maxSold * 100}%` }} /></div></div><span className="num"><b>{product.unitsSold}</b> <span className="muted small">sold</span></span></li>
          })}</ul></div>
          <div className="card"><h3>Low stock alerts</h3>{report.lowStock.length ? <ul className="list">{report.lowStock.map((item) => <li key={item.variantId}>
            <div className="thumb"><ProductIllustration type={item.category || ''} color={item.label.split(' / ')[1] || 'Blue'} /></div><div className="grow"><b>{item.name}</b><div className="muted small">{item.label} · {item.barcode}</div></div>
            <span className={`pill ${item.stockQty === 0 ? 'bad' : 'warn'}`}>{item.stockQty === 0 ? 'Out' : `${item.stockQty} left`}</span>
          </li>)}</ul> : <div className="empty">All good — nothing is running low.</div>}<div style={{ marginTop: 8 }}><a href="#/admin/inventory" className="small">Open inventory →</a></div></div>
          <div className="card"><h3>Revenue by brand</h3>{report.revenueByBrand.map((item) => <div className="hbar" key={item.id}><span>{item.name}</span><div className="track"><div className="fill alt" style={{ width: `${Math.max(2, item.revenue / maxBrandRevenue * 100)}%` }} /></div><span className="hv">{money(item.revenue)}</span></div>)}</div>
          <div className="card"><h3>Recent stock movements</h3><div className="table-wrap"><table><tbody>{report.recentMovements.map((move) => <tr key={move.id}>
            <td><b>{move.name}</b><div className="muted small">{move.label} · {move.barcode} · {getAge(Date.parse(move.createdAt))}</div></td><td><span className={`pill ${move.reason === 'sale' ? 'warn' : move.reason === 'stock_in' || move.reason === 'opening' ? 'ok' : move.reason === 'damaged' ? 'bad' : 'acc'}`}>{reasonLabel(move.reason)}</span></td>
            <td className={`num ${move.qtyChange > 0 ? 'pos' : 'neg'}`}>{move.qtyChange > 0 ? '+' : ''}{move.qtyChange}</td>
          </tr>)}</tbody></table></div></div>
        </div>
      </>
    )
  }

  const renderProducts = () => {
    const query = productQuery.trim().toLowerCase()
    const products = inventory.products.filter((product) => (productType === 'All' || product.type === productType)
      && (!query || [product.name, product.brand, product.sub, product.type, ...product.variants.map((variant) => variant.barcode)].join(' ').toLowerCase().includes(query)))
    return <div className="card"><div className="toolbar">
      <input placeholder="Search name, brand, sub category or barcode…" value={productQuery} onChange={(event) => setProductQuery(event.target.value)} />
      <select value={productType} onChange={(event) => setProductType(event.target.value)}>{['All', ...inventory.masters.types].map((type) => <option key={type}>{type}</option>)}</select>
      {canManage ? <button className="btn primary" onClick={openNewProduct}>+ Add product</button> : null}
    </div>
      <div className="table-wrap"><table><thead><tr><th>Product</th><th>Type</th><th>Brand</th><th>Sizes</th><th>Variants</th><th className="num">Price</th><th className="num">Stock</th><th /></tr></thead><tbody>
        {products.length ? products.map((product) => <tr key={product.id}>
          <td><div className="pcell"><div className="thumb"><ProductIllustration type={product.type} color={product.variants[0]?.color || 'Blue'} /></div><div><b>{product.name}</b><div className="muted small">{product.sub}</div></div></div></td>
          <td>{product.type}</td><td>{product.brand}</td><td>{product.sizeSystem}<div className="muted small">{[...new Set(product.variants.map((variant) => variant.size))].join(', ')}</div></td>
          <td><span className="dots">{[...new Set(product.variants.map((variant) => variant.color))].map((color) => <span className="dot" key={color} title={color} style={{ background: colorFor(color) }} />)}</span><div className="muted small">{[...new Set(product.variants.map((variant) => variant.material))].join(', ')}</div></td>
          <td className="num">{money(product.price)}</td><td className="num">{totalStock(product)}<div className="muted small">{product.variants.length} barcodes</div></td>
          <td className="actions">{canManage ? <button className="btn sm" onClick={() => setModal({ type: 'product', product })}>Edit</button> : null}<button className="btn sm" onClick={() => void openLabels(product)}>Barcodes</button>{canManage ? <button className="btn sm danger" onClick={() => void deleteProduct(product)}>Delete</button> : null}</td>
        </tr>) : <tr><td colSpan={8} className="empty">No products found</td></tr>}
      </tbody></table></div>
    </div>
  }

  const inventoryRows = allVariants.filter(({ product, variant }) =>
    (inventoryType === 'All' || product.type === inventoryType)
    && (inventoryFilter === 'all' || (inventoryFilter === 'low' && isLow(product, variant)) || (inventoryFilter === 'out' && variant.stock === 0))
    && `${product.name} ${product.brand} ${variant.barcode} ${labelVariant(variant)}`.toLowerCase().includes(inventoryQuery.trim().toLowerCase()))

  const renderInventory = () => {
    const types = ['All', ...inventory.masters.types]
    return <><div className="tiles">{types.map((type) => {
      const variants = type === 'All' ? allVariants : allVariants.filter(({ product }) => product.type === type)
      const report = inventory.summary?.find((item) => item.name === type)
      const lowCount = report?.lowCount ?? variants.filter(({ product, variant }) => isLow(product, variant)).length
      return <button key={type} className={`tile tile-btn ${inventoryType === type ? 'active' : ''}`} onClick={() => setInventoryType(type)}>
        <div className="label">{type === 'All' ? 'All products' : type}</div><div className="value">{report?.units ?? variants.reduce((sum, item) => sum + item.variant.stock, 0)}</div>
        <div className="muted small">{report?.skus ?? variants.length} SKUs · <span className={lowCount ? 'warn-t' : ''}>{lowCount} low</span></div>
      </button>
    })}</div><div className="grid-main">
      <div className="card"><div className="toolbar">
        <input placeholder="Search product, variant or barcode…" value={inventoryQuery} onChange={(event) => setInventoryQuery(event.target.value)} />
        <select value={inventoryFilter} onChange={(event) => setInventoryFilter(event.target.value)}><option value="all">All stock</option><option value="low">Low stock only</option><option value="out">Out of stock</option></select>
        {canManage ? <label className="inline">“−” records as <select value={decreaseReason} onChange={(event) => setDecreaseReason(event.target.value as StockMove['reason'])}><option>Sale</option><option>Damaged</option><option>Adjustment</option></select></label> : null}
      </div>
        <div className="table-wrap"><table><thead><tr><th>Product</th><th>Variant</th><th>Barcode</th><th className="num">Sold</th><th>Stock</th><th>Status</th></tr></thead><tbody>
          {inventoryRows.length ? inventoryRows.map(({ product, variant }) => <tr key={variant.id}>
            <td><b>{product.name}</b><div className="muted small">{product.brand} · {product.type}</div></td><td>{labelVariant(variant)}</td><td><code>{variant.barcode}</code></td><td className="num">{variant.sold}</td>
            <td>{canManage ? <div className="stepper"><button aria-label="Decrease stock" onClick={() => void changeStock(variant, -1, decreaseReason)}>−</button><StockCountInput stock={variant.stock} onCommit={(value) => void saveStockCount(variant, value)} /><button aria-label="Increase stock" onClick={() => void changeStock(variant, 1, 'Stock In')}>+</button></div>
              : <div className="stepper"><button aria-label="Record one sale" onClick={() => void changeStock(variant, -1, 'Sale')}>−</button><span>{variant.stock}</span></div>}</td>
            <td><StatusPill product={product} variant={variant} /></td>
          </tr>) : <tr><td colSpan={6} className="empty">Nothing matches</td></tr>}
        </tbody></table></div>
      </div>
      <div className="stack"><div className="card"><h3>Low stock list</h3>{inventory.lowStock?.length ? <ul className="list">{inventory.lowStock.map((item) => <li key={item.variantId}>
        <div className="thumb"><ProductIllustration type={item.category || ''} color={item.label.split(' / ')[1] || 'Blue'} /></div><div className="grow"><b>{item.name}</b><div className="muted small">{item.label} · {item.barcode}</div></div>
        <span className={`pill ${item.stockQty === 0 ? 'bad' : 'warn'}`}>{item.stockQty === 0 ? 'Out' : `${item.stockQty} left`}</span>
      </li>)}</ul> : <div className="empty">All stock levels are healthy.</div>}</div><div className="card"><h3>Most selling</h3><ul className="list">{(inventory.topSelling || []).map((product, index) => <li key={product.productId}><span className="rank-n">{index + 1}</span><div className="grow"><b>{product.name}</b><div className="muted small">{product.brand || '—'} · {money(product.revenue)}</div></div><b>{product.unitsSold} <span className="muted small">sold</span></b></li>)}</ul></div></div>
    </div></>
  }

  const renderScan = () => {
    const modes: Array<[Mode, string, string]> = [
      ['in', 'Stock In', '+ adds to stock (new arrivals)'],
      ['out', 'Sale / Stock Out', '− removes & counts as sold'],
      ['lookup', 'Lookup', 'only shows details'],
    ]
    const visibleModes = canManage ? modes : modes.filter(([mode]) => mode !== 'in')
    const samples = allVariants.filter((_, index) => index % 4 === 0).slice(0, 8)
    return <div className="grid-main"><div className="stack">
      <div className="card"><div className="seg">{visibleModes.map(([mode, title, description]) => <button key={mode} className={`seg-btn m-${mode} ${scanMode === mode ? 'active' : ''}`} onClick={() => setScanMode(mode)}><b>{title}</b><span>{description}</span></button>)}</div>
        <form className="scan-row" onSubmit={(event) => { event.preventDefault(); void handleScan(scanCode) }}>
          <input ref={scanInputRef} className="scan-input" value={scanCode} onChange={(event) => setScanCode(event.target.value)} placeholder="Scan barcode or type code + Enter" autoComplete="off" autoFocus />
          <label className="inline">Qty <input type="number" min="1" value={scanQty} onChange={(event) => setScanQty(Math.max(1, Number.parseInt(event.target.value, 10) || 1))} style={{ width: 72 }} /></label>
          <button className="btn primary" disabled={scanLoading}>{scanLoading ? 'Scanning…' : 'Apply'}</button>
        </form>
        <div className="muted small">Scan with the focused input, or use a fast scanner anywhere in the admin area when no input is focused.</div>
      </div>
      <div className={`card scan-result-card${scanFlash ? ` flash-${scanFlash}` : ''}`} aria-live="polite">
        {scanLoading ? <div className="empty"><span className="scan-spinner" aria-hidden="true" />Looking up barcode…</div>
          : !lastScan ? <div className="empty">Waiting for a scan…</div>
            : 'error' in lastScan ? <div className="scan-err" role="alert">{lastScan.error}<div><code>{lastScan.barcode}</code></div></div> : (
              <div className="scan-hit"><div className="thumb lg"><ProductIllustration type={lastScan.product.type} color={lastScan.variant.color} /></div>
                <div className="grow"><span className={`pill ${lastScan.mode === 'in' ? 'ok' : lastScan.mode === 'out' ? 'warn' : 'acc'}`}>{lastScan.mode === 'in' ? `+${lastScan.qty} added to stock` : lastScan.mode === 'out' ? `−${lastScan.qty} sold` : 'Lookup'}</span>
                  <h2>{lastScan.name}</h2><div className="muted">{lastScan.product.brand} · {lastScan.product.type} · {lastScan.product.sub}</div>
                  <div>{lastScan.size || 'Variant details unavailable'} · <b>{money(lastScan.price)}</b></div>
                  <div className="stock-change"><span className="muted">{lastScan.before}</span><span>→</span><b>{lastScan.stock}</b><span className="muted small">in stock</span><StatusPill product={lastScan.product} variant={lastScan.variant} /></div>
                  <div className="scan-count"><b>Current stock:</b> {lastScan.stock} {lastScan.stock === 1 ? 'unit' : 'units'}</div>
                </div><code>{lastScan.barcode}</code>
              </div>
            )}
      </div>
      <div className="card"><h3>No scanner? Simulate a scan</h3><div className="chips">{samples.map(({ product, variant }) => <button key={variant.id} className="chip" onClick={() => handleScan(variant.barcode)}><code>{variant.barcode}</code> <span className="small muted">{product.name} · {variant.size}</span></button>)}</div></div>
    </div>
      <div className="card"><div className="scan-log-head"><h3>Scans this session</h3><button className="btn sm" onClick={() => setScanLog([])} disabled={!scanLog.length}>Clear</button></div>{scanLog.length ? <ul className="list">{scanLog.map((entry) => <li key={entry.id}>
        <div className="grow"><b>{entry.productName}</b><div className="muted small"><code>{entry.barcode}</code> · {new Date(entry.ts).toLocaleTimeString('en-IN')}</div></div>
        <span className={`pill ${entry.status === 'success' ? 'ok' : 'bad'}`}>{entry.status === 'success' ? 'Success' : entry.message || 'Failed'}</span>
        <span className="muted small">{entry.mode === 'in' ? `+${entry.qty}` : entry.mode === 'out' ? `−${entry.qty}` : 'lookup'}{entry.stock === null ? '' : ` · ${entry.stock} in stock`}</span>
      </li>)}</ul> : <div className="empty">No scans yet</div>}</div>
    </div>
  }

  const masterBox = (title: string, key: string, list: string[]) => <div className="card" key={key}><h3>{title}</h3><div className="chips">
    {list.length ? list.map((value, index) => <span className="tag" key={`${value}-${index}`}>{key === 'colors' ? <span className="dot" style={{ background: colorFor(value) }} /> : null}{value}
      {canManage ? <button aria-label={`Remove ${value}`} onClick={() => void removeMaster(key, value)}>×</button> : null}</span>) : <span className="muted small">None yet</span>}
  </div>{canManage ? <form className="m-add" data-key={key} onSubmit={submitMaster}><input placeholder="Add new…" value={masterInputs[key] || ''} onChange={(event) => setMasterInputs((current) => ({ ...current, [key]: event.target.value }))} /><button className="btn sm">Add</button></form> : null}</div>

  const renderMasters = () => <><div className="mgrid">
    {masterBox('Product types', 'types', inventory.masters.types)}
    {masterBox('Product brands', 'brands', inventory.masters.brands)}
    {inventory.masters.types.map((type) => masterBox(`Sub categories — ${type}`, `sub:${type}`, inventory.masters.subcategories[type] || []))}
    {Object.entries(inventory.masters.sizeSystems).map(([system, sizes]) => masterBox(`Sizes — ${system}`, `size:${system}`, sizes))}
    {masterBox('Variant: Colours', 'colors', inventory.masters.colors)}
    {masterBox('Variant: Materials', 'materials', inventory.masters.materials)}
  </div></>

  const title = routes.find(([key]) => key === adminPage)?.[1] || 'Dashboard'
  const adminContent = adminPage === 'products' ? renderProducts()
    : adminPage === 'inventory' ? renderInventory()
      : adminPage === 'scan' ? renderScan()
        : adminPage === 'masters' ? renderMasters() : renderDashboard()

  return (
    <>
      <div id="app">
        {page === 'store' ? (adminPage === 'p' && routeId ? renderDetail(routeId) : renderStore()) : page === 'admin' && session ? (
          <div className="admin">
            <AdminSidebar page={adminPage} scanMode={scanMode} onLogout={() => {
              scanSessionRef.current += 1
              clearAuthToken()
              setUser(null)
              setSession(false)
              setLastScan(null)
              setScanLog([])
              setScanLoading(false)
              setScanFlash(null)
              lastScanAttemptRef.current = null
              window.location.hash = '#/login'
            }} />
            <main className="main"><div className="topbar"><div><h1>{title}</h1><div className="muted">{adminPage === 'dashboard' ? 'Overall analytics for products, stock and sales' : 'Manage products, stock and store lookup values'}</div></div>
              {adminPage === 'dashboard' ? <div><a className="btn" href="#/admin/scan">Scan barcode</a> {canManage ? <button className="btn primary" onClick={openNewProduct}>+ Add product</button> : null}</div> : null}
            </div>{inventoryError ? <div className="scan-err">{inventoryError} <button className="btn sm" onClick={() => void refreshInventory()}>Retry</button></div> : null}
              {inventoryLoading && !inventory.products.length ? <div className="empty">Loading inventory…</div> : adminContent}</main>
          </div>
        ) : renderLogin()}
      </div>
      <div id="toasts" aria-live="polite">{toasts.map((toast) => <div key={toast.id} className={`toast ${toast.kind}`}>{toast.message}</div>)}</div>
      {modal?.type === 'product' ? <ProductEditorModal product={modal.product} masters={inventory.masters} onClose={closeModal} onSave={saveProduct} /> : null}
      {modal?.type === 'labels' ? <BarcodeLabelsModal product={modal.product} labels={labels} loading={labelsLoading} error={labelsError} onClose={closeModal} /> : null}
    </>
  )
}

export default App
