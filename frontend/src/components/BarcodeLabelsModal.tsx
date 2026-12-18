import type { Product } from '../types/inventory'
import type { BarcodeLabelDto } from '../services/inventoryApi'
import Code39Barcode from './Code39Barcode'
import { jsPDF } from 'jspdf'
import { useEffect } from 'react'

interface BarcodeLabelsModalProps {
  product: Product
  labels: BarcodeLabelDto[]
  loading: boolean
  error: string
  labelSettings: { widthMm: number; heightMm: number }
  onClose: () => void
}

const money = (amount: number) => `₹${Number(amount || 0).toLocaleString('en-IN')}`

export default function BarcodeLabelsModal({ product, labels, loading, error, labelSettings, onClose }: BarcodeLabelsModalProps) {
  useEffect(() => () => {
    document.querySelectorAll('style[data-lp46-print]').forEach((style) => style.remove())
  }, [])

  const renderLabels = () => labels.map((item) => (
    <div className="label-box" key={item.variantId}>
      <b>{item.brand || product.brand} · {item.name}</b>
      <div>{item.variant}</div>
      <Code39Barcode value={item.barcode} />
      <div className="lp">{money(Number(item.price))}</div>
    </div>
  ))

  const printLabels = () => {
    const width = Math.max(20, labelSettings.widthMm)
    const height = Math.max(20, labelSettings.heightMm)
    document.querySelectorAll('style[data-lp46-print]').forEach((style) => style.remove())

    const style = document.createElement('style')
    style.dataset.lp46Print = 'true'
    style.textContent = `
      @page { size: ${width}mm ${height}mm; margin: 0; }
      @media print {
        #print-area .labels { display: block; }
        #print-area .label-box {
          width: ${width}mm;
          height: ${height}mm;
          margin: 0;
          border: 0;
          padding: 8mm;
          break-after: page;
          page-break-after: always;
          overflow: hidden;
        }
        #print-area .label-box:last-child {
          break-after: auto;
          page-break-after: auto;
        }
        #print-area .barcode-image { height: 28mm; }
      }
    `
    document.head.appendChild(style)
    window.print()
  }

  const downloadPdf = () => {
    const width = Math.max(20, labelSettings.widthMm)
    const height = Math.max(20, labelSettings.heightMm)
    const pdf = new jsPDF({ unit: 'mm', format: [width, height], orientation: 'portrait', compress: true })
    const patterns: Record<string, string> = {
      '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
      '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
      '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw',
      C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn',
      G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
      K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww',
      O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwwn', R: 'wnnnnnwnw',
      S: 'nnwnnnwnw', T: 'nnnnwnwnw', U: 'wwnnnnnnw', V: 'nwwnnnnnw',
      W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn',
      '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn',
      '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn',
    }

    labels.forEach((item, index) => {
      if (index > 0) pdf.addPage([width, height], 'portrait')

      const title = `${item.brand || product.brand} · ${item.name}`.trim()
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(Math.max(13, Math.min(18, width / 7)))
      pdf.text(pdf.splitTextToSize(title, width - 12), width / 2, 10, { align: 'center' })

      pdf.setFontSize(Math.max(11, Math.min(15, width / 8)))
      pdf.text(pdf.splitTextToSize(item.variant, width - 12), width / 2, 17, { align: 'center' })

      const value = `*${item.barcode.toUpperCase()}*`
      if ([...value].every((character) => patterns[character])) {
        let units = 0
        const bars: Array<{ position: number; width: number }> = []
        for (let characterIndex = 0; characterIndex < value.length; characterIndex += 1) {
          const pattern = patterns[value[characterIndex]]
          for (let patternIndex = 0; patternIndex < pattern.length; patternIndex += 1) {
            if (patternIndex % 2 === 0) bars.push({ position: units, width: pattern[patternIndex] === 'w' ? 3 : 1 })
            units += pattern[patternIndex] === 'w' ? 3 : 1
          }
          if (characterIndex < value.length - 1) units += 1
        }
        const availableWidth = width - 12
        const barHeight = Math.max(12, Math.min(38, height * 0.24))
        const scale = availableWidth / units
        const left = 6
        const top = Math.max(22, height * 0.28)
        bars.forEach((bar) => pdf.rect(left + bar.position * scale, top, bar.width * scale, barHeight, 'F'))
      }

      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(Math.max(14, Math.min(20, width / 6)))
      pdf.text(money(Number(item.price)), width / 2, height - 8, { align: 'center' })
    })

    pdf.save(`${product.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'barcode-labels'}-${width}x${height}mm.pdf`)
  }

  return (
    <>
      <div className="modal-bg" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="labels-title">
          <div className="modal-head"><h2 id="labels-title">Barcode labels — {product.name}</h2><button className="btn icon" onClick={onClose} aria-label="Close">✕</button></div>
          {loading ? <div className="empty">Loading labels…</div> : error ? <div className="scan-err">{error}</div> : (
            <div className="labels">{renderLabels()}</div>
          )}
          <div className="label-size-summary muted small">LP46 Lite label size: {labelSettings.widthMm} × {labelSettings.heightMm} mm</div>
          <div className="modal-foot">
            <button className="btn" onClick={onClose}>Close</button>
            <button className="btn" disabled={loading || Boolean(error) || !labels.length} onClick={downloadPdf}>Download PDF</button>
            <button className="btn primary" disabled={loading || Boolean(error) || !labels.length} onClick={printLabels}>Print labels</button>
          </div>
        </div>
      </div>
      {!loading && !error && labels.length > 0 ? <div id="print-area" aria-hidden="true"><div className="labels">{renderLabels()}</div></div> : null}
    </>
  )
}
