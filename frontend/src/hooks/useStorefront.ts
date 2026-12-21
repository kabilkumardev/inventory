import { useEffect, useState } from 'react'
import type { Product } from '../types/inventory'
import { apiErrorMessage } from '../services/api'
import {
  getStoreProduct,
  listStoreBrands,
  listStoreCategories,
  listStoreProducts,
} from '../services/inventoryApi'

type StoreCategories = Awaited<ReturnType<typeof listStoreCategories>>
type StoreBrands = Awaited<ReturnType<typeof listStoreBrands>>

interface UseStorefrontOptions {
  isStorePage: boolean
  isProductPage: boolean
  productId?: string
}

export default function useStorefront({ isStorePage, isProductPage, productId }: UseStorefrontOptions) {
  const [categories, setCategories] = useState<StoreCategories>([])
  const [brands, setBrands] = useState<StoreBrands>([])
  const [products, setProducts] = useState<Product[]>([])
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [category, setCategory] = useState('All')
  const [brand, setBrand] = useState('All')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('featured')
  const [filtersReady, setFiltersReady] = useState(false)

  useEffect(() => {
    if (!isStorePage) return
    let active = true
    Promise.all([listStoreCategories(), listStoreBrands()]).then(([nextCategories, nextBrands]) => {
      if (!active) return
      setCategories(nextCategories)
      setBrands(nextBrands)
      setFiltersReady(true)
    }).catch((reason: unknown) => {
      if (active) setError(apiErrorMessage(reason))
    })
    return () => { active = false }
  }, [isStorePage])

  useEffect(() => {
    if (!isStorePage || isProductPage || !filtersReady) return
    let active = true
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
    // The effect owns this request, so its loading state starts with the request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(true)
      setError('')
    const categoryId = categories.find((item) => item.name === category)?.id
    const brandId = brands.find((item) => item.name === brand)?.id
    const storeSort = sort === 'low' ? 'price_asc' : sort === 'high' ? 'price_desc' : sort as 'featured' | 'popular'
      listStoreProducts({ categoryId, brandId, q: query.trim(), sort: storeSort, signal: controller.signal }).then((nextProducts) => {
        if (active) setProducts(nextProducts)
      }).catch((reason: unknown) => {
        if (active) setError(apiErrorMessage(reason))
      }).finally(() => {
        if (active) setLoading(false)
      })
    }, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [isStorePage, isProductPage, filtersReady, categories, brands, category, brand, query, sort])

  useEffect(() => {
    if (!isStorePage || !isProductPage || !productId) return
    let active = true
    const controller = new AbortController()
    // The effect owns this request, so its loading state starts with the request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDetailLoading(true)
    setDetailError('')
    setProduct(null)
    getStoreProduct(productId, controller.signal).then((nextProduct) => {
      if (active) setProduct(nextProduct)
    }).catch((reason: unknown) => {
      if (active) setDetailError(apiErrorMessage(reason))
    }).finally(() => {
      if (active) setDetailLoading(false)
    })
    return () => {
      active = false
      controller.abort()
    }
  }, [isStorePage, isProductPage, productId])

  return {
    categories,
    brands,
    products,
    product,
    loading,
    error,
    detailLoading,
    detailError,
    category,
    setCategory,
    brand,
    setBrand,
    query,
    setQuery,
    sort,
    setSort,
  }
}
