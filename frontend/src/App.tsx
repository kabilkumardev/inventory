import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import AdminSidebar from './components/AdminSidebar'
import type { StoreDetailSelection } from './components/store/StoreProductDetail'
import useBarcodeScanner from './hooks/useBarcodeScanner'
import useInventory from './hooks/useInventory'
import type { Mode, Product, ScanLog, ScanResult, StockMove, Variant } from './types/inventory'
import type { ProductDraft } from './types/productDraft'
import { labelVariant } from './utils/inventory'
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

const BarcodeLabelsModal = lazy(() => import('./components/BarcodeLabelsModal'))
const ProductEditorModal = lazy(() => import('./components/ProductEditorModal'))
const AdminDashboardPage = lazy(() => import('./components/admin/AdminDashboardPage'))
const AdminProductsPage = lazy(() => import('./components/admin/AdminProductsPage'))
const AdminInventoryPage = lazy(() => import('./components/admin/AdminInventoryPage'))
const BarcodeScanPage = lazy(() => import('./components/admin/BarcodeScanPage'))
const AdminMastersPage = lazy(() => import('./components/admin/AdminMastersPage'))
const LoginPage = lazy(() => import('./components/LoginPage'))
const StorefrontPage = lazy(() => import('./components/store/StorefrontPage'))
const StoreProductDetail = lazy(() => import('./components/store/StoreProductDetail'))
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
  const [selection, setSelection] = useState<Record<string, StoreDetailSelection>>({})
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

  const title = routes.find(([key]) => key === adminPage)?.[1] || 'Dashboard'
  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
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
  }
  const openStoreProduct = (product: Product) => { window.location.hash = `#/store/p/${product.id}` }
  const addStoreItemToBag = (product: Product, variant: Variant, itemQuantity: number) => {
    setBag((value) => value + itemQuantity)
    notify(`Added ${itemQuantity} × ${product.name} (${labelVariant(variant)}) to bag`, 'ok')
  }
  const storeContent = (
    <Suspense fallback={<div className="empty" role="status">Loading store…</div>}>
      {adminPage === 'p' && routeId ? <StoreProductDetail
        product={storeProduct}
        productId={routeId}
        loading={storeDetailLoading}
        error={storeDetailError}
        category={storeCategory}
        categories={storeCategories}
        bagCount={bag}
        selection={selection[routeId]}
        quantity={quantity}
        onCategoryChange={setStoreCategory}
        onSelectionChange={(next) => setSelection((current) => ({ ...current, [routeId]: next }))}
        onQuantityChange={setQuantity}
        onAddToBag={addStoreItemToBag}
        onProductOpen={openStoreProduct}
      /> : <StorefrontPage
        categories={storeCategories}
        brands={storeBrands}
        products={storeProducts}
        category={storeCategory}
        brand={storeBrand}
        query={storeQuery}
        sort={storeSort}
        loading={storeLoading}
        error={storeError}
        bagCount={bag}
        onCategoryChange={setStoreCategory}
        onBrandChange={setStoreBrand}
        onQueryChange={setStoreQuery}
        onSortChange={setStoreSort}
        onProductOpen={openStoreProduct}
      />}
    </Suspense>
  )
  const retryDashboard = async () => {
    try {
      setDashboard(await getDashboard())
      setDashboardError('')
    } catch (error) {
      setDashboardError(apiErrorMessage(error))
    }
  }
  const adminContent = (
    <Suspense fallback={<div className="empty" role="status">Loading page…</div>}>
      {adminPage === 'products' ? <AdminProductsPage
        products={inventory.products}
        types={inventory.masters.types}
        canManage={canManage}
        query={productQuery}
        type={productType}
        onQueryChange={setProductQuery}
        onTypeChange={setProductType}
        onAdd={openNewProduct}
        onEdit={(product) => setModal({ type: 'product', product })}
        onLabels={(product) => { void openLabels(product) }}
        onDelete={(product) => { void deleteProduct(product) }}
      /> : adminPage === 'inventory' ? <AdminInventoryPage
        inventory={inventory}
        allVariants={allVariants}
        canManage={canManage}
        inventoryType={inventoryType}
        inventoryQuery={inventoryQuery}
        inventoryFilter={inventoryFilter}
        decreaseReason={decreaseReason}
        onTypeChange={setInventoryType}
        onQueryChange={setInventoryQuery}
        onFilterChange={setInventoryFilter}
        onDecreaseReasonChange={setDecreaseReason}
        onChangeStock={(variant, delta, reason) => { void changeStock(variant, delta, reason) }}
        onSaveStockCount={(variant, value) => { void saveStockCount(variant, value) }}
      /> : adminPage === 'scan' ? <BarcodeScanPage
        allVariants={allVariants}
        canManage={canManage}
        mode={scanMode}
        qty={scanQty}
        code={scanCode}
        lastScan={lastScan}
        log={scanLog}
        loading={scanLoading}
        flash={scanFlash}
        inputRef={scanInputRef}
        onModeChange={setScanMode}
        onQtyChange={setScanQty}
        onCodeChange={setScanCode}
        onScan={(code) => { void handleScan(code) }}
        onClearLog={() => setScanLog([])}
      /> : adminPage === 'masters' ? <AdminMastersPage
        masters={inventory.masters}
        canManage={canManage}
        inputs={masterInputs}
        onInputChange={(key, value) => setMasterInputs((current) => ({ ...current, [key]: value }))}
        onSubmit={submitMaster}
        onRemove={(key, value) => { void removeMaster(key, value) }}
      /> : <AdminDashboardPage dashboard={dashboard} error={dashboardError} onRetry={() => { void retryDashboard() }} />}
    </Suspense>
  )

  return (
    <>
      <div id="app">
        {page === 'store' ? storeContent : page === 'admin' && session ? (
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
        ) : <Suspense fallback={<div className="empty" role="status">Loading sign-in…</div>}><LoginPage error={loginError} loading={loginLoading} onSubmit={handleLogin} /></Suspense>}
      </div>
      <div id="toasts" aria-live="polite">{toasts.map((toast) => <div key={toast.id} className={`toast ${toast.kind}`}>{toast.message}</div>)}</div>
      {modal?.type === 'product' ? (
        <Suspense fallback={<div className="modal-bg" role="status" aria-live="polite"><div className="modal"><div className="empty">Loading product editor…</div></div></div>}>
          <ProductEditorModal product={modal.product} masters={inventory.masters} onClose={closeModal} onSave={saveProduct} />
        </Suspense>
      ) : null}
      {modal?.type === 'labels' ? (
        <Suspense fallback={<div className="modal-bg" role="status" aria-live="polite"><div className="modal"><div className="empty">Loading barcode labels…</div></div></div>}>
          <BarcodeLabelsModal product={modal.product} labels={labels} loading={labelsLoading} error={labelsError} onClose={closeModal} />
        </Suspense>
      ) : null}
    </>
  )
}

export default App
