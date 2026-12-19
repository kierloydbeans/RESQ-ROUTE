import React, { useState } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import AuthShell from '../components/AuthShell'

const rawApiBase = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'https://resq-route.onrender.com').replace(/\/$/, '')
const API_BASE_URL = rawApiBase.endsWith('/api/v1') ? rawApiBase.replace(/\/api\/v1$/, '') : rawApiBase
const API_URL = `${API_BASE_URL}/api/v1`

const ResetPassword = () => {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const navigate = useNavigate()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState({ type: '', text: '' })
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault(); setMessage({ type: '', text: '' })
    if (!token) { setMessage({ type: 'error', text: 'Invalid or missing reset token.' }); return }
    if (newPassword !== confirmPassword) { setMessage({ type: 'error', text: 'Passwords do not match.' }); return }
    setLoading(true)
    try {
      const response = await fetch(`${API_URL}/auth/reset-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, new_password: newPassword }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Password reset failed.')
      setMessage({ type: 'success', text: 'Password reset successful! Redirecting to login...' })
      setTimeout(() => navigate('/login'), 2500)
    } catch (err) { setMessage({ type: 'error', text: err.message }) } finally { setLoading(false) }
  }

  return (
    <AuthShell variant="reset" kicker="Account recovery" title="Set a new password" description="Choose a strong password to keep your ResQ-Route account secure.">
      {message.text && <div className={`auth-alert ${message.type === 'error' ? 'auth-alert-error' : 'auth-alert-success'}`} role={message.type === 'error' ? 'alert' : 'status'}>{message.text}</div>}
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field"><label htmlFor="reset-password">New password</label><input id="reset-password" className="auth-input" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" required /></div>
        <div className="auth-field"><label htmlFor="reset-confirm-password">Confirm new password</label><input id="reset-confirm-password" className="auth-input" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required /></div>
        <button className={`auth-submit${loading ? ' is-loading' : ''}`} type="submit" disabled={loading}><span className="auth-submit-liquid" aria-hidden="true" /><span className="auth-submit-label">{loading ? 'Updating Password…' : 'Reset Password'}</span></button>
      </form>
      <p className="auth-link-row"><Link className="auth-link" to="/login">Back to Sign In</Link></p>
    </AuthShell>
  )
}

export default ResetPassword
