import { useEffect, useRef } from 'react'

interface UseBarcodeScannerOptions {
  onScan: (barcode: string) => void
  onScannerDetected?: () => void
  minLength?: number
  maxGapMs?: number
}

export default function useBarcodeScanner({
  onScan,
  onScannerDetected,
  minLength = 4,
  maxGapMs = 50,
}: UseBarcodeScannerOptions): void {
  const onScanRef = useRef(onScan)
  const onScannerDetectedRef = useRef(onScannerDetected)

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    onScannerDetectedRef.current = onScannerDetected
  }, [onScannerDetected])

  useEffect(() => {
    let buffer = ''
    let lastKeyAt = 0

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      const isEditable = target instanceof HTMLElement && (
        target.matches('input, textarea, select') || target.isContentEditable
      )

      const now = Date.now()
      if (lastKeyAt && now - lastKeyAt > maxGapMs) buffer = ''
      lastKeyAt = now

      if (event.key === 'Enter') {
        if (buffer.length >= minLength) {
          onScannerDetectedRef.current?.()
          if (!isEditable) {
            event.preventDefault()
            onScanRef.current(buffer)
          }
        }
        buffer = ''
        lastKeyAt = 0
        return
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        buffer += event.key
      } else {
        buffer = ''
        lastKeyAt = 0
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [maxGapMs, minLength])
}
