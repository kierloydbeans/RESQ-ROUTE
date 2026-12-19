import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import AuthShell from '../components/AuthShell'

const rawApiBase = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'https://resq-route.onrender.com').replace(/\/$/, '')
const API_BASE_URL = rawApiBase.endsWith('/api/v1') ? rawApiBase.replace(/\/api\/v1$/, '') : rawApiBase
const API_URL = `${API_BASE_URL}/api/v1`

const Register = () => {
  const [formData, setFormData] = useState({ username: '', email: '', password: '', confirmPassword: '', full_name: '', role: 'CITIZEN', otp_code: '' })
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [loading, setLoading] = useState(false)
  const [sendingOtp, setSendingOtp] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const navigate = useNavigate()

  const handleChange = ({ target: { name, value } }) => setFormData((current) => ({ ...current, [name]: value }))

  const handleSendOtp = async () => {
    setError(''); setSuccessMsg('')
    if (!formData.email) { setError('Please enter your email address first.'); return }
    setSendingOtp(true)
    try {
      const response = await fetch(`${API_URL}/auth/send-otp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: formData.email }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Failed to send OTP code.')
      setOtpSent(true); setSuccessMsg('Verification code sent to your email!')
    } catch (err) { setError(err.message) } finally { setSendingOtp(false) }
  }

  const handleSubmit = async (event) => {
    event.preventDefault(); setError(''); setSuccessMsg('')
    if (formData.password !== formData.confirmPassword) { setError('Passwords do not match.'); return }
    if (formData.password.length < 6) { setError('Password must be at least 6 characters.'); return }
    if (!formData.otp_code) { setError('Please enter the 6-digit verification code.'); return }
    setLoading(true)
    try {
      const response = await fetch(`${API_URL}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: formData.username, email: formData.email, password: formData.password, full_name: formData.full_name, role: formData.role, otp_code: formData.otp_code }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Registration failed.')
      navigate('/login', { state: { message: 'Registration successful! Please log in.' } })
    } catch (err) { setError(err.message) } finally { setLoading(false) }
  }

  return (
    <AuthShell variant="register" kicker="Create your account" title="Join ResQ-Route" description="Register to request help and stay connected to emergency response in real time.">
      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {successMsg && <div className="auth-alert auth-alert-success" role="status">{successMsg}</div>}
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field"><label htmlFor="register-username">Username</label><input id="register-username" className="auth-input" type="text" name="username" value={formData.username} onChange={handleChange} autoComplete="username" spellCheck="false" required /></div>
        <div className="auth-field"><label htmlFor="register-email">Email address</label><div className="auth-otp-row"><input id="register-email" className="auth-input" type="email" name="email" value={formData.email} onChange={handleChange} autoComplete="email" required /><button className="auth-secondary" type="button" onClick={handleSendOtp} disabled={sendingOtp || !formData.email}>{sendingOtp ? 'Sending…' : otpSent ? 'Resend' : 'Send Code'}</button></div></div>
        <div className="auth-field"><label htmlFor="register-otp">Verification code</label><input id="register-otp" className="auth-input" type="text" name="otp_code" maxLength={6} value={formData.otp_code} onChange={handleChange} inputMode="numeric" autoComplete="one-time-code" required /></div>
        <div className="auth-field"><label htmlFor="register-full-name">Full name</label><input id="register-full-name" className="auth-input" type="text" name="full_name" value={formData.full_name} onChange={handleChange} autoComplete="name" required /></div>
        <div className="auth-field"><label htmlFor="register-role">Account type</label><select id="register-role" className="auth-select" name="role" value={formData.role} onChange={handleChange} required><option value="CITIZEN">Citizen</option><option value="RESCUER">Rescuer</option><option value="COORDINATOR">Coordinator</option></select></div>
        <div className="auth-inline-fields"><div className="auth-field"><label htmlFor="register-password">Password</label><input id="register-password" className="auth-input" type="password" name="password" value={formData.password} onChange={handleChange} autoComplete="new-password" required /></div><div className="auth-field"><label htmlFor="register-confirm-password">Confirm password</label><input id="register-confirm-password" className="auth-input" type="password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} autoComplete="new-password" required /></div></div>
        <button className={`auth-submit${loading ? ' is-loading' : ''}`} type="submit" disabled={loading}><span className="auth-submit-liquid" aria-hidden="true" /><span className="auth-submit-label">{loading ? 'Creating Account…' : 'Create Account'}</span></button>
      </form>
      <p className="auth-link-row">Already have an account? <Link className="auth-link" to="/login">Sign In</Link></p>
    </AuthShell>
  )
}

export default Register
