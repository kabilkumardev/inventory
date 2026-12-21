import { useEffect, useRef, useState } from 'react'
import { apiErrorMessage } from '../../services/api'
import { getSale, listSales, type SaleDto } from '../../services/inventoryApi'
import { formatMoney } from '../../utils/billing'
import SaleReceipt from './SaleReceipt'

const paymentNames = { cash: 'Cash', upi: 'UPI', card: 'Card' }

export default function SalesHistoryPage() {
  const [query, setQuery] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [sales, setSales] = useState<SaleDto[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedSale, setSelectedSale] = useState<SaleDto | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const detailControllerRef = useRef<AbortController | null>(null)
  const limit = 20

  useEffect(() => () => detailControllerRef.current?.abort(), [])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    if (from && to && from > to) {
      const timer = window.setTimeout(() => {
        setError('The from date cannot be after the to date.')
        setSales([])
        setTotal(0)
        setLoading(false)
      }, 0)
      return () => {
        active = false
        controller.abort()
        window.clearTimeout(timer)
      }
    }
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      listSales({ q: query.trim(), from, to, page, limit, signal: controller.signal }).then((response) => {
        if (!active) return
        setSales(response.data)
        setTotal(response.meta.total)
      }).catch((reason: unknown) => {
        if (active) setError(apiErrorMessage(reason))
      }).finally(() => {
        if (active) setLoading(false)
      })
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, from, to, page])

  async function showInvoice(saleId: number) {
    detailControllerRef.current?.abort()
    const controller = new AbortController()
    detailControllerRef.current = controller
    setDetailLoading(true)
    setDetailError('')
    try {
      setSelectedSale(await getSale(saleId, controller.signal))
    } catch (reason) {
      setDetailError(apiErrorMessage(reason))
    } finally {
      setDetailLoading(false)
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="sales-history-toolbar">
          <label>Search invoices<input value={query} onChange={(event) => { setPage(1); setQuery(event.target.value) }} placeholder="Invoice, customer, or mobile" /></label>
          <label>From date<input type="date" value={from} onChange={(event) => { setPage(1); setFrom(event.target.value) }} /></label>
          <label>To date<input type="date" value={to} onChange={(event) => { setPage(1); setTo(event.target.value) }} /></label>
        </div>
        {error ? <div className="scan-err" role="alert">{error}</div> : null}
        <div className="sales-history-count muted small">{loading ? 'Loading sales…' : `${total} invoice${total === 1 ? '' : 's'}`}</div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Payment method</th><th>Status</th><th className="num">Total</th><th /></tr></thead>
            <tbody>{sales.map((sale) => (
              <tr key={sale.id}>
                <td><b>{sale.invoiceNumber}</b></td>
                <td>{new Date(sale.createdAt).toLocaleString('en-IN')}</td>
                <td>{sale.customerName || 'Walk-in'}<div className="muted small">{sale.customerPhone}</div></td>
                <td>{(sale.payments ?? []).map((payment) => paymentNames[payment.method]).join(' + ') || '—'}</td>
                <td><span className="pill ok">{sale.paymentStatus}</span></td>
                <td className="num"><b>{formatMoney(sale.grandTotal)}</b></td>
                <td className="actions"><button className="btn sm" type="button" onClick={() => { void showInvoice(sale.id) }}>View / print</button></td>
              </tr>
            ))}</tbody>
          </table>
          {!loading && !sales.length && !error ? <div className="empty">No invoices match these filters.</div> : null}
        </div>
        <div className="sales-history-pages">
          <button className="btn sm" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button>
          <span className="muted small">Page {page} of {Math.max(1, Math.ceil(total / limit))}</span>
          <button className="btn sm" type="button" disabled={page >= Math.ceil(total / limit) || loading} onClick={() => setPage((value) => value + 1)}>Next</button>
        </div>
      </section>
      {detailError ? <div className="scan-err" role="alert">{detailError}</div> : null}
      {detailLoading ? <div className="empty" role="status"><span className="scan-spinner" />Loading invoice…</div> : null}
      {selectedSale && !detailLoading ? <SaleReceipt sale={selectedSale} /> : null}
    </div>
  )
}
