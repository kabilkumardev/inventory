import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import AppRouter from './routes/AppRouter'
import type { StoreDetailSelection } from './components/store/StoreProductDetail'
import useBarcodeScanner from './hooks/useBarcodeScanner'
import useInventory from './hooks/useInventory'
import useStorefront from './hooks/useStorefront'
import type { Mode, Product, ScanLog, ScanResult, StockMove, Variant } from './types/inventory'
import type { ProductDraft } from './types/productDraft'
import { can, homePath } from './types/permissions'
import { labelVariant } from './utils/inventory'
import { requiredText, validDecimal, validInteger } from './utils/validation'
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
  saveBarcodeLabelSettings,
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
const AdminUsersPage = lazy(() => import('./components/admin/AdminUsersPage'))
const BillingPage = lazy(() => import('./components/admin/BillingPage'))
const SalesHistoryPage = lazy(() => import('./components/admin/SalesHistoryPage'))
const UsersPage = lazy(() => import('./components/admin/UsersPage'))
const RolesPage = lazy(() => import('./components/admin/RolesPage'))
const LoginPage = lazy(() => import('./components/LoginPage'))
const StorefrontPage = lazy(() => import('./components/store/StorefrontPage'))
const StoreProductDetail = lazy(() => import('./components/store/StoreProductDetail'))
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
  const location = useLocation()
  const navigate = useNavigate()
  const routeParts = location.pathname.split('/').filter(Boolean)
  const page = routeParts[0] || 'login'
  const adminPage = routeParts[1] || 'dashboard'
  const routeId = useMatch('/store/p/:productId')?.params.productId
  const {
    categories: storeCategories,
    brands: storeBrands,
    products: storeProducts,
    product: storeProduct,
    loading: storeLoading,
    error: storeError,
    detailLoading: storeDetailLoading,
    detailError: storeDetailError,
    category: storeCategory,
    setCategory: setStoreCategory,
    brand: storeBrand,
    setBrand: setStoreBrand,
    query: storeQuery,
    setQuery: setStoreQuery,
    sort: storeSort,
    setSort: setStoreSort,
  } = useStorefront({
    isStorePage: page === 'store',
    isProductPage: adminPage === 'p',
    productId: routeId,
  })
  const [session, setSession] = useState(() => Boolean(getAuthToken()))
  const [authLoading, setAuthLoading] = useState(() => Boolean(getAuthToken()))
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
  const [scannerDetected, setScannerDetected] = useState(false)
  const [bag, setBag] = useState(0)
  const [selection, setSelection] = useState<Record<string, StoreDetailSelection>>({})
  const [quantity, setQuantity] = useState(1)
  const [masterInputs, setMasterInputs] = useState<Record<string, string>>({})
  const scanModeRef = useRef(scanMode)
  const scanQtyRef = useRef(scanQty)
  const scanInputRef = useRef<HTMLInputElement>(null)
  const lastScanAttemptRef = useRef<{ barcode: string; at: number } | null>(null)
  const scanSessionRef = useRef(0)
  const modalOpen = modal !== null

  const allowedScanModes: Mode[] = [
    ...(can(user, 'scan', 'edit') ? ['in' as const] : []),
    ...(can(user, 'scan', 'create') ? ['out' as const] : []),
    ...(can(user, 'scan', 'view') ? ['lookup' as const] : []),
  ]
  const setAuthenticatedUser = useCallback((nextUser: ApiUser) => {
    setUser(nextUser)
    // Start on a scan mode and "−" reason the role is allowed to use
    if (!can(nextUser, 'scan', 'edit')) setScanMode(can(nextUser, 'scan', 'create') ? 'out' : 'lookup')
    if (!can(nextUser, 'inventory', 'edit')) setDecreaseReason('Sale')
  }, [])

  useEffect(() => {
    const expireSession = () => {
      scanSessionRef.current += 1
      setUser(null)
      setSession(false)
      setAuthLoading(false)
      setLastScan(null)
      setScanLog([])
      setScanLoading(false)
      setScanFlash(null)
      setScannerDetected(false)
      lastScanAttemptRef.current = null
      setLoginError('Your session expired. Please sign in again.')
      navigate('/login')
    }
    window.addEventListener('jk-auth-expired', expireSession)
    return () => window.removeEventListener('jk-auth-expired', expireSession)
  }, [navigate])

  useEffect(() => {
    if (!getAuthToken()) return
    let active = true
    apiRequest<{ user: ApiUser }>('/auth/me').then((response) => {
      if (active) setAuthenticatedUser(response.user)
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
    }).finally(() => {
      if (active) setAuthLoading(false)
    })
    return () => { active = false }
  }, [setAuthenticatedUser])

  useEffect(() => {
    if (!session || page !== 'admin' || adminPage !== 'dashboard') return
    let active = true
    const controller = new AbortController()
    getDashboard(7, controller.signal).then((data) => {
      if (active) {
        setDashboard(data)
        setDashboardError('')
      }
    }).catch((error: unknown) => {
      if (active) setDashboardError(apiErrorMessage(error))
    })
    return () => {
      active = false
      controller.abort()
    }
  }, [session, page, adminPage])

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
      if (!session || page !== 'admin' || adminPage !== 'scan' || modalOpen) return
      void handleScan(code, scanModeRef.current, scanQtyRef.current)
    },
    onScannerDetected: () => {
      if (session && page === 'admin' && adminPage === 'scan') setScannerDetected(true)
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
    const nameError = requiredText(draft.name, 'Product name', 160)
    if (nameError) return notify(nameError, 'bad')
    const priceError = validDecimal(draft.price, 'Price', 0.01, 999999999999)
    if (priceError) return notify(priceError, 'bad')
    if (draft.lowAt !== undefined) {
      const lowAtError = validInteger(draft.lowAt, 'Low-stock alert', 0, 999999)
      if (lowAtError) return notify(lowAtError, 'bad')
    }
    if (!draft.name.trim()) return notify('Please enter a product name.', 'bad')
    if (!(draft.price > 0)) return notify('Selling price must be greater than 0.', 'bad')
    if ((draft.costPrice ?? 0) < 0) return notify('Cost price cannot be negative.', 'bad')
    if (!draft.variants.length) return notify('Add at least one variant.', 'bad')

    const combinations = new Set<string>()
    for (const variant of draft.variants) {
      const combination = [variant.size, variant.color, variant.material].join('|')
      if (combinations.has(combination)) return notify(`Duplicate variant: ${labelVariant(variant)}`, 'bad')
      combinations.add(combination)
    }

    const usedCodes = new Set<string>()
    for (const variant of draft.variants) {
      const stockError = validInteger(variant.stock, 'Variant stock', 0, 999999)
      if (stockError) return notify(stockError, 'bad')
      const code = variant.barcode.trim()
      if (!code) continue
      if (code.length > 60) return notify('Barcode must be 60 characters or fewer.', 'bad')
      if (!/^[A-Za-z0-9 .$\-\/+%]+$/.test(code)) return notify(`Invalid barcode characters: ${code}`, 'bad')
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
    const colorHex = key === 'colors' ? masterInputs['colors:hex'] || '#2e5aac' : undefined
    const kind = key === 'types' ? 'categories'
      : key === 'brands' ? 'brands'
        : key === 'colors' ? 'colors'
          : key === 'materials' ? 'materials'
            : key.startsWith('sub:') ? 'sub-categories' : 'sizes'
    try {
      await createMaster(kind, value, inventory.masters, key, colorHex)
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
      setAuthenticatedUser(response.user)
      setSession(true)
      setScannerDetected(false)
      setAuthLoading(false)
      navigate(homePath(response.user), { replace: true })
    } catch (error) {
      setLoginError(apiErrorMessage(error))
    } finally {
      setLoginLoading(false)
    }
  }
  const openStoreProduct = (product: Product) => navigate(`/store/p/${product.id}`)
  const addStoreItemToBag = (product: Product, variant: Variant, itemQuantity: number) => {
    setBag((value) => value + itemQuantity)
    notify(`Added ${itemQuantity} × ${product.name} (${labelVariant(variant)}) to bag`, 'ok')
  }
  const storeContent = <StorefrontPage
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
  />
  const storeProductContent = <StoreProductDetail
    product={storeProduct}
    productId={routeId || ''}
    loading={storeDetailLoading}
    error={storeDetailError}
    category={storeCategory}
    categories={storeCategories}
    bagCount={bag}
    selection={routeId ? selection[routeId] : undefined}
    quantity={quantity}
    onCategoryChange={setStoreCategory}
    onSelectionChange={(next) => {
      if (routeId) setSelection((current) => ({ ...current, [routeId]: next }))
    }}
    onQuantityChange={setQuantity}
    onAddToBag={addStoreItemToBag}
    onProductOpen={openStoreProduct}
  />
  const retryDashboard = async () => {
    try {
      setDashboard(await getDashboard())
      setDashboardError('')
    } catch (error) {
      setDashboardError(apiErrorMessage(error))
    }
  }
  const adminDashboardContent = <AdminDashboardPage
    dashboard={dashboard}
    error={dashboardError}
    scannerDetected={scannerDetected}
    onRetry={() => { void retryDashboard() }}
  />
  const adminProductsContent = <AdminProductsPage
        products={inventory.products}
        types={inventory.masters.types}
        canCreate={can(user, 'products', 'create')}
        canEdit={can(user, 'products', 'edit')}
        query={productQuery}
        type={productType}
        onQueryChange={setProductQuery}
        onTypeChange={setProductType}
        onAdd={openNewProduct}
        onEdit={(product) => setModal({ type: 'product', product })}
        onLabels={(product) => { void openLabels(product) }}
        onDelete={(product) => { void deleteProduct(product) }}
      />
  const adminInventoryContent = <AdminInventoryPage
        inventory={inventory}
        allVariants={allVariants}
        canRecordSale={can(user, 'inventory', 'create')}
        canAdjust={can(user, 'inventory', 'edit')}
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
      />
  const barcodeScanContent = <BarcodeScanPage
        allVariants={allVariants}
        allowedModes={allowedScanModes}
        scannerDetected={scannerDetected}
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
      />
  const adminMastersContent = <AdminMastersPage
        masters={inventory.masters}
        canCreate={can(user, 'masters', 'create')}
        canEdit={can(user, 'masters', 'edit')}
        inputs={masterInputs}
        onInputChange={(key, value) => setMasterInputs((current) => ({ ...current, [key]: value }))}
        onSubmit={submitMaster}
        onRemove={(key, value) => { void removeMaster(key, value) }}
        onSaveLabelSettings={async (widthMm, heightMm) => {
          try {
            await saveBarcodeLabelSettings(widthMm, heightMm)
            if (await syncAfterWrite()) notify('Barcode label size updated', 'ok')
          } catch (error) {
            notify(apiErrorMessage(error), 'bad')
          }
        }}
      />
  const adminUsersContent = <AdminUsersPage canManage={user?.role === 'admin'} />
  const billingContent = <BillingPage
    masters={inventory.masters}
    canApplyDiscount={can(user, 'billing', 'edit')}
    onSaleComplete={syncAfterWrite}
  />
  const salesHistoryContent = <SalesHistoryPage />
  const handleLogout = () => {
    scanSessionRef.current += 1
    clearAuthToken()
    setUser(null)
    setSession(false)
    setAuthLoading(false)
    setLastScan(null)
    setScanLog([])
    setScanLoading(false)
    setScanFlash(null)
    setScannerDetected(false)
    lastScanAttemptRef.current = null
    navigate('/login', { replace: true })
  }

  return (
    <>
      <AppRouter
        session={session}
        authLoading={authLoading}
        user={user}
        loginPage={<LoginPage error={loginError} loading={loginLoading} onSubmit={handleLogin} />}
        storePage={storeContent}
        storeProductPage={storeProductContent}
        adminPages={{
          dashboard: adminDashboardContent,
          products: adminProductsContent,
          inventory: adminInventoryContent,
          scan: barcodeScanContent,
          billing: billingContent,
          sales: salesHistoryContent,
          masters: adminMastersContent,
          users: adminUsersContent,
          users: <UsersPage currentUser={user} />,
          roles: <RolesPage currentUser={user} />,
        }}
        adminLayoutProps={{
          user,
          scanMode,
          inventoryError,
          inventoryLoading,
          hasInventory: inventory.products.length > 0,
          onLogout: handleLogout,
          onAddProduct: openNewProduct,
          onRetryInventory: () => { void refreshInventory() },
        }}
      />
      <div id="toasts" aria-live="polite">{toasts.map((toast) => <div key={toast.id} className={`toast ${toast.kind}`}>{toast.message}</div>)}</div>
      {modal?.type === 'product' ? (
        <Suspense fallback={<div className="modal-bg" role="status" aria-live="polite"><div className="modal"><div className="empty">Loading product editor…</div></div></div>}>
          <ProductEditorModal product={modal.product} masters={inventory.masters} onClose={closeModal} onSave={saveProduct} />
        </Suspense>
      ) : null}
      {modal?.type === 'labels' ? (
        <Suspense fallback={<div className="modal-bg" role="status" aria-live="polite"><div className="modal"><div className="empty">Loading barcode labels…</div></div></div>}>
          <BarcodeLabelsModal
            product={modal.product}
            labels={labels}
            loading={labelsLoading}
            error={labelsError}
            labelSettings={inventory.masters.barcodeLabel}
            onClose={closeModal}
          />
        </Suspense>
      ) : null}
    </>
  )
}

export default App
