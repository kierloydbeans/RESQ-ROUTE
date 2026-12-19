import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWebSocket } from '../hooks/useWebSocket'
import { useActiveRoadHazards } from '../hooks/useActiveRoadHazards'
import { useTheme } from '../ThemeContext'
import { WS_URL } from '../dataProvider'
import MapContainer from '../components/MapContainer'
import RoadHazardReportForm from '../components/RoadHazardReportForm'
import { parseImageUrls } from '../components/CenterImageManager'
import Logo from '../components/Logo'
import { formatNoahRouteWarning, getNoahRouteOverlap, routeLengthMeters } from '../lib/routeGeometry'
import { Accessibility, CheckCircle2, ChevronDown, CircleHelp, Clock3, CloudRain, Construction, Droplets, Gauge, Layers, LockKeyhole, MapPin, Menu, QrCode, ScanSearch, Thermometer, UploadCloud, Wind } from 'lucide-react'
import QRCode from 'qrcode'
import 'maplibre-gl/dist/maplibre-gl.css'
import "../styles/citizen-console.css";

const Icons = {
  Water: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
    </svg>
  ),
  MedicalBag: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
    </svg>
  ),
  Power: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
      <line x1="12" y1="2" x2="12" y2="12" />
    </svg>
  ),
  TrendUp: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  ),
  ImageIcon: () => (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  ),
  Shelter: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10z" />
      <path d="M9 21V12h6v9" />
    </svg>
  ),
  Alert: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  ),
  Directions: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="3 11 22 2 13 21 11 13 3 11" />
    </svg>
  ),
  Save: ({ saved }) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
    </svg>
  ),
  Share: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  ),
  Back: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  ),
  Close: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  ),
  Search: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#70757a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  ),
  Pin: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  ),
  Users: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  Globe: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  ),
  Phone: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  ),
  Flood: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
    </svg>
  ),
  Camera: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  ),
  WifiOff: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="1" y1="1" x2="23" y2="23" />
      <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" />
      <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39" />
      <path d="M10.71 5.05A16 16 0 0 1 22.58 9" />
      <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
      <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
      <line x1="12" y1="20" x2="12.01" y2="20" />
    </svg>
  ),
  Fire: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
    </svg>
  ),
  Medical: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  ),
  Rescue: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="4" />
      <line x1="4.93" y1="4.93" x2="9.17" y2="9.17" />
      <line x1="14.83" y1="14.83" x2="19.07" y2="19.07" />
    </svg>
  ),
  Quake: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="2 12 5 12 8 5 12 19 16 12 19 12 22 12" />
    </svg>
  )
}

const rawApiBase = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'https://resq-route.onrender.com').replace(/\/$/, '')
const API_BASE_URL = rawApiBase.endsWith('/api/v1') ? rawApiBase.replace(/\/api\/v1$/, '') : rawApiBase
const routeAuthHeaders = (token, json = false) => ({
  ...(json ? { 'Content-Type': 'application/json' } : {}),
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
})

const getApiErrorMessage = (detail, fallback) => {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((issue) => {
        const field = Array.isArray(issue.loc) ? issue.loc.filter((part) => part !== 'body').join('.') : ''
        return field ? `${field}: ${issue.msg}` : issue.msg
      })
      .join('; ')
  }
  return fallback
}

const ROUTE_WARNING = 'PLEASE TAKE CAUTION. YOU ARE GOING THROUGH A HAZARDOUS AREA.'
const ROUTE_TIER_COLORS = {
  1: '#10b981',
  2: '#f59e0b',
  3: '#ef4444',
}

const routeColor = (route) => route?.source === 'user_submitted'
  ? '#8b5cf6'
  : route?.route_color || ROUTE_TIER_COLORS[Number(route?.tier)] || '#64748b'

const routeTierLabel = (route) => {
  const tier = Number(route?.tier)
  if (tier === 1) return 'TIER 1 · CLEAN'
  if (tier === 2) return 'TIER 2 · DETOUR'
  if (tier === 3) return 'TIER 3 · EMERGENCY'
  return 'ROUTE OPTION'
}

const weatherCodeLabel = (code) => {
  if (code === 0) return 'Clear'
  if ([1, 2, 3].includes(Number(code))) return 'Cloudy'
  if ([45, 48].includes(Number(code))) return 'Misty'
  if ([51, 53, 55, 56, 57].includes(Number(code))) return 'Drizzle'
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(Number(code))) return 'Rain'
  if ([95, 96, 99].includes(Number(code))) return 'Storm'
  return 'Weather'
}

const parseWeatherHour = (value) => new Date(`${value}:00+08:00`)

const formatWeatherHour = (value) => {
  if (!value) return '--'
  return new Intl.DateTimeFormat('en-PH', { hour: 'numeric', hour12: true }).format(parseWeatherHour(value))
}

const formatWeatherDay = (value) => {
  if (!value) return '--'
  return new Intl.DateTimeFormat('en-PH', { weekday: 'short' }).format(new Date(`${value}T12:00:00`))
}

const nextWeatherHourIndexes = (times = []) => {
  const now = Date.now()
  const futureIndexes = times.reduce((indexes, time, index) => {
    const timestamp = parseWeatherHour(time).getTime()
    if (Number.isFinite(timestamp) && timestamp > now) indexes.push(index)
    return indexes
  }, [])
  return (futureIndexes.length ? futureIndexes : times.map((_, index) => index)).slice(0, 6)
}

const WeatherWidget = ({ summary, status, error, isOpen, onToggle }) => {
  const aws = summary?.aws
  const hourly = summary?.forecast?.hourly || {}
  const daily = summary?.forecast?.daily || {}
  const hourlyIndexes = nextWeatherHourIndexes(hourly.time || [])
  const currentRisk = summary?.advisories?.current || { label: 'Loading', level: 'unknown' }
  const upcoming = summary?.advisories?.upcoming || { label: 'Loading', level: 'unknown' }
  const updatedAt = aws?.observed_at || summary?.generated_at
  const metric = (value, suffix = '') => value === null || value === undefined ? '--' : `${value}${suffix}`

  return (
    <section className={`citizen-weather-widget${isOpen ? ' is-open' : ''}`} aria-label="Weather and flood risk">
      <button type="button" className="citizen-weather-toggle" onClick={onToggle} aria-expanded={isOpen}>
        <span className="citizen-weather-title"><CloudRain size={16} aria-hidden="true" />Weather &amp; Flood Risk</span>
        <span className={`citizen-weather-risk citizen-weather-risk-${currentRisk.level}`}>{currentRisk.label}</span>
        <ChevronDown size={14} className="citizen-weather-chevron" aria-hidden="true" />
      </button>
      {isOpen && (
        <div className="citizen-weather-panel">
          {status === 'loading' && <p className="citizen-weather-status" role="status">Loading live weather…</p>}
          {error && <p className="citizen-weather-status is-error" role="alert">{error}</p>}
          {summary && (
            <>
              <div className="citizen-weather-observed">
                <div className="citizen-weather-observed-heading"><strong>Observed conditions</strong><span>{aws?.station || 'Science Garden, QC'}</span></div>
                <div className="citizen-weather-metrics">
                  <span tabIndex="0" title="Air temperature measured by the PAGASA AWS." aria-label={`Temperature: ${metric(aws?.temperature_c, '°C')}`}><Thermometer size={13} aria-hidden="true" />{metric(aws?.temperature_c, '°C')}</span>
                  <span tabIndex="0" title="Relative humidity: the amount of moisture in the air." aria-label={`Relative humidity: ${metric(aws?.humidity_percent, '%')}`}><Droplets size={13} aria-hidden="true" />{metric(aws?.humidity_percent, '%')}</span>
                  <span tabIndex="0" title="Wind speed at the PAGASA station, in kilometers per hour." aria-label={`Wind speed: ${metric(aws?.wind_speed, ' km/hr')}`}><Wind size={13} aria-hidden="true" />{metric(aws?.wind_speed, ' km/hr')}</span>
                  <span tabIndex="0" title="Atmospheric pressure at the station, measured in hectopascals." aria-label={`Atmospheric pressure: ${metric(aws?.pressure_hpa, ' hPa')}`}><Gauge size={13} aria-hidden="true" />{metric(aws?.pressure_hpa, ' hPa')}</span>
                </div>
                <div className="citizen-weather-advisories">
                  <span>Now <strong className={`citizen-weather-risk-text-${currentRisk.level}`}>{currentRisk.label}</strong> · {metric(aws?.precipitation_mm_hr, ' mm/hr')}</span>
                  <span>Next 6h <strong className={`citizen-weather-risk-text-${upcoming.level}`}>{upcoming.label}</strong> · {metric(upcoming.max_probability, '%')}</span>
                </div>
              </div>
              <div className="citizen-weather-forecast-block">
                <div className="citizen-weather-section-title">Next 6 hours</div>
                <div className="citizen-weather-hourly-strip">
                  {hourlyIndexes.map((index) => {
                    const time = hourly.time[index]
                    return (
                    <div className="citizen-weather-hour" key={time} tabIndex="0" title={`${formatWeatherHour(time)} forecast: ${weatherCodeLabel(hourly.weather_code?.[index])}, ${metric(hourly.temperature_2m?.[index], '°')}, ${metric(hourly.precipitation_probability?.[index], '%')} chance of rain.`} aria-label={`${formatWeatherHour(time)} forecast: ${weatherCodeLabel(hourly.weather_code?.[index])}, temperature ${metric(hourly.temperature_2m?.[index], '°')}, rain probability ${metric(hourly.precipitation_probability?.[index], '%')}`}>
                      <span>{formatWeatherHour(time)}</span>
                      <CloudRain size={14} aria-label={weatherCodeLabel(hourly.weather_code?.[index])} />
                      <strong>{metric(hourly.temperature_2m?.[index], '°')}</strong>
                      <small>{metric(hourly.precipitation_probability?.[index], '%')}</small>
                    </div>
                    )
                  })}
                </div>
                <div className="citizen-weather-section-title">3-day outlook</div>
                <div className="citizen-weather-daily-strip">
                  {(daily.time || []).slice(0, 3).map((day, index) => (
                    <div className="citizen-weather-day" key={day} tabIndex="0" title={`${formatWeatherDay(day)} forecast: ${weatherCodeLabel(daily.weather_code?.[index])}, high ${metric(daily.temperature_2m_max?.[index], '°')}, low ${metric(daily.temperature_2m_min?.[index], '°')}, ${metric(daily.precipitation_sum?.[index], ' mm')} total precipitation.`} aria-label={`${formatWeatherDay(day)} forecast: ${weatherCodeLabel(daily.weather_code?.[index])}, high ${metric(daily.temperature_2m_max?.[index], '°')}, low ${metric(daily.temperature_2m_min?.[index], '°')}, total precipitation ${metric(daily.precipitation_sum?.[index], ' mm')}`}>
                      <strong>{formatWeatherDay(day)}</strong>
                      <span>{weatherCodeLabel(daily.weather_code?.[index])}</span>
                      <b>{metric(daily.temperature_2m_max?.[index], '°')} / {metric(daily.temperature_2m_min?.[index], '°')}</b>
                      <small><Droplets size={11} aria-hidden="true" />{metric(daily.precipitation_sum?.[index], ' mm')}</small>
                    </div>
                  ))}
                </div>
              </div>
              <p className="citizen-weather-attribution">{summary.stale ? 'Cached update · ' : ''}PAGASA AWS: Science Garden, QC · Forecast: Open-Meteo (CC BY 4.0) · Updated {updatedAt ? new Date(updatedAt).toLocaleString('en-PH') : '—'}</p>
              <details className="citizen-weather-methodology">
                <summary>How did we come up with this forecast?</summary>
                <div className="citizen-weather-methodology-body">
                  <p><strong>In plain language:</strong> We combine a live nearby observation with a short-range forecast. This is guidance for South Caloocan and vicinity, not a replacement for an official warning.</p>
                  <ol>
                    <li><strong>What is happening now:</strong> PAGASA’s Science Garden AWS provides the observed temperature, humidity, wind, pressure, and rainfall rate.</li>
                    <li><strong>What may happen next:</strong> Open-Meteo provides the hourly rain probability, expected rainfall, temperature, wind, and the 3-day outlook. The next-6-hour alert uses the highest rain probability and total expected rainfall in that window.</li>
                    <li><strong>Flood context:</strong> UP NOAH’s existing published hazard layers show longer-term flood susceptibility. Weather conditions can change quickly, so check official advisories before travelling.</li>
                  </ol>
                  <p className="citizen-weather-references"><strong>References</strong></p>
                  <ul className="citizen-weather-reference-list">
                    <li><a href="https://bagong.pagasa.dost.gov.ph/automated-weather-station" target="_blank" rel="noreferrer">PAGASA Automated Weather Stations</a></li>
                    <li><a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">Open-Meteo forecast documentation</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></li>
                    <li><a href="https://noah.up.edu.ph/" target="_blank" rel="noreferrer">UP NOAH flood hazard information</a></li>
                  </ul>
                </div>
              </details>
            </>
          )}
          {status === 'ready' && !summary && <p className="citizen-weather-status" role="status">Weather data is unavailable.</p>}
        </div>
      )}
    </section>
  )
}

const toRouteFeatureCollection = (routes, selectedRouteId) => ({
  type: 'FeatureCollection',
  features: routes
    .filter((route) => Array.isArray(route?.geometry?.coordinates) && route.geometry.coordinates.length >= 2)
    .sort((first, second) => Number(first.id === selectedRouteId) - Number(second.id === selectedRouteId))
    .map((route) => ({
      type: 'Feature',
      properties: {
        route_id: route.id,
        route_status: route.route_status,
        route_color: routeColor(route),
        selected: route.id === selectedRouteId,
      },
      geometry: route.geometry,
    })),
})

const formatRouteMetric = (route) => {
  const distance = Number(route?.distance_meters)
  const duration = Number(route?.duration_seconds)
  return [
    Number.isFinite(distance) ? `${(distance / 1000).toFixed(1)} km` : null,
    Number.isFinite(duration) ? `${Math.round(duration / 60)} min walk` : null,
  ].filter(Boolean).join(' · ')
}

const getVerifiedCapacity = (center) => {
  if (center?.capacity === null || center?.capacity === undefined ||
    center?.current_occupancy === null || center?.current_occupancy === undefined ||
    String(center.capacity).trim() === '' || String(center.current_occupancy).trim() === '') return null
  const capacity = Number(center.capacity)
  const occupancy = Number(center.current_occupancy)
  return Number.isFinite(capacity) && capacity > 0 && Number.isFinite(occupancy) && occupancy >= 0
    ? { capacity, occupancy }
    : null
}

const isCenterFull = (center) => {
  const capacity = getVerifiedCapacity(center)
  return Boolean(capacity && capacity.occupancy >= capacity.capacity)
}

const isCenterAvailable = (center) => {
  const capacity = getVerifiedCapacity(center)
  return center?.is_active === true && Boolean(capacity && capacity.occupancy < capacity.capacity)
}

const formatCenterUpdatedTime = (value) => {
  if (!value) return null
  const timestamp = new Date(value)
  if (Number.isNaN(timestamp.getTime())) return null
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(timestamp)
}

const getAmenityStatus = (center, keys) => {
  const key = keys.find((candidate) => typeof center?.[candidate] === 'boolean')
  return key ? center[key] : null
}

const getAmenityLabel = (center, keys, label) => {
  const status = getAmenityStatus(center, keys)
  return `${label}: ${status === true ? 'available' : status === false ? 'not available' : 'not verified'}`
}

const getDistanceKm = (latitude, longitude, center) => {
  const centerLatitude = Number(center.latitude)
  const centerLongitude = Number(center.longitude)
  const radians = (degrees) => (degrees * Math.PI) / 180
  const latitudeDelta = radians(centerLatitude - latitude)
  const longitudeDelta = radians(centerLongitude - longitude)
  const arc =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(latitude)) *
      Math.cos(radians(centerLatitude)) *
      Math.sin(longitudeDelta / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc))
}

const getReadablePinnedLocation = (location, centers) => {
  if (!location || centers.length === 0) return 'Map location selected'

  const nearestCenter = centers
    .filter((center) => Number.isFinite(Number(center.latitude)) && Number.isFinite(Number(center.longitude)))
    .map((center) => ({ center, distance: getDistanceKm(location.latitude, location.longitude, center) }))
    .sort((first, second) => first.distance - second.distance)[0]

  if (!nearestCenter || nearestCenter.distance > 1.5) return 'Map location selected'
  return `Near ${nearestCenter.center.address || nearestCenter.center.name}`
}

