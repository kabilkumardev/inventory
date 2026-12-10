import { useCallback, useEffect, useState } from 'react'
import type { InventoryData } from '../types/inventory'
import { apiErrorMessage } from '../services/api'
import { emptyInventory, loadAdminInventory } from '../services/inventoryApi'

export default function useInventory(enabled: boolean) {
  const [inventory, setInventory] = useState<InventoryData>(emptyInventory)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!enabled) return false
    setLoading(true)
    try {
      setInventory(await loadAdminInventory())
      setError('')
      return true
    } catch (reason) {
      setError(apiErrorMessage(reason))
      return false
    } finally {
      setLoading(false)
    }
  }, [enabled])

  useEffect(() => {
    if (enabled) void refresh()
    else {
      setInventory(emptyInventory())
      setError('')
    }
  }, [enabled, refresh])

  return { inventory, loading, error, refresh }
}
