import type { RefObject } from 'react'
import NumberInput from '../../components/NumberInput'
import type { Mode, Product, ScanLog, ScanResult, Variant } from '../../types/inventory'
import { money } from '../../utils/inventory'
import ProductIllustration from '../../components/ProductIllustration'
import StatusPill from '../../components/StatusPill'

type InventoryRow = { product: Product; variant: Variant }
type LastScan = ScanResult | { barcode: string; error: string } | null

interface BarcodeScanPageProps {
  allVariants: InventoryRow[]
  /** Scan modes the user's role allows */
  allowedModes: Mode[]
  scannerDetected: boolean
  mode: Mode
  qty: number
  code: string
  lastScan: LastScan
  log: ScanLog[]
  loading: boolean
  flash: 'success' | 'error' | null
  inputRef: RefObject<HTMLInputElement | null>
  onModeChange: (mode: Mode) => void
  onQtyChange: (qty: number) => void
  onCodeChange: (code: string) => void
  onScan: (code: string) => void
  onClearLog: () => void
}

export default function BarcodeScanPage({
  allVariants, allowedModes, scannerDetected, mode, qty, code, lastScan, log, loading, flash, inputRef,
  onModeChange, onQtyChange, onCodeChange, onScan, onClearLog,
}: BarcodeScanPageProps) {
  const modes: Array<[Mode, string, string]> = [
    ['in', 'Stock In', '+ adds to stock (new arrivals)'],
    ['out', 'Sale / Stock Out', '− removes & counts as sold'],
    ['lookup', 'Lookup', 'only shows details'],
  ]
  const visibleModes = modes.filter(([scanMode]) => allowedModes.includes(scanMode))
  const samples = allVariants.filter((_, index) => index % 4 === 0).slice(0, 8)

  return (
    <div className="grid-main"><div className="stack">
      <div className="card">
        <div className={`scanner-status-card${scannerDetected ? ' detected' : ''}`} role="status" aria-live="polite">
          <span className="scanner-status-dot" aria-hidden="true" />
          <div><b>Barcode scanner: {scannerDetected ? 'Detected' : 'Not detected'}</b>
            <div className="muted small">{scannerDetected
              ? 'Barcode input was detected during this session.'
              : 'Scan a barcode to check the scanner. A USB scanner cannot be verified while idle.'}</div>
          </div>
        </div>
        <div className="seg">{visibleModes.map(([scanMode, title, description]) => <button key={scanMode} className={`seg-btn m-${scanMode} ${mode === scanMode ? 'active' : ''}`} onClick={() => onModeChange(scanMode)}><b>{title}</b><span>{description}</span></button>)}</div>
        <form className="scan-row" onSubmit={(event) => { event.preventDefault(); onScan(code) }}>
          <input ref={inputRef} className="scan-input" value={code} onChange={(event) => onCodeChange(event.target.value)} placeholder="Scan barcode or type code + Enter" autoComplete="off" autoFocus />
          <label className="inline">Qty <NumberInput min={1} value={qty} onChange={onQtyChange} style={{ width: 72 }} /></label>
          <button className="btn primary" disabled={loading}>{loading ? 'Scanning…' : 'Apply'}</button>
        </form>
        <div className="muted small">Scan with the focused input, or use a fast scanner anywhere in the admin area when no input is focused.</div>
      </div>
      <div className={`card scan-result-card${flash ? ` flash-${flash}` : ''}`} aria-live="polite">
        {loading ? <div className="empty"><span className="scan-spinner" aria-hidden="true" />Looking up barcode…</div>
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
      <div className="card"><h3>No scanner? Simulate a scan</h3><div className="chips">{samples.map(({ product, variant }) => <button key={variant.id} className="chip" onClick={() => onScan(variant.barcode)}><code>{variant.barcode}</code> <span className="small muted">{product.name} · {variant.size}</span></button>)}</div></div>
    </div>
      <div className="card"><div className="scan-log-head"><h3>Scans this session</h3><button className="btn sm" onClick={onClearLog} disabled={!log.length}>Clear</button></div>{log.length ? <ul className="list">{log.map((entry) => <li key={entry.id}>
        <div className="grow"><b>{entry.productName}</b><div className="muted small"><code>{entry.barcode}</code> · {new Date(entry.ts).toLocaleTimeString('en-IN')}</div></div>
        <span className={`pill ${entry.status === 'success' ? 'ok' : 'bad'}`}>{entry.status === 'success' ? 'Success' : entry.message || 'Failed'}</span>
        <span className="muted small">{entry.mode === 'in' ? `+${entry.qty}` : entry.mode === 'out' ? `−${entry.qty}` : 'lookup'}{entry.stock === null ? '' : ` · ${entry.stock} in stock`}</span>
      </li>)}</ul> : <div className="empty">No scans yet</div>}</div>
    </div>
  )
}
