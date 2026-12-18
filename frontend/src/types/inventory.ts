export interface Variant {
  id: string
  apiId?: number
  size: string
  color: string
  material: string
  sizeId?: number | null
  colorId?: number | null
  materialId?: number | null
  stock: number
  sold: number
  sku?: string
  barcode: string
  costPrice?: number
  mrp?: number
  sellingPrice?: number
  lowStockThreshold?: number
}

export interface Product {
  id: string
  apiId?: number
  name: string
  type: string
  brand: string
  categoryId?: number | null
  brandId?: number | null
  subCategoryId?: number | null
  sizeSystemId?: number | null
  sub: string
  sizeSystem: string
  /** Selling price to the customer */
  price: number
  basePrice?: number
  /** Buying price from the wholesale dealer */
  costPrice?: number
  baseCostPrice?: number
  desc: string
  gstPercent?: number
  showInStore?: boolean
  lowAt: number
  baseLowAt?: number
  variants: Variant[]
  storeTotalStock?: number
  storeOnlyLeft?: number | null
  storeInStock?: boolean
  storeDisplayColor?: string | null
  storeColors?: string[]
  relatedProducts?: Product[]
}

export interface MasterIds {
  categories: Record<string, number>
  brands: Record<string, number>
  colors: Record<string, number>
  materials: Record<string, number>
  sizeSystems: Record<string, number>
  defaultSizeSystems: Record<string, string>
  subcategories: Record<string, Record<string, number>>
  sizes: Record<string, Record<string, number>>
}

export interface Masters {
  types: string[]
  brands: string[]
  subcategories: Record<string, string[]>
  sizeSystems: Record<string, string[]>
  colors: string[]
  colorHex?: Record<string, string | null>
  materials: string[]
  ids?: MasterIds
  barcodeLabel: { widthMm: number; heightMm: number }
}

export interface StockMove {
  ts: number
  code: string
  name: string
  label: string
  qty: number
  reason: 'Sale' | 'Stock In' | 'Damaged' | 'Adjustment'
  price: number
}

export interface InventoryData {
  masters: Masters
  products: Product[]
  seq: number
  moves: StockMove[]
  summary?: Array<{ name: string; units: number; skus: number; lowCount: number; outCount: number }>
  lowStock?: Array<{ variantId: number; barcode: string; stockQty: number; name: string; brand: string | null; label: string; category: string | null }>
  topSelling?: Array<{ productId: number; name: string; brand: string | null; unitsSold: number; revenue: number }>
  inventoryRows?: Array<{ product: Product; variant: Variant }>
}

export type Mode = 'in' | 'out' | 'lookup'

export interface ScanResult {
  name: string
  barcode: string
  size: string
  stock: number
  price: number
  product: Product
  variant: Variant
  before: number
  after: number
  mode: Mode
  qty: number
  ts: number
}

export interface ScanLog {
  id: string
  ts: number
  barcode: string
  productName: string
  mode: Mode
  qty: number
  stock: number | null
  status: 'success' | 'failed'
  message?: string
}
