import { useEffect, useRef } from 'react'

interface UseBarcodeScannerOptions {
  onScan: (barcode: string) => void
  minLength?: number
  maxGapMs?: number
}

export default function useBarcodeScanner({
  onScan,
  minLength = 4,
  maxGapMs = 50,
}: UseBarcodeScannerOptions): void {
  const onScanRef = useRef(onScan)

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    let buffer = ''
    let lastKeyAt = 0

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement
        && (target.matches('input, textarea, select') || target.isContentEditable)
      ) {
        buffer = ''
        lastKeyAt = 0
        return
      }

      const now = Date.now()
      if (lastKeyAt && now - lastKeyAt > maxGapMs) buffer = ''
      lastKeyAt = now

      if (event.key === 'Enter') {
        if (buffer.length >= minLength) {
          event.preventDefault()
          onScanRef.current(buffer)
        }
        buffer = ''
        lastKeyAt = 0
        return
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        buffer += event.key
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [maxGapMs, minLength])
}
