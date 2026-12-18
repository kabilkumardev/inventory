import type { InventoryData, Masters, Mode, Product, ScanResult, StockMove, Variant } from '../types/inventory'
import { apiRequest } from './api'
import type { ModuleInfo, PermissionMap, RoleRef, SessionUser } from '../types/permissions'

interface Envelope<T> {
  data: T
}

interface Page<T> extends Envelope<T[]> {
  meta: { page: number; limit: number; total: number }
}

export type SalePaymentMethod = 'cash' | 'upi' | 'card'

export interface SaleDto {
  id: number
  invoiceNumber: string
  paymentStatus: 'paid'
  customerName: string | null
  customerPhone: string | null
  storeAddress: string | null
  storePhone: string | null
  subtotal: string
  discountTotal: string
  gstTotal: string
  grandTotal: string
  amountReceived: string
  changeDue: string
  createdAt: string
  items?: Array<{
    id: number
    productName: string
    sku: string
    barcode: string
    variantLabel: string
    unitPrice: string
    quantity: number
    discountPercent: string
    discountAmount: string
    gstPercent: string
    taxableAmount: string
    gstAmount: string
    lineTotal: string
  }>
  payments?: Array<{
    id: number
    method: SalePaymentMethod
    amount: string
    confirmed: boolean
  }>
}

interface RefDto {
  id: number
  name: string
  isActive?: boolean
}

interface CategoryDto extends RefDto {
  defaultSizeSystemId: number | null
  subCategories: Array<RefDto & { categoryId: number }>
}

interface SizeSystemDto extends RefDto {
  sizes: Array<RefDto & { sizeSystemId: number }>
}

export interface MastersDto {
  categories: CategoryDto[]
  brands: RefDto[]
  sizeSystems: SizeSystemDto[]
  colors: Array<RefDto & { hexCode: string | null }>
  materials: RefDto[]
  barcodeLabel: { widthMm: number; heightMm: number }
}

interface VariantDto {
  id: number
  productId: number
  sku: string
  barcode: string
  sizeId: number | null
  colorId: number | null
  materialId: number | null
  costPrice?: string | number
  mrp: string | number
  sellingPrice: string | number
  stockQty: number
  soldQty: number
  lowStockThreshold: number
  size: RefDto | null
  color: (RefDto & { hexCode?: string | null }) | null
  material: RefDto | null
  product?: ProductBaseDto
}

interface ProductBaseDto {
  id: number
  name: string
  description: string | null
  gstPercent: string | number
  showInStore?: boolean
  categoryId: number | null
  brandId: number | null
  subCategoryId: number | null
  sizeSystemId: number | null
  category: RefDto | null
  brand: RefDto | null
  subCategory: RefDto | null
  sizeSystem: RefDto | null
}

interface ProductDto extends ProductBaseDto {
  variants: VariantDto[]
  price: number | null
  totalStock: number
  totalSold: number
}

interface MovementDto {
  id: number
  reason: 'opening' | 'stock_in' | 'sale' | 'return' | 'damaged' | 'adjustment'
  qtyChange: number
  createdAt: string
  variant?: {
    barcode: string
    product?: { name: string }
    size?: RefDto | null
    color?: RefDto | null
    material?: RefDto | null
  }
}

interface InventoryRowDto extends VariantDto {
  product: ProductBaseDto
}

interface InventorySummaryDto {
  name: string
  units: number
  skus: number
  lowCount: number
  outCount: number
}

interface LowStockDto {
  variantId: number
  barcode: string
  stockQty: number
  name: string
  brand: string | null
  label: string
  category: string | null
}

interface TopSellingDto {
  productId: number
  name: string
  brand: string | null
  unitsSold: number
  revenue: number
}

type MasterEnvelope = Envelope<MastersDto>

/** The signed-in user, with their role and privileges */
export type ApiUser = SessionUser

