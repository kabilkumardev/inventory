import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { Masters, Product, Variant } from '../../types/inventory'
import { apiErrorMessage } from '../../services/api'
import {
  createSale,
  lookupPosBarcode,
  searchPosProducts,
  type ApiUser,
  type SaleDto,
  type SalePaymentMethod,
} from '../../services/inventoryApi'
import { calculateCart, formatMoney, moneyToCents, type CartLine } from '../../utils/billing'
import SaleReceipt from './SaleReceipt'

interface BillingPageProps {
  masters: Masters
  role: ApiUser['role']
  onSaleComplete: () => Promise<boolean>
}

interface PaymentDraft {
  method: SalePaymentMethod
  amount: string
  confirmed: boolean
}

const paymentLabels: Record<SalePaymentMethod, string> = { cash: 'Cash', upi: 'UPI', card: 'Debit / Credit card' }
const newRequestId = () => crypto.randomUUID()

function variantText(variant: Variant) {
  return [variant.size, variant.color, variant.material].filter(Boolean).join(' / ') || variant.sku || variant.barcode
}

export default function BillingPage({ masters, role, onSaleComplete }: BillingPageProps) {
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [brandId, setBrandId] = useState('')
  const [searchResults, setSearchResults] = useState<Product[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [barcode, setBarcode] = useState('')
  const [barcodeLoading, setBarcodeLoading] = useState(false)
  const [barcodeError, setBarcodeError] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [storeAddress, setStoreAddress] = useState(() => localStorage.getItem('jk-store-address') || '')
  const [storePhone, setStorePhone] = useState(() => localStorage.getItem('jk-store-phone') || '')
  const [payments, setPayments] = useState<PaymentDraft[]>([{ method: 'cash', amount: '', confirmed: true }])
  const [requestId, setRequestId] = useState(newRequestId)
  const [saleLoading, setSaleLoading] = useState(false)
  const [saleError, setSaleError] = useState('')
  const [completedSale, setCompletedSale] = useState<SaleDto | null>(null)
  const [notice, setNotice] = useState('')
  const barcodeInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const cartRef = useRef<CartLine[]>([])
  const scannerRef = useRef(new BrowserMultiFormatReader())
  const controlsRef = useRef<IScannerControls | null>(null)
  const lastCameraCodeRef = useRef('')
  const cameraClearTimerRef = useRef<number | null>(null)
  const totals = useMemo(() => calculateCart(cart), [cart])
  const receivedCents = payments.reduce((sum, payment) => {
    const amount = Number(payment.amount)
    return Number.isFinite(amount) && amount > 0 ? sum + moneyToCents(amount) : sum
  }, 0)
  const changeCents = Math.max(0, receivedCents - totals.grandTotalCents)
  const hasUnconfirmedDigital = payments.some((payment) => payment.method !== 'cash' && !payment.confirmed)
  const canApplyDiscount = role === 'admin'

  const markDraftChanged = useCallback(() => {
    setRequestId(newRequestId())
    setCompletedSale(null)
    setSaleError('')
  }, [])

  const addProduct = useCallback((product: Product, variant: Variant) => {
    if (variant.stock < 1) {
      setNotice(`${product.name} is out of stock.`)
      return
    }
    const current = cartRef.current
    const index = current.findIndex((line) => line.variant.apiId === variant.apiId)
    if (index >= 0 && current[index].quantity >= variant.stock) {
      setNotice(`Only ${variant.stock} available for ${product.name}.`)
      return
    }
    markDraftChanged()
    setNotice(`${product.name} added to bill.`)
    const next = index >= 0
      ? current.map((line, lineIndex) => lineIndex === index
        ? { ...line, quantity: line.quantity + 1 }
        : line)
      : [...current, { product, variant, quantity: 1, discountInput: '' }]
    cartRef.current = next
    setCart(next)
  }, [markDraftChanged])

  const addByBarcode = useCallback(async (rawCode: string, source: 'manual' | 'camera' = 'manual') => {
    const code = rawCode.trim()
    if (!code) return
    setBarcodeError('')
    setBarcodeLoading(true)
    try {
      const found = await lookupPosBarcode(code)
      addProduct(found.product, found.variant)
      if (source === 'manual') {
        setBarcode('')
        window.requestAnimationFrame(() => barcodeInputRef.current?.focus())
      }
    } catch (error) {
      const message = apiErrorMessage(error)
      setBarcodeError(message)
      setNotice('')
      if (source === 'manual') {
        setBarcode('')
        window.requestAnimationFrame(() => barcodeInputRef.current?.focus())
      }
    } finally {
      setBarcodeLoading(false)
    }
  }, [addProduct])

  useEffect(() => {
    const trimmed = query.trim()
    const selectedCategory = Number(categoryId) || undefined
    const selectedBrand = Number(brandId) || undefined
    if (!trimmed && !selectedCategory && !selectedBrand) {
      const timer = window.setTimeout(() => {
        setSearchResults([])
        setSearchError('')
        setSearchLoading(false)
      }, 0)
      return () => window.clearTimeout(timer)
    }
    let active = true
    const timer = window.setTimeout(() => {
      setSearchLoading(true)
      setSearchError('')
      searchPosProducts({ q: trimmed, categoryId: selectedCategory, brandId: selectedBrand }).then((products) => {
        if (active) setSearchResults(products)
      }).catch((error: unknown) => {
        if (active) setSearchError(apiErrorMessage(error))
      }).finally(() => {
        if (active) setSearchLoading(false)
      })
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, categoryId, brandId])

  useEffect(() => {
    localStorage.setItem('jk-store-address', storeAddress)
    localStorage.setItem('jk-store-phone', storePhone)
  }, [storeAddress, storePhone])

  useEffect(() => {
    if (!cameraOpen) return
    let active = true
    const video = videoRef.current
    const startCamera = async () => {
      try {
        if (!video) return
        controlsRef.current = await scannerRef.current.decodeFromVideoDevice(
          undefined,
          video,
          (result) => {
            const scanned = result?.getText().trim()
            if (!active) return
            if (!scanned) {
              if (lastCameraCodeRef.current && cameraClearTimerRef.current === null) {
                cameraClearTimerRef.current = window.setTimeout(() => {
                  lastCameraCodeRef.current = ''
                  cameraClearTimerRef.current = null
                }, 600)
              }
              return
            }
            if (cameraClearTimerRef.current !== null) {
              window.clearTimeout(cameraClearTimerRef.current)
              cameraClearTimerRef.current = null
            }
            if (scanned === lastCameraCodeRef.current) return
            lastCameraCodeRef.current = scanned
            void addByBarcode(scanned, 'camera')
          },
        )
      } catch (error) {
        if (active) setCameraError(apiErrorMessage(error))
      }
    }
    void startCamera()
    return () => {
      active = false
      controlsRef.current?.stop()
      controlsRef.current = null
      if (cameraClearTimerRef.current !== null) window.clearTimeout(cameraClearTimerRef.current)
      cameraClearTimerRef.current = null
      lastCameraCodeRef.current = ''
      const stream = video?.srcObject
      if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop())
    }
  }, [addByBarcode, cameraOpen])

  function submitBarcode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void addByBarcode(barcode)
  }

  function updateLine(index: number, patch: Partial<CartLine>) {
    markDraftChanged()
    const next = cartRef.current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line)
    cartRef.current = next
    setCart(next)
  }

  function removeLine(index: number) {
    markDraftChanged()
    const next = cartRef.current.filter((_, lineIndex) => lineIndex !== index)
    cartRef.current = next
    setCart(next)
  }

  function addPayment() {
    const available = (Object.keys(paymentLabels) as SalePaymentMethod[]).find(
      (method) => !payments.some((payment) => payment.method === method),
    )
    if (!available) return
    markDraftChanged()
    setPayments((current) => [...current, { method: available, amount: '', confirmed: available === 'cash' }])
  }

  function updatePayment(index: number, patch: Partial<PaymentDraft>) {
    markDraftChanged()
    setPayments((current) => current.map((payment, paymentIndex) => paymentIndex === index
      ? { ...payment, ...patch }
      : payment))
  }

  function removePayment(index: number) {
    if (payments.length === 1) return
    markDraftChanged()
    setPayments((current) => current.filter((_, paymentIndex) => paymentIndex !== index))
  }

  function setPaymentBalance(index: number) {
    const otherPaid = payments.reduce((sum, payment, paymentIndex) => {
      if (paymentIndex === index) return sum
      const amount = Number(payment.amount)
      return Number.isFinite(amount) && amount > 0 ? sum + moneyToCents(amount) : sum
    }, 0)
    updatePayment(index, { amount: (Math.max(0, totals.grandTotalCents - otherPaid) / 100).toFixed(2) })
  }

  const paymentReady = payments.every((payment) => {
    const amount = Number(payment.amount)
    return Number.isFinite(amount) && amount > 0 && (payment.method === 'cash' || payment.confirmed)
  })

  async function completeSale() {
    if (!cart.length || !paymentReady || receivedCents < totals.grandTotalCents || hasUnconfirmedDigital) return
    const total = formatMoney(totals.grandTotalCents / 100)
    if (!window.confirm(`Complete this sale for ${total}? This will reduce stock and save the invoice.`)) return
    setSaleLoading(true)
    setSaleError('')
    try {
      const sale = await createSale({
        requestId,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        storeAddress: storeAddress.trim() || undefined,
        storePhone: storePhone.trim() || undefined,
        items: cart.map((line) => ({
          barcode: line.variant.barcode,
          quantity: line.quantity,
          discountPercent: Number(line.discountInput) || 0,
        })),
        payments: payments.map((payment) => ({
          method: payment.method,
          amountCents: moneyToCents(Number(payment.amount)),
          confirmed: payment.method === 'cash' || payment.confirmed,
        })),
      })
      setCompletedSale(sale)
      cartRef.current = []
      setCart([])
      setCustomerName('')
      setCustomerPhone('')
      setPayments([{ method: 'cash', amount: '', confirmed: true }])
      setRequestId(newRequestId())
      setBarcodeError('')
      setNotice(`Sale completed · ${sale.invoiceNumber}`)
      await onSaleComplete()
    } catch (error) {
      setSaleError(apiErrorMessage(error))
    } finally {
      setSaleLoading(false)
    }
  }

  return (
    <div className="billing-page">
      {notice ? <div className="billing-notice" role="status">{notice}</div> : null}
      <div className="billing-workspace">
        <section className="stack">
          <div className="card">
            <div className="billing-card-title"><div><h2>Scan items</h2><p className="muted small">USB scanner, camera, or enter a barcode</p></div><span className="pill acc">Fast checkout</span></div>
            <form className="billing-scan-form" onSubmit={submitBarcode}>
              <input ref={barcodeInputRef} autoFocus value={barcode} onChange={(event) => setBarcode(event.target.value)} placeholder="Scan or enter barcode" aria-label="Barcode" />
              <button className="btn primary" type="submit" disabled={!barcode.trim() || barcodeLoading}>{barcodeLoading ? 'Adding…' : 'Add item'}</button>
              <button className="btn" type="button" onClick={() => { setCameraError(''); setCameraOpen((open) => !open) }}>{cameraOpen ? 'Stop camera' : 'Use camera'}</button>
            </form>
            {barcodeError ? <div className="err" role="alert">{barcodeError}</div> : null}
            {cameraOpen ? <div className="camera-panel">
              <video ref={videoRef} className="camera-video" muted playsInline />
              <div className="muted small">Point the camera at a product barcode.</div>
              {cameraError ? <div className="err" role="alert">{cameraError}</div> : null}
            </div> : null}
          </div>

          <div className="card">
            <div className="billing-card-title"><div><h2>Find a product</h2><p className="muted small">Search by name, SKU, barcode, category, or brand</p></div></div>
            <div className="billing-search-filters">
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Product, SKU, or barcode" aria-label="Search products" />
              <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label="Filter by category">
                <option value="">All categories</option>
                {masters.types.map((name) => <option key={name} value={masters.ids?.categories[name]}>{name}</option>)}
              </select>
              <select value={brandId} onChange={(event) => setBrandId(event.target.value)} aria-label="Filter by brand">
                <option value="">All brands</option>
                {masters.brands.map((name) => <option key={name} value={masters.ids?.brands[name]}>{name}</option>)}
              </select>
            </div>
            {searchLoading ? <div className="empty"><span className="scan-spinner" />Searching products…</div> : null}
            {searchError ? <div className="err" role="alert">{searchError}</div> : null}
            {!searchLoading && !searchError && (query.trim() || categoryId || brandId) && !searchResults.length ? <div className="empty">No matching products found.</div> : null}
            {searchResults.length ? <div className="billing-product-results">
              {searchResults.map((product) => (
                <div className="billing-product" key={product.apiId}>
                  <div className="billing-product-title"><b>{product.name}</b><span className="muted small">{[product.brand, product.type].filter(Boolean).join(' · ')}</span></div>
                  <div className="billing-variants">{product.variants.map((variant) => (
                    <button className="billing-variant" key={variant.apiId} type="button" disabled={variant.stock < 1} onClick={() => {
                      addProduct(product, variant)
                      window.requestAnimationFrame(() => barcodeInputRef.current?.focus())
                    }}>
                      <span>{variantText(variant)}</span>
                      <b>{formatMoney(variant.sellingPrice ?? product.price)}</b>
                      <small>{variant.stock} in stock · {variant.sku || variant.barcode}</small>
                      <span className="btn sm">Add</span>
                    </button>
                  ))}</div>
                </div>
              ))}
            </div> : null}
          </div>
        </section>

        <section className="stack">
          <div className="card">
            <div className="billing-card-title"><div><h2>Current bill</h2><p className="muted small">Invoice number is assigned when the sale is saved.</p></div><span className="pill">{cart.length} {cart.length === 1 ? 'item' : 'items'}</span></div>
            {!cart.length ? <div className="billing-cart-empty"><div className="billing-empty-icon">＋</div><b>Your bill is empty</b><span className="muted small">Scan a barcode or search for a product to get started.</span></div> : (
              <div className="table-wrap">
                <table className="billing-cart-table">
                  <thead><tr><th>Product / SKU</th><th className="num">Price</th><th className="num">Qty</th>{canApplyDiscount ? <th className="num">Discount %</th> : null}<th className="num">GST</th><th className="num">Total</th><th /></tr></thead>
                  <tbody>{cart.map((line, index) => {
                    const unitPriceCents = moneyToCents(line.variant.sellingPrice ?? line.product.price)
                    const discountPercent = Math.min(100, Math.max(0, Number(line.discountInput) || 0))
                    const gross = unitPriceCents * line.quantity
                    const lineTotal = gross - Math.round(gross * discountPercent / 100)
                    const gst = Math.round(lineTotal * (line.product.gstPercent ?? 0) / (100 + (line.product.gstPercent ?? 0)))
                    return <tr key={line.variant.apiId}>
                      <td><b>{line.product.name}</b><div className="muted small">{variantText(line.variant)}</div><div className="muted small">{line.variant.sku || line.variant.barcode} · {line.variant.stock} available</div></td>
                      <td className="num">{formatMoney(unitPriceCents / 100)}</td>
                      <td className="num"><div className="billing-qty">
                        <button className="btn icon" type="button" aria-label="Decrease quantity" onClick={() => line.quantity === 1 ? removeLine(index) : updateLine(index, { quantity: line.quantity - 1 })}>−</button>
                        <input aria-label={`Quantity for ${line.product.name}`} type="number" min="1" max={line.variant.stock} value={line.quantity} onChange={(event) => {
                          const next = Number(event.target.value)
                          if (Number.isInteger(next) && next > 0 && next <= line.variant.stock) updateLine(index, { quantity: next })
                        }} />
                        <button className="btn icon" type="button" aria-label="Increase quantity" disabled={line.quantity >= line.variant.stock} onClick={() => updateLine(index, { quantity: line.quantity + 1 })}>＋</button>
                      </div></td>
                      {canApplyDiscount ? <td className="num"><input className="billing-discount" aria-label={`Discount percent for ${line.product.name}`} type="number" min="0" max="100" step="0.01" value={line.discountInput} placeholder="—" onChange={(event) => updateLine(index, { discountInput: event.target.value })} /></td> : null}
                      <td className="num">{line.product.gstPercent ?? 0}%<div className="muted small">{formatMoney(gst / 100)}</div></td>
                      <td className="num"><b>{formatMoney(lineTotal / 100)}</b></td>
                      <td><button className="btn icon danger" type="button" aria-label={`Remove ${line.product.name}`} onClick={() => removeLine(index)}>×</button></td>
                    </tr>
                  })}</tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="billing-section-heading">Customer & store details</h2>
            <div className="billing-fields">
              <label>Customer name<input value={customerName} maxLength={120} onChange={(event) => { markDraftChanged(); setCustomerName(event.target.value) }} placeholder="Optional" /></label>
              <label>Mobile number<input value={customerPhone} maxLength={20} onChange={(event) => { markDraftChanged(); setCustomerPhone(event.target.value) }} placeholder="Optional" /></label>
              <label>Store address<input value={storeAddress} maxLength={255} onChange={(event) => { markDraftChanged(); setStoreAddress(event.target.value) }} placeholder="Add store address for receipt" /></label>
              <label>Store phone<input value={storePhone} maxLength={20} onChange={(event) => { markDraftChanged(); setStorePhone(event.target.value) }} placeholder="Add store phone for receipt" /></label>
            </div>
          </div>

          <div className="card">
            <h2 className="billing-section-heading">Payment</h2>
            <div className="billing-payments">
              {payments.map((payment, index) => (
                <div className="billing-payment-row" key={index}>
                  <label>Method<select value={payment.method} onChange={(event) => updatePayment(index, { method: event.target.value as SalePaymentMethod, confirmed: event.target.value === 'cash' })}>
                    {(Object.keys(paymentLabels) as SalePaymentMethod[]).filter((method) => method === payment.method || !payments.some((other, otherIndex) => otherIndex !== index && other.method === method)).map((method) => <option value={method} key={method}>{paymentLabels[method]}</option>)}
                  </select></label>
                  <label>Amount received<input inputMode="decimal" type="number" min="0.01" step="0.01" value={payment.amount} onChange={(event) => updatePayment(index, { amount: event.target.value })} placeholder="0.00" /></label>
                  {payment.method !== 'cash' ? <label className="billing-confirm">
                    <span>Payment confirmed</span><input type="checkbox" checked={payment.confirmed} onChange={(event) => updatePayment(index, { confirmed: event.target.checked })} />
                  </label> : null}
                  <button className="btn sm" type="button" onClick={() => setPaymentBalance(index)}>Use balance</button>
                  {payments.length > 1 ? <button className="btn icon danger" type="button" aria-label="Remove payment" onClick={() => removePayment(index)}>×</button> : null}
                </div>
              ))}
              {payments.length < 3 ? <button className="btn sm" type="button" onClick={addPayment}>＋ Split payment</button> : null}
            </div>
            <div className="billing-summary">
              <div><span>Subtotal</span><b>{formatMoney(totals.subtotalCents / 100)}</b></div>
              <div><span>Discount</span><b>− {formatMoney(totals.discountCents / 100)}</b></div>
              <div><span>GST included in prices</span><b>{formatMoney(totals.gstCents / 100)}</b></div>
              <div className="billing-grand"><span>Grand total</span><b>{formatMoney(totals.grandTotalCents / 100)}</b></div>
              <div><span>Amount received</span><b>{formatMoney(receivedCents / 100)}</b></div>
              <div><span>Change to return</span><b>{formatMoney(changeCents / 100)}</b></div>
            </div>
            {saleError ? <div className="scan-err billing-error" role="alert">{saleError}</div> : null}
            <button className="btn primary block billing-complete" type="button" onClick={() => { void completeSale() }} disabled={!cart.length || !paymentReady || receivedCents < totals.grandTotalCents || hasUnconfirmedDigital || saleLoading}>
              {saleLoading ? <><span className="scan-spinner" />Saving sale…</> : 'Complete sale'}
            </button>
            <div className="muted small billing-payment-hint">UPI and card payments must be confirmed by the cashier before the bill can be completed.</div>
          </div>
        </section>
      </div>
      {completedSale ? <SaleReceipt sale={completedSale} /> : null}
    </div>
  )
}
