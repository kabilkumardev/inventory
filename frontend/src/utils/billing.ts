import type { Product, Variant } from '../types/inventory'

export interface CartLine {
  product: Product
  variant: Variant
  quantity: number
  discountInput: string
}

export function moneyToCents(value: number): number {
  return Math.round(value * 100)
}

export function formatMoney(value: number | string): string {
  return Number(value).toLocaleString('en-IN', { style: 'currency', currency: 'INR' })
}

export function calculateCart(lines: CartLine[]) {
  return lines.reduce((totals, line) => {
    const unitPriceCents = moneyToCents(line.variant.sellingPrice ?? line.product.price)
    const subtotalCents = unitPriceCents * line.quantity
    const discountPercent = Math.min(100, Math.max(0, Number(line.discountInput) || 0))
    const discountCents = Math.round(subtotalCents * discountPercent / 100)
    const lineTotalCents = subtotalCents - discountCents
    const gstPercent = Math.max(0, line.product.gstPercent ?? 0)
    const gstCents = Math.round(lineTotalCents * gstPercent / (100 + gstPercent))
    return {
      subtotalCents: totals.subtotalCents + subtotalCents,
      discountCents: totals.discountCents + discountCents,
      gstCents: totals.gstCents + gstCents,
      grandTotalCents: totals.grandTotalCents + lineTotalCents,
    }
  }, { subtotalCents: 0, discountCents: 0, gstCents: 0, grandTotalCents: 0 })
}