export interface DashboardDto {
  tiles: {
    products: number
    variants: number
    units: number
    stockValue: number
    unitsSold: number
    revenue: number
    lowStock: number
    outOfStock: number
  }
  sales: {
    days: Array<{ date: string; units: number; revenue: number }>
    totalRevenue: number
    totalUnits: number
  }
  stockByCategory: Array<{ name: string; units: number; skus: number; lowCount: number; outCount: number }>
  revenueByCategory: Array<{ id: number; name: string; unitsSold: number; revenue: number }>
  revenueByBrand: Array<{ id: number; name: string; unitsSold: number; revenue: number }>
  topProducts: Array<{ productId: number; name: string; brand: string | null; unitsSold: number; revenue: number }>
  lowStock: Array<{ variantId: number; barcode: string; stockQty: number; name: string; brand: string | null; label: string; category: string | null }>
  recentMovements: Array<{ id: number; createdAt: string; reason: MovementDto['reason']; qtyChange: number; name: string; label: string; barcode: string }>
}

interface StoreCardDto {
  id: number
  name: string
  category: string | null
  categoryId: number | null
  brand: string | null
  subCategory: string | null
  price: number | null
  mrp: number | null
  colors: Array<{ name: string; hex: string | null }>
  displayColor: string | null
  inStock: boolean
  onlyLeft: number | null
}

interface StoreVariantDto {
  id: number
  sku: string
  size: RefDto | null
  color: (RefDto & { hex?: string | null }) | null
  material: RefDto | null
  mrp: number
  price: number
  stock: number
}

interface StoreProductDto extends StoreCardDto {
  description: string | null
  sizeSystem: string | null
  variants: StoreVariantDto[]
  related: StoreCardDto[]
}

export interface BarcodeLabelDto {
  variantId: number
  barcode: string
  brand: string | null
  name: string
  variant: string
  mrp: string | number
  price: string | number
}

const emptyMasters = (): Masters => ({
  types: [],
  brands: [],
  subcategories: {},
  sizeSystems: {},
  colors: [],
  colorHex: {},
  materials: [],
  barcodeLabel: { widthMm: 100, heightMm: 150 },
  ids: {
    categories: {},
    brands: {},
    colors: {},
    materials: {},
    sizeSystems: {},
    defaultSizeSystems: {},
    subcategories: {},
    sizes: {},
  },
})

export function mapMasters(dto: MastersDto): Masters {
  const ids = {
    categories: Object.fromEntries(dto.categories.map((item) => [item.name, item.id])),
    brands: Object.fromEntries(dto.brands.map((item) => [item.name, item.id])),
    colors: Object.fromEntries(dto.colors.map((item) => [item.name, item.id])),
    materials: Object.fromEntries(dto.materials.map((item) => [item.name, item.id])),
    sizeSystems: Object.fromEntries(dto.sizeSystems.map((item) => [item.name, item.id])),
    defaultSizeSystems: Object.fromEntries(dto.categories.flatMap((category) => {
      const system = dto.sizeSystems.find((item) => item.id === category.defaultSizeSystemId)
      return system ? [[category.name, system.name]] : []
    })),
    subcategories: Object.fromEntries(dto.categories.map((category) => [
      category.name,
      Object.fromEntries(category.subCategories.map((item) => [item.name, item.id])),
    ])),
    sizes: Object.fromEntries(dto.sizeSystems.map((system) => [
      system.name,
      Object.fromEntries(system.sizes.map((item) => [item.name, item.id])),
    ])),
  }
  return {
    types: dto.categories.filter((item) => item.isActive !== false).map((item) => item.name),
    brands: dto.brands.filter((item) => item.isActive !== false).map((item) => item.name),
    subcategories: Object.fromEntries(dto.categories.map((category) => [
      category.name,
      category.subCategories.filter((item) => item.isActive !== false).map((item) => item.name),
    ])),
    sizeSystems: Object.fromEntries(dto.sizeSystems.filter((system) => system.isActive !== false).map((system) => [
      system.name,
      system.sizes.filter((item) => item.isActive !== false).map((item) => item.name),
    ])),
    colors: dto.colors.filter((item) => item.isActive !== false).map((item) => item.name),
    colorHex: Object.fromEntries(dto.colors.map((item) => [item.name, item.hexCode])),
    materials: dto.materials.filter((item) => item.isActive !== false).map((item) => item.name),
    barcodeLabel: dto.barcodeLabel || { widthMm: 100, heightMm: 150 },
    ids,
  }
}

