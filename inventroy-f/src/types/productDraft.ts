import type { Product } from './inventory'

export type ProductDraft = Omit<Product, 'id'> & { id: string | null }
