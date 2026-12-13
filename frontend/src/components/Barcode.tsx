import { useEffect, useRef } from 'react'
import JsBarcode from 'jsbarcode'

interface BarcodeProps {
  value: string
  height?: number
}

/** Renders a CODE128 barcode as SVG; falls back to the plain code text if it can't be encoded. */
export default function Barcode({ value, height = 40 }: BarcodeProps) {
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    try {
      JsBarcode(svg, value, { format: 'CODE128', height, width: 1.5, fontSize: 12, margin: 4 })
    } catch {
      svg.replaceChildren()
      svg.setAttribute('width', String(Math.max(value.length, 1) * 9 + 8))
      svg.setAttribute('height', '20')
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text')
      text.setAttribute('x', '4')
      text.setAttribute('y', '15')
      text.setAttribute('font-family', 'monospace')
      text.setAttribute('font-size', '13')
      text.textContent = value
      svg.appendChild(text)
    }
  }, [value, height])

  if (!value) return null

  return <span className="bc"><svg ref={svgRef} role="img" aria-label={`Barcode ${value}`} /></span>
}
