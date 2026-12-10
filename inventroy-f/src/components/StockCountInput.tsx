import { useEffect, useState } from 'react'

interface StockCountInputProps {
  stock: number
  onCommit: (value: string) => void
}

export default function StockCountInput({ stock, onCommit }: StockCountInputProps) {
  const [value, setValue] = useState(String(stock))

  useEffect(() => setValue(String(stock)), [stock])

  const commit = () => {
    const normalized = String(Math.max(0, Number.parseInt(value, 10) || 0))
    setValue(normalized)
    if (Number(normalized) !== stock) onCommit(normalized)
  }

  return (
    <input
      type="number"
      min="0"
      value={value}
      aria-label="Stock count"
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur()
        }
      }}
    />
  )
}
