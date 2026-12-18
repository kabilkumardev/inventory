import { useState, type InputHTMLAttributes } from 'react'

type NumberInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min'> & {
  value: number
  onChange: (value: number) => void
  /** Lowest allowed value; an empty or invalid entry falls back to this when the field loses focus. */
  min?: number
}

/**
 * Whole-number input that behaves well while typing:
 * - focusing selects the current number, so typing replaces it (no "05" or "12")
 * - the field can be cleared while editing instead of snapping back to the minimum
 */
export default function NumberInput({ value, onChange, min = 0, onFocus, onBlur, ...rest }: NumberInputProps) {
  const [text, setText] = useState<string | null>(null)

  return (
    <input
      {...rest}
      type="number"
      min={min}
      value={text ?? value}
      onFocus={(event) => {
        event.currentTarget.select()
        onFocus?.(event)
      }}
      onChange={(event) => {
        setText(event.target.value)
        const parsed = Number.parseInt(event.target.value, 10)
        if (parsed >= min) onChange(parsed)
      }}
      onBlur={(event) => {
        const parsed = Number.parseInt(text ?? '', 10)
        if (text !== null && !(parsed >= min)) onChange(min)
        setText(null)
        onBlur?.(event)
      }}
    />
  )
}
