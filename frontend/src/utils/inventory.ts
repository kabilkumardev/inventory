import type { Product, Variant } from '../types/inventory'

export const money = (amount: number) => `₹${Number(amount || 0).toLocaleString('en-IN')}`

export const labelVariant = (variant: Variant) => [variant.size, variant.color, variant.material].filter(Boolean).join(' / ')

export const totalStock = (product: Product) => product.variants.reduce((total, variant) => total + variant.stock, 0)

export const isLow = (product: Product, variant: Variant) => variant.stock <= (variant.lowStockThreshold ?? product.lowAt)

export function getAge(timestamp: number): string {
  const seconds = (Date.now() - timestamp) / 1000
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}
