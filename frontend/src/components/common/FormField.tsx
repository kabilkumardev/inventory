import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

interface BaseFieldProps {
  label: string
  error?: string
  className?: string
  hint?: ReactNode
  requiredMark?: boolean
}

export function FormField({
  label,
  error,
  className,
  hint,
  requiredMark,
  ...inputProps
}: BaseFieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={className}>
      <span>{label}{requiredMark ? ' *' : ''}</span>
      <input {...inputProps} aria-invalid={Boolean(error)} />
      {hint ? <span className="muted small">{hint}</span> : null}
      {error ? <span className="field-error" role="alert">{error}</span> : null}
    </label>
  )
}

export function SelectField({
  label,
  error,
  className,
  hint,
  requiredMark,
  children,
  ...selectProps
}: BaseFieldProps & SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <label className={className}>
      <span>{label}{requiredMark ? ' *' : ''}</span>
      <select {...selectProps} aria-invalid={Boolean(error)}>{children}</select>
      {hint ? <span className="muted small">{hint}</span> : null}
      {error ? <span className="field-error" role="alert">{error}</span> : null}
    </label>
  )
}

export function TextAreaField({
  label,
  error,
  className,
  hint,
  requiredMark,
  ...textareaProps
}: BaseFieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className={className}>
      <span>{label}{requiredMark ? ' *' : ''}</span>
      <textarea {...textareaProps} aria-invalid={Boolean(error)} />
      {hint ? <span className="muted small">{hint}</span> : null}
      {error ? <span className="field-error" role="alert">{error}</span> : null}
    </label>
  )
}