function mapVariant(dto: VariantDto): Variant {
  return {
    id: String(dto.id),
    apiId: dto.id,
    size: dto.size?.name || '',
    color: dto.color?.name || '',
    material: dto.material?.name || '',
    sizeId: dto.sizeId,
    colorId: dto.colorId,
    materialId: dto.materialId,
    stock: dto.stockQty,
    sold: dto.soldQty,
    sku: dto.sku,
    barcode: dto.barcode,
    costPrice: Number(dto.costPrice ?? 0),
    mrp: Number(dto.mrp),
    sellingPrice: Number(dto.sellingPrice),
    lowStockThreshold: dto.lowStockThreshold,
  }
}

function mapProductBase(dto: ProductBaseDto): Omit<Product, 'variants' | 'price' | 'lowAt'> {
  return {
    id: String(dto.id),
    apiId: dto.id,
    name: dto.name,
    type: dto.category?.name || '',
    brand: dto.brand?.name || '',
    categoryId: dto.categoryId,
    brandId: dto.brandId,
    subCategoryId: dto.subCategoryId,
    sizeSystemId: dto.sizeSystemId,
    sub: dto.subCategory?.name || '',
    sizeSystem: dto.sizeSystem?.name || '',
    desc: dto.description || '',
    gstPercent: Number(dto.gstPercent || 0),
    showInStore: dto.showInStore,
  }
}

export async function searchPosProducts(input: {
  q?: string
  categoryId?: number
  brandId?: number
  signal?: AbortSignal
}): Promise<Product[]> {
  const query = new URLSearchParams({ page: '1', limit: '100' })
  if (input.q) query.set('q', input.q)
  if (input.categoryId) query.set('categoryId', String(input.categoryId))
  if (input.brandId) query.set('brandId', String(input.brandId))
  const response = await apiRequest<Page<ProductDto>>(`/products?${query}`, { signal: input.signal })
  return response.data.map(mapProduct)
}

export async function lookupPosBarcode(barcode: string): Promise<{ product: Product; variant: Variant }> {
  const response = await apiRequest<Envelope<VariantDto>>(`/products/barcode/${encodeURIComponent(barcode)}`)
  const dto = response.data
  if (!dto.product) throw new Error('The barcode response did not include product details.')
  return { product: mapProduct({ ...dto.product, variants: [dto], price: Number(dto.sellingPrice), totalStock: dto.stockQty, totalSold: dto.soldQty }), variant: mapVariant(dto) }
}

export interface CreateSaleInput {
  requestId: string
  customerName?: string
  customerPhone?: string
  storeAddress?: string
  storePhone?: string
  items: Array<{ barcode: string; quantity: number; discountPercent: number }>
  payments: Array<{ method: SalePaymentMethod; amountCents: number; confirmed: boolean }>
}

export async function createSale(input: CreateSaleInput): Promise<SaleDto> {
  const response = await apiRequest<Envelope<SaleDto>>('/billing', { method: 'POST', body: input })
  return response.data
}

export async function listSales(input: {
  q?: string
  from?: string
  to?: string
  page?: number
  limit?: number
  signal?: AbortSignal
}): Promise<{ data: SaleDto[]; meta: { page: number; limit: number; total: number } }> {
  const query = new URLSearchParams({ page: String(input.page || 1), limit: String(input.limit || 20) })
  if (input.q) query.set('q', input.q)
  if (input.from) query.set('from', input.from)
  if (input.to) query.set('to', input.to)
  return apiRequest(`/billing?${query}`, { signal: input.signal })
}

