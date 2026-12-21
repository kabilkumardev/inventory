import type { FormEventHandler } from 'react'
import { Link } from 'react-router-dom'
import { FormField } from '../../components/common/FormField'
import Button from '../../components/common/Button'

interface LoginPageProps {
  error: string
  loading: boolean
  onSubmit: FormEventHandler<HTMLFormElement>
}

export default function LoginPage({ error, loading, onSubmit }: LoginPageProps) {
  return (
    <div className="login-wrap"><div className="card login">
      <div className="brand"><img className="logo-mark" src="/vallalar-logo.png" alt="" /><div><b>Vallalar Fast Fashion</b><div className="muted small">Inventory Admin Panel</div></div></div>
      <h2>Sign in</h2>
      <form onSubmit={onSubmit}>
        <FormField label="Email" type="email" name="email" required placeholder="you@store.com" autoComplete="username" requiredMark />
        <FormField label="Password" type="password" name="password" required placeholder="••••••••" autoComplete="current-password" requiredMark />
        <Button variant="primary" block type="submit" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</Button><div className="err">{error}</div>
      </form>
      <div className="hint">Demo login — <b>admin@vallalar.local</b> / <b>Admin@123</b></div>
      <Link to="/store">→ Visit the customer store</Link>
    </div></div>
  )
}
