import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { useCallback, useEffect, useRef, useState } from 'react'
import { apiErrorMessage } from '../services/api'

export default function useBarcodeCamera(open: boolean, onBarcode: (code: string) => void) {
  const [reader] = useState(() => new BrowserMultiFormatReader())
  const [error, setError] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const controlsRef = useRef<IScannerControls | null>(null)
  const lastCodeRef = useRef('')
  const clearCodeTimerRef = useRef<number | null>(null)

  const clearError = useCallback(() => setError(''), [])

  useEffect(() => {
    if (!open) return
    let active = true
    const video = videoRef.current

    const startCamera = async () => {
      try {
        if (!video) return
        const controls = await reader.decodeFromVideoDevice(undefined, video, (result) => {
          const scanned = result?.getText().trim()
          if (!active) return
          if (!scanned) {
            if (lastCodeRef.current && clearCodeTimerRef.current === null) {
              clearCodeTimerRef.current = window.setTimeout(() => {
                lastCodeRef.current = ''
                clearCodeTimerRef.current = null
              }, 600)
            }
            return
          }
          if (clearCodeTimerRef.current !== null) {
            window.clearTimeout(clearCodeTimerRef.current)
            clearCodeTimerRef.current = null
          }
          if (scanned === lastCodeRef.current) return
          lastCodeRef.current = scanned
          onBarcode(scanned)
        })

        if (!active) {
          controls.stop()
          const stream = video.srcObject
          if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop())
          return
        }
        controlsRef.current = controls
      } catch (reason) {
        if (active) setError(apiErrorMessage(reason))
      }
    }

    void startCamera()
    return () => {
      active = false
      controlsRef.current?.stop()
      controlsRef.current = null
      if (clearCodeTimerRef.current !== null) window.clearTimeout(clearCodeTimerRef.current)
      clearCodeTimerRef.current = null
      lastCodeRef.current = ''
      const stream = video?.srcObject
      if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop())
    }
  }, [open, onBarcode, reader])

  return { videoRef, error, clearError }
}
