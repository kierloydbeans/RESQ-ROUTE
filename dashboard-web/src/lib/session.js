const loginRoles = new Set([
  'citizen',
  'dispatcher',
  'admin',
  'rescuer',
  'coordinator',
  'center_coordinator'
])

export const getTokenExpiryTime = (token) => {
  if (typeof token !== 'string') return null

  const payloadSegment = token.split('.')[1]
  if (!payloadSegment) return null

  try {
    const base64Payload = payloadSegment
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(payloadSegment.length / 4) * 4, '=')
    const payload = JSON.parse(atob(base64Payload))
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp * 1000
      : null
  } catch {
    return null
  }
}

export const getLoginPath = (auth) => {
  const rawRole = auth?.user?.role?.value || auth?.user?.role
  const role = String(rawRole || '').toLowerCase().split('.').pop()
  return loginRoles.has(role) ? `/login/${role}` : '/login'
}
