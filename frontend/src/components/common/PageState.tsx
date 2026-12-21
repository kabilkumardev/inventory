import type { ReactNode } from 'react'

interface PageStateProps {
  loading?: boolean
  error?: string
  empty?: boolean
  loadingText?: string
  emptyText?: string
  children?: ReactNode
  onRetry?: () => void
}

export default function PageState({
  loading,
  error,
  empty,
  loadingText = 'Loading…',
  emptyText = 'No data found.',
  children,
  onRetry,
}: PageStateProps) {
  if (loading) return <div className="empty" role="status">{loadingText}</div>
  if (error) return (
    <div className="scan-err" role="alert">
      {error}
      {onRetry ? <button className="btn sm" type="button" onClick={onRetry}>Retry</button> : null}
    </div>
  )
  if (empty) return <div className="empty">{emptyText}</div>
  return <>{children}</>
}