export const CitizenDashboard = ({ auth, onLogout }) => {
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [latestGps, setLatestGps] = useState(null)
  const [isQrDialogOpen, setIsQrDialogOpen] = useState(false)
  const [evacuationQr, setEvacuationQr] = useState('')
  const [qrIdentity, setQrIdentity] = useState(null)
  const [isQrLoading, setIsQrLoading] = useState(false)
  const [qrError, setQrError] = useState('')
  const [qrDownloadError, setQrDownloadError] = useState('')
  const [isQrDownloading, setIsQrDownloading] = useState(false)
  const [centers, setCenters] = useState([])
  const [centerDataStatus, setCenterDataStatus] = useState('loading')
  const [centersLastFetchedAt, setCentersLastFetchedAt] = useState(null)
  const [centerLoadError, setCenterLoadError] = useState('')
  const [publishedHazardLayers, setPublishedHazardLayers] = useState([])
  const [publishedHazardStatus, setPublishedHazardStatus] = useState('loading')
  const [noahFloodFeatures, setNoahFloodFeatures] = useState(null)
  const [noahFloodError, setNoahFloodError] = useState('')
  const [noahHazardFilter, setNoahHazardFilter] = useState('hide')
  const [isNoahFilterOpen, setIsNoahFilterOpen] = useState(false)
  const [weatherSummary, setWeatherSummary] = useState(null)
  const [weatherStatus, setWeatherStatus] = useState('loading')
  const [weatherError, setWeatherError] = useState('')
  const [isWeatherOpen, setIsWeatherOpen] = useState(false)
  const [selectedCenter, setSelectedCenter] = useState(null)
  const [photoIndex, setPhotoIndex] = useState(0)
  const photoDialogRef = useRef(null)
  const photoTrackRef = useRef(null)
  const photoScrollTimerRef = useRef(null)
  const [detailSheetState, setDetailSheetState] = useState('partial')
  const sheetDragStartYRef = useRef(null)
  const ignoreSheetClickRef = useRef(false)
  const [centerRequestKey, setCenterRequestKey] = useState(0)
  const [isDetailClosing, setIsDetailClosing] = useState(false)
  const detailCloseTimeoutRef = useRef(null)
  const [isReportClosing, setIsReportClosing] = useState(false)
  const reportCloseTimeoutRef = useRef(null)
  const [evacuationRoute, setEvacuationRoute] = useState(null)
  const [routeOptions, setRouteOptions] = useState([])
  const [selectedRouteId, setSelectedRouteId] = useState(null)
  const [routeLoading, setRouteLoading] = useState(false)
  const [routeInfo, setRouteInfo] = useState(null)
  const [routeError, setRouteError] = useState('')
  const [routeContext, setRouteContext] = useState(null)
  const [routeEditEnabled, setRouteEditEnabled] = useState(false)
  const [draftRoute, setDraftRoute] = useState(null)
  const [draftWaypoints, setDraftWaypoints] = useState([])
  const [waypointHistory, setWaypointHistory] = useState([])
  const [routeRecalculating, setRouteRecalculating] = useState(false)
  const [routeEditError, setRouteEditError] = useState('')
  const [approvedAlternates, setApprovedAlternates] = useState([])
  const [selectedAlternateId, setSelectedAlternateId] = useState(null)
  const [alternateLoadError, setAlternateLoadError] = useState('')
  const [alternateSubmittedMessage, setAlternateSubmittedMessage] = useState('')
  const [isAlternateDialogOpen, setIsAlternateDialogOpen] = useState(false)
  const [alternateLabel, setAlternateLabel] = useState('')
  const [alternateReason, setAlternateReason] = useState('')
  const [alternateNotes, setAlternateNotes] = useState('')
  const [alternateSubmitting, setAlternateSubmitting] = useState(false)
  const [alternateSubmitError, setAlternateSubmitError] = useState('')
  const alternateDialogRef = useRef(null)
  const lastVicinityFetchRef = useRef(null)
  const routeEditRequestIdRef = useRef(0)

  const selectedRoute = routeOptions.find((route) => route.id === selectedRouteId) || null
  const selectedAlternate = approvedAlternates.find((route) => String(route.id) === String(selectedAlternateId)) || null
  const selectedRouteNoahOverlap = useMemo(() => (
    selectedRoute?.geometry?.coordinates && noahFloodFeatures
      ? getNoahRouteOverlap(selectedRoute.geometry.coordinates, noahFloodFeatures)
      : null
  ), [noahFloodFeatures, selectedRoute])
  const selectedAlternateNoahOverlap = useMemo(() => (
    selectedAlternate?.geometry?.coordinates && noahFloodFeatures
      ? getNoahRouteOverlap(selectedAlternate.geometry.coordinates, noahFloodFeatures)
      : null
  ), [noahFloodFeatures, selectedAlternate])
  const draftRouteNoahOverlap = useMemo(() => (
    draftRoute?.geometry?.coordinates && noahFloodFeatures
      ? getNoahRouteOverlap(draftRoute.geometry.coordinates, noahFloodFeatures)
      : null
  ), [draftRoute?.geometry, noahFloodFeatures])
  useEffect(() => {
    const controller = new AbortController()
    let isCurrent = true

    const loadWeather = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/weather/summary`, { signal: controller.signal })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.detail || `Weather request failed (${response.status}).`)
        if (!isCurrent) return
        setWeatherSummary(data)
        setWeatherStatus('ready')
        setWeatherError('')
      } catch (error) {
        if (!isCurrent || error.name === 'AbortError') return
        setWeatherStatus('error')
        setWeatherError('Live weather is temporarily unavailable.')
      }
    }

    void loadWeather()
    const refreshTimer = window.setInterval(loadWeather, 15 * 60 * 1000)
    return () => {
      isCurrent = false
      controller.abort()
      window.clearInterval(refreshTimer)
    }
  }, [])

  const isFloodLayerVisible = noahHazardFilter !== 'hide'
  const publishedGridIds = JSON.stringify(publishedHazardLayers.map((layer) => String(layer.source_grid_id)).sort())
  const visiblePublishedHazardLayers = useMemo(() => {
    if (!isFloodLayerVisible || !noahFloodFeatures) return []
    const publishedIds = new Set(JSON.parse(publishedGridIds))
    return noahFloodFeatures
      .filter((feature) => publishedIds.has(String(feature.properties.source_grid_id))
        && (noahHazardFilter === 'all' || feature.properties.hazard_level === noahHazardFilter))
      .map((feature) => ({
        geometry: feature.geometry,
        hazard_level: feature.properties.hazard_level,
        source: 'UP NOAH',
        is_published: true,
      }))
  }, [isFloodLayerVisible, noahFloodFeatures, noahHazardFilter, publishedGridIds])

  useEffect(() => {
    if ((!isFloodLayerVisible && !routeContext) || noahFloodFeatures) return undefined
    const controller = new AbortController()
    setNoahFloodError('')
    fetch(`${import.meta.env.BASE_URL}noah_flood_100yr.geojson`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Flood map data is unavailable.')
        return response.json()
      })
      .then((data) => {
        if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error('Flood map data is invalid.')
        setNoahFloodFeatures(data.features)
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setNoahFloodError('Flood map data is unavailable. Hide and show the layer to retry.')
      })
    return () => controller.abort()
  }, [isFloodLayerVisible, noahFloodFeatures, routeContext])

  const clearRouteState = () => {
    setEvacuationRoute(null)
    setRouteOptions([])
    setSelectedRouteId(null)
    setRouteInfo(null)
    setRouteError('')
    setRouteContext(null)
    setRouteEditEnabled(false)
    setDraftRoute(null)
    setDraftWaypoints([])
    setWaypointHistory([])
    setApprovedAlternates([])
    setSelectedAlternateId(null)
  }

  const selectRouteOption = (route) => {
    if (!route) return
    routeEditRequestIdRef.current += 1
    setSelectedRouteId(route.id)
    setSelectedAlternateId(null)
    setRouteEditEnabled(false)
    setDraftRoute(null)
    setDraftWaypoints([])
    setWaypointHistory([])
    setRouteRecalculating(false)
    setEvacuationRoute(toRouteFeatureCollection(routeOptions, route.id))
    const noahOverlap = route.geometry?.coordinates && noahFloodFeatures
      ? getNoahRouteOverlap(route.geometry.coordinates, noahFloodFeatures)
      : null
    setRouteInfo({
      distance: formatRouteMetric(route).split(' · ')[0] || null,
      duration: formatRouteMetric(route).split(' · ')[1] || null,
      notice: formatNoahRouteWarning(noahOverlap)
        || route.warning_message || (route.intersects_hazard ? ROUTE_WARNING : null),
    })
    if (routeContext) {
      setRouteContext((current) => current && {
        ...current,
        baseRouteId: route.id,
        tier: Number(route.tier) || 1,
      })
    }
  }

  const loadNearbyAlternates = useCallback(async (origin, destination, currentPosition) => {
    if (!origin || !destination) return
    const now = Date.now()
    const previous = lastVicinityFetchRef.current
    const movedMeters = previous && currentPosition
      ? routeLengthMeters([
        [previous.location.longitude, previous.location.latitude],
        [currentPosition.longitude, currentPosition.latitude],
      ])
      : Infinity
    if (previous
      && previous.destination.latitude === destination.latitude
      && previous.destination.longitude === destination.longitude
      && movedMeters < 200
      && now - previous.checkedAt < 60_000) return

    lastVicinityFetchRef.current = {
      location: currentPosition || origin,
      destination,
      checkedAt: now,
    }
    const query = new URLSearchParams({
      origin_latitude: String(origin.latitude),
      origin_longitude: String(origin.longitude),
      radius_meters: '750',
    })
    if (currentPosition) {
      query.set('current_latitude', String(currentPosition.latitude))
      query.set('current_longitude', String(currentPosition.longitude))
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/routes/alternates/vicinity?${query}`, {
        headers: routeAuthHeaders(auth?.token),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getApiErrorMessage(data.detail, `Nearby routes could not be loaded (${response.status}).`))
      setApprovedAlternates(Array.isArray(data.routes) ? data.routes : [])
      setAlternateLoadError('')
    } catch (error) {
      setAlternateLoadError(error instanceof Error ? error.message : 'Nearby alternate routes are unavailable.')
    }
  }, [auth?.token])

  useEffect(() => {
    if (!routeContext) return
    void loadNearbyAlternates(
      routeContext.origin,
      routeContext.destination,
      latestGps || routeContext.origin,
    )
  }, [latestGps?.latitude, latestGps?.longitude, loadNearbyAlternates, routeContext])

  useEffect(() => {
    const dialog = alternateDialogRef.current
    if (!dialog) return
    if (isAlternateDialogOpen && !dialog.open) dialog.showModal()
    if (!isAlternateDialogOpen && dialog.open) dialog.close()
  }, [isAlternateDialogOpen])

  const rerouteDraft = async (waypoints, baseRoute = selectedRoute) => {
    if (!routeContext || !baseRoute) return
    const requestId = ++routeEditRequestIdRef.current
    setRouteRecalculating(true)
    setRouteEditError('')
    const points = [routeContext.origin, ...waypoints, routeContext.destination]
    try {
      const legs = await Promise.all(points.slice(1).map(async (point, index) => {
        const from = points[index]
        const response = await fetch(`${API_BASE_URL}/api/v1/routing/walk`, {
          method: 'POST',
          headers: routeAuthHeaders(auth?.token, true),
          body: JSON.stringify({
            origin_latitude: from.latitude,
            origin_longitude: from.longitude,
            destination_latitude: point.latitude,
            destination_longitude: point.longitude,
          }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(getApiErrorMessage(data.detail, `Route segment could not be recalculated (${response.status}).`))
        const options = Array.isArray(data.routes) && data.routes.length ? data.routes : [data]
        const selected = options.find((option) => Number(option.tier) === 1)
          || [...options].sort((first, second) => Number(first.tier || 3) - Number(second.tier || 3))[0]
        if (!Array.isArray(selected?.geometry?.coordinates) || selected.geometry.coordinates.length < 2) {
          throw new Error('A connected route segment could not be calculated.')
        }
        return selected
      }))
      if (requestId !== routeEditRequestIdRef.current) return

      const coordinates = legs.flatMap((leg) => leg.geometry.coordinates)
        .filter((coordinate, index, list) => index === 0
          || coordinate[0] !== list[index - 1][0]
          || coordinate[1] !== list[index - 1][1])
      const overlap = getNoahRouteOverlap(coordinates, noahFloodFeatures || [])
      const nextRoute = {
        ...baseRoute,
        id: baseRoute.id,
        source: 'user_submitted',
        route_status: legs.some((leg) => leg.intersects_hazard) ? 'hazardous' : 'safe',
        geometry: { type: 'LineString', coordinates },
        distance_meters: routeLengthMeters(coordinates),
        duration_seconds: legs.reduce((total, leg) => total + Number(leg.duration_seconds || 0), 0),
        intersects_hazard: legs.some((leg) => leg.intersects_hazard) || overlap.intersects,
        intersects_noah_flood: overlap.intersects,
        noah_overlap: overlap.intersects,
        noah_overlap_ids: overlap.ids,
        noah_overlap_levels: overlap.hazardLevels,
        warning_message: formatNoahRouteWarning(overlap, 'edited route')
          || legs.find((leg) => leg.warning_message)?.warning_message || null,
      }
      setDraftRoute(nextRoute)
      setDraftWaypoints(waypoints)
      setEvacuationRoute(nextRoute.geometry)
      setRouteInfo({
        distance: `${(nextRoute.distance_meters / 1000).toFixed(1)} km`,
        duration: `${Math.round(nextRoute.duration_seconds / 60)} min walk`,
        notice: nextRoute.warning_message || (nextRoute.intersects_hazard ? ROUTE_WARNING : null),
      })
    } catch (error) {
      if (requestId === routeEditRequestIdRef.current) {
        setRouteEditError(error instanceof Error ? error.message : 'The edited route could not be recalculated.')
      }
    } finally {
      if (requestId === routeEditRequestIdRef.current) setRouteRecalculating(false)
    }
  }

  const startRouteEditing = () => {
    if (!selectedRoute || !routeContext) return
    const coordinates = selectedRoute.geometry?.coordinates || []
    if (coordinates.length < 2) return
    const middle = coordinates.length > 2
      ? coordinates[Math.floor(coordinates.length / 2)]
      : [
        (coordinates[0][0] + coordinates[1][0]) / 2,
        (coordinates[0][1] + coordinates[1][1]) / 2,
      ]
    const initialWaypoints = [{ longitude: middle[0], latitude: middle[1] }]
    setRouteEditEnabled(true)
    setDraftRoute(selectedRoute)
    setDraftWaypoints(initialWaypoints)
    setWaypointHistory([])
    void rerouteDraft(initialWaypoints, selectedRoute)
  }

  const changeRouteWaypoints = (nextWaypoints) => {
    if (nextWaypoints.length > 8) {
      setRouteEditError('A route can include up to eight waypoints.')
      return
    }
    setWaypointHistory((current) => [...current, draftWaypoints])
    setDraftWaypoints(nextWaypoints)
    void rerouteDraft(nextWaypoints, draftRoute || selectedRoute)
  }

  const handleRouteWaypointMove = (index, location) => {
    const nextWaypoints = draftWaypoints.map((waypoint, waypointIndex) =>
      waypointIndex === index ? location : waypoint)
    changeRouteWaypoints(nextWaypoints)
  }

  const handleRouteWaypointAdd = (location) => {
    changeRouteWaypoints([...draftWaypoints, location])
  }

  const undoRouteEdit = () => {
    if (!waypointHistory.length) return
    const previousWaypoints = waypointHistory[waypointHistory.length - 1]
    setWaypointHistory((current) => current.slice(0, -1))
    setDraftWaypoints(previousWaypoints)
    void rerouteDraft(previousWaypoints, draftRoute || selectedRoute)
  }

  const resetRouteEdit = () => {
    routeEditRequestIdRef.current += 1
    setRouteEditEnabled(false)
    setDraftRoute(null)
    setDraftWaypoints([])
    setWaypointHistory([])
    setRouteEditError('')
    setRouteRecalculating(false)
    setSelectedAlternateId(null)
    if (selectedRoute) {
      setEvacuationRoute(toRouteFeatureCollection(routeOptions, selectedRoute.id))
      const metrics = formatRouteMetric(selectedRoute).split(' · ')
      setRouteInfo({
        distance: metrics[0] || null,
        duration: metrics[1] || null,
        notice: selectedRoute.warning_message || (selectedRoute.intersects_hazard ? ROUTE_WARNING : null),
      })
    }
  }

  const selectApprovedAlternate = (alternate) => {
    setSelectedAlternateId(alternate.id)
    setRouteEditEnabled(false)
    setDraftRoute(null)
    const routes = [...routeOptions, ...approvedAlternates]
    setEvacuationRoute(toRouteFeatureCollection(routes, alternate.id))
    const noahOverlap = alternate.geometry?.coordinates && noahFloodFeatures
      ? getNoahRouteOverlap(alternate.geometry.coordinates, noahFloodFeatures)
      : null
    const notice = formatNoahRouteWarning(noahOverlap, 'approved alternate')
      || (alternate.noah_overlap
        ? 'The approved alternate intersects the UP NOAH 100-year flood map, but the hazard category is unavailable. Review or adjust the route before travel.'
        : 'Dispatcher-approved user-submitted route. Check current conditions.')
    setRouteInfo({
      distance: formatRouteMetric(alternate).split(' · ')[0] || null,
      duration: formatRouteMetric(alternate).split(' · ')[1] || null,
      notice,
    })
  }

  const submitAlternateRoute = async (event) => {
    event.preventDefault()
    if (!requestAuthenticatedAction('alternate-route')) return
    const route = draftRoute
    if (route?.source !== 'user_submitted' || !routeContext) {
      setAlternateSubmitError('Calculate an edited route before submitting it.')
      return
    }
    const currentNoahOverlap = draftRouteNoahOverlap
      || { intersects: route.noah_overlap, ids: route.noah_overlap_ids || [], hazardLevels: route.noah_overlap_levels || [] }
    setAlternateSubmitting(true)
    setAlternateSubmitError('')
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/routes/alternates`, {
        method: 'POST',
        headers: routeAuthHeaders(auth?.token, true),
        body: JSON.stringify({
          base_route_id: routeContext.baseRouteId,
          tier: routeContext.tier,
          label: alternateLabel.trim(),
          reason: alternateReason.trim(),
          notes: alternateNotes.trim() || null,
          origin: routeContext.origin,
          destination: routeContext.destination,
          waypoints: draftWaypoints,
          geometry: route.geometry,
          distance_meters: route.distance_meters,
          duration_seconds: route.duration_seconds,
          noah_overlap: currentNoahOverlap.intersects,
          noah_overlap_ids: [...new Set([...(route.noah_overlap_ids || []), ...currentNoahOverlap.ids])],
          source: 'user_submitted',
          status: 'pending_review',
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getApiErrorMessage(data.detail, `Alternate route submission failed (${response.status}).`))
      setAlternateSubmittedMessage(`“${data.label}” was submitted for dispatcher review.`)
      setAlternateLabel('')
      setAlternateReason('')
      setAlternateNotes('')
      setIsAlternateDialogOpen(false)
    } catch (error) {
      setAlternateSubmitError(error instanceof Error ? error.message : 'The alternate route could not be submitted.')
    } finally {
      setAlternateSubmitting(false)
    }
  }
  const [searchQuery, setSearchQuery] = useState('')
  const [isShelterPanelCollapsed, setIsShelterPanelCollapsed] = useState(false)
  const [showKeyboardGuide, setShowKeyboardGuide] = useState(true)
  const headerRef = useRef(null)
  const detailHeadingRef = useRef(null)
  const centerButtonsRef = useRef(new Map())
  const returnToCenterRef = useRef(null)
  const [headerBottom, setHeaderBottom] = useState(84)
  const [shelterSheetHeight, setShelterSheetHeight] = useState(null)
  const [isShelterSheetDragging, setIsShelterSheetDragging] = useState(false)
  const shelterSheetDragRef = useRef(null)
  const ignoreShelterSheetClickRef = useRef(false)
  const [activeTab, setActiveTab] = useState('shelters')
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const [isProfileMenuClosing, setIsProfileMenuClosing] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isSettingsLoading, setIsSettingsLoading] = useState(false)
  const [isSettingsLoaded, setIsSettingsLoaded] = useState(false)
  const [isSettingsSaving, setIsSettingsSaving] = useState(false)
  const [isProfilePictureUploading, setIsProfilePictureUploading] = useState(false)
  const [profilePictureCrop, setProfilePictureCrop] = useState(null)
  const [cropImageLoaded, setCropImageLoaded] = useState(false)
  const [cropPosition, setCropPosition] = useState({ x: 50, y: 50 })
  const cropImageRef = useRef(null)
  const [profilePictureError, setProfilePictureError] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const [settingsSuccess, setSettingsSuccess] = useState('')
  const [profileUser, setProfileUser] = useState(auth?.user || {})
  const profilePictureRevisionRef = useRef(0)
  const [settingsForm, setSettingsForm] = useState({
    full_name: auth?.user?.full_name || '',
    email: auth?.user?.email || '',
    current_password: '',
    new_password: '',
    household_name: '',
    family_members: []
  })
  const familyMemberKeyRef = useRef(0)
  const [savedShelterIds, setSavedShelterIds] = useState([])
  const [copyFeedback, setCopyFeedback] = useState('')
  const [isAuthPromptOpen, setIsAuthPromptOpen] = useState(false)
  const profileMenuRef = useRef(null)
  const mobileProfileMenuRef = useRef(null)
  const profileMenuCloseTimerRef = useRef(null)
  const sharedCenterHandledRef = useRef(null)

  useEffect(() => {
    const timeout = window.setTimeout(() => setShowKeyboardGuide(false), 5000)
    return () => window.clearTimeout(timeout)
  }, [])

  useEffect(() => {
    const header = headerRef.current
    if (!header) return undefined
    const updateHeaderBottom = () => setHeaderBottom(Math.ceil(header.getBoundingClientRect().bottom))
    updateHeaderBottom()
    const observer = new ResizeObserver(updateHeaderBottom)
    observer.observe(header)
    window.addEventListener('resize', updateHeaderBottom)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateHeaderBottom)
    }
  }, [])

  useEffect(() => {
    if (selectedCenter && activeTab === 'shelters') {
      detailHeadingRef.current?.focus()
    } else if (!selectedCenter && returnToCenterRef.current !== null) {
      centerButtonsRef.current.get(String(returnToCenterRef.current))?.focus()
      returnToCenterRef.current = null
    }
  }, [selectedCenter, activeTab])

  const [pinnedLocation, setPinnedLocation] = useState(null)
  const [showRoadHazards, setShowRoadHazards] = useState(true)

  const [selectedIncident, setSelectedIncident] = useState('flood')
  const [selectedSeverity, setSelectedSeverity] = useState('high')
  const [alertMessage, setAlertMessage] = useState('')
  const [alertStatus, setAlertStatus] = useState('')
  const [attachmentFiles, setAttachmentFiles] = useState([])
  const [pendingMediaAlertId, setPendingMediaAlertId] = useState(null)
  const [pendingMediaUploadToken, setPendingMediaUploadToken] = useState(null)
  const [isSubmittingAlert, setIsSubmittingAlert] = useState(false)
  const [isUploadingMedia, setIsUploadingMedia] = useState(false)
  const [isAnalyzingAlertImage, setIsAnalyzingAlertImage] = useState(false)
  const [alertAnalysisResult, setAlertAnalysisResult] = useState(null)
  const mediaInputRef = useRef(null)
  const cameraInputRef = useRef(null)
  const selectedPhotoCount = attachmentFiles.filter((file) => file.type.startsWith('image/')).length
  const selectedVideoCount = attachmentFiles.filter((file) => file.type.startsWith('video/')).length

  const [peopleAffected, setPeopleAffected] = useState(3)

  const { isConnected, lastMessage } = useWebSocket(WS_URL)
  const { collection: roadHazardZones, hazards: roadHazards, applyFeature: applyRoadHazard } = useActiveRoadHazards(lastMessage, isConnected)
  const displayName = profileUser?.full_name || profileUser?.username || 'Resident'
  const displayRole = String(profileUser?.role || profileUser?.user_role || 'citizen')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
  const [currentTime, setCurrentTime] = useState(() => new Date())

  useEffect(() => {
    if (!auth?.token) return undefined
    const controller = new AbortController()
    const pictureRevision = profilePictureRevisionRef.current
    fetch(`${API_BASE_URL}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${auth.token}` },
      signal: controller.signal,
    })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (data?.user) setProfileUser((current) => pictureRevision === profilePictureRevisionRef.current
          ? data.user
          : { ...data.user, profile_picture_url: current.profile_picture_url })
      })
      .catch((error) => {
        if (error.name !== 'AbortError') console.error('Could not load profile', error)
      })
    return () => controller.abort()
  }, [auth?.token])

  useEffect(() => setProfilePictureError(false), [profileUser?.profile_picture_url])

  useEffect(() => () => {
    if (profilePictureCrop?.url) URL.revokeObjectURL(profilePictureCrop.url)
  }, [profilePictureCrop])

  useEffect(() => {
    if (!isSettingsOpen) setProfilePictureCrop(null)
  }, [isSettingsOpen])

  useEffect(() => {
    const clockInterval = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(clockInterval)
  }, [])

  useEffect(() => () => {
    window.clearTimeout(detailCloseTimeoutRef.current)
    window.clearTimeout(reportCloseTimeoutRef.current)
    window.clearTimeout(photoScrollTimerRef.current)
  }, [])

  useEffect(() => {
    if (!isProfileMenuOpen) return undefined

    const closeOnOutsideClick = (event) => {
      const insideDesktopMenu = profileMenuRef.current?.contains(event.target)
      const insideMobileMenu = mobileProfileMenuRef.current?.contains(event.target)
      if (!insideDesktopMenu && !insideMobileMenu) {
        if (window.matchMedia('(max-width: 768px)').matches) closeProfileMenu()
        else setIsProfileMenuOpen(false)
      }
    }
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return
      if (window.matchMedia('(max-width: 768px)').matches) closeProfileMenu()
      else setIsProfileMenuOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isProfileMenuOpen])

  useEffect(() => () => window.clearTimeout(profileMenuCloseTimerRef.current), [])

  const closeProfileMenu = (immediate = false) => {
    window.clearTimeout(profileMenuCloseTimerRef.current)
    if (immediate) {
      setIsProfileMenuClosing(false)
      setIsProfileMenuOpen(false)
      return
    }
    setIsProfileMenuClosing(true)
    profileMenuCloseTimerRef.current = window.setTimeout(() => {
      setIsProfileMenuClosing(false)
      setIsProfileMenuOpen(false)
    }, 180)
  }

  useEffect(() => {
    if (!isSettingsOpen) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsSettingsOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [isSettingsOpen])

  const handleOpenSettings = async () => {
    closeProfileMenu(true)
    setIsSettingsOpen(true)
    setIsSettingsLoading(true)
    setIsSettingsLoaded(false)
    setSettingsError('')
    setSettingsSuccess('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/settings`, {
        headers: { Authorization: `Bearer ${auth?.token}` }
      })
      const data = await response.json()
      if (!response.ok) throw new Error(getApiErrorMessage(data.detail, 'Could not load account settings'))

      setProfileUser(data.user)
      setSettingsForm({
        full_name: data.user.full_name || '',
        email: data.user.email || '',
        current_password: '',
        new_password: '',
        household_name: data.household?.household_name || '',
        family_members: (data.household?.family_members || []).map((member) => ({
          ...member,
          clientKey: `saved-${member.id}`
        }))
      })
      setIsSettingsLoaded(true)
    } catch (error) {
      setSettingsError(error.message || 'Could not load account settings')
    } finally {
      setIsSettingsLoading(false)
    }
  }

  const handleSettingsSubmit = async (event) => {
    event.preventDefault()
    if (settingsForm.family_members.some((member) => !member.name.trim())) {
      setSettingsError('Enter a name for each family member before saving.')
      setSettingsSuccess('')
      return
    }
    setIsSettingsSaving(true)
    setSettingsError('')
    setSettingsSuccess('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth?.token}`
        },
        body: JSON.stringify({
          full_name: settingsForm.full_name,
          email: settingsForm.email,
          current_password: settingsForm.current_password || null,
          new_password: settingsForm.new_password || null,
          household_name: settingsForm.household_name,
          family_members: settingsForm.family_members.map(({ name, has_account }) => ({
            name: name.trim(),
            has_account
          }))
        })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(getApiErrorMessage(data.detail, 'Could not save account settings'))

      setProfileUser(data.user)
      setSettingsForm((current) => ({
        ...current,
        current_password: '',
        new_password: '',
        family_members: (data.household?.family_members || []).map((member) => ({
          ...member,
          clientKey: `saved-${member.id}`
        }))
      }))
      if (auth?.token) {
        const storedAuth = JSON.parse(localStorage.getItem('auth') || '{}')
        localStorage.setItem('auth', JSON.stringify({ ...storedAuth, user: data.user }))
      }
      setSettingsSuccess('Your account and household settings have been saved.')
    } catch (error) {
      setSettingsError(error.message || 'Could not save account settings')
    } finally {
      setIsSettingsSaving(false)
    }
  }

  const updateSettingsField = (event) => {
    const { name, value } = event.target
    setSettingsForm((current) => ({ ...current, [name]: value }))
  }

  const handleProfilePictureSelect = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setSettingsError('')
    setSettingsSuccess('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setSettingsError('Choose a JPG, PNG, or WebP image no larger than 5 MB.')
      return
    }
    setCropImageLoaded(false)
    setCropPosition({ x: 50, y: 50 })
    setProfilePictureCrop({ url: URL.createObjectURL(file) })
  }

  const handleProfilePictureUpload = async () => {
    const image = cropImageRef.current
    if (!image?.naturalWidth || !image?.naturalHeight) return
    setIsProfilePictureUploading(true)
    try {
      const side = Math.min(image.naturalWidth, image.naturalHeight)
      const canvas = document.createElement('canvas')
      canvas.width = Math.min(side, 512)
      canvas.height = canvas.width
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not crop this image.')
      context.drawImage(image, (image.naturalWidth - side) * cropPosition.x / 100, (image.naturalHeight - side) * cropPosition.y / 100, side, side, 0, 0, canvas.width, canvas.height)
      const croppedImage = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!croppedImage) throw new Error('Could not crop this image.')
      const body = new FormData()
      body.append('file', croppedImage, 'profile-picture.png')
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/settings/profile-picture`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth?.token}` },
        body,
      })
      const data = await response.json()
      if (!response.ok) throw new Error(getApiErrorMessage(data.detail, 'Could not upload profile picture'))
      profilePictureRevisionRef.current += 1
      setProfileUser((current) => ({ ...current, profile_picture_url: data.profile_picture_url }))
      const storedAuth = JSON.parse(localStorage.getItem('auth') || '{}')
      localStorage.setItem('auth', JSON.stringify({ ...storedAuth, user: { ...storedAuth.user, profile_picture_url: data.profile_picture_url } }))
      setProfilePictureCrop(null)
      setSettingsSuccess('Your profile picture has been updated.')
    } catch (error) {
      setSettingsError(error.message || 'Could not upload profile picture')
    } finally {
      setIsProfilePictureUploading(false)
    }
  }

  const addFamilyMember = () => {
    familyMemberKeyRef.current += 1
    setSettingsForm((current) => ({
      ...current,
      family_members: [
        ...current.family_members,
        { clientKey: `new-${familyMemberKeyRef.current}`, name: '', has_account: false }
      ]
    }))
  }

  const handleMapClick = (coords) => {
    setPinnedLocation(coords)
    if (activeTab === 'alert') {
      setAlertStatus(`Pinned location: ${getReadablePinnedLocation(coords, centers)}`)
    }
  }

  const clearPinnedLocation = () => {
    setPinnedLocation(null)
    if (activeTab === 'alert') setAlertStatus('Dropped pin cleared.')
  }

  const formattedPhtTime = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(currentTime)

  const alternativeCenter = centers.find((c) => c.id !== selectedCenter?.id && isCenterAvailable(c)) || null
  const selectedCenterDistanceMeters = latestGps && selectedCenter
    ? getDistanceKm(
      latestGps.latitude,
      latestGps.longitude,
      { latitude: selectedCenter.latitude, longitude: selectedCenter.longitude }
    ) * 1000
    : Number.POSITIVE_INFINITY
  const isWithinQrCheckInRange = Number.isFinite(selectedCenterDistanceMeters) &&
    selectedCenterDistanceMeters < 50 &&
    Date.now() - latestGps?.timestamp < 30_000

  useEffect(() => {
    if (!auth?.token) return
    const pendingAction = localStorage.getItem('resq-route-pending-action')
    if (!pendingAction) return
    localStorage.removeItem('resq-route-pending-action')
    if (pendingAction === 'report-emergency') handleOpenReport()
    if (pendingAction === 'report-road-hazard') setActiveTab('road-hazard')
    if (pendingAction === 'alternate-route') setIsAlternateDialogOpen(true)
  }, [auth?.token])

  useEffect(() => {
    const sharedCenterId = new URLSearchParams(window.location.search).get('center')
    if (!sharedCenterId || sharedCenterHandledRef.current === sharedCenterId) return
    const sharedCenter = centers.find((center) => String(center.id) === sharedCenterId)
    if (!sharedCenter) return
    sharedCenterHandledRef.current = sharedCenterId
    setActiveTab('shelters')
    handleSelectCenter(sharedCenter)
  }, [centers])

  useEffect(() => {
    if (isQrDialogOpen && !isWithinQrCheckInRange) {
      setIsQrDialogOpen(false)
      setEvacuationQr('')
      setQrError('')
    }
  }, [isQrDialogOpen, isWithinQrCheckInRange])

  useEffect(() => {
    if (!('geolocation' in navigator)) return
    const watchId = navigator.geolocation.watchPosition(
      (pos) => setLatestGps({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        timestamp: Date.now()
      }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [])

  useEffect(() => {
    const centerCacheKey = 'resq-route-centers-cache'
    let isCurrent = true
    try {
      const cachedJson = localStorage.getItem(centerCacheKey)
      if (cachedJson) {
        const cached = JSON.parse(cachedJson)
        if (Array.isArray(cached.items)) {
          setCenters(cached.items)
          setCentersLastFetchedAt(cached.fetchedAt || null)
          setCenterDataStatus('cached')
        }
      }
    } catch (error) {
      console.warn('Unable to read cached evacuation centers:', error)
    }

    const loadCenters = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/v1/shelters/?limit=100`)
        if (!response.ok) throw new Error(`Evacuation centers request failed (${response.status}).`)
        const data = await response.json()
        if (!Array.isArray(data)) throw new Error('Evacuation centers response was not a list.')
        if (!isCurrent) return

        const fetchedAt = new Date().toISOString()
        setCenters(data)
        setSelectedCenter((currentCenter) => currentCenter
          ? data.find((center) => String(center.id) === String(currentCenter.id)) || currentCenter
          : currentCenter)
        setCentersLastFetchedAt(fetchedAt)
        setCenterDataStatus('online')
        setCenterLoadError('')
        try {
          localStorage.setItem(centerCacheKey, JSON.stringify({ items: data, fetchedAt }))
        } catch (error) {
          console.warn('Unable to cache evacuation centers:', error)
        }
      } catch (error) {
        if (!isCurrent) return
        setCenterDataStatus((status) => status === 'cached' ? 'cached' : 'error')
        setCenterLoadError(error instanceof Error ? error.message : 'Could not load evacuation centers.')
      }
    }
    loadCenters()

    let hazardRequestId = 0
    const loadPublishedHazardLayers = async () => {
      const requestId = ++hazardRequestId
      try {
        const response = await fetch(`${API_BASE_URL}/api/v1/hazards/map-layers?status=published`)
        if (!response.ok) throw new Error('Could not load published hazard areas.')
        const layers = await response.json()
        if (!Array.isArray(layers)) throw new Error('Invalid published hazard areas.')
        if (isCurrent && requestId === hazardRequestId) {
          setPublishedHazardLayers(layers)
          setPublishedHazardStatus('ready')
        }
      } catch {
        if (isCurrent && requestId === hazardRequestId) {
          setPublishedHazardLayers([])
          setPublishedHazardStatus('error')
        }
      }
    }

    loadPublishedHazardLayers()
    const hazardLayerRefresh = window.setInterval(loadPublishedHazardLayers, 60_000)
    return () => {
      isCurrent = false
      window.clearInterval(hazardLayerRefresh)
    }
  }, [])

  const handleRouteToCenter = async (center) => {
    setRouteError('')
    if (!isCenterAvailable(center)) {
      setRouteError(center?.is_active === false
        ? 'This center is marked closed. Check another center before traveling.'
        : 'Availability is not verified. Contact local responders before traveling.')
      return
    }

    const originLocation = pinnedLocation || latestGps
    if (!originLocation) {
      setRouteError('Location is unavailable. Allow location access or tap the map to set a starting point.')
      return
    }

    setRouteLoading(true)
    setRouteError('')
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/routing/walk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin_latitude: originLocation.latitude,
          origin_longitude: originLocation.longitude,
          destination_latitude: Number(center.latitude),
          destination_longitude: Number(center.longitude)
        })
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(getApiErrorMessage(
          data.detail,
          res.status === 504
            ? 'Routing services timed out. Please try again.'
            : `Directions are temporarily unavailable (${res.status}).`
        ))
      }
      const options = (Array.isArray(data.routes) && data.routes.length > 0
        ? data.routes
        : [{ ...data, id: 'primary-route', label: 'Walking route', route_status: data.route_status || 'safe' }])
        .map((route, index) => ({
          ...route,
          id: route.id || `route-${index + 1}`,
          tier: Number(route.tier) || (route.intersects_hazard ? 3 : 1),
          route_color: routeColor(route),
        }))
        .sort((first, second) => first.tier - second.tier)
      const initialRoute = options.find((route) => route.id === data.selected_route_id)
        || options.find((route) => route.route_status === 'safe')
        || options[0]
      if (!initialRoute || !Array.isArray(initialRoute.geometry?.coordinates) || initialRoute.geometry.coordinates.length < 2) {
        throw new Error('No walking route is available for this center right now.')
      }
      setRouteOptions(options)
      setSelectedRouteId(initialRoute.id)
      setSelectedAlternateId(null)
      setRouteEditEnabled(false)
      setDraftRoute(null)
      setDraftWaypoints([])
      setWaypointHistory([])
      setAlternateSubmittedMessage('')
      lastVicinityFetchRef.current = null
      setRouteContext({
        baseRouteId: initialRoute.id,
        tier: Number(initialRoute.tier) || 1,
        origin: {
          latitude: Number(originLocation.latitude),
          longitude: Number(originLocation.longitude),
        },
        destination: {
          latitude: Number(center.latitude),
          longitude: Number(center.longitude),
        },
      })
      setEvacuationRoute(toRouteFeatureCollection(options, initialRoute.id))
      const metrics = formatRouteMetric(initialRoute).split(' · ')
      setRouteInfo({
        distance: metrics[0] || null,
        duration: metrics[1] || null,
        notice: initialRoute.warning_message || (initialRoute.intersects_hazard ? ROUTE_WARNING : null),
      })
    } catch (error) {
      clearRouteState()
      setRouteError(error instanceof Error ? error.message : 'Directions are unavailable right now.')
    } finally {
      setRouteLoading(false)
    }
  }

  const handleCloseDetail = () => {
    if (!selectedCenter || isDetailClosing) return
    returnToCenterRef.current = selectedCenter.id
    setIsDetailClosing(true)
    detailCloseTimeoutRef.current = window.setTimeout(() => {
      setSelectedCenter(null)
      setIsDetailClosing(false)
      clearRouteState()
    }, 260)
  }

  const handleCloseReport = ({ clearShelterSelection = false } = {}) => {
    if (!['alert', 'road-hazard'].includes(activeTab) || isReportClosing) return
    setIsReportClosing(true)
    reportCloseTimeoutRef.current = window.setTimeout(() => {
      if (clearShelterSelection) {
        setSelectedCenter(null)
        clearRouteState()
      }
      setActiveTab('shelters')
      setIsReportClosing(false)
    }, 260)
  }

  const handleOpenReport = () => {
    window.clearTimeout(reportCloseTimeoutRef.current)
    window.clearTimeout(detailCloseTimeoutRef.current)
    setIsReportClosing(false)
    setIsDetailClosing(false)
    setActiveTab('alert')
  }

  const handleSelectCenter = (center) => {
    window.clearTimeout(detailCloseTimeoutRef.current)
    setIsDetailClosing(false)
    setIsShelterPanelCollapsed(false)
    setSelectedCenter(center)
    setDetailSheetState('partial')
    setRouteError('')
    clearRouteState()
    setCenterRequestKey((requestKey) => requestKey + 1)
  }

  const scrollToPhoto = (index, smooth = true) => {
    const track = photoTrackRef.current
    const slide = track?.children[index]
    if (!track || !slide) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const left = track.scrollLeft + slide.getBoundingClientRect().left - track.getBoundingClientRect().left
    setPhotoIndex(index)
    track.scrollTo({ left, behavior: smooth && !reducedMotion ? 'smooth' : 'auto' })
  }

  const openPhotoViewer = (index) => {
    setPhotoIndex(index)
    photoDialogRef.current?.showModal()
    window.requestAnimationFrame(() => scrollToPhoto(index, false))
  }

  const updatePhotoIndex = () => {
    window.clearTimeout(photoScrollTimerRef.current)
    photoScrollTimerRef.current = window.setTimeout(() => {
      const track = photoTrackRef.current
      if (!track) return
      const slides = Array.from(track.children)
      if (!slides.length) return
      const trackLeft = track.getBoundingClientRect().left
      const index = slides.reduce((closest, slide, candidate) =>
        Math.abs(slide.getBoundingClientRect().left - trackLeft) < Math.abs(slides[closest].getBoundingClientRect().left - trackLeft) ? candidate : closest, 0)
      setPhotoIndex(index)
    }, 120)
  }

  const handleSheetPointerDown = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    sheetDragStartYRef.current = event.clientY
    ignoreSheetClickRef.current = false
  }

  const handleShelterSheetPointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const sheet = event.currentTarget.closest('.shelter-sidebar')
    if (!sheet || window.innerWidth > 768) return
    event.currentTarget.setPointerCapture(event.pointerId)
    ignoreShelterSheetClickRef.current = false
    shelterSheetDragRef.current = { startY: event.clientY, startHeight: sheet.getBoundingClientRect().height }
    setIsShelterSheetDragging(true)
  }

  const handleShelterSheetPointerMove = (event) => {
    const drag = shelterSheetDragRef.current
    if (!drag) return
    if (Math.abs(drag.startY - event.clientY) > 8) ignoreShelterSheetClickRef.current = true
    const maxHeight = window.innerHeight * 0.88
    setShelterSheetHeight(Math.min(maxHeight, Math.max(120, drag.startHeight + drag.startY - event.clientY)))
  }

  const handleShelterSheetPointerEnd = () => {
    shelterSheetDragRef.current = null
    setIsShelterSheetDragging(false)
  }

  const handleSheetPointerUp = (event) => {
    if (sheetDragStartYRef.current === null) return
    const movement = event.clientY - sheetDragStartYRef.current
    sheetDragStartYRef.current = null
    if (Math.abs(movement) < 36) return

    ignoreSheetClickRef.current = true
    if (movement < 0) {
      setDetailSheetState((state) => state === 'collapsed' ? 'partial' : 'expanded')
    } else {
      setDetailSheetState((state) => state === 'expanded' ? 'partial' : 'collapsed')
    }
  }

  const handleSheetHandleClick = () => {
    if (ignoreSheetClickRef.current) {
      ignoreSheetClickRef.current = false
      return
    }
    setDetailSheetState((state) => state === 'collapsed'
      ? 'partial'
      : state === 'partial' ? 'expanded' : 'collapsed')
  }

  const toggleSaveShelter = (centerId) => {
    setSavedShelterIds((prev) =>
      prev.includes(centerId) ? prev.filter((id) => id !== centerId) : [...prev, centerId]
    )
  }

  const requestAuthenticatedAction = (action) => {
    if (auth?.token) return true
    localStorage.setItem('resq-route-pending-action', action)
    setIsAuthPromptOpen(true)
    return false
  }

  const handleOpenEmergencyReport = () => {
    if (!requestAuthenticatedAction('report-emergency')) return
    handleOpenReport()
  }

  const handleOpenRoadHazardReport = () => {
    if (!requestAuthenticatedAction('report-road-hazard')) return
    setActiveTab('road-hazard')
  }

  const handleOpenSheltersTab = () => {
    if (activeTab === 'alert' || activeTab === 'road-hazard') {
      handleCloseReport({ clearShelterSelection: true })
      return
    }
    setActiveTab('shelters')
    handleCloseDetail()
  }

  const handleVoiceCommandAction = (action, context = {}) => {
    const location = context.currentLocation || pinnedLocation || latestGps
    if (action === 'FETCH_NEAREST_ROUTE') {
      const hasLocation = Number.isFinite(Number(location?.latitude))
        && Number.isFinite(Number(location?.longitude))
      if (!hasLocation) {
        setRouteError('Location is unavailable. Allow location access or tap the map to set a starting point.')
        return
      }
      const nearestCenter = centers
        .filter((center) => isCenterAvailable(center))
        .sort((first, second) => getDistanceKm(location?.latitude, location?.longitude, first)
          - getDistanceKm(location?.latitude, location?.longitude, second))[0]
      if (!nearestCenter) {
        setRouteError('No verified evacuation center is currently available for voice routing.')
        return
      }
      handleSelectCenter(nearestCenter)
      void handleRouteToCenter(nearestCenter)
      return
    }

    if (action === 'OPEN_EMERGENCY_CAMERA') {
      handleOpenEmergencyReport()
      window.setTimeout(() => cameraInputRef.current?.click(), 0)
      return
    }

    if (action === 'OPEN_ROAD_HAZARD_REPORT') {
      if (location) setPinnedLocation(location)
      handleOpenRoadHazardReport()
    }
  }

  const handleShare = async (center) => {
    const capacity = getVerifiedCapacity(center)
    const status = center.is_active === false
      ? 'Closed'
      : isCenterFull(center) ? 'Full'
        : isCenterAvailable(center) ? 'Accepting evacuees' : 'Not verified'
    const shareUrl = new URL(window.location.href)
    shareUrl.searchParams.set('center', String(center.id))
    const shareLink = shareUrl.toString()
    const text = [
      center.name,
      center.address || 'Address not provided',
      `Availability: ${status}`,
      capacity ? `Capacity: ${capacity.occupancy} of ${capacity.capacity} occupied` : 'Capacity: Not verified',
      `Open in ResQ-Route: ${shareLink}`,
      `Map: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${center.latitude},${center.longitude}`)}`
    ].join('\n')
    try {
      if (navigator.share) {
        await navigator.share({ title: center.name, text, url: shareLink })
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareLink)
      } else {
        setCopyFeedback('Sharing unavailable')
        return
      }
      setCopyFeedback(navigator.share ? 'Shared link' : 'Link copied')
      window.setTimeout(() => setCopyFeedback(''), 2500)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      console.warn('Unable to share evacuation center:', error)
      setCopyFeedback('Could not share')
    }
  }

  const handleShowEvacuationQr = async () => {
    if (!selectedCenter || !isWithinQrCheckInRange) return
    setIsQrDialogOpen(true)
    setIsQrLoading(true)
    setEvacuationQr('')
    setQrIdentity(null)
    setQrError('')
    setQrDownloadError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/settings`, {
        headers: { Authorization: `Bearer ${auth?.token}` }
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(getApiErrorMessage(data.detail, 'Could not load household information'))
      }

      const payload = {
        type: 'resq-route-evacuation-check-in',
        version: 1,
        account_holder: {
          id: data.user.id,
          name: data.user.full_name || data.user.username
        },
        household: {
          id: data.household?.id || null,
          name: data.household?.household_name || '',
          family_members: (data.household?.family_members || []).map(({ id, name, has_account }) => ({
            id,
            name,
            has_account
          }))
        },
        center: {
          id: selectedCenter.id,
          name: selectedCenter.name
        }
      }
      const qrImage = await QRCode.toDataURL(JSON.stringify(payload), {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 280
      })
      setQrIdentity({ user: data.user, household: payload.household, center: payload.center })
      setEvacuationQr(qrImage)
    } catch (error) {
      setQrError(error.message || 'Could not create your check-in QR code')
    } finally {
      setIsQrLoading(false)
    }
  }

  const downloadEvacuationQr = async () => {
    if (!evacuationQr || !qrIdentity) return
    setIsQrDownloading(true)
    setQrDownloadError('')
    try {
      const loadImage = (src, crossOrigin = false) => new Promise((resolve, reject) => {
        const image = new Image()
        if (crossOrigin) image.crossOrigin = 'anonymous'
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error('Could not load the images needed for the ID.'))
        image.src = src
      })
      const pictureUrl = !profilePictureError && qrIdentity.user.profile_picture_url
      const [logo, qr, picture] = await Promise.all([
        loadImage('/resq_logo.png'),
        loadImage(evacuationQr),
        pictureUrl ? loadImage(pictureUrl, true) : Promise.resolve(null),
      ])
      const canvas = document.createElement('canvas')
      canvas.width = 800
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not create the ID image.')
      const wrap = (value, width, font) => {
        context.font = font
        const lines = []
        let line = ''
        for (const word of String(value).trim().split(/\s+/)) {
          for (const character of `${line ? ' ' : ''}${word}`) {
            if (line && context.measureText(line + character).width > width) {
              lines.push(line.trim())
              line = ''
            }
            line += character
          }
        }
        if (line.trim()) lines.push(line.trim())
        return lines
      }
      const name = qrIdentity.user.full_name || qrIdentity.user.username || 'Resident'
      const fields = [
        ['Household', qrIdentity.household.name?.trim()],
        ['Members', qrIdentity.household.family_members.map((member) => member.name?.trim()).filter(Boolean).join(', ')],
        ['Evacuation center', qrIdentity.center.name],
      ].filter(([, value]) => value)
      const nameLines = wrap(name, 500, '700 38px sans-serif')
      const usernameLines = wrap(`@${qrIdentity.user.username}`, 500, '24px sans-serif')
      const fieldLines = fields.map(([label, value]) => ({ label, lines: wrap(value, 680, '600 26px sans-serif') }))
      const identityHeight = Math.max(170, 100 + nameLines.length * 48 + usernameLines.length * 32)
      const fieldsHeight = fieldLines.reduce((height, field) => height + 34 + field.lines.length * 36 + 22, 0)
      canvas.height = 150 + identityHeight + fieldsHeight + 360 + 55
      context.fillStyle = '#f8fafc'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.fillStyle = '#17212b'
      context.drawImage(logo, 48, 35, 68, 68)
      context.fillStyle = '#b83b20'
      context.font = '700 28px sans-serif'
      context.fillText('RESQ-ROUTE', 132, 63)
      context.fillStyle = '#607080'
      context.font = '20px sans-serif'
      context.fillText('EVACUATION CHECK-IN', 132, 95)
      context.fillStyle = '#cbd5df'
      context.fillRect(48, 125, 704, 2)
      context.save()
      context.beginPath()
      context.arc(113, 220, 64, 0, Math.PI * 2)
      context.clip()
      if (picture) {
        const side = Math.min(picture.naturalWidth, picture.naturalHeight)
        context.drawImage(picture, (picture.naturalWidth - side) / 2, (picture.naturalHeight - side) / 2, side, side, 49, 156, 128, 128)
      } else {
        context.fillStyle = '#fff0e8'
        context.fillRect(49, 156, 128, 128)
        context.fillStyle = '#9f321b'
        context.font = '700 54px sans-serif'
        context.textAlign = 'center'
        context.fillText(name.charAt(0).toUpperCase(), 113, 238)
        context.textAlign = 'left'
      }
      context.restore()
      let y = 172
      context.fillStyle = '#607080'
      context.font = '20px sans-serif'
      context.fillText('ACCOUNT HOLDER', 210, y)
      y += 44
      context.fillStyle = '#17212b'
      context.font = '700 38px sans-serif'
      nameLines.forEach((line) => { context.fillText(line, 210, y); y += 48 })
      context.fillStyle = '#607080'
      context.font = '24px sans-serif'
      usernameLines.forEach((line) => { context.fillText(line, 210, y); y += 32 })
      y = 150 + identityHeight
      fieldLines.forEach(({ label, lines }) => {
        context.fillStyle = '#607080'
        context.font = '20px sans-serif'
        context.fillText(label.toUpperCase(), 48, y)
        y += 34
        context.fillStyle = '#17212b'
        context.font = '600 26px sans-serif'
        lines.forEach((line) => { context.fillText(line, 48, y); y += 36 })
        y += 22
      })
      context.fillStyle = '#ffffff'
      context.fillRect(220, y, 360, 360)
      context.imageSmoothingEnabled = false
      context.drawImage(qr, 260, y + 40, 280, 280)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('Could not create the ID image.')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `resq-route-evacuation-id-${(qrIdentity.center.name || 'center').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'center'}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setQrDownloadError(error.message || 'Could not download the ID.')
    } finally {
      setIsQrDownloading(false)
    }
  }

  const uploadAlertMedia = async (alertId, files, mediaUploadToken) => {
    setIsUploadingMedia(true)
    try {
      for (const file of files) {
        setAlertStatus(`Uploading ${file.name}...`)
        const formData = new FormData()
        formData.append('file', file)
        const response = await fetch(`${API_BASE_URL}/api/v1/auth/alerts/${alertId}/media`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${mediaUploadToken || auth?.token}` },
          body: formData
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(`${file.name}: ${data.detail || 'Media upload failed'}`)
        setAttachmentFiles((currentFiles) => currentFiles.filter((currentFile) => currentFile !== file))
      }
      setPendingMediaAlertId(null)
      setPendingMediaUploadToken(null)
      setAlertStatus('SOS and all selected media sent to CDRRMO.')
      return true
    } catch (error) {
      setPendingMediaAlertId(alertId)
      setAlertStatus(`SOS ${alertId} was sent, but a media upload failed: ${error.message}. Retry the remaining uploads.`)
      return false
    } finally {
      setIsUploadingMedia(false)
    }
  }

  const analyzeAlertImage = async (file) => {
    setIsAnalyzingAlertImage(true)
    setAlertAnalysisResult(null)
    setAlertStatus(`Analyzing ${file.name}...`)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/alerts/analyze-image`, {
        method: 'POST',
        body: formData,
      })
      const analysis = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(analysis.detail || 'Image analysis failed.')

      setAlertAnalysisResult(analysis)
      if (analysis.analyzed) {
        setSelectedIncident(analysis.incident_type || 'trapped')
        setSelectedSeverity(String(analysis.severity || 'high').toLowerCase())
        setPeopleAffected(Number.isFinite(Number(analysis.people_affected)) ? Number(analysis.people_affected) : 0)
        setAlertMessage(analysis.details || '')
        setAlertStatus('Image analyzed: incident fields updated.')
      } else {
        setAlertStatus('Image selected. Please review and complete the incident details manually.')
      }
    } catch {
      setAlertAnalysisResult({ analyzed: false })
      setAlertStatus(`${file.name} selected. Manual incident details are still available.`)
    } finally {
      setIsAnalyzingAlertImage(false)
    }
  }

  const handleMediaSelection = (event) => {
    const selectedFiles = Array.from(event.target.files || [])
    event.target.value = ''
    if (selectedFiles.length === 0) return

    let imageCount = attachmentFiles.filter((file) => file.type.startsWith('image/')).length
    let videoCount = attachmentFiles.filter((file) => file.type.startsWith('video/')).length
    const acceptedFiles = []
    const rejectedFiles = []
    for (const file of selectedFiles) {
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
        rejectedFiles.push(`${file.name}: unsupported file type`)
      } else if (file.size > 25 * 1024 * 1024) {
        rejectedFiles.push(`${file.name}: maximum size is 25 MB`)
      } else if (file.type.startsWith('image/') && imageCount >= 5) {
        rejectedFiles.push(`${file.name}: up to 5 photos are allowed`)
      } else if (file.type.startsWith('video/') && videoCount >= 1) {
        rejectedFiles.push(`${file.name}: only 1 video is allowed`)
      } else {
        acceptedFiles.push(file)
        if (file.type.startsWith('image/')) imageCount += 1
        if (file.type.startsWith('video/')) videoCount += 1
      }
    }
    if (acceptedFiles.length > 0) {
      setAttachmentFiles((currentFiles) => [...currentFiles, ...acceptedFiles])
      const firstImage = acceptedFiles.find((file) => file.type.startsWith('image/'))
      if (firstImage) {
        void analyzeAlertImage(firstImage)
      } else {
        setAlertStatus(`${imageCount} photo${imageCount === 1 ? '' : 's'} and ${videoCount} video${videoCount === 1 ? '' : 's'} selected.`)
      }
    } else {
      setAlertStatus(rejectedFiles[0] || `${imageCount} photo${imageCount === 1 ? '' : 's'} and ${videoCount} video${videoCount === 1 ? '' : 's'} selected.`)
    }
  }

  const handleSendEmergencyAlert = async () => {
    if (pendingMediaAlertId && attachmentFiles.length > 0) {
      await uploadAlertMedia(pendingMediaAlertId, attachmentFiles, pendingMediaUploadToken)
      return
    }
    const targetLocation = pinnedLocation || latestGps
    if (!targetLocation) {
      setAlertStatus('Please click on the map to pin your location or turn on GPS.')
      return
    }
    setIsSubmittingAlert(true)
    setAlertStatus('Broadcasting SOS...')
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender_id: auth?.user?.id || 99,
          sender_name: displayName,
          sender_role: 'citizen',
          latitude: targetLocation.latitude,
          longitude: targetLocation.longitude,
          disaster_type: selectedIncident,
          severity: selectedSeverity,
          message: alertMessage
        })
      })
      if (!res.ok) throw new Error('Failed to dispatch alert')
      const sentAlert = await res.json()
      setAlertMessage('')
      setPinnedLocation(null)
      if (attachmentFiles.length > 0) {
        setPendingMediaAlertId(sentAlert.id)
        setPendingMediaUploadToken(sentAlert.media_upload_token)
        const uploaded = await uploadAlertMedia(sentAlert.id, attachmentFiles, sentAlert.media_upload_token)
        if (!uploaded) return
      } else {
        setAlertStatus('Emergency alert dispatched to CDRRMO!')
      }
    } catch (err) {
      setAlertStatus(err.message)
    } finally {
      setIsSubmittingAlert(false)
    }
  }

  const centerMarkers = centers.map((c) => {
    const status = c.is_active === false ? 'Closed' : isCenterFull(c) ? 'Full' : isCenterAvailable(c) ? 'Accepting evacuees' : 'Not verified'
    const isSelected = String(c.id) === String(selectedCenter?.id)
    const capacity = getVerifiedCapacity(c)
    const location = pinnedLocation || latestGps
    const distance = location ? getDistanceKm(location.latitude, location.longitude, c) : null
    return {
      id: c.id,
      kind: 'shelter',
      position: [c.longitude, c.latitude],
      label: c.name,
      accessibilityLabel: `${c.name}, ${status} evacuation center`,
      details: { Availability: status },
      preview: {
        address: c.address || 'Address not provided',
        images: parseImageUrls(c.image_url),
        occupancy: capacity ? `${capacity.occupancy} of ${capacity.capacity} occupied` : 'Occupancy not verified',
        distance: Number.isFinite(distance) ? `${distance.toFixed(1)} km away` : 'Distance unavailable',
        status,
      },
      color: isSelected ? '#df4930' : c.is_active === false || isCenterFull(c) ? '#b91c1c' : isCenterAvailable(c) ? '#15803d' : '#64748b',
      isFull: isCenterFull(c),
      isClosed: c.is_active === false,
      isUnverified: c.is_active !== false && !isCenterAvailable(c) && !isCenterFull(c),
      icon: isSelected ? '✓' : '⌂'
    }
  })

  const hazardMarkers = roadHazards.filter((h) => h.is_active !== false && !h.is_resolved).map((h) => ({
    id: h.id,
    kind: 'road-hazard',
    position: [h.longitude, h.latitude],
    label: `${h.road_name || 'Road hazard'} · ${String(h.hazard_type || 'hazard').replace(/_/g, ' ')}`,
    color: '#d93025',
    icon: '!',
    details: {
      type: String(h.hazard_type || 'hazard').replace(/_/g, ' '),
      severity: h.severity || 'Unknown',
      status: h.is_resolved ? 'Resolved' : h.is_active === false ? 'Inactive' : 'Active',
      road: h.road_name || 'Unspecified road',
      location: `${h.latitude}, ${h.longitude}`,
      description: h.description || 'No description provided.',
    },
  }))

  const isSaved = selectedCenter && savedShelterIds.includes(selectedCenter.id)
  const centerPhotos = parseImageUrls(selectedCenter?.image_url)
  const capacityData = getVerifiedCapacity(selectedCenter)
  const capacity = capacityData?.capacity
  const occupancy = capacityData?.occupancy
  const selectedCenterFull = Boolean(selectedCenter && isCenterFull(selectedCenter))
  const selectedCenterAvailable = Boolean(selectedCenter && isCenterAvailable(selectedCenter))
  const hasVerifiedCapacity = capacityData !== null
  const remainingSpaces = hasVerifiedCapacity ? Math.max(0, capacity - occupancy) : null
  const occupancyRate = hasVerifiedCapacity ? Math.min(100, Math.round((occupancy / capacity) * 100)) : null
  const selectedCenterStatus = selectedCenter?.is_active === false
    ? 'Closed'
    : selectedCenterFull ? 'Full'
      : selectedCenterAvailable ? 'Accepting evacuees'
        : 'Not verified'
  const selectedCenterUpdatedAt = selectedCenter?.availability_updated_at || selectedCenter?.updated_at
  const selectedCenterUpdatedTime = formatCenterUpdatedTime(selectedCenterUpdatedAt)
  const isCenterInfoStale = selectedCenterUpdatedAt
    ? Date.now() - new Date(selectedCenterUpdatedAt).getTime() > 30 * 60 * 1000
    : false
  const selectedCenterDistanceKm = latestGps && selectedCenter
    ? getDistanceKm(latestGps.latitude, latestGps.longitude, selectedCenter)
    : null
  const centerPhone = selectedCenter?.phone_number || selectedCenter?.contact_number || selectedCenter?.phone
  const hasVerifiedPhone = Boolean(centerPhone && selectedCenter?.phone_verified === true)
  const accessibilityFeatures = Array.isArray(selectedCenter?.accessibility_features)
    ? selectedCenter.accessibility_features.filter(Boolean).join(', ')
    : ''

  const incidentOptions = [
    { key: 'flood', label: 'Flood', Icon: Icons.Flood },
    { key: 'fire', label: 'Fire', Icon: Icons.Fire },
    { key: 'medical', label: 'Medical', Icon: Icons.Medical },
    { key: 'trapped', label: 'Rescue', Icon: Icons.Rescue },
    { key: 'earthquake', label: 'Quake', Icon: Icons.Quake }
  ]

  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return null
    const R = 6371
    const dLat = ((lat2 - lat1) * Math.PI) / 180
    const dLon = ((lon2 - lon1) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return (R * c).toFixed(1)
  }

  const [filterType, setFilterType] = useState('nearest')

  const processedCenters = centers
    .filter((c) => {
      const matchesQuery =
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.address && c.address.toLowerCase().includes(searchQuery.toLowerCase()))
      if (!matchesQuery) return false
      return true
    })
    .map((c) => {
      const referenceLocation = pinnedLocation || latestGps
      const dist = referenceLocation
        ? parseFloat(calculateDistance(referenceLocation.latitude, referenceLocation.longitude, Number(c.latitude), Number(c.longitude)))
        : null
      const capacityData = getVerifiedCapacity(c)
      const openSlots = capacityData ? Math.max(0, capacityData.capacity - capacityData.occupancy) : null
      const occPct = capacityData ? Math.min(100, Math.round((capacityData.occupancy / capacityData.capacity) * 100)) : null
      return { ...c, distanceKm: dist, openSlots, occPct }
    })
    .sort((a, b) => {
      if (filterType === 'nearest') return (a.distanceKm || 999) - (b.distanceKm || 999)
      if (filterType === 'most_space') return b.openSlots - a.openSlots
      return 0
    })

  return (
    <div className={`citizen-map-layout${!auth?.token ? ' citizen-explore-entry' : ''}`} style={{ '--citizen-header-bottom': `${headerBottom}px`, ...(shelterSheetHeight === null ? {} : { '--shelter-sheet-height': `${shelterSheetHeight}px` }) }}>
      <dialog ref={photoDialogRef} className="shelter-photo-dialog" aria-label={`${selectedCenter?.name || 'Evacuation center'} photos`}>
        <div className="shelter-photo-viewer">
          <div className="shelter-photo-viewer-header">
            <strong>{selectedCenter?.name} photos</strong>
            <form method="dialog"><button type="submit" className="shelter-photo-close" aria-label="Close photo viewer">×</button></form>
          </div>
          <section className="shelter-photo-carousel" aria-roledescription="carousel" aria-label="Evacuation center photos">
            {centerPhotos.length > 1 && (
              <div className="shelter-photo-navigation">
                <button type="button" aria-label="Previous photo" onClick={() => scrollToPhoto((photoIndex - 1 + centerPhotos.length) % centerPhotos.length)}>‹</button>
                <button type="button" aria-label="Next photo" onClick={() => scrollToPhoto((photoIndex + 1) % centerPhotos.length)}>›</button>
              </div>
            )}
            <div ref={photoTrackRef} className="shelter-photo-track" onScroll={updatePhotoIndex} tabIndex={0} role="group" aria-label="Photos">
              {centerPhotos.map((url, index) => (
                <div key={`${url}-${index}`} className="shelter-photo-slide" role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${centerPhotos.length}`}>
                  <img src={url} alt={`${selectedCenter?.name || 'Evacuation center'} photo ${index + 1}`} />
                </div>
              ))}
            </div>
            <p className="shelter-photo-count" aria-live="polite">{photoIndex + 1} / {centerPhotos.length}</p>
            {centerPhotos.length > 1 && (
              <div className="shelter-photo-markers" aria-label="Choose a photo">
                {centerPhotos.map((url, index) => (
                  <button key={`${url}-${index}`} type="button" aria-label={`Go to photo ${index + 1}`} aria-current={photoIndex === index ? 'true' : undefined} onClick={() => scrollToPhoto(index)}><span /></button>
                ))}
              </div>
            )}
          </section>
        </div>
      </dialog>
      {showKeyboardGuide && (
        <aside className="citizen-keyboard-guide" aria-label="Keyboard controls">
          <strong>Keyboard controls</strong>
          <p><kbd>Tab</kbd> moves between controls. <kbd>Enter</kbd> or <kbd>Space</kbd> selects.</p>
          <p>On the map, use the arrow keys to move and <kbd>+</kbd> or <kbd>−</kbd> to zoom.</p>
          <p>With the map focused, press <kbd>V</kbd> to switch between 2D and 3D views.</p>
          <p>Press <kbd>L</kbd> to center the map on your location.</p>
          <p>On the map, use <kbd>Shift</kbd> + arrow keys to rotate or tilt. Press <kbd>N</kbd> to face north.</p>
          <p>Use arrow keys on the compass sliders to adjust their values.</p>
        </aside>
      )}
      {/* 1. Background Map */}
      <div className={`citizen-map-canvas ${activeTab === 'shelters' && isShelterPanelCollapsed ? 'panel-collapsed' : ''}${isFloodLayerVisible ? ' has-flood-layer' : ''}`}>
        <MapContainer
          darkFloodBasemap={isDark && isFloodLayerVisible}
          hazardLayers={visiblePublishedHazardLayers}
          roadHazardZones={showRoadHazards ? roadHazardZones : { type: 'FeatureCollection', features: [] }}
          markers={[...centerMarkers, ...(showRoadHazards ? hazardMarkers : [])]}
          onMarkerClick={(marker) => {
            if (marker.kind !== 'shelter') return
            const center = centers.find((candidate) => String(candidate.id) === String(marker.id))
            if (center) handleSelectCenter(center)
          }}
          route={routeEditEnabled && draftRoute ? draftRoute.geometry : evacuationRoute}
          routeEditEnabled={routeEditEnabled}
          routeWaypoints={draftWaypoints}
          onRouteWaypointMove={handleRouteWaypointMove}
          onRouteWaypointAdd={handleRouteWaypointAdd}
          center={selectedCenter ? [selectedCenter.longitude, selectedCenter.latitude] : null}
          centerRequestKey={centerRequestKey}
          centerZoom={17}
          highlightMarkerId={selectedCenter?.id ?? null}
          pinnedLocation={pinnedLocation}
          onMapClick={handleMapClick}
          voiceLocation={pinnedLocation || latestGps}
          onVoiceCommandAction={handleVoiceCommandAction}
          accessibleMapLabel="Evacuation map. Use the nearby evacuation centers list to select a center."
          enableViewToggle
        >
        <WeatherWidget
          summary={weatherSummary}
          status={weatherStatus}
          error={weatherError}
          isOpen={isWeatherOpen}
          onToggle={() => setIsWeatherOpen((open) => !open)}
        />
        <details className="citizen-map-layer-controls">
          <summary aria-label="Map layers" title="Map layers"><Layers size={20} aria-hidden="true" /></summary>
          <div className="citizen-map-layer-panel">
          <div className="citizen-map-legend" aria-label="Map marker legend">
            <span className="citizen-map-legend-title">Map key</span>
            <span><i className="legend-location" aria-hidden="true" /> My location</span>
            <span><i className="legend-available" aria-hidden="true" /> Accepting</span>
            <span><i className="legend-full" aria-hidden="true" /> Full / closed</span>
            <span><i className="legend-unverified" aria-hidden="true" /> Not verified</span>
            <span><i className="legend-selected" aria-hidden="true" /> Selected</span>
          </div>
          <div className="citizen-flood-legend" aria-label="Flood susceptibility levels">
            <strong>100-year flood hazard</strong>
            <span><i className="flood-level-low" aria-hidden="true" /> Low</span>
            <span><i className="flood-level-medium" aria-hidden="true" /> Medium</span>
            <span><i className="flood-level-high" aria-hidden="true" /> High</span>
            <small>UP NOAH · Published areas</small>
          </div>
          {isFloodLayerVisible && noahFloodError && <p className="citizen-flood-layer-status" role="status">{noahFloodError}</p>}
          {isFloodLayerVisible && !noahFloodFeatures && !noahFloodError && <p className="citizen-flood-layer-status" role="status">Loading flood map…</p>}
          {isFloodLayerVisible && publishedHazardStatus === 'error' && <p className="citizen-flood-layer-status" role="status">Published flood areas are unavailable. Retrying automatically.</p>}
          {isFloodLayerVisible && publishedHazardStatus === 'ready' && publishedHazardLayers.length === 0 && <p className="citizen-flood-layer-status" role="status">No flood areas are currently published.</p>}
          <div className={`citizen-noah-filter${isNoahFilterOpen ? ' is-open' : ''}`} role="group" aria-label="Filter UP NOAH disaster hazards">
            <button
              type="button"
              className="citizen-noah-filter-toggle"
              aria-expanded={isNoahFilterOpen}
              onClick={() => setIsNoahFilterOpen((open) => !open)}
              title={`${isNoahFilterOpen ? 'Collapse' : 'Expand'} UP NOAH hazard filters`}
            >
              <span className="citizen-noah-filter-label"><span className="layer-swatch noah" aria-hidden="true" />UP NOAH</span>
              <span className="citizen-noah-filter-current">{noahHazardFilter === 'hide' ? 'Hidden' : noahHazardFilter === 'all' ? 'All' : noahHazardFilter}</span>
              <span className="citizen-noah-filter-chevron" aria-hidden="true"><ChevronDown size={13} strokeWidth={2.5} /></span>
            </button>
            {isNoahFilterOpen && (
              <div className="citizen-noah-filter-options">
                {[
                  ['all', 'All'],
                  ['high', 'High'],
                  ['medium', 'Medium'],
                  ['low', 'Low'],
                  ['hide', 'Hide all'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`citizen-map-layer-button citizen-noah-filter-button${noahHazardFilter === value ? ' active' : ''}`}
                    aria-pressed={noahHazardFilter === value}
              onClick={() => { setIsWeatherNoahHighlightOn(false); setNoahHazardFilter(value) }}
                    title={`${label} UP NOAH disaster hazards`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            className={`citizen-map-layer-button${showRoadHazards ? ' active' : ''}`}
            aria-pressed={showRoadHazards}
            onClick={() => setShowRoadHazards((visible) => !visible)}
            title={`${showRoadHazards ? 'Hide' : 'Show'} public road hazards`}
          >
            <span className="layer-swatch road" aria-hidden="true" />
            {showRoadHazards ? 'Hide' : 'Show'} road hazards
          </button>
          {pinnedLocation && (
            <button type="button" className="citizen-map-layer-button clear-pin" onClick={clearPinnedLocation} title="Remove dropped pin">
              × Clear dropped pin
            </button>
          )}
          </div>
        </details>
        </MapContainer>
      </div>

      {/* 2. Map navigation and profile controls */}
      <div
        ref={headerRef}
        className={`citizen-map-top-controls ${activeTab === 'shelters' && isShelterPanelCollapsed ? 'shelter-panel-collapsed' : ''}`}
      >
        <a className="citizen-map-brand" href="/" aria-label="RESQ-ROUTE home">
          <img src="/resq_logo.png" alt="RESQ-ROUTE" />
          <span className="citizen-map-brand-copy">
            <strong>RESQ-ROUTE</strong>
            <span>Citizen Module</span>
          </span>
        </a>
        <div className="citizen-top-bar">
          <div className="citizen-chip-row">
            <button
              className={`citizen-chip ${activeTab === 'shelters' ? 'active' : ''}`}
              aria-label="Evacuation centers"
              aria-pressed={activeTab === 'shelters'}
              title="Evacuation Centers"
              onClick={handleOpenSheltersTab}
            >
              <Icons.Shelter /> <span>Evacuation Centers</span>
            </button>
            <button
              className={`citizen-chip alert-chip ${activeTab === 'alert' ? 'active' : ''}`}
              aria-label="Report emergency"
              aria-pressed={activeTab === 'alert'}
              title="Report Emergency"
              onClick={handleOpenEmergencyReport}
            >
              <Icons.Alert /> <span>Report Emergency</span>
            </button>
            <button
              className={`citizen-chip road-hazard-chip ${activeTab === 'road-hazard' ? 'active' : ''}`}
              aria-label="Report road hazard"
              aria-pressed={activeTab === 'road-hazard'}
              title="Report Road Hazard"
              onClick={handleOpenRoadHazardReport}
            >
              <Construction size={18} aria-hidden="true" /> <span>Report Road Hazard</span>
            </button>
            <div className="citizen-network-badge" role="status" aria-label={isConnected ? 'Live updates connected' : 'Live updates disconnected'} title={isConnected ? 'Live updates connected' : 'Live updates disconnected'}>
              <span className={`dot ${isConnected ? 'online' : 'offline'}`} />
              <span className="citizen-network-label">{isConnected ? 'Updates connected' : 'Updates disconnected'}</span>
            </div>
          </div>
        </div>

        {/* 3. Profile and logout controls */}
        <div className="citizen-top-right-controls">
          {onLogout && (
            <div className="citizen-profile-menu" ref={profileMenuRef}>
              <div className="citizen-profile-identity" aria-label={`${displayName}, ${displayRole}`}>
                <div className="citizen-profile-identity-copy">
                  <strong>{displayName}</strong>
                  <span>{displayRole}</span>
                </div>
              </div>
              <button
                type="button"
                className="citizen-profile-avatar-btn"
                onClick={() => setIsProfileMenuOpen((isOpen) => !isOpen)}
                title={`Logged in as ${displayName}`}
                aria-label={`Account menu for ${displayName}`}
                aria-haspopup="menu"
                aria-expanded={isProfileMenuOpen}
              >
                {profileUser?.profile_picture_url && !profilePictureError
                  ? <img src={profileUser.profile_picture_url} alt="" onError={() => setProfilePictureError(true)} />
                  : displayName.charAt(0).toUpperCase()}
              </button>
              {isProfileMenuOpen && (
                <div className="citizen-profile-dropdown" role="menu">
                  <span className="citizen-profile-name">{displayName}</span>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenSettings}
                  >
                    Settings
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsProfileMenuOpen(false)
                      onLogout()
                    }}
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <nav className="citizen-mobile-bottom-nav" aria-label="Citizen actions">
        <button
          type="button"
          className={`citizen-mobile-nav-item${activeTab === 'shelters' ? ' active' : ''}`}
          aria-pressed={activeTab === 'shelters'}
          onClick={handleOpenSheltersTab}
        >
          <Icons.Shelter aria-hidden="true" />
          <span>Shelters</span>
        </button>
        <button
          type="button"
          className={`citizen-mobile-nav-item hazard${activeTab === 'road-hazard' ? ' active' : ''}`}
          aria-pressed={activeTab === 'road-hazard'}
          onClick={handleOpenRoadHazardReport}
        >
          <Construction size={20} aria-hidden="true" />
          <span>Hazard</span>
        </button>
        <button
          type="button"
          className={`citizen-mobile-nav-item sos${activeTab === 'alert' ? ' active' : ''}`}
          aria-pressed={activeTab === 'alert'}
          onClick={handleOpenEmergencyReport}
        >
          <Icons.Alert />
          <span>SOS</span>
        </button>
        <button
          type="button"
          className={`citizen-mobile-nav-item${isWeatherOpen ? ' active' : ''}`}
          aria-pressed={isWeatherOpen}
          onClick={() => setIsWeatherOpen((open) => !open)}
        >
          <CloudRain size={20} aria-hidden="true" />
          <span>Weather</span>
        </button>
        <div className="citizen-mobile-profile-nav" ref={mobileProfileMenuRef}>
          <button
            type="button"
            className={`citizen-mobile-nav-item${isProfileMenuOpen ? ' active' : ''}`}
            aria-expanded={isProfileMenuOpen}
            aria-haspopup="menu"
            onClick={() => {
              if (isProfileMenuOpen) {
                closeProfileMenu()
                return
              }
              window.clearTimeout(profileMenuCloseTimerRef.current)
              setIsProfileMenuClosing(false)
              setIsProfileMenuOpen(true)
            }}
          >
            <span className="citizen-mobile-profile-avatar" aria-hidden="true">
              {profileUser?.profile_picture_url && !profilePictureError
                ? <img src={profileUser.profile_picture_url} alt="" onError={() => setProfilePictureError(true)} />
                : displayName.charAt(0).toUpperCase()}
            </span>
            <span>You</span>
          </button>
          {isProfileMenuOpen && (
            <div
              className={`citizen-mobile-profile-sheet-layer${isProfileMenuClosing ? ' is-closing' : ''}`}
              onPointerDown={(event) => {
                if (event.target === event.currentTarget) closeProfileMenu()
              }}
            >
              <section className="citizen-mobile-profile-sheet" role="dialog" aria-modal="true" aria-labelledby="citizen-mobile-profile-title">
                <div className="citizen-mobile-profile-sheet-header">
                  <div>
                    <strong id="citizen-mobile-profile-title">{displayName}</strong>
                    <span>{displayRole}</span>
                  </div>
                  <button type="button" className="citizen-mobile-profile-close" aria-label="Close account menu" onClick={() => closeProfileMenu()}>
                    <Icons.Close />
                  </button>
                </div>
                <div className="citizen-mobile-profile-sheet-actions">
                  <button type="button" onClick={handleOpenSettings}>Settings</button>
                  <button type="button" onClick={toggleTheme}>Use {isDark ? 'light' : 'dark'} mode</button>
                  <button
                    type="button"
                    className="is-danger"
                    onClick={() => {
                      closeProfileMenu(true)
                      onLogout?.()
                    }}
                  >
                    Logout
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      </nav>

      {isSettingsOpen && (
        <div
          className="citizen-settings-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsSettingsOpen(false)
          }}
        >
          <section
            className="citizen-settings-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="citizen-settings-title"
          >
            <header className="citizen-settings-header">
              <div>
                <p className="citizen-settings-eyebrow">Your profile</p>
                <h2 id="citizen-settings-title">Account settings</h2>
                <p>Keep your account and household information up to date.</p>
              </div>
              <button
                type="button"
                className="citizen-settings-close"
                aria-label="Close account settings"
                onClick={() => setIsSettingsOpen(false)}
              >
                <Icons.Close />
              </button>
            </header>

            {isSettingsLoading ? (
              <div className="citizen-settings-loading" role="status">Loading your settings…</div>
            ) : !isSettingsLoaded ? (
              <div className="citizen-settings-feedback citizen-settings-error" role="alert">
                <p>{settingsError || 'Account settings could not be loaded.'}</p>
                <button type="button" onClick={handleOpenSettings}>Try again</button>
              </div>
            ) : (
              <form className="citizen-settings-form" onSubmit={handleSettingsSubmit}>
                <div className="citizen-settings-section">
                  <h3>Account</h3>
                  <label className="citizen-settings-field">
                    <span>Profile picture</span>
                    <input className="citizen-profile-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleProfilePictureSelect} disabled={isProfilePictureUploading || isSettingsSaving} />
                    <small>JPG, PNG, or WebP, up to 5 MB.</small>
                  </label>
                  {profilePictureCrop && (
                    <div className="citizen-profile-crop">
                      <strong>Center your picture</strong>
                      <div className="citizen-profile-crop-preview">
                        <img ref={cropImageRef} src={profilePictureCrop.url} alt="Square profile picture preview" style={{ objectPosition: `${cropPosition.x}% ${cropPosition.y}%` }} onLoad={() => setCropImageLoaded(true)} onError={() => { setSettingsError('Could not open this image. Choose another file.'); setProfilePictureCrop(null) }} />
                      </div>
                      <label>Horizontal position <input type="range" min="0" max="100" value={cropPosition.x} onChange={(event) => setCropPosition((current) => ({ ...current, x: Number(event.target.value) }))} disabled={!cropImageLoaded || isProfilePictureUploading} /></label>
                      <label>Vertical position <input type="range" min="0" max="100" value={cropPosition.y} onChange={(event) => setCropPosition((current) => ({ ...current, y: Number(event.target.value) }))} disabled={!cropImageLoaded || isProfilePictureUploading} /></label>
                      <div className="citizen-profile-crop-actions">
                        <button type="button" onClick={() => setProfilePictureCrop(null)} disabled={isProfilePictureUploading}>Cancel</button>
                        <button type="button" onClick={handleProfilePictureUpload} disabled={!cropImageLoaded || isProfilePictureUploading || isSettingsSaving}>Use picture</button>
                      </div>
                    </div>
                  )}
                  {isProfilePictureUploading && <p className="citizen-settings-helper" role="status">Uploading profile picture…</p>}
                  <label className="citizen-settings-field">
                    <span>Full name</span>
                    <input
                      name="full_name"
                      type="text"
                      maxLength={255}
                      value={settingsForm.full_name}
                      onChange={updateSettingsField}
                    />
                  </label>
                  <label className="citizen-settings-field">
                    <span>Email address</span>
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={settingsForm.email}
                      onChange={updateSettingsField}
                    />
                  </label>
                  <p className="citizen-settings-username">
                    Username: <strong>{profileUser?.username || '—'}</strong>
                  </p>
                </div>

                <div className="citizen-settings-section">
                  <h3>Change password</h3>
                  <p className="citizen-settings-helper">Leave both password fields blank to keep your current password.</p>
                  <label className="citizen-settings-field">
                    <span>Current password</span>
                    <input
                      name="current_password"
                      type="password"
                      autoComplete="current-password"
                      value={settingsForm.current_password}
                      onChange={updateSettingsField}
                    />
                  </label>
                  <label className="citizen-settings-field">
                    <span>New password</span>
                    <input
                      name="new_password"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      value={settingsForm.new_password}
                      onChange={updateSettingsField}
                    />
                  </label>
                </div>

                <div className="citizen-settings-section">
                  <div className="citizen-settings-section-heading">
                    <div>
                      <h3>Household</h3>
                      <p>Add family members who may need help during an emergency.</p>
                    </div>
                    <button
                      type="button"
                      className="citizen-settings-add-member"
                      onClick={addFamilyMember}
                    >
                      + Add member
                    </button>
                  </div>
                  <label className="citizen-settings-field">
                    <span>Household name</span>
                    <input
                      name="household_name"
                      type="text"
                      maxLength={120}
                      placeholder="e.g. Santos Household"
                      value={settingsForm.household_name}
                      onChange={updateSettingsField}
                    />
                  </label>
                  {settingsForm.family_members.length === 0 ? (
                    <p className="citizen-settings-empty">No family members added yet.</p>
                  ) : (
                    <div className="citizen-settings-members">
                      {settingsForm.family_members.map((member, index) => (
                        <div className="citizen-settings-member" key={member.clientKey}>
                          <label className="citizen-settings-field citizen-settings-member-name">
                            <span>Family member {index + 1}</span>
                            <input
                              type="text"
                              maxLength={120}
                              required
                              value={member.name}
                              onChange={(event) => {
                                const { value } = event.target
                                setSettingsForm((current) => ({
                                  ...current,
                                  family_members: current.family_members.map((item) =>
                                    item.clientKey === member.clientKey ? { ...item, name: value } : item
                                  )
                                }))
                              }}
                            />
                          </label>
                          <label className="citizen-settings-account-check">
                            <input
                              type="checkbox"
                              checked={Boolean(member.has_account)}
                              onChange={(event) => {
                                const { checked } = event.target
                                setSettingsForm((current) => ({
                                  ...current,
                                  family_members: current.family_members.map((item) =>
                                    item.clientKey === member.clientKey ? { ...item, has_account: checked } : item
                                  )
                                }))
                              }}
                            />
                            <span>Has an account</span>
                          </label>
                          <button
                            type="button"
                            className="citizen-settings-remove-member"
                            aria-label={`Remove family member ${index + 1}`}
                            onClick={() => setSettingsForm((current) => ({
                              ...current,
                              family_members: current.family_members.filter(
                                (item) => item.clientKey !== member.clientKey
                              )
                            }))}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="citizen-settings-helper">The account checkbox records your selection; it does not verify or link an account.</p>
                </div>

                {settingsError && (
                  <p className="citizen-settings-feedback citizen-settings-error" role="alert">{settingsError}</p>
                )}
                {settingsSuccess && (
                  <p className="citizen-settings-feedback citizen-settings-success" role="status">{settingsSuccess}</p>
                )}
                <footer className="citizen-settings-actions">
                  <button
                    type="button"
                    className="citizen-settings-cancel"
                    onClick={() => setIsSettingsOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="citizen-settings-save"
                    disabled={isSettingsSaving || isProfilePictureUploading}
                  >
                    {isSettingsSaving ? 'Saving…' : 'Save changes'}
                  </button>
                </footer>
              </form>
            )}
          </section>
        </div>
      )}

      {isAuthPromptOpen && (
        <div className="citizen-auth-prompt-backdrop" role="presentation">
          <section className="citizen-auth-prompt" role="dialog" aria-modal="true" aria-labelledby="citizen-auth-prompt-title">
            <button type="button" className="citizen-auth-prompt-close" aria-label="Close authentication prompt" onClick={() => setIsAuthPromptOpen(false)}>
              <Icons.Close />
            </button>
            <div className="citizen-auth-prompt-icon"><LockKeyhole size={22} aria-hidden="true" /></div>
            <h2 id="citizen-auth-prompt-title">Sign in to continue</h2>
            <p>Please log in or sign up to submit an official report and help keep your community safe.</p>
            <div className="citizen-auth-prompt-actions">
              <button type="button" onClick={() => navigate('/login/citizen')}>Log in</button>
              <button type="button" className="secondary" onClick={() => navigate('/register')}>Sign up</button>
            </div>
          </section>
        </div>
      )}

      {isQrDialogOpen && (
        <div
          className="citizen-qr-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsQrDialogOpen(false)
          }}
        >
          <section
            className="citizen-qr-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="citizen-qr-title"
          >
            <button
              type="button"
              className="citizen-qr-close"
              aria-label="Close QR code"
              onClick={() => setIsQrDialogOpen(false)}
            >
              <Icons.Close />
            </button>
            <h2 id="citizen-qr-title">Evacuation check-in</h2>
            {isQrLoading ? (
              <div className="citizen-qr-loading" role="status">Preparing your QR code…</div>
            ) : qrError ? (
              <p className="citizen-qr-error" role="alert">{qrError}</p>
            ) : evacuationQr && qrIdentity ? (
              <>
                <div className="citizen-checkin-card">
                  <div className="citizen-checkin-card-header">
                    <Logo size="small" />
                    <div><strong>RESQ-ROUTE</strong><span>Evacuation check-in</span></div>
                  </div>
                  <div className="citizen-checkin-identity">
                    <div className="citizen-checkin-avatar">
                      {qrIdentity.user.profile_picture_url && !profilePictureError
                        ? <img src={qrIdentity.user.profile_picture_url} alt="" onError={() => setProfilePictureError(true)} />
                        : (qrIdentity.user.full_name || qrIdentity.user.username || 'R').charAt(0).toUpperCase()}
                    </div>
                    <div className="citizen-checkin-person">
                      <span>Account holder</span>
                      <strong>{qrIdentity.user.full_name || qrIdentity.user.username}</strong>
                      <span>@{qrIdentity.user.username}</span>
                    </div>
                  </div>
                  <div className="citizen-checkin-details">
                    {qrIdentity.household.name?.trim() && <div><span>Household</span><strong>{qrIdentity.household.name}</strong></div>}
                    {qrIdentity.household.family_members.length > 0 && <div><span>Members</span><p>{qrIdentity.household.family_members.map((member) => member.name).filter(Boolean).join(', ')}</p></div>}
                    <div><span>Evacuation center</span><strong>{qrIdentity.center.name}</strong></div>
                  </div>
                  <img className="citizen-qr-image" src={evacuationQr} alt="QR code containing your account and household check-in information" />
                </div>
                <button type="button" className="citizen-qr-download" onClick={downloadEvacuationQr} disabled={isQrDownloading}>
                  {isQrDownloading ? 'Preparing ID…' : 'Download ID for offline use'}
                </button>
                {qrDownloadError && <p className="citizen-qr-error" role="alert">{qrDownloadError}</p>}
                <p className="citizen-qr-guidance">Show this code to the evacuation center coordinator to help record your household’s arrival.</p>
              </>
            ) : null}
          </section>
        </div>
      )}

      {/* 4. Left Panel */}
      {activeTab === 'shelters' && (
        <button
          type="button"
          className={`shelter-panel-toggle ${isShelterPanelCollapsed ? 'collapsed' : ''}`}
          aria-label={isShelterPanelCollapsed ? 'Show shelter panel' : 'Hide shelter panel'}
          aria-expanded={!isShelterPanelCollapsed}
          aria-controls="citizen-shelter-sidebar"
          onClick={() => setIsShelterPanelCollapsed((collapsed) => !collapsed)}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
      )}
      <aside
        id="citizen-shelter-sidebar"
        className={`citizen-sidebar ${activeTab === 'shelters' ? 'shelter-sidebar' : 'report-sidebar'} ${activeTab === 'shelters' && isShelterPanelCollapsed ? 'collapsed' : ''} ${activeTab === 'shelters' && !selectedCenter ? 'shelter-list-sheet' : ''} ${isShelterSheetDragging ? 'is-dragging' : ''} ${selectedCenter && activeTab === 'shelters' ? `has-center-detail detail-${detailSheetState}` : ''}`}
        aria-hidden={activeTab === 'shelters' && isShelterPanelCollapsed}
        inert={activeTab === 'shelters' && isShelterPanelCollapsed}
      >
        {activeTab === 'shelters' && !selectedCenter && (
          <button
            type="button"
            className="mobile-pull-handle"
            aria-label={shelterSheetHeight !== null && shelterSheetHeight > window.innerHeight * 0.6 ? 'Reduce shelter list height' : 'Expand shelter list'}
            onClick={() => {
              if (ignoreShelterSheetClickRef.current) {
                ignoreShelterSheetClickRef.current = false
                return
              }
              setShelterSheetHeight((height) => height !== null && height > window.innerHeight * 0.6 ? Math.round(window.innerHeight * 0.52) : Math.round(window.innerHeight * 0.75))
            }}
            onPointerDown={handleShelterSheetPointerDown}
            onPointerMove={handleShelterSheetPointerMove}
            onPointerUp={handleShelterSheetPointerEnd}
            onPointerCancel={handleShelterSheetPointerEnd}
          />
        )}
        {activeTab === 'road-hazard' ? (
          <div className="citizen-scroll-content report-panel-padding">
            <RoadHazardReportForm
              initialLocation={pinnedLocation || latestGps}
              reporterName={displayName}
              onReported={applyRoadHazard}
              onClose={() => setActiveTab('shelters')}
            />
          </div>
        ) : activeTab === 'alert' ? (
          <div
            className={`citizen-scroll-content report-panel-padding${isReportClosing ? ' closing' : ''}`}
            aria-hidden={isReportClosing}
          >
            <div className="report-incident-card">
              <div className="report-header-row">
                <div>
                  <h2 className="report-header-title">Report incident</h2>
                  <p className="report-header-subtitle">Shares your selected location directly with dispatchers.</p>
                </div>
                <button
                  type="button"
                  className="report-close-btn"
                  aria-label="Close incident report"
                  onClick={() => handleCloseReport()}
                >
                  <Icons.Close />
                </button>
              </div>

              {pinnedLocation && (
                <div className="pinned-location-banner">
                  <span className="pinned-location-label">
                    <MapPin size={16} strokeWidth={2.2} aria-hidden="true" />
                    <span>Pin set: {getReadablePinnedLocation(pinnedLocation, centers)}</span>
                  </span>
                  <button
                    type="button"
                    className="pinned-location-clear-btn"
                    onClick={clearPinnedLocation}
                  >
                    Clear
                  </button>
                </div>
              )}

              <label className="report-section-label">Incident type</label>
              <div className="report-type-grid">
                {incidentOptions.map(({ key, label, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    className={`report-type-pill ${key} ${selectedIncident === key ? 'active' : ''}`}
                    onClick={() => setSelectedIncident(key)}
                    aria-pressed={selectedIncident === key}
                  >
                    <Icon />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <label className="report-section-label">Severity level</label>
              <div className="report-severity-grid">
                {[
                  { key: 'low', label: 'Low' },
                  { key: 'medium', label: 'Medium' },
                  { key: 'high', label: 'High' },
                  { key: 'critical', label: 'Critical' }
                ].map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    className={`report-severity-button ${key} ${selectedSeverity === key ? 'active' : ''}`}
                    onClick={() => setSelectedSeverity(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="report-section-label">People affected</label>
              <div className="people-stepper-row">
                <button
                  type="button"
                  className="stepper-btn"
                  onClick={() => setPeopleAffected((prev) => Math.max(1, prev - 1))}
                >
                  –
                </button>
                <span className="stepper-count">{peopleAffected}</span>
                <button
                  type="button"
                  className="stepper-btn"
                  onClick={() => setPeopleAffected((prev) => prev + 1)}
                >
                  +
                </button>
              </div>

              <label className="report-section-label">Details / landmark</label>
              <textarea
                className="report-textarea"
                rows={3}
                placeholder="Mention landmarks, injuries, or stranded count..."
                value={alertMessage}
                onChange={(e) => setAlertMessage(e.target.value)}
              />

              <input
                ref={mediaInputRef}
                className="report-media-input"
                type="file"
                accept="image/*,video/*"
                multiple
                onChange={handleMediaSelection}
                aria-label="Choose photos and a video to attach"
              />
              <input
                ref={cameraInputRef}
                className="report-media-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleMediaSelection}
                aria-label="Take a photo to attach"
              />
              <div className="report-attachment-actions">
                <button
                  type="button"
                  className="report-attach-btn"
                  onClick={() => mediaInputRef.current?.click()}
                  disabled={isSubmittingAlert || isUploadingMedia || isAnalyzingAlertImage || Boolean(pendingMediaAlertId)}
                >
                  <UploadCloud size={18} />
                  <span>Upload files</span>
                </button>
                <button
                  type="button"
                  className="report-attach-btn"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={isSubmittingAlert || isUploadingMedia || isAnalyzingAlertImage || Boolean(pendingMediaAlertId) || selectedPhotoCount >= 5}
                >
                  <Icons.Camera />
                  <span>Open camera</span>
                </button>
              </div>
              {attachmentFiles.length > 0 && (
                <div className="report-media-selection" aria-live="polite">
                  <p>{selectedPhotoCount} / 5 photos · {selectedVideoCount} / 1 video</p>
                  {attachmentFiles.map((file, index) => (
                    <div className="report-media-file" key={`${file.name}-${file.lastModified}-${index}`}>
                      <span>{file.name} ({(file.size / (1024 * 1024)).toFixed(1)} MB)</span>
                      {!pendingMediaAlertId && (
                        <button type="button" onClick={() => setAttachmentFiles((currentFiles) => currentFiles.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Remove ${file.name}`}>Remove</button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {alertAnalysisResult && (
                <section className={`report-analysis-result${alertAnalysisResult.analyzed ? '' : ' is-fallback'}`} aria-live="polite">
                  <div className="report-analysis-heading">
                    <ScanSearch size={17} aria-hidden="true" />
                    <strong>{alertAnalysisResult.analyzed ? 'Image analysis result' : 'Manual review needed'}</strong>
                  </div>
                  {alertAnalysisResult.analyzed ? (
                    <>
                      <h3>{alertAnalysisResult.suggested_title}</h3>
                      <dl>
                        <div><dt>Incident</dt><dd>{alertAnalysisResult.incident_type}</dd></div>
                        <div><dt>Severity</dt><dd>{alertAnalysisResult.severity}</dd></div>
                        <div><dt>People affected</dt><dd>{alertAnalysisResult.people_affected}</dd></div>
                      </dl>
                      <p>{alertAnalysisResult.suggested_description}</p>
                    </>
                  ) : (
                    <p>The image is attached, but automatic analysis was unavailable. Review the incident details manually before sending.</p>
                  )}
                </section>
              )}

              <button
                type="button"
                className="report-sos-submit"
                onClick={handleSendEmergencyAlert}
                disabled={isSubmittingAlert || isUploadingMedia || isAnalyzingAlertImage}
              >
                <Icons.Alert />
                <span>{isSubmittingAlert ? 'Sending SOS...' : isUploadingMedia ? 'Uploading media...' : pendingMediaAlertId ? 'Retry media upload' : 'Send emergency SOS'}</span>
              </button>

              {!isConnected && (
                <div className="report-offline-banner">
                  <Icons.WifiOff />
                  <span>No signal? Report queues and sends automatically once connected.</span>
                </div>
              )}

              <div className="report-status-section">
                <span className="report-status-heading">Status & activity</span>
                <div className={`report-status-feed${isUploadingMedia || isAnalyzingAlertImage ? ' is-busy' : ''}`}>
                  <span className="report-status-dot" />
                  <span>{alertStatus || 'Ready · Tap map to drop location pin'}</span>
                </div>
              </div>
            </div>
          </div>
        ) : selectedCenter ? (
          <div
            className={`shelter-detail-wrapper sheet-${detailSheetState} ${isDetailClosing ? 'closing' : ''}`}
            data-sheet-state={detailSheetState}
          >
            <button
              type="button"
              className="shelter-sheet-handle"
              onPointerDown={handleSheetPointerDown}
              onPointerUp={handleSheetPointerUp}
              onPointerCancel={() => { sheetDragStartYRef.current = null }}
              onClick={handleSheetHandleClick}
              aria-label={`Center details sheet ${detailSheetState}. Tap to change size or swipe up and down.`}
              aria-expanded={detailSheetState === 'expanded'}
            >
              <span aria-hidden="true" />
            </button>

            <div className="shelter-detail-scroll">
              <div className="shelter-detail-card">
                <div className="shelter-detail-heading">
                  <div>
                    <p className="shelter-detail-eyebrow">Evacuation center</p>
                    <h2 ref={detailHeadingRef} tabIndex={-1} className="shelter-name-heading">{selectedCenter.name}</h2>
                  </div>
                  <button type="button" className="detail-nav-btn" onClick={handleCloseDetail} title="Close center details" aria-label="Close center details">
                    <Icons.Close />
                  </button>
                </div>

                <div className={`shelter-trust-status ${selectedCenterStatus === 'Accepting evacuees' ? 'verified' : selectedCenterStatus === 'Full' || selectedCenterStatus === 'Closed' ? 'unavailable' : 'unverified'}`}>
                  {selectedCenterAvailable
                    ? <CheckCircle2 size={19} aria-hidden="true" />
                    : <CircleHelp size={19} aria-hidden="true" />}
                  <div>
                    <strong>{selectedCenterStatus}</strong>
                    <span>
                      {selectedCenterUpdatedTime
                        ? `${selectedCenter?.availability_updated_at ? 'Availability confirmed' : 'Center record updated'} ${selectedCenterUpdatedTime}`
                        : 'No availability confirmation time provided'}
                    </span>
                  </div>
                </div>

                {(isCenterInfoStale || centerDataStatus === 'cached') && (
                  <div className="shelter-stale-notice" role="status">
                    <Clock3 size={16} aria-hidden="true" />
                    <span>
                      {centerDataStatus === 'cached'
                        ? `Showing saved information${centersLastFetchedAt ? ` from ${formatCenterUpdatedTime(centersLastFetchedAt)}` : ''}. Confirm locally before traveling.`
                        : 'This information may be out of date. Confirm availability before traveling.'}
                    </span>
                  </div>
                )}

                {centerDataStatus === 'cached' && centerLoadError && (
                  <div className="shelter-stale-notice error" role="status">
                    <Icons.WifiOff />
                    <span>Could not refresh center data. {centerLoadError}</span>
                  </div>
                )}

                {centerDataStatus === 'error' && (
                  <div className="shelter-stale-notice error" role="alert">
                    <Icons.WifiOff />
                    <span>{centerLoadError || 'Could not connect to center information.'}</span>
                  </div>
                )}

                <div className="shelter-route-summary" aria-live="polite">
                  {routeInfo ? (
                    <>
                      <Icons.Directions />
                      <span>{[routeInfo.distance, routeInfo.duration].filter(Boolean).join(' · ') || 'Walking route ready'}</span>
                      <small>Walking route · Check current conditions</small>
                    </>
                  ) : selectedCenterDistanceKm !== null ? (
                    <>
                      <Icons.Pin />
                      <span>{selectedCenterDistanceKm.toFixed(1)} km away</span>
                      <small>Distance estimate from your location</small>
                    </>
                  ) : (
                    <>
                      <Icons.Pin />
                      <span>Distance unavailable</span>
                      <small>Enable location to estimate distance and travel time</small>
                    </>
                  )}
                </div>

                {routeError && <p className="shelter-route-error" role="alert">{routeError}</p>}
                {routeInfo?.notice
                  && !selectedRouteNoahOverlap?.intersects
                  && !selectedAlternateNoahOverlap?.intersects
                  && !draftRouteNoahOverlap?.intersects
                  && <p className="shelter-route-notice" role="status">{routeInfo.notice}</p>}
                {routeOptions.length > 1 && (
                  <section className="shelter-route-options" aria-label="Available route options">
                    <h3>Compare routes</h3>
                    {routeOptions.map((route) => (
                      <button
                        key={route.id}
                        type="button"
                        className={`shelter-route-option${route.id === selectedRouteId ? ' selected' : ''}`}
                        style={{ '--route-color': routeColor(route) }}
                        onClick={() => selectRouteOption(route)}
                      >
                        <span className="route-option-swatch" style={{ backgroundColor: routeColor(route) }} aria-hidden="true" />
                        <span className="route-option-copy">
                          <strong>{route.label || 'Walking route'}</strong>
                          <small>{routeTierLabel(route)} · {formatRouteMetric(route) || 'Route details unavailable'}</small>
                        </span>
                        <span className={`route-option-tier tier-${Number(route.tier) || 3}`}>
                          {route.intersects_hazard ? 'HAZARDOUS' : 'SAFE'}
                        </span>
                      </button>
                    ))}
                  </section>
                )}
                {selectedRoute && !routeEditEnabled && !selectedAlternateId && (
                  selectedRoute.route_status === 'hazardous'
                  || selectedRoute.route_status === 'fallback'
                  || selectedRouteNoahOverlap?.intersects
                ) && (
                  <div className="shelter-emergency-warning" role="alert" aria-live="assertive">
                    {formatNoahRouteWarning(selectedRouteNoahOverlap)
                      || selectedRoute.warning_message
                      || ROUTE_WARNING}
                  </div>
                )}
                {selectedRoute && !noahFloodFeatures && !noahFloodError && (
                  <p className="route-flood-status" role="status">
                    Checking {selectedAlternateId ? 'the selected alternate' : routeEditEnabled ? 'the selected and edited routes' : 'the selected route'} against the UP NOAH 100-year flood map…
                  </p>
                )}
                {selectedRoute && !selectedAlternateId && (
                  <section className="route-edit-panel" aria-label="Edit or suggest an alternate route">
                    {!routeEditEnabled ? (
                      <button className="route-edit-button" type="button" onClick={startRouteEditing}>
                        Adjust route on map
                      </button>
                    ) : (
                      <>
                        <p>Drag the map handle or tap the map to add a waypoint. Each connected segment will be recalculated.</p>
                        <div className="route-edit-actions">
                          <button type="button" onClick={undoRouteEdit} disabled={!waypointHistory.length || routeRecalculating}>Undo</button>
                          <button type="button" onClick={resetRouteEdit}>Reset</button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!requestAuthenticatedAction('alternate-route')) return
                              setAlternateSubmitError('')
                              setIsAlternateDialogOpen(true)
                            }}
                            disabled={draftRoute?.source !== 'user_submitted'
                              || routeRecalculating
                              || Boolean(routeEditError)
                              || (!noahFloodFeatures && !noahFloodError)}
                          >
                            Submit alternate
                          </button>
                        </div>
                        {routeRecalculating && <p role="status">Recalculating connected route segments…</p>}
                        {routeEditError && <p className="shelter-route-error" role="alert">{routeEditError}</p>}
                        {(draftRouteNoahOverlap?.intersects || draftRoute?.intersects_noah_flood) && (
                          <p className="route-flood-warning" role="alert">
                            {formatNoahRouteWarning(draftRouteNoahOverlap || {
                              intersects: true,
                              hazardLevels: draftRoute.noah_overlap_levels || [],
                            }, 'edited route')}
                          </p>
                        )}
                        {noahFloodError && <p className="route-flood-status" role="status">{noahFloodError} Flood hazard categories cannot be confirmed.</p>}
                      </>
                    )}
                    {alternateSubmittedMessage && <p className="route-submission-status" role="status">{alternateSubmittedMessage}</p>}
                  </section>
                )}
                {(approvedAlternates.length > 0 || alternateLoadError) && (
                  <section className="shelter-route-options approved-alternate-list" aria-label="Dispatcher-approved alternate routes">
                    <h3>Approved community alternates</h3>
                    {alternateLoadError && <p className="shelter-route-error" role="alert">{alternateLoadError}</p>}
                    {approvedAlternates.map((alternate) => (
                      <button
                        key={alternate.id}
                        type="button"
                        className={`shelter-route-option user-alternate-option${String(alternate.id) === String(selectedAlternateId) ? ' selected' : ''}`}
                        style={{ '--route-color': '#8b5cf6' }}
                        onClick={() => selectApprovedAlternate(alternate)}
                      >
                        <span className="route-option-swatch" style={{ backgroundColor: '#8b5cf6' }} aria-hidden="true" />
                        <span className="route-option-copy">
                          <strong>{alternate.label}</strong>
                          <small>User-submitted · based on tier {alternate.tier} · {formatRouteMetric(alternate)}</small>
                          <small>{alternate.reason}</small>
                        </span>
                        <span className="route-option-tier user-alternate-badge">
                          {alternate.noah_overlap ? 'FLOOD WARNING' : 'APPROVED'}
                        </span>
                      </button>
                    ))}
                    {(selectedAlternateNoahOverlap?.intersects || selectedAlternate?.noah_overlap) && (
                      <p className="route-flood-warning" role="alert">
                        {formatNoahRouteWarning(selectedAlternateNoahOverlap, 'approved alternate')
                          || 'The approved alternate intersects the UP NOAH 100-year flood map, but the hazard category is unavailable. Review or adjust the route before travel.'}
                      </p>
                    )}
                  </section>
                )}

                <section className="shelter-detail-section">
                  <h3>Address</h3>
                  <p>{selectedCenter.address || 'Address not provided'}</p>
                </section>

                <section className="shelter-detail-section">
                  <h3>Capacity</h3>
                  {hasVerifiedCapacity ? (
                    <>
                      <div className="shelter-capacity-summary">
                        <strong>{selectedCenterFull ? 'Full' : `${remainingSpaces} spaces reported available`}</strong>
                        <span>{occupancy} of {capacity} occupied</span>
                      </div>
                      <div className="occupancy-track" aria-label={`${occupancyRate}% reported occupancy`}>
                        <div
                          className="occupancy-bar-fill"
                          style={{
                            width: `${occupancyRate}%`,
                            backgroundColor: selectedCenterFull ? '#b91c1c' : '#15803d'
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <p>Capacity information is not verified.</p>
                  )}
                </section>

                <section className="shelter-detail-section shelter-update-source">
                  <h3>Information update</h3>
                  <p>
                    {selectedCenterUpdatedTime
                      ? `${selectedCenter?.availability_updated_at ? 'Availability confirmed' : 'Center record updated'} ${selectedCenterUpdatedTime}`
                      : 'Update time not provided'}
                  </p>
                  <p>Source: {selectedCenter?.availability_source || selectedCenter?.information_source || 'Not provided'}</p>
                  {isCenterInfoStale && <p className="shelter-inline-warning">Older than 30 minutes — availability may have changed.</p>}
                </section>

                <section className="shelter-detail-section">
                  <h3>Amenities</h3>
                  <ul className="shelter-amenity-list">
                    <li><Icons.Water /><span>{getAmenityLabel(selectedCenter, ['drinking_water_available', 'water_available'], 'Drinking water')}</span></li>
                    <li><Icons.Power /><span>{getAmenityLabel(selectedCenter, ['backup_power_available', 'power_available'], 'Backup power')}</span></li>
                    <li><Icons.MedicalBag /><span>{getAmenityLabel(selectedCenter, ['medical_assistance_available', 'medical_available'], 'Medical assistance')}</span></li>
                  </ul>
                  <p className="shelter-accessibility-note">
                    <Accessibility size={16} aria-hidden="true" />
                    Accessibility: {accessibilityFeatures || (getAmenityStatus(selectedCenter, ['accessibility_features_verified']) === true ? 'verified; details not listed' : 'not verified')}
                  </p>
                </section>

                <section className="shelter-detail-section">
                  <h3>Photos</h3>
                  {centerPhotos.length > 0 ? (
                    <button type="button" className="shelter-photo-trigger" onClick={() => openPhotoViewer(0)} aria-label={`View photo 1 of ${centerPhotos.length} for ${selectedCenter.name}`}>
                      <img className="shelter-exterior-photo" src={centerPhotos[0]} alt="" />
                    </button>
                  ) : (
                    <p>No exterior photo provided.</p>
                  )}
                  {centerPhotos.length > 1 && (
                    <div className="shelter-interior-gallery">
                      {centerPhotos.slice(1).map((imageUrl, index) => (
                        <button key={`${selectedCenter.id}-interior-${index}`} type="button" className="shelter-photo-trigger" onClick={() => openPhotoViewer(index + 1)} aria-label={`View photo ${index + 2} of ${centerPhotos.length} for ${selectedCenter.name}`}>
                          <img src={imageUrl} alt="" />
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {isWithinQrCheckInRange && (
                  <button type="button" className="shelter-qr-checkin-btn" onClick={handleShowEvacuationQr}>
                    <QrCode size={18} aria-hidden="true" />
                    <span>Show QR Code</span>
                  </button>
                )}

                {alternativeCenter && selectedCenterFull && (
                  <div className="shelter-alternative-section">
                    <p className="shelter-alternative-heading">This center is full — consider this nearby center</p>
                    <button type="button" className="alternative-shelter-card" onClick={() => handleSelectCenter(alternativeCenter)}>
                      <span className="alt-shelter-info">
                        <strong>{alternativeCenter.name}</strong>
                        <span>{isCenterAvailable(alternativeCenter) ? 'Accepting evacuees' : 'Availability not verified'}</span>
                      </span>
                      <span className="alt-arrow" aria-hidden="true">→</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="shelter-bottom-actions">
              <button
                type="button"
                className="shelter-directions-primary"
                onClick={() => handleRouteToCenter(selectedCenter)}
                disabled={routeLoading}
              >
                <Icons.Directions />
                <span>{routeLoading ? 'Finding walking route…' : 'Get Directions'}</span>
              </button>
              <div className={`shelter-secondary-actions ${hasVerifiedPhone ? 'has-call' : ''}`}>
                {hasVerifiedPhone && (
                  <a className="shelter-secondary-action" href={`tel:${centerPhone}`}>
                    <Icons.Phone />
                    <span>Call Center</span>
                  </a>
                )}
                <button type="button" className={`shelter-secondary-action ${isSaved ? 'saved' : ''}`} onClick={() => {
                  if (requestAuthenticatedAction('save-center')) toggleSaveShelter(selectedCenter.id)
                }}>
                  <Icons.Save saved={isSaved} />
                  <span>{isSaved ? 'Saved' : 'Save'}</span>
                </button>
                <button type="button" className="shelter-secondary-action" onClick={() => handleShare(selectedCenter)}>
                  <Icons.Share />
                  <span>{copyFeedback || 'Share'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="shelter-search-section">
              <div className="shelter-search-controls">
                {centerDataStatus === 'loading' && centers.length === 0 && (
                  <div className="shelter-list-state" role="status">Loading evacuation centers…</div>
                )}
                {centerDataStatus === 'error' && centers.length === 0 && (
                  <div className="shelter-list-state error" role="alert">{centerLoadError || 'Could not connect to evacuation centers.'}</div>
                )}
                {centerDataStatus === 'cached' && centers.length > 0 && (
                  <div className="shelter-cache-banner" role="status">
                    <Icons.WifiOff />
                    <span>Offline information · updated {formatCenterUpdatedTime(centersLastFetchedAt) || 'time unavailable'}</span>
                  </div>
                )}
                <label className="shelter-search-label" htmlFor="citizen-center-search">Search evacuation centers</label>
                <div className="citizen-search-box">
                  <Icons.Search />
                  <input
                    type="text"
                    id="citizen-center-search"
                    className="citizen-search-field"
                    placeholder="Name or address"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button type="button" className="citizen-clear-btn" aria-label="Clear center search" onClick={() => setSearchQuery('')}>
                      <Icons.Close />
                    </button>
                  )}
                </div>

                <div className="shelter-filter-row" role="group" aria-label="Sort evacuation centers">
                  <button
                    type="button"
                    className={`shelter-filter-pill ${filterType === 'nearest' ? 'active' : ''}`}
                    aria-pressed={filterType === 'nearest'}
                    onClick={() => setFilterType('nearest')}
                  >
                    Nearest
                  </button>
                  <button
                    type="button"
                    className={`shelter-filter-pill ${filterType === 'most_space' ? 'active' : ''}`}
                    aria-pressed={filterType === 'most_space'}
                    onClick={() => setFilterType('most_space')}
                  >
                    Most space
                  </button>
                </div>
              </div>
            </div>

            <div className="citizen-scroll-content">
              <div className="shelter-results-list">
                <h3 className="shelter-results-header">
                  NEARBY EVACUATION CENTERS ({processedCenters.length})
                </h3>
                <p className="shelter-data-freshness">{centersLastFetchedAt ? `Center data fetched ${formatCenterUpdatedTime(centersLastFetchedAt) || 'at an unknown time'}` : 'Center data fetch time unavailable'}</p>
                {processedCenters.length === 0 && centerDataStatus !== 'loading' && (
                  <p className="shelter-list-empty">
                    {centerDataStatus === 'error'
                      ? 'Center results are unavailable while offline.'
                      : centers.length === 0
                        ? 'No evacuation centers are available in this area yet.'
                        : 'No centers match this search. Try another name or address.'}
                  </p>
                )}

                <ul className="shelter-results-items">
                {processedCenters.map((center) => {
                  const centerStatus = center.is_active === false
                    ? 'Closed'
                    : isCenterFull(center) ? 'Full'
                      : isCenterAvailable(center) ? 'Accepting evacuees' : 'Not verified'
                  const barColor = centerStatus === 'Accepting evacuees'
                    ? '#15803d'
                    : centerStatus === 'Full' || centerStatus === 'Closed' ? '#b91c1c' : '#94a3b8'

                  return (
                    <li key={center.id}>
                    <button
                      type="button"
                      ref={(element) => { if (element) centerButtonsRef.current.set(String(center.id), element); else centerButtonsRef.current.delete(String(center.id)) }}
                      className="shelter-item-card"
                      onClick={() => handleSelectCenter(center)}
                    >
                      <span className="shelter-item-avatar" aria-hidden="true">
                        <Icons.Shelter />
                      </span>

                      <span className="shelter-item-main">
                        <span className="shelter-item-top">
                          <strong className="shelter-item-name">{center.name}</strong>
                          <span className="shelter-item-distance">
                            {center.distanceKm !== null ? `${center.distanceKm} km` : '--'}
                          </span>
                        </span>

                        <span className="shelter-item-address">
                          {center.address || 'Address not provided'}
                        </span>

                        <span className="shelter-item-bottom">
                          <span className="shelter-open-count" data-status={centerStatus === 'Accepting evacuees' ? 'available' : centerStatus === 'Not verified' ? 'unknown' : 'unavailable'}>
                            <strong>{centerStatus === 'Accepting evacuees' ? 'Accepting' : centerStatus}</strong>
                            {centerStatus === 'Accepting evacuees' && center.openSlots !== null && (
                              <> · <strong>{center.openSlots}</strong> spaces reported available</>
                            )}
                          </span>
                          {center.occPct !== null && <span className="shelter-progress-track" aria-hidden="true">
                            <span
                              className="shelter-progress-fill"
                              style={{
                                width: `${center.occPct ?? 0}%`,
                                backgroundColor: barColor
                              }}
                            />
                          </span>}
                        </span>
                        <span className="shelter-occupancy">{center.occPct === null ? 'Occupancy not verified' : `Occupancy: ${center.current_occupancy} of ${center.capacity}`}</span>
                        <span className="shelter-occupancy shelter-updated">{formatCenterUpdatedTime(center.availability_updated_at || center.updated_at) ? `Updated ${formatCenterUpdatedTime(center.availability_updated_at || center.updated_at)}` : 'Update time unavailable'}</span>
                      </span>
                    </button>
                    </li>
                  )
                })}
                </ul>
              </div>
            </div>
          </>
        )}
      </aside>
      <dialog
        ref={alternateDialogRef}
        className="alternate-route-dialog"
        aria-labelledby="alternate-route-dialog-title"
        onClose={() => setIsAlternateDialogOpen(false)}
      >
        <form className="alternate-route-form" onSubmit={submitAlternateRoute}>
          <h1 id="alternate-route-dialog-title">Submit alternate route</h1>
          <p>Dispatcher review is required before other users see this user-submitted path.</p>
          <label htmlFor="alternate-route-label">Route label</label>
          <input
            id="alternate-route-label"
            name="label"
            value={alternateLabel}
            onChange={(event) => setAlternateLabel(event.target.value)}
            maxLength={120}
            required
            autoFocus
          />
          <label htmlFor="alternate-route-reason">Reason for this route</label>
          <textarea
            id="alternate-route-reason"
            name="reason"
            value={alternateReason}
            onChange={(event) => setAlternateReason(event.target.value)}
            maxLength={500}
            required
            rows={3}
          />
          <label htmlFor="alternate-route-notes">Notes (optional)</label>
          <textarea
            id="alternate-route-notes"
            name="notes"
            value={alternateNotes}
            onChange={(event) => setAlternateNotes(event.target.value)}
            maxLength={2000}
            rows={3}
          />
          {(draftRouteNoahOverlap?.intersects || draftRoute?.intersects_noah_flood) && (
            <p className="route-flood-warning" role="alert">
              {formatNoahRouteWarning(draftRouteNoahOverlap || {
                intersects: true,
                hazardLevels: draftRoute.noah_overlap_levels || [],
              }, 'edited route')} This warning will be included with your submission.
            </p>
          )}
          {alternateSubmitError && <p className="shelter-route-error" role="alert">{alternateSubmitError}</p>}
          <div className="alternate-route-form-actions">
            <button type="button" onClick={() => setIsAlternateDialogOpen(false)}>Cancel</button>
            <button type="submit" disabled={alternateSubmitting}>
              {alternateSubmitting ? 'Submitting…' : 'Submit for review'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  )
}

export default CitizenDashboard
