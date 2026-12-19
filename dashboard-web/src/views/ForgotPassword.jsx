import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import AuthShell from '../components/AuthShell'

const rawApiBase = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'https://resq-route.onrender.com').replace(/\/$/, '')
const API_BASE_URL = rawApiBase.endsWith('/api/v1') ? rawApiBase.replace(/\/api\/v1$/, '') : rawApiBase
const API_URL = `${API_BASE_URL}/api/v1`

const ForgotPassword = () => {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState({ type: '', text: '' })

  const handleSubmit = async (event) => {
    event.preventDefault()
    setMessage({ type: '', text: '' })
    setLoading(true)
    try {
      const response = await fetch(`${API_URL}/auth/forgot-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Failed to send reset email')
      setMessage({ type: 'success', text: 'If an account exists with this email, a password reset link has been sent.' })
      setEmail('')
    } catch (err) {
      setMessage({ type: 'error', text: err.message })
    } finally { setLoading(false) }
  }

  return (
    <AuthShell variant="forgot" kicker="Account recovery" title="Forgot your password?" description="We’ll help you get back into your ResQ-Route account securely.">
      {message.text && <div className={`auth-alert ${message.type === 'error' ? 'auth-alert-error' : 'auth-alert-success'}`} role={message.type === 'error' ? 'alert' : 'status'}>{message.text}</div>}
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field"><label htmlFor="forgot-email">Registered email</label><input id="forgot-email" className="auth-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="name@example.com" required /></div>
        <button className={`auth-submit${loading ? ' is-loading' : ''}`} type="submit" disabled={loading}><span className="auth-submit-liquid" aria-hidden="true" /><span className="auth-submit-label">{loading ? 'Sending…' : 'Send Reset Link'}</span></button>
      </form>
      <p className="auth-link-row"><Link className="auth-link" to="/login">Back to Sign In</Link></p>
    </AuthShell>
  )
}

export default ForgotPassword
