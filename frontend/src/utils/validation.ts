export const requiredText = (value: unknown, fieldName = 'This field', maxLength?: number): string => {
  const text = String(value ?? '').trim()
  if (!text) return `${fieldName} is required.`
  if (maxLength && text.length > maxLength) return `${fieldName} must be ${maxLength} characters or fewer.`
  return ''
}

export const validEmail = (value: unknown): string => {
  const email = String(value ?? '').trim()
  if (!email) return ''
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : 'Enter a valid email address.'
}

export const validPhone = (value: unknown, required = false): string => {
  const phone = String(value ?? '').trim()
  if (!phone) return required ? 'Phone number is required.' : ''
  return /^\+?[0-9][0-9\s-]{7,19}$/.test(phone) ? '' : 'Enter a valid phone number.'
}

export const validInteger = (
  value: unknown,
  fieldName = 'Value',
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
): string => {
  const number = Number(value)
  if (!Number.isInteger(number)) return `${fieldName} must be a whole number.`
  if (number < min) return `${fieldName} must be at least ${min}.`
  if (number > max) return `${fieldName} must be at most ${max}.`
  return ''
}

export const validDecimal = (
  value: unknown,
  fieldName = 'Value',
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
): string => {
  const number = Number(value)
  if (!Number.isFinite(number)) return `${fieldName} must be a valid number.`
  if (number < min) return `${fieldName} must be at least ${min}.`
  if (number > max) return `${fieldName} must be at most ${max}.`
  return ''
}
