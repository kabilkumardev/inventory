import { Link } from 'react-router-dom'
import ProductIllustration from '../ProductIllustration'
import type { DashboardDto } from '../../services/inventoryApi'
import { getAge, money } from '../../utils/inventory'
import { useMemo } from 'react'

interface AdminDashboardPageProps {
  dashboard: DashboardDto | null
  error: string
  scannerDetected: boolean
  days: number
  onDaysChange: (days: number) => void
  onRetry: () => void
}

export default function AdminDashboardPage({ dashboard, error, scannerDetected, days, onDaysChange, onRetry }: AdminDashboardPageProps) {
  const report = dashboard
  const maxima = useMemo(() => report ? [
    Math.max(1, ...report.stockByCategory.map((item) => item.units)),
    Math.max(1, ...report.revenueByCategory.map((item) => item.revenue)),
    Math.max(1, ...report.revenueByBrand.map((item) => item.revenue)),
    Math.max(1, ...report.sales.days.map((item) => item.revenue)),
    Math.max(1, ...report.topProducts.map((item) => item.unitsSold)),
  ] : [1, 1, 1, 1, 1], [report])
  if (!report) return <div className={error ? 'scan-err' : 'empty'}>{error || 'Loading dashboard…'}</div>
  const [maxStock, maxRevenue, maxBrandRevenue, maxDailyRevenue, maxSold] = maxima
  const tiles = [
    ['Products', report.tiles.products, `${report.tiles.variants} variants / barcodes`, ''],
    ['Units in stock', report.tiles.units.toLocaleString('en-IN'), 'across all categories', ''],
    ['Stock value', money(report.tiles.stockValue), 'at selling price', ''],
    ['Units sold', report.tiles.unitsSold.toLocaleString('en-IN'), 'lifetime', ''],
    ['Revenue', money(report.tiles.revenue), 'lifetime', ''],
    ['Low stock', report.tiles.lowStock, 'variants at / below alert', 'warn'],
    ['Out of stock', report.tiles.outOfStock, 'variants', 'bad'],
  ]
  const reasonLabel = (reason: string) => reason === 'stock_in' || reason === 'opening' ? 'Stock In'
    : reason === 'sale' ? 'Sale' : reason === 'return' ? 'Return'
      : reason === 'damaged' ? 'Damaged' : 'Adjustment'

  return (
    <>
      {error ? <div className="scan-err">{error} <button className="btn sm" onClick={onRetry}>Retry</button></div> : null}
      <div className={`scanner-status-card${scannerDetected ? ' detected' : ''}`} role="status" aria-live="polite">
        <span className="scanner-status-dot" aria-hidden="true" />
        <b>Barcode scanner</b>
      </div>
      <div className="tiles">{tiles.map(([title, number, note, style]) => <div key={title} className={`tile ${style}`}><div className="label">{title}</div><div className="value">{number}</div><div className="muted small">{note}</div></div>)}</div>
      <div className="grid2">
        <div className="card sales-chart-card"><div className="sales-chart-head">
          <h3>Sales — last {days} days <span className="muted small">· {money(report.sales.totalRevenue)}</span></h3>
          <div className="sales-range" aria-label="Dashboard date range">
            {[7, 30, 90].map((range) => <button key={range} type="button" className={days === range ? 'active' : ''} onClick={() => onDaysChange(range)}>{range}D</button>)}
          </div>
        </div>
          <div className={`vbars ${days > 30 ? 'vbars-many' : ''}`}>{report.sales.days.map((item) => {
            const date = new Date(`${item.date}T12:00:00`)
            return <div className="col" key={item.date} title={`${date.toLocaleDateString('en-IN')} · ${money(item.revenue)} · ${item.units} units`}>
              <span className="chart-units">{item.units}</span>
              <div className="bar" style={{ height: `${Math.max(3, Math.round(item.revenue / maxDailyRevenue * 48))}px` }} />
              <span className="chart-date">{date.toLocaleDateString('en-IN', days <= 7 ? { day: '2-digit', month: 'short' } : { day: '2-digit', month: '2-digit' })}</span>
            </div>
          })}</div><div className="muted small chart-caption">Bar height = revenue · number = units sold</div>
        </div>
        <div className="card"><h3>Stock by category</h3>{report.stockByCategory.map((item) => <div className="hbar" key={`stock-${item.name}`}><span>{item.name}</span><div className="track"><div className="fill" style={{ width: `${Math.max(2, item.units / maxStock * 100)}%` }} /></div><span className="hv">{item.units} units</span></div>)}
          <h3 style={{ marginTop: 8 }}>Revenue by category</h3>{report.revenueByCategory.map((item) => <div className="hbar" key={`revenue-${item.id}`}><span>{item.name}</span><div className="track"><div className="fill alt" style={{ width: `${Math.max(2, item.revenue / maxRevenue * 100)}%` }} /></div><span className="hv">{money(item.revenue)}</span></div>)}
        </div>
        <div className="card"><h3>Most selling products</h3><ul className="list">{report.topProducts.map((product, index) => (
          <li key={product.productId}><span className="rank-n">{index + 1}</span><div className="grow"><b>{product.name}</b><div className="muted small">{product.brand || '—'} · {money(product.revenue)}</div><div className="track"><div className="fill" style={{ width: `${product.unitsSold / maxSold * 100}%` }} /></div></div><span className="num"><b>{product.unitsSold}</b> <span className="muted small">sold</span></span></li>
        ))}</ul></div>
        <div className="card"><h3>Low stock alerts</h3>{report.lowStock.length ? <ul className="list">{report.lowStock.map((item) => <li key={item.variantId}>
          <div className="thumb"><ProductIllustration type={item.category || ''} color={item.label.split(' / ')[1] || 'Blue'} /></div><div className="grow"><b>{item.name}</b><div className="muted small">{item.label} · {item.barcode}</div></div>
          <span className={`pill ${item.stockQty === 0 ? 'bad' : 'warn'}`}>{item.stockQty === 0 ? 'Out' : `${item.stockQty} left`}</span>
        </li>)}</ul> : <div className="empty">All good — nothing is running low.</div>}<div style={{ marginTop: 8 }}><Link to="/admin/inventory" className="small">Open inventory →</Link></div></div>
        <div className="card"><h3>Revenue by brand</h3>{report.revenueByBrand.map((item) => <div className="hbar" key={item.id}><span>{item.name}</span><div className="track"><div className="fill alt" style={{ width: `${Math.max(2, item.revenue / maxBrandRevenue * 100)}%` }} /></div><span className="hv">{money(item.revenue)}</span></div>)}</div>
        <div className="card"><h3>Recent stock movements</h3><div className="table-wrap"><table><tbody>{report.recentMovements.map((move) => <tr key={move.id}>
          <td><b>{move.name}</b><div className="muted small">{move.label} · {move.barcode} · {getAge(Date.parse(move.createdAt))}</div></td><td><span className={`pill ${move.reason === 'sale' ? 'warn' : move.reason === 'stock_in' || move.reason === 'opening' ? 'ok' : move.reason === 'damaged' ? 'bad' : 'acc'}`}>{reasonLabel(move.reason)}</span></td>
          <td className={`num ${move.qtyChange > 0 ? 'pos' : 'neg'}`}>{move.qtyChange > 0 ? '+' : ''}{move.qtyChange}</td>
        </tr>)}</tbody></table></div></div>
      </div>
    </>
  )
}
