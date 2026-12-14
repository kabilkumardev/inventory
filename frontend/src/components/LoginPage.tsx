import type { FormEventHandler } from 'react'
import { Link } from 'react-router-dom'

interface LoginPageProps {
  error: string
  loading: boolean
  onSubmit: FormEventHandler<HTMLFormElement>
}

export default function LoginPage({ error, loading, onSubmit }: LoginPageProps) {
  return (
    <div className="login-wrap"><div className="card login">
      <div className="brand"><div className="logo-mark">JK</div><div><b>Jaya Krishna</b><div className="muted small">Inventory Admin Panel</div></div></div>
      <h2>Sign in</h2>
      <form onSubmit={onSubmit}>
        <label>Email<input type="email" name="email" required placeholder="you@store.com" autoComplete="username" /></label>
        <label>Password<input type="password" name="password" required placeholder="••••••••" autoComplete="current-password" /></label>
        <button className="btn primary block" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button><div className="err">{error}</div>
      </form>
      <div className="hint">Demo login — <b>admin@jkcs.local</b> / <b>Admin@123</b></div>
      <Link to="/store">→ Visit the customer store</Link>
    </div></div>
  )
}