<<<<<<< HEAD
export async function getSale(id: number, signal?: AbortSignal): Promise<SaleDto> {
  const response = await apiRequest<Envelope<SaleDto>>(`/billing/${id}`, { signal })
=======
export interface StaffUserDto {
  id: number
  name: string
  email: string
  phone: string | null
  roleId: number
  role: RoleRef | null
  employeeCode: string | null
  incentivePercent: string | number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface StaffUserInput {
  name: string
  email: string
  phone: string
  employeeCode: string
  incentivePercent: number
  roleId: number
  isActive: boolean
  /** Required when creating; blank keeps the current password when editing */
  password: string
}

/** Staff accounts that can sign in to the admin panel. */
export async function listUsers(input: {
  q?: string
  roleId?: number | ''
  status?: 'active' | 'inactive' | ''
  page?: number
  limit?: number
}): Promise<Page<StaffUserDto>> {
  const query = new URLSearchParams({ page: String(input.page || 1), limit: String(input.limit || 20) })
  if (input.q) query.set('q', input.q)
  if (input.roleId) query.set('roleId', String(input.roleId))
  if (input.status) query.set('status', input.status)
  return apiRequest(`/users?${query}`)
}

export async function saveUser(id: number | null, input: StaffUserInput): Promise<StaffUserDto> {
  const response = await apiRequest<Envelope<StaffUserDto>>(id ? `/users/${id}` : '/users', {
    method: id ? 'PUT' : 'POST',
    body: input,
  })
  return response.data
}

export interface RoleDto extends RoleRef {
  description: string | null
  permissions: PermissionMap
  userCount: number
}

export interface RoleInput {
  name: string
  description: string
  permissions: PermissionMap
}

/** All roles, plus the modules and privileges the role editor offers. */
export async function listRoles(): Promise<{ roles: RoleDto[]; modules: ModuleInfo[] }> {
  const response = await apiRequest<Envelope<RoleDto[]> & { meta: { modules: ModuleInfo[] } }>('/roles')
  return { roles: response.data, modules: response.meta.modules }
}

export async function saveRole(id: number | null, input: RoleInput): Promise<RoleDto> {
  const response = await apiRequest<Envelope<RoleDto>>(id ? `/roles/${id}` : '/roles', {
    method: id ? 'PUT' : 'POST',
    body: input,
  })
  return response.data
}

export async function deleteRole(id: number): Promise<void> {
  await apiRequest<void>(`/roles/${id}`, { method: 'DELETE' })
}

export async function getSale(id: number): Promise<SaleDto> {
  const response = await apiRequest<Envelope<SaleDto>>(`/billing/${id}`)
>>>>>>> c5092a1 (admin users and price margin changes)
  return response.data
}

export function mapProduct(dto: ProductDto): Product {
  const variants = dto.variants.map(mapVariant)
  const price = Number(dto.price ?? variants[0]?.sellingPrice ?? 0)
  const lowAt = variants.length ? Math.min(...variants.map((variant) => variant.lowStockThreshold || 0)) : 5
  // Highest variant cost, so the profit shown is never overstated
  const costPrice = variants.length ? Math.max(...variants.map((variant) => variant.costPrice || 0)) : 0
  return {
    ...mapProductBase(dto),
    price,
    basePrice: price,
    costPrice,
    baseCostPrice: costPrice,
    lowAt,
    baseLowAt: lowAt,
    variants,
  }
}

function mapMovement(dto: MovementDto): StockMove {
  const labels = [dto.variant?.size?.name, dto.variant?.color?.name, dto.variant?.material?.name].filter(Boolean)
  const reason: StockMove['reason'] = dto.reason === 'sale' ? 'Sale'
    : dto.reason === 'damaged' ? 'Damaged'
      : dto.reason === 'adjustment' ? 'Adjustment' : 'Stock In'
  return {
    ts: Date.parse(dto.createdAt),
    code: dto.variant?.barcode || '',
    name: dto.variant?.product?.name || '',
    label: labels.join(' / '),
    qty: dto.qtyChange,
    reason,
    price: 0,
  }
}

export async function loadAdminInventory(): Promise<InventoryData> {
  const [mastersResponse, firstPage, movementResponse, summaryResponse, lowStockResponse, topSellingResponse, inventoryFirstPage] = await Promise.all([
    apiRequest<MasterEnvelope>('/masters'),
    apiRequest<Page<ProductDto>>('/products?page=1&limit=100'),
    apiRequest<Page<MovementDto>>('/inventory/movements?page=1&limit=200'),
    apiRequest<Envelope<InventorySummaryDto[]>>('/inventory/summary'),
    apiRequest<Envelope<LowStockDto[]>>('/inventory/low-stock?limit=8'),
    apiRequest<Envelope<TopSellingDto[]>>('/inventory/top-selling?limit=6'),
    apiRequest<Page<InventoryRowDto>>('/inventory?page=1&limit=200'),
  ])
  const products = [...firstPage.data]
  for (let page = 2; products.length < firstPage.meta.total; page += 1) {
    const next = await apiRequest<Page<ProductDto>>(`/products?page=${page}&limit=100`)
    if (!next.data.length) throw new Error('The products endpoint returned an incomplete paginated response.')
    products.push(...next.data)
  }
  const inventoryRows = [...inventoryFirstPage.data]
  for (let page = 2; inventoryRows.length < inventoryFirstPage.meta.total; page += 1) {
    const next = await apiRequest<Page<InventoryRowDto>>(`/inventory?page=${page}&limit=200`)
    if (!next.data.length) throw new Error('The inventory endpoint returned an incomplete paginated response.')
    inventoryRows.push(...next.data)
  }
  return {
    masters: mapMasters(mastersResponse.data),
    products: products.map(mapProduct),
    seq: 0,
    moves: movementResponse.data.map(mapMovement),
    summary: summaryResponse.data,
    lowStock: lowStockResponse.data,
    topSelling: topSellingResponse.data,
    inventoryRows: inventoryRows.map((row) => {
      const product: Product = {
        ...mapProductBase(row.product),
        price: Number(row.sellingPrice),
        lowAt: row.lowStockThreshold,
        variants: [],
      }
      return { product, variant: mapVariant(row) }
    }),
  }
}

export async function getDashboard(days = 7, signal?: AbortSignal): Promise<DashboardDto> {
  const response = await apiRequest<Envelope<DashboardDto>>(`/dashboard?days=${days}`, { signal })
  return response.data
}

export async function listStoreCategories(): Promise<Array<RefDto & { productCount: number }>> {
  const response = await apiRequest<Envelope<Array<RefDto & { productCount: number }>>>('/store/categories', { authenticated: false })
  return response.data
}

export async function listStoreBrands(): Promise<RefDto[]> {
  const response = await apiRequest<Envelope<RefDto[]>>('/store/brands', { authenticated: false })
  return response.data
}

function mapStoreCard(dto: StoreCardDto): Product {
  const colorNames = dto.colors.map((color) => color.name)
  return {
    id: String(dto.id),
    apiId: dto.id,
    name: dto.name,
    type: dto.category || '',
    brand: dto.brand || '',
    sub: dto.subCategory || '',
    sizeSystem: '',
    price: Number(dto.price || 0),
    desc: '',
    lowAt: 0,
    variants: [],
    storeTotalStock: dto.inStock ? Math.max(dto.onlyLeft || 1, 1) : 0,
    storeOnlyLeft: dto.onlyLeft,
    storeInStock: dto.inStock,
    storeDisplayColor: dto.displayColor,
    storeColors: colorNames.length ? colorNames : dto.displayColor ? [dto.displayColor] : [],
  }
}

function mapStoreDetail(dto: StoreProductDto): Product {
  const variants = dto.variants.map((variant): Variant => ({
    id: String(variant.id),
    apiId: variant.id,
    size: variant.size?.name || '',
    color: variant.color?.name || '',
    material: variant.material?.name || '',
    stock: variant.stock,
    sold: 0,
    barcode: variant.sku,
    mrp: variant.mrp,
    sellingPrice: variant.price,
  }))
  const product = mapStoreCard(dto)
  return {
    ...product,
    desc: dto.description || '',
    sizeSystem: dto.sizeSystem || '',
    variants,
    storeTotalStock: variants.reduce((total, variant) => total + variant.stock, 0),
    relatedProducts: dto.related.map(mapStoreCard),
  }
}

export async function listStoreProducts(params: {
  categoryId?: number
  brandId?: number
  q?: string
  sort?: 'featured' | 'popular' | 'price_asc' | 'price_desc' | 'newest'
  signal?: AbortSignal
}): Promise<Product[]> {
  const query = new URLSearchParams({ page: '1', limit: '60', sort: params.sort || 'featured' })
  if (params.categoryId) query.set('categoryId', String(params.categoryId))
  if (params.brandId) query.set('brandId', String(params.brandId))
  if (params.q) query.set('q', params.q)
  const products: StoreCardDto[] = []
  for (let page = 1; ; page += 1) {
    query.set('page', String(page))
    const response = await apiRequest<Page<StoreCardDto>>(`/store/products?${query}`, { authenticated: false, signal: params.signal })
    products.push(...response.data)
    if (products.length >= response.meta.total) break
    if (!response.data.length) throw new Error('The store endpoint returned an incomplete paginated response.')
  }
  return products.map(mapStoreCard)
}

export async function getStoreProduct(id: string, signal?: AbortSignal): Promise<Product> {
  const response = await apiRequest<Envelope<StoreProductDto>>(`/store/products/${encodeURIComponent(id)}`, { authenticated: false, signal })
  return mapStoreDetail(response.data)
}

export async function saveProduct(product: Product, masters: Masters): Promise<Product> {
  const ids = masters.ids
  const categoryId = ids?.categories[product.type] || product.categoryId
  const brandId = ids?.brands[product.brand] || product.brandId || null
  const subCategoryId = ids?.subcategories[product.type]?.[product.sub] || product.subCategoryId || null
  const sizeSystemId = ids?.sizeSystems[product.sizeSystem] || product.sizeSystemId || null
  if (!categoryId) throw new Error(`Unknown product type “${product.type}”; refresh Masters and try again.`)
  const priceChanged = product.basePrice !== undefined && product.basePrice !== product.price
  const costChanged = product.baseCostPrice !== product.costPrice
  const lowStockThresholdChanged = product.baseLowAt !== undefined && product.baseLowAt !== product.lowAt

  const payload = {
    name: product.name,
    categoryId,
    brandId,
    subCategoryId,
    sizeSystemId,
    price: product.price,
    lowStockThreshold: product.lowAt,
    description: product.desc,
    gstPercent: product.gstPercent || 0,
    showInStore: product.showInStore !== false,
    variants: product.variants.map((variant) => ({
      ...(variant.apiId ? { id: variant.apiId } : {}),
      sizeId: (variant.size ? ids?.sizes[product.sizeSystem]?.[variant.size] : null) ?? variant.sizeId ?? null,
      colorId: (variant.color ? ids?.colors[variant.color] : null) ?? variant.colorId ?? null,
      materialId: (variant.material ? ids?.materials[variant.material] : null) ?? variant.materialId ?? null,
      barcode: variant.barcode.trim(),
      costPrice: costChanged ? product.costPrice ?? 0 : variant.costPrice ?? product.costPrice ?? 0,
      mrp: priceChanged ? Math.max(variant.mrp ?? product.price, product.price) : variant.mrp ?? product.price,
      sellingPrice: priceChanged ? product.price : variant.sellingPrice ?? product.price,
      stockQty: variant.stock,
      lowStockThreshold: lowStockThresholdChanged ? product.lowAt : variant.lowStockThreshold ?? product.lowAt,
    })),
  }
  const path = product.apiId ? `/products/${product.apiId}` : '/products'
  const response = await apiRequest<Envelope<ProductDto>>(path, {
    method: product.apiId ? 'PUT' : 'POST',
    body: payload,
  })
  return mapProduct(response.data)
}

export async function deleteProduct(id: number): Promise<void> {
  await apiRequest<void>(`/products/${id}`, { method: 'DELETE' })
}

export async function adjustInventory(barcode: string, delta: number, reason: 'sale' | 'stock_in' | 'damaged' | 'adjustment'): Promise<void> {
  await apiRequest('/inventory/adjust', { method: 'POST', body: { barcode, delta, reason } })
}

export async function setInventoryStock(variantId: number, stockQty: number): Promise<void> {
  await apiRequest(`/inventory/variants/${variantId}/stock`, { method: 'PUT', body: { stockQty } })
}

interface ScanResponseDto {
  name: string
  barcode: string
  size: string
  stock: number
  price: string | number
  mode: Mode
  qty: number
  before: number
  after: number
  variant: VariantDto
}

export async function scanInventory(barcode: string, mode: Mode, qty: number): Promise<ScanResult> {
  const response = await apiRequest<Envelope<ScanResponseDto>>('/inventory/scan', {
    method: 'POST',
    body: { barcode, mode, qty },
  })
  const dto = response.data
  const variant = dto.variant
  const productDto = variant.product
  if (!productDto) throw new Error('The scan response did not include product details.')
  const mappedVariant = mapVariant(variant)
  const product: Product = {
    ...mapProductBase(productDto),
    price: Number(dto.price),
    lowAt: variant.lowStockThreshold,
    variants: [mappedVariant],
  }
  return {
    name: dto.name,
    barcode: dto.barcode,
    size: dto.size,
    stock: dto.stock,
    price: Number(dto.price),
    product,
    variant: mappedVariant,
    before: dto.before,
    after: dto.after,
    mode: dto.mode,
    qty: dto.qty,
    ts: Date.now(),
  }
}

export async function createMaster(kind: string, name: string, masters: Masters, key: string, hexCode?: string): Promise<void> {
  const ids = masters.ids
  const body: Record<string, unknown> = { name }
  if (key.startsWith('sub:')) body.categoryId = ids?.categories[key.slice(4)]
  else if (key.startsWith('size:')) body.sizeSystemId = ids?.sizeSystems[key.slice(5)]
  else if (kind === 'categories') body.defaultSizeSystemId = null
  else if (kind === 'colors') body.hexCode = hexCode || null
  await apiRequest(`/masters/${kind}`, { method: 'POST', body })
}

export async function deleteMaster(kind: string, id: number): Promise<void> {
  await apiRequest<void>(`/masters/${kind}/${id}`, { method: 'DELETE' })
}

export async function saveBarcodeLabelSettings(widthMm: number, heightMm: number): Promise<{ widthMm: number; heightMm: number }> {
  const response = await apiRequest<Envelope<{ widthMm: number; heightMm: number }>>('/masters/barcode-label/settings', {
    method: 'PATCH',
    body: { widthMm, heightMm },
  })
  return response.data
}

export async function getProductLabels(id: number): Promise<BarcodeLabelDto[]> {
  const response = await apiRequest<Envelope<BarcodeLabelDto[]>>(`/products/${id}/labels`)
  return response.data
}

export function emptyInventory(): InventoryData {
  return { masters: emptyMasters(), products: [], seq: 0, moves: [] }
}
