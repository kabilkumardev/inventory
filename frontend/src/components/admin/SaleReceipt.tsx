import { jsPDF } from 'jspdf'
import { createPortal } from 'react-dom'
import type { SaleDto } from '../../services/inventoryApi'
import { formatMoney } from '../../utils/billing'

interface SaleReceiptProps {
  sale: SaleDto
}

const paymentNames = { cash: 'Cash', upi: 'UPI', card: 'Card' }
const pdfMoney = (value: number | string) => `INR ${Number(value).toFixed(2)}`

function downloadPdf(sale: SaleDto) {
  const pdf = new jsPDF()
  const left = 14
  const right = 196
  let y = 18
  const writeLine = (text: string, options: { bold?: boolean; size?: number } = {}) => {
    if (y > 278) {
      pdf.addPage()
      y = 18
    }
    pdf.setFont('helvetica', options.bold ? 'bold' : 'normal')
    pdf.setFontSize(options.size ?? 10)
    pdf.text(text, left, y)
    y += 6
  }
  writeLine('Jaya Krishna Clothing Store', { bold: true, size: 16 })
  if (sale.storeAddress) writeLine(sale.storeAddress)
  if (sale.storePhone)   writeLine(`Phone: ${sale.storePhone}`)
  y += 3
  writeLine(`Invoice: ${sale.invoiceNumber}`, { bold: true })
  writeLine(`Date: ${new Date(sale.createdAt).toLocaleString('en-IN')}`)
  if (sale.customerName) writeLine(`Customer: ${sale.customerName}`)
  if (sale.customerPhone) writeLine(`Mobile: ${sale.customerPhone}`)
  y += 4
  writeLine('Items', { bold: true })
  for (const item of sale.items ?? []) {
    const title = `${item.productName}${item.variantLabel ? ` (${item.variantLabel})` : ''} - ${item.sku}`
    const lines = pdf.splitTextToSize(`${title}  |  ${item.quantity} x ${pdfMoney(item.unitPrice)}`, 178)
    for (const text of lines) writeLine(text)
    pdf.setFont('helvetica', 'bold')
    pdf.text(pdfMoney(item.lineTotal), right, y - 6, { align: 'right' })
    if (Number(item.discountAmount)) writeLine(`Discount: ${pdfMoney(item.discountAmount)}`)
    if (Number(item.gstAmount)) writeLine(`GST (${item.gstPercent}% inclusive): ${pdfMoney(item.gstAmount)}`)
  }
  y += 3
  writeLine(`Subtotal: ${pdfMoney(sale.subtotal)}`)
  writeLine(`Discount: ${pdfMoney(sale.discountTotal)}`)
  writeLine(`GST included: ${pdfMoney(sale.gstTotal)}`)
  writeLine(`Grand total: ${pdfMoney(sale.grandTotal)}`, { bold: true, size: 13 })
  writeLine(`Amount received: ${pdfMoney(sale.amountReceived)}`)
  writeLine(`Change: ${pdfMoney(sale.changeDue)}`)
  for (const payment of sale.payments ?? []) {
    writeLine(`Paid by ${paymentNames[payment.method]}: ${pdfMoney(payment.amount)}`)
  }
  writeLine('Thank you for shopping with us!')
  pdf.save(`${sale.invoiceNumber}.pdf`)
}

export default function SaleReceipt({ sale }: SaleReceiptProps) {
  const receipt = (
    <section className="card receipt-print">
      <div className="receipt-head">
        <div>
          <div className="muted small">Jaya Krishna Clothing Store</div>
          <h2>{sale.invoiceNumber}</h2>
          <div className="muted small">{new Date(sale.createdAt).toLocaleString('en-IN')}</div>
        </div>
        <div className="receipt-actions">
          <button className="btn" type="button" onClick={() => window.print()}>Print</button>
          <button className="btn primary" type="button" onClick={() => downloadPdf(sale)}>Download PDF</button>
        </div>
      </div>
      {(sale.storeAddress || sale.storePhone || sale.customerName || sale.customerPhone) ? (
        <div className="receipt-meta">
          <div>{sale.storeAddress}</div>
          <div>{sale.storePhone ? `Store phone: ${sale.storePhone}` : ''}</div>
          {sale.customerName ? <div>Customer: {sale.customerName}</div> : null}
          {sale.customerPhone ? <div>Mobile: {sale.customerPhone}</div> : null}
        </div>
      ) : null}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Product</th><th>SKU</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Discount</th><th className="num">GST</th><th className="num">Total</th></tr></thead>
          <tbody>{(sale.items ?? []).map((item) => (
            <tr key={item.id}>
              <td>{item.productName}<div className="muted small">{item.variantLabel}</div></td>
              <td>{item.sku}</td>
              <td className="num">{item.quantity}</td>
              <td className="num">{formatMoney(item.unitPrice)}</td>
              <td className="num">{formatMoney(item.discountAmount)}</td>
              <td className="num">{item.gstPercent}%<div className="muted small">{formatMoney(item.gstAmount)}</div></td>
              <td className="num">{formatMoney(item.lineTotal)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="receipt-totals">
        <div><span>Subtotal</span><b>{formatMoney(sale.subtotal)}</b></div>
        <div><span>Discount</span><b>{formatMoney(sale.discountTotal)}</b></div>
        <div><span>GST included in prices</span><b>{formatMoney(sale.gstTotal)}</b></div>
        <div className="receipt-grand"><span>Grand total</span><b>{formatMoney(sale.grandTotal)}</b></div>
        <div><span>Amount received</span><b>{formatMoney(sale.amountReceived)}</b></div>
        <div><span>Change</span><b>{formatMoney(sale.changeDue)}</b></div>
      </div>
      <div className="muted small">Payment: {(sale.payments ?? []).map((payment) => `${paymentNames[payment.method]} ${formatMoney(payment.amount)}`).join(' · ')}</div>
    </section>
  )
  return <>{receipt}{createPortal(<div id="invoice-print-root">{receipt}</div>, document.body)}</>
}
