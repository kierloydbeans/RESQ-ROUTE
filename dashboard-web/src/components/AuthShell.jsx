import React from 'react'
import Logo from './Logo'
import GradientBackground from './GradientBackground'
import { useTheme } from '../ThemeContext'
import { KeyRound, ShieldCheck, Siren, UserRound } from 'lucide-react'
import '../styles/auth.css'

const illustrationByVariant = {
  public: UserRound,
  service: Siren,
  register: ShieldCheck,
  forgot: KeyRound,
  reset: KeyRound
}

const AuthIllustration = ({ variant }) => {
  const Icon = illustrationByVariant[variant] || ShieldCheck

  return (
    <div className={`auth-illustration auth-illustration-${variant}`} aria-hidden="true">
      <div className="auth-illustration-halo" />
      <div className="auth-illustration-orbit auth-illustration-orbit-one" />
      <div className="auth-illustration-orbit auth-illustration-orbit-two" />
      <div className="auth-illustration-object">
        <Icon size={96} strokeWidth={1.35} />
      </div>
    </div>
  )
}

const AuthShell = ({ variant = 'public', kicker, title, description, children, footer }) => {
  const { isShaderGradient } = useTheme()

  return (
    <main className="auth-page">
      <div className="auth-card">
        <section className="auth-visual" aria-label={`${title} illustration`}>
          <GradientBackground animated={isShaderGradient} />
          <div className="auth-visual-content">
            <span className="auth-kicker"><span />{kicker}</span>
            <h1>{title}</h1>
            <p>{description}</p>
            <AuthIllustration variant={variant} />
          </div>
        </section>

        <section className="auth-form-panel">
          <div className="auth-form-heading">
            <Logo size="large" />
            <h2>{title}</h2>
          </div>
          {children}
          {footer}
        </section>
      </div>
    </main>
  )
}

export default AuthShell
