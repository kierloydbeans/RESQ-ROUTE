import React, { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import AuthShell from '../components/AuthShell'

const rawApiBase = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'https://resq-route.onrender.com').replace(/\/$/, '')
const API_BASE_URL = rawApiBase.endsWith('/api/v1') ? rawApiBase.replace(/\/api\/v1$/, '') : rawApiBase
const API_URL = `${API_BASE_URL}/api/v1`
const SERVICE_ROLES = ['admin', 'dispatcher', 'rescuer', 'coordinator', 'center_coordinator']

const Login = () => {
  const { role: routeRole } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const isService = routeRole === 'service' || location.pathname === '/service/login'
  const [formData, setFormData] = useState({ username: '', password: '' })
  const [error, setError] = useState(location.state?.message || '')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    if (!location.state?.sessionExpired && !location.state?.message) return
    if (location.state?.sessionExpired) setError('Session expired. Please login again.')
    navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate])

  const handleChange = ({ target: { name, value } }) => setFormData((current) => ({ ...current, [name]: value }))

  const loginWithRole = async (role) => {
    const response = await fetch(`${API_URL}/auth/login-role`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: formData.username, password: formData.password, role })
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.detail || 'Login failed')
    return data
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)
    const minimumAnimation = new Promise((resolve) => window.setTimeout(resolve, 720))
    try {
      let data
      if (isService) {
        let lastError
        for (const serviceRole of SERVICE_ROLES) {
          try { data = await loginWithRole(serviceRole); break } catch (err) { lastError = err }
        }
        if (!data) throw lastError || new Error('Login failed')
      } else {
        data = await loginWithRole('citizen')
      }
      localStorage.setItem('auth', JSON.stringify({ token: data.access_token, user: data.user }))
      await minimumAnimation
      const responseRole = String(data.user?.role?.value || data.user?.role || '').toLowerCase().split('.').pop()
      navigate(responseRole === 'rescuer' ? '/rescuer' : '/')
    } catch (err) {
      setLoading(false)
      setError('Incorrect username or password')
    }
  }

  return (
    <div className="login-page">
      <AuthShell
        variant={isService ? 'service' : 'public'}
        kicker={isService ? 'Service team access' : 'Citizen access'}
        title={isService ? 'Respond with confidence.' : 'Welcome back!'}
        description={isService ? 'Securely access the command tools that keep emergency response moving.' : 'Sign in to request help, follow routes, and stay connected to your community.'}
        footer={(
          <>
            {!isService && <p className="auth-link-row">New here? <Link className="auth-link" to="/register">Create an Account</Link></p>}
            <Link className="auth-subtle-link" to={isService ? '/login' : '/service/login'}>{isService ? 'Citizen? Sign in here' : 'Part of the service team? Sign in here'}</Link>
          </>
        )}
      >
        <form className="auth-form" onSubmit={handleSubmit}>
          {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
          <div className="auth-field"><label htmlFor="login-username">Username</label><input id="login-username" className="auth-input" type="text" name="username" value={formData.username} onChange={handleChange} autoComplete="username" spellCheck="false" autoCapitalize="none" autoCorrect="off" required /></div>
          <div className="auth-field"><label htmlFor="login-password">Password</label><div className="auth-password-wrap"><input id="login-password" className="auth-input" type={showPassword ? 'text' : 'password'} name="password" value={formData.password} onChange={handleChange} autoComplete="current-password" required /><button className="auth-password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>
          <Link className="auth-forgot" to="/forgot-password">Forgot Password?</Link>
          <button className={`auth-submit${loading ? ' is-loading' : ''}`} type="submit" disabled={loading}><span className="auth-submit-liquid" aria-hidden="true" /><span className="auth-submit-label">{loading ? 'Signing In…' : 'Sign In'}</span></button>
        </form>
      </AuthShell>
    </div>
  )
}

export default Login
