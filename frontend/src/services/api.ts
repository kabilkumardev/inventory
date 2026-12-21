const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:4001/api/v1').replace(/\/+$/, '')
const TOKEN_KEY = 'jk_api_token'

export class ApiError extends Error {
  readonly status: number
  readonly details?: unknown

  constructor(
    message: string,
    status: number,
    details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setAuthToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearAuthToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  authenticated?: boolean
  signal?: AbortSignal
  timeoutMs?: number
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')
  if (options.authenticated !== false) {
    const token = getAuthToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }

  let response: Response
  const controller = new AbortController()
  const abortFromCaller = () => controller.abort()
  options.signal?.addEventListener('abort', abortFromCaller, { once: true })
  const timeout = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000)
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    })
  } catch (error) {
    options.signal?.removeEventListener('abort', abortFromCaller)
    window.clearTimeout(timeout)
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError('The request timed out or was cancelled.', 0)
    }
    const message = error instanceof Error ? error.message : 'Network request failed'
    throw new ApiError(`Unable to reach the Vallalar Fast Fashion API at ${API_BASE_URL}: ${message}`, 0)
  }
  options.signal?.removeEventListener('abort', abortFromCaller)
  window.clearTimeout(timeout)

  if (response.status === 204) return undefined as T

  const text = await response.text()
  let payload: unknown
  if (text) {
    try {
      payload = JSON.parse(text) as unknown
    } catch {
      throw new ApiError(`The API returned invalid JSON (HTTP ${response.status}).`, response.status)
    }
  }

  if (!response.ok) {
    if (response.status === 401 && options.authenticated !== false) {
      clearAuthToken()
      window.dispatchEvent(new Event('jk-auth-expired'))
    }
    const errorPayload = payload as { error?: unknown; details?: unknown } | undefined
    const message = typeof errorPayload?.error === 'string'
      ? errorPayload.error
      : `API request failed with HTTP ${response.status}`
    throw new ApiError(message, response.status, errorPayload?.details)
  }

  return payload as T
}

export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.details && typeof error.details === 'object') {
      const fieldErrors = Object.entries(error.details as Record<string, unknown>)
        .flatMap(([field, messages]) => Array.isArray(messages) ? messages.map((message) => `${field}: ${String(message)}`) : [])
      if (fieldErrors.length) return `${error.message} — ${fieldErrors.join(', ')}`
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'An unexpected error occurred.'
}
