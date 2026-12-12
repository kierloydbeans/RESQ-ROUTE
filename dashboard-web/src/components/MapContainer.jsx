import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { LocateFixed } from 'lucide-react'
import VoiceCommandButton from './VoiceCommandButton'
import 'maplibre-gl/dist/maplibre-gl.css'

const DEFAULT_LOCATION = [120.98, 14.65]
const VECTOR_STYLE_URL = import.meta.env.VITE_MAP_STYLE_URL || 'https://api.maptiler.com/maps/base-v4/style.json?key=mt7k9rWpGBUe5lFcSLZ1'
const NOAH_DATASET_URL = 'https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps'

maplibregl.setWorkerUrl(maplibreWorkerUrl)
console.info('[RESQ map] MapLibre worker configured', { workerUrl: maplibreWorkerUrl })

const resolveDirectTileSources = (style) => {
  // Preserve the provider TileJSON source so MapLibre uses the provider's
  // metadata and tile template instead of a guessed direct PBF URL.
  const sources = style.sources || {}

  const rasterUrl = VECTOR_STYLE_URL.replace(/\/style\.json(\?.*)?$/, '/{z}/{x}/{y}.png$1')
  const backgroundIndex = style.layers.findIndex((layer) => layer.type === 'background')
  const rasterLayer = {
    id: 'resq-raster-fallback',
    type: 'raster',
    source: 'resq-raster-fallback',
    layout: { visibility: 'none' },
    paint: { 'raster-opacity': 1 },
  }

  console.info('[RESQ map] Configuring PNG fallback', { rasterUrl })
  return {
    ...style,
    sources: {
      ...sources,
      'resq-raster-fallback': { type: 'raster', tiles: [rasterUrl], tileSize: 256 },
    },
    layers: [
      ...style.layers.slice(0, backgroundIndex + 1),
      rasterLayer,
      ...style.layers.slice(backgroundIndex + 1),
    ],
  }
}

const improveMapLabelReadability = (style) => ({
  ...style,
  layers: style.layers.map((layer) => {
    if (layer.type !== 'symbol' || !layer.layout?.['text-field']) return layer

    const existingHaloWidth = Number(layer.paint?.['text-halo-width'])
    const textSize = layer.layout['text-size']
    const isStreetLabel = /road|street|highway|transportation/i.test(layer.id)
    const readableTextSize = isStreetLabel && typeof textSize === 'number'
      ? textSize * 1.08
      : isStreetLabel && Array.isArray(textSize)
        ? ['*', textSize, 1.08]
        : textSize
    return {
      ...layer,
      layout: readableTextSize === textSize
        ? layer.layout
        : { ...layer.layout, 'text-size': readableTextSize },
      paint: {
        ...layer.paint,
        'text-halo-color': layer.paint?.['text-halo-color'] || '#ffffff',
        'text-halo-width': Number.isFinite(existingHaloWidth) ? Math.max(existingHaloWidth, 1.25) : 1.25,
        'text-halo-blur': layer.paint?.['text-halo-blur'] ?? 0.2,
      },
    }
  }),
})

const normalizeCoordinates = (position) => {
  if (!Array.isArray(position) || position.length < 2) {
    return DEFAULT_LOCATION
  }

  const [first, second] = position
  const normalizedFirst = Number(first)
  const normalizedSecond = Number(second)
  if (!Number.isFinite(normalizedFirst) || !Number.isFinite(normalizedSecond)) {
    return DEFAULT_LOCATION
  }

  if (Math.abs(normalizedFirst) > 90) {
    return [normalizedFirst, normalizedSecond]
  }

  return [normalizedSecond, normalizedFirst]
}

const normalizeRouteData = (route) => {
  if (!route) return { type: 'FeatureCollection', features: [] }
  if (route.type === 'Feature' || route.type === 'FeatureCollection') return route
  if (route.type === 'LineString' || route.type === 'MultiLineString') {
    return { type: 'Feature', properties: {}, geometry: route }
  }
  return { type: 'FeatureCollection', features: [] }
}

const getRouteCoordinates = (route) => {
  if (!route) return []
  if (route.type === 'Feature') return route.geometry?.coordinates || []
  if (route.type === 'FeatureCollection') {
    const selectedFeatures = route.features?.filter((feature) => feature.properties?.selected)
    const features = selectedFeatures?.length ? selectedFeatures : route.features
    return features?.flatMap((feature) => feature.geometry?.coordinates || []) || []
  }
  return route.coordinates || []
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character])

const reverseGeocodeCache = new Map()
const REVERSE_GEOCODE_CACHE_KEY = 'resq-nominatim-reverse-geocode-v1'

const coordinateFallback = (latitude, longitude) => {
  const latitudeDirection = latitude >= 0 ? 'N' : 'S'
  const longitudeDirection = longitude >= 0 ? 'E' : 'W'
  return `${Math.abs(latitude).toFixed(4)}° ${latitudeDirection}, ${Math.abs(longitude).toFixed(4)}° ${longitudeDirection}`
}

const getMarkerCoordinates = (marker) => {
  const [longitude, latitude] = normalizeCoordinates(marker?.position)
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null
}

const isCoordinateText = (value) => /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(String(value || '').trim())

const getStoredLocation = (details) => {
  const friendly = [details.address, details.location_name, details.barangay, details.road]
    .find((value) => value && !/^unspecified road$/i.test(String(value)) && !isCoordinateText(value))
  return friendly ? String(friendly) : null
}

const loadReverseGeocodeCache = () => {
  try {
    const stored = JSON.parse(window.localStorage.getItem(REVERSE_GEOCODE_CACHE_KEY) || '{}')
    Object.entries(stored).forEach(([key, value]) => reverseGeocodeCache.set(key, value))
  } catch {}
}

const saveReverseGeocode = (key, value) => {
  reverseGeocodeCache.set(key, value)
  try {
    const stored = Object.fromEntries([...reverseGeocodeCache.entries()].filter(([, address]) => address))
    window.localStorage.setItem(REVERSE_GEOCODE_CACHE_KEY, JSON.stringify(stored))
  } catch {}
}

const formatNominatimAddress = (address) => {
  if (!address) return null
  const road = address.road || address.pedestrian || address.footway
  const barangay = address.neighbourhood || address.suburb || address.quarter || address.village
  const city = address.city || address.town || address.municipality || address.county
  return [road, barangay, city]
    .filter(Boolean)
    .filter((value, index, values) => values.indexOf(value) === index)
    .join(', ') || address.display_name?.split(',').slice(0, 3).join(', ')
}

const fetchReverseGeocodedLocation = async (marker) => {
  const coordinates = getMarkerCoordinates(marker)
  if (!coordinates) return null
  const key = `${coordinates.latitude.toFixed(6)},${coordinates.longitude.toFixed(6)}`
  if (!reverseGeocodeCache.size) loadReverseGeocodeCache()
  if (reverseGeocodeCache.has(key)) return reverseGeocodeCache.get(key)

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 5000)
  try {
    const params = new URLSearchParams({
      format: 'json',
      lat: String(coordinates.latitude),
      lon: String(coordinates.longitude),
      zoom: '18',
      addressdetails: '1',
    })
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'Accept-Language': 'en' },
    })
    if (!response.ok) throw new Error(`Nominatim returned ${response.status}`)
    const data = await response.json()
    const address = formatNominatimAddress(data.address)
    saveReverseGeocode(key, address)
    return address
  } catch {
    reverseGeocodeCache.set(key, null)
    return null
  } finally {
    window.clearTimeout(timeout)
  }
}

const formatPopupDetails = (marker, resolvedLocation = null) => {
  const details = marker.details || {}
  const coordinates = getMarkerCoordinates(marker)
  const storedLocation = getStoredLocation(details)
  const readableLocation = storedLocation || resolvedLocation || (coordinates
    ? coordinateFallback(coordinates.latitude, coordinates.longitude)
    : 'Location unavailable')
  const rows = Object.entries(details)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([label, value]) => {
      const displayValue = label === 'location' && isCoordinateText(value) ? readableLocation : value
      return `<div class="map-popup-row"><span>${escapeHtml(label.replace(/_/g, ' '))}</span><b>${escapeHtml(displayValue)}</b></div>`
    })
    .join('')
  return `<div class="map-popup"><strong>${escapeHtml(marker.label || 'Map marker')}</strong>${rows}</div>`
}

const enrichPopupLocation = async (popup, marker) => {
  const details = marker.details || {}
  if (getStoredLocation(details) || !getMarkerCoordinates(marker)) return
  const location = await fetchReverseGeocodedLocation(marker)
  if (location && popup.isOpen()) {
    popup.setHTML(formatPopupDetails(marker, location))
    enhancePopupCloseButton(popup)
  }
}

const enhancePopupCloseButton = (popup) => {
  const closeButton = popup.getElement()?.querySelector('.maplibregl-popup-close-button')
  if (!closeButton) return
  closeButton.setAttribute('aria-label', 'Close map details')
  closeButton.setAttribute('title', 'Close details')
}

const createMarkerElement = (color = '#dc2626', icon = null) => {
  const el = document.createElement('div')
  el.className = 'resq-map-marker'
  el.style.display = 'flex'
  el.style.alignItems = 'center'
  el.style.justifyContent = 'center'
  el.style.width = icon ? '28px' : '16px'
  el.style.height = icon ? '28px' : '16px'
  el.style.borderRadius = '50%'
  el.style.background = icon ? '#fff1ed' : color
  el.style.border = icon ? `2px solid ${color}` : '2px solid white'
  el.style.boxShadow = '0 2px 6px rgba(0,0,0,0.3)'
  el.style.setProperty('--marker-color', color)
  el.style.color = icon ? color : '#ffffff'
  el.style.fontSize = icon ? '16px' : '0'
  el.style.fontWeight = '700'
  el.textContent = icon || ''
  return el
}

const MapContainer = ({
  markers = [], 
  route = null, 
  center = null,
  centerZoom = 14,
  focusMarkerId = null,
  highlightMarkerId = null,
  selectedAlertCategory = 'all',
  hazardLayers = [],
  darkFloodBasemap = false,
  roadHazardZones = { type: 'FeatureCollection', features: [] },
  pendingRoadHazardZones = { type: 'FeatureCollection', features: [] },
  centerRequestKey = 0,
  pinnedLocation = null, 
  onMapClick,
  onMarkerClick,
  onVoiceCommandAction,
  voiceLocation = null,
  accessibleMapLabel = null,
  enableViewToggle = false,
  children,
  trackDeviceLocation = true,
  routeEditEnabled = false,
  routeWaypoints = [],
  onRouteWaypointAdd,
  onRouteWaypointMove,
}) => {
  const mapContainerRef = useRef(null)
  const mapRef = useRef(null)
  const locationButtonRef = useRef(null)
  const markerInstancesRef = useRef(new Map())
  const markerPreviewRef = useRef(null)
  const markerPreviewTimerRef = useRef(null)
  const deviceMarkerRef = useRef(null)
  const devicePositionRef = useRef(null)
  const pinnedMarkerRef = useRef(null)
  const pinnedLocationRef = useRef(pinnedLocation)
  const watchIdRef = useRef(null)
  const hasCenteredOnDeviceRef = useRef(false)
  const locationMessageTimeoutRef = useRef(null)
  const [locationMessage, setLocationMessage] = useState('')
  const [isLocating, setIsLocating] = useState(false)
  const [mapReady, setMapReady] = useState(false)
  const [is3DView, setIs3DView] = useState(false)
  const [mapPitch, setMapPitch] = useState(0)
  const [mapBearing, setMapBearing] = useState(0)
  const viewTargetRef = useRef(false)
  const markersRef = useRef(markers)
  const routeRef = useRef(route)
  const centerRef = useRef(center)
  const focusMarkerIdRef = useRef(focusMarkerId)
  const highlightMarkerIdRef = useRef(highlightMarkerId)
  const selectedAlertCategoryRef = useRef(selectedAlertCategory)
  const hazardLayersRef = useRef(hazardLayers)
  const darkFloodBasemapRef = useRef(darkFloodBasemap)
  const baseLabelPaintRef = useRef([])
  const roadHazardZonesRef = useRef(roadHazardZones)
  const pendingRoadHazardZonesRef = useRef(pendingRoadHazardZones)
  const onMapClickRef = useRef(onMapClick)
  const onMarkerClickRef = useRef(onMarkerClick)
  const onRouteWaypointAddRef = useRef(onRouteWaypointAdd)
  const onRouteWaypointMoveRef = useRef(onRouteWaypointMove)
  const routeEditEnabledRef = useRef(routeEditEnabled)
  const routeWaypointMarkersRef = useRef([])
  const markersSignature = JSON.stringify(markers)
  const centerSignature = JSON.stringify(center)
  const hazardLayersSignature = useMemo(() => JSON.stringify(hazardLayers), [hazardLayers])
  const roadHazardZonesSignature = JSON.stringify(roadHazardZones)
  const pendingRoadHazardZonesSignature = JSON.stringify(pendingRoadHazardZones)
  const routeWaypointsSignature = JSON.stringify(routeWaypoints)
  pinnedLocationRef.current = pinnedLocation
  onMarkerClickRef.current = onMarkerClick
  onRouteWaypointAddRef.current = onRouteWaypointAdd
  onRouteWaypointMoveRef.current = onRouteWaypointMove
  routeEditEnabledRef.current = routeEditEnabled
  darkFloodBasemapRef.current = darkFloodBasemap

  const updateFloodBasemapTheme = (map, dark) => {
    if (!map.getLayer('resq-basemap-dim')) return
    map.setPaintProperty('resq-basemap-dim', 'background-opacity', dark ? 0.78 : 0)
    baseLabelPaintRef.current.forEach(({ id, color, haloColor }) => {
      map.setPaintProperty(id, 'text-color', dark ? '#e2e8f0' : color)
      map.setPaintProperty(id, 'text-halo-color', dark ? '#172033' : haloColor)
    })
  }

  useEffect(() => {
    if (mapRef.current) updateFloodBasemapTheme(mapRef.current, darkFloodBasemap)
  }, [darkFloodBasemap])

  const toggleMapView = () => {
    const map = mapRef.current
    if (!map) return
    const nextIs3D = !viewTargetRef.current
    viewTargetRef.current = nextIs3D
    setIs3DView(nextIs3D)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    map.easeTo({ pitch: nextIs3D ? 60 : 0, duration: reducedMotion ? 0 : 500 })
  }

  const resetMapNorth = () => {
    const map = mapRef.current
    if (!map) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    map.resetNorth({ duration: reducedMotion ? 0 : 500 })
  }

  useEffect(() => {
    if (!enableViewToggle) return undefined
    const handleMapShortcut = (event) => {
      const map = mapRef.current
      if (!map || event.target !== map.getCanvas() || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const key = event.key.toLowerCase()
      if (key === 'v') {
        event.preventDefault()
        toggleMapView()
      } else if (key === 'n') {
        event.preventDefault()
        resetMapNorth()
      } else if (key === 'l') {
        event.preventDefault()
        locationButtonRef.current?.click()
      }
    }
    document.addEventListener('keydown', handleMapShortcut)
    return () => document.removeEventListener('keydown', handleMapShortcut)
  }, [enableViewToggle])

  const showDeviceLocation = (map, longitude, latitude) => {
    const position = [longitude, latitude]
    devicePositionRef.current = position
    syncDeviceMarker(map, position)

    hasCenteredOnDeviceRef.current = true
    const selectedCenterOffset = highlightMarkerIdRef.current != null
      && window.matchMedia('(max-width: 768px)').matches
      ? [0, -Math.round(map.getContainer().clientHeight * 0.22)]
      : [0, 0]
    map.flyTo({ center: position, zoom: 15, offset: selectedCenterOffset, speed: 0.7 })
  }

  const syncDeviceMarker = (map, position) => {
    if (!position) return
    const [longitude, latitude] = position
    if (!deviceMarkerRef.current) {
      const markerElement = createMarkerElement('#2563eb')
      markerElement.classList.add('is-device-location-marker')
      markerElement.setAttribute('role', 'img')
      markerElement.setAttribute('aria-label', 'Your current location')
      markerElement.title = 'Your location'
      deviceMarkerRef.current = new maplibregl.Marker({ element: markerElement, anchor: 'center' })
        .setLngLat([longitude, latitude])
        .setPopup(new maplibregl.Popup({ offset: 18 }).setText('Your location'))
        .addTo(map)
    } else {
      deviceMarkerRef.current.setLngLat([longitude, latitude])
    }
  }

  const syncPinnedMarker = (map, location) => {
    const latitudeValue = location?.latitude
    const longitudeValue = location?.longitude
    const latitude = Number(latitudeValue)
    const longitude = Number(longitudeValue)
    const hasCoordinates = latitudeValue != null
      && longitudeValue != null
      && String(latitudeValue).trim() !== ''
      && String(longitudeValue).trim() !== ''
      && Number.isFinite(latitude)
      && Number.isFinite(longitude)
      && latitude >= -90
      && latitude <= 90
      && longitude >= -180
      && longitude <= 180
    if (!hasCoordinates) {
      pinnedMarkerRef.current?.remove()
      pinnedMarkerRef.current = null
      return
    }

    const coordinates = [longitude, latitude]
    if (!pinnedMarkerRef.current) {
      const markerElement = document.createElement('div')
      markerElement.className = 'resq-map-marker is-pinned-location-marker'
      markerElement.setAttribute('role', 'img')
      markerElement.setAttribute('aria-label', 'Pinned incident location')
      markerElement.title = 'Pinned incident location'
      markerElement.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 10.2c0 5.4-8.2 12-8.2 12S3.8 15.6 3.8 10.2a8.2 8.2 0 1 1 16.4 0Z"/><circle cx="12" cy="10" r="2.6"/></svg>'
      pinnedMarkerRef.current = new maplibregl.Marker({ element: markerElement, anchor: 'bottom' })
        .setLngLat(coordinates)
        .setPopup(new maplibregl.Popup({ offset: 28 }).setText('Pinned incident location'))
        .addTo(map)
    } else {
      pinnedMarkerRef.current.setLngLat(coordinates)
    }

    const markerElement = pinnedMarkerRef.current.getElement()
    markerElement.classList.remove('pin-dropping')
    void markerElement.offsetWidth
    markerElement.classList.add('pin-dropping')
  }

  const handleMyLocation = () => {
    const map = mapRef.current
    if (!map) return

    if (devicePositionRef.current) {
      const [longitude, latitude] = devicePositionRef.current
      showDeviceLocation(map, longitude, latitude)
      return
    }

    if (!navigator.geolocation) {
      setLocationMessage('Location is not available on this device.')
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIsLocating(false)
        setLocationMessage('')
        showDeviceLocation(map, coords.longitude, coords.latitude)
      },
      (error) => {
        setIsLocating(false)
        const message = error.code === error.PERMISSION_DENIED
          ? 'Allow location access to find your position.'
          : 'Could not get your location. Try again.'
        setLocationMessage(message)
        if (locationMessageTimeoutRef.current !== null) window.clearTimeout(locationMessageTimeoutRef.current)
        locationMessageTimeoutRef.current = window.setTimeout(() => setLocationMessage(''), 5000)
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    )
  }

  const updateHazardLayers = (map, nextLayers) => {
    const source = map.getSource('resq-hazard-layers')
    if (!source) return
    source.setData({
      type: 'FeatureCollection',
      features: nextLayers.map((layer) => ({
        type: 'Feature',
        id: layer.id,
        geometry: layer.geometry,
        properties: {
          hazard_level: layer.hazard_level,
          hazard_score: layer.hazard_score,
          source: layer.source,
          is_published: layer.is_published,
        },
        })),
    })
  }

  useEffect(() => {
    onMapClickRef.current = onMapClick
  }, [onMapClick])

  const updateAlertMarkerEmphasis = () => {
    markerInstancesRef.current.forEach(({ marker }) => {
      const element = marker.getElement()
      const isAlertMarker = element.classList.contains('is-alert-marker')
      const isFocused = element.dataset.alertId === String(focusMarkerIdRef.current)
      const hasFocusedMarker = focusMarkerIdRef.current != null
      const isCategoryHighlighted = isAlertMarker
        && selectedAlertCategoryRef.current !== 'all'
        && element.dataset.alertCategory === selectedAlertCategoryRef.current

      element.classList.toggle('is-focused', isFocused)
      element.classList.toggle('is-category-highlighted', isCategoryHighlighted)
      element.classList.toggle('is-dimmed', isAlertMarker && hasFocusedMarker && !isFocused)
      element.style.zIndex = isFocused ? '1000' : ''
    })
  }

  const renderMarkers = (map, nextMarkers) => {
    const visibleMarkers = new Map()
    nextMarkers.forEach((marker, index) => {
      if (marker.kind === 'alert' && selectedAlertCategoryRef.current !== 'all'
        && (marker.category || 'other') !== selectedAlertCategoryRef.current) return
      const key = marker.id == null ? `${marker.kind || 'marker'}:${index}` : `${marker.kind || 'marker'}:${marker.id}`
      visibleMarkers.set(key, marker)
    })

    markerInstancesRef.current.forEach((entry, key) => {
      if (visibleMarkers.has(key)) {
        if (entry.removalTimer !== null) {
          window.clearTimeout(entry.removalTimer)
          entry.removalTimer = null
          entry.marker.getElement().classList.remove('is-exiting')
        }
        return
      }
      if (entry.removalTimer !== null) return
      const element = entry.marker.getElement()
      if (markerPreviewRef.current?.key === key) {
        markerPreviewRef.current.popup.remove()
        markerPreviewRef.current = null
      }
      element.classList.remove('is-entering')
      element.classList.add('is-exiting')
      entry.removalTimer = window.setTimeout(() => {
        if (markerInstancesRef.current.get(key) !== entry) return
        entry.marker.remove()
        markerInstancesRef.current.delete(key)
      }, 180)
    })

    visibleMarkers.forEach((marker, key) => {
      const signature = JSON.stringify(marker)
      const existingEntry = markerInstancesRef.current.get(key)
      if (existingEntry && existingEntry.signature === signature) return
      if (existingEntry) {
        if (markerPreviewRef.current?.key === key) {
          markerPreviewRef.current.popup.remove()
          markerPreviewRef.current = null
        }
        if (existingEntry.removalTimer !== null) window.clearTimeout(existingEntry.removalTimer)
        existingEntry.marker.remove()
        markerInstancesRef.current.delete(key)
      }

      const [lng, lat] = normalizeCoordinates(marker.position)
      const element = createMarkerElement(marker.color, marker.icon)
      element.classList.add('is-entering')
      const isAlertMarker = marker.kind === 'alert' && marker.id != null
      const isShelterHighlighted = marker.id != null && String(marker.id) === String(highlightMarkerIdRef.current)
      element.classList.toggle('is-center-marker', marker.kind === 'shelter')
      element.classList.toggle('is-closed-shelter', marker.kind === 'shelter' && marker.isClosed === true)
      element.classList.toggle('is-unverified-shelter', marker.kind === 'shelter' && marker.isUnverified === true)
      element.setAttribute('role', 'img')
      element.setAttribute('aria-label', marker.accessibilityLabel || marker.label || 'Map marker')
      element.title = marker.label || 'Map marker'
      if (marker.kind === 'shelter' && marker.preview) {
        element.removeAttribute('title')
        element.setAttribute('role', 'button')
        const closePreview = () => {
          window.clearTimeout(markerPreviewTimerRef.current)
          markerPreviewTimerRef.current = window.setTimeout(() => {
            if (markerPreviewRef.current?.key !== key) return
            if (document.activeElement === element || markerPreviewRef.current.popup.getElement()?.matches(':hover')) return
            markerPreviewRef.current.popup.remove()
            markerPreviewRef.current = null
            element.removeAttribute('aria-describedby')
          }, 120)
        }
        const showPreview = () => {
          window.clearTimeout(markerPreviewTimerRef.current)
          if (markerPreviewRef.current?.key === key) return
          markerPreviewRef.current?.element.removeAttribute('aria-describedby')
          markerPreviewRef.current?.popup.remove()
          const content = document.createElement('div')
          content.className = 'shelter-marker-preview'
          content.id = `shelter-marker-preview-${String(marker.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`
          content.setAttribute('role', 'tooltip')
          const images = document.createElement('div')
          images.className = 'shelter-marker-preview-images'
          for (const imageUrl of marker.preview.images || []) {
            try {
              const url = new URL(imageUrl, window.location.href)
              if (!['http:', 'https:'].includes(url.protocol)) continue
              const image = document.createElement('img')
              image.src = url.href
              image.alt = ''
              image.loading = 'lazy'
              image.addEventListener('error', () => image.remove())
              images.appendChild(image)
            } catch {
              continue
            }
          }
          if (images.childElementCount) content.appendChild(images)
          const title = document.createElement('strong')
          title.className = 'shelter-marker-preview-name'
          title.textContent = marker.label || 'Evacuation center'
          content.appendChild(title)
          for (const [className, value] of [['address', marker.preview.address], ['status', marker.preview.status], ['occupancy', marker.preview.occupancy], ['distance', marker.preview.distance]]) {
            const line = document.createElement('span')
            line.className = `shelter-marker-preview-${className}`
            line.textContent = value
            content.appendChild(line)
          }
          const preview = new maplibregl.Popup({ offset: 24, closeButton: false, closeOnClick: false, className: 'shelter-marker-preview-popup', maxWidth: '260px' })
            .setLngLat([lng, lat])
            .setDOMContent(content)
            .addTo(map)
          preview.getElement().addEventListener('mouseenter', () => window.clearTimeout(markerPreviewTimerRef.current))
          preview.getElement().addEventListener('mouseleave', closePreview)
          markerPreviewRef.current = { key, popup: preview, element }
          element.setAttribute('aria-describedby', content.id)
        }
        element.addEventListener('mouseenter', showPreview)
        element.addEventListener('mouseleave', closePreview)
        element.addEventListener('focus', showPreview)
        element.addEventListener('blur', closePreview)
        element.addEventListener('click', () => {
          window.clearTimeout(markerPreviewTimerRef.current)
          markerPreviewRef.current?.element.removeAttribute('aria-describedby')
          markerPreviewRef.current?.popup.remove()
          markerPreviewRef.current = null
        })
        element.addEventListener('keydown', (event) => {
          if (event.key === 'Escape') {
            window.clearTimeout(markerPreviewTimerRef.current)
            markerPreviewRef.current?.popup.remove()
            markerPreviewRef.current = null
            element.removeAttribute('aria-describedby')
          }
        })
      }
      if (marker.id != null) element.dataset.markerId = String(marker.id)
      if (isAlertMarker) {
        element.dataset.alertId = String(marker.id)
        element.dataset.alertCategory = marker.category || 'other'
      }
      element.classList.toggle('is-full-shelter', marker.kind === 'shelter' && marker.isFull === true)
      element.classList.toggle('is-alert-marker', isAlertMarker)
      element.classList.toggle('is-shelter-highlighted', isShelterHighlighted)
      if (onMarkerClickRef.current) {
        const openMarker = () => onMarkerClickRef.current?.(marker)
        const handleShelterKeyDown = (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            openMarker()
          }
        }
        element.addEventListener('click', openMarker)
        element.addEventListener('keydown', handleShelterKeyDown)
      }
      const popup = new maplibregl.Popup({ offset: 25, closeOnClick: false, closeOnMove: false, closeButton: true })
        .setHTML(formatPopupDetails(marker))
      popup.on('open', () => {
        enhancePopupCloseButton(popup)
        void enrichPopupLocation(popup, marker)
      })
      const markerInstance = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat([lng, lat])
        .setPopup(popup)
        .addTo(map)
      const entry = { marker: markerInstance, signature, removalTimer: null }
      markerInstancesRef.current.set(key, entry)
      void element.offsetWidth
      window.requestAnimationFrame(() => {
        if (markerInstancesRef.current.get(key) === entry) element.classList.remove('is-entering')
      })
    })
    updateAlertMarkerEmphasis()
  }

  const updateRoute = (map, nextRoute) => {
    routeRef.current = nextRoute
    const source = map.getSource('citizen-route')
    if (!source) return
    const routeData = normalizeRouteData(nextRoute)
    source.setData(routeData)
    const coordinates = getRouteCoordinates(nextRoute).map(([longitude, latitude]) => [Number(longitude), Number(latitude)])
    if (!coordinates.length) return
    const bounds = coordinates.reduce((currentBounds, coordinate) => currentBounds.extend(coordinate), new maplibregl.LngLatBounds(coordinates[0], coordinates[0]))
    map.fitBounds(bounds, { padding: 70, maxZoom: 15, duration: 700 })
  }

  // Handle pinned location updates
  useEffect(() => {
    if (mapRef.current) syncPinnedMarker(mapRef.current, pinnedLocation)
  }, [pinnedLocation])

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return

    let disposed = false
    let fallbackTimer = null

    const initializeMap = async () => {
      try {
        console.info('[RESQ map] Fetching style', {
          styleUrl: VECTOR_STYLE_URL,
          location: window.location.href,
          mode: import.meta.env.MODE,
        })
        const response = await fetch(VECTOR_STYLE_URL)
        if (!response.ok) throw new Error(`Style request failed with HTTP ${response.status}`)
        const style = improveMapLabelReadability(resolveDirectTileSources(await response.json()))
        if (disposed) return

        const map = new maplibregl.Map({
          container: mapContainerRef.current,
          style,
          center: normalizeCoordinates(centerRef.current),
          zoom: centerRef.current ? centerZoom : 13,
          transformRequest: (url, resourceType) => {
            const isVectorTile = resourceType === 'Tile' && url.includes('.pbf')
            return { url }
          },
        })
        mapRef.current = map
        if (accessibleMapLabel) map.getCanvas().setAttribute('aria-label', accessibleMapLabel)
        setMapReady(true)
        map.on('pitch', () => setMapPitch(Math.round(map.getPitch())))
        map.on('rotate', () => setMapBearing(Math.round((map.getBearing() + 360) % 360) % 360))
        map.on('pitchend', () => {
          const tilted = map.getPitch() > 0.5
          viewTargetRef.current = tilted
          setIs3DView(tilted)
        })

        let rasterFallbackShown = false
        const enableRasterFallback = (reason) => {
          if (rasterFallbackShown || !map.getLayer('resq-raster-fallback')) return
          rasterFallbackShown = true
          map.setLayoutProperty('resq-raster-fallback', 'visibility', 'visible')
          console.warn('[RESQ map] Enabling PNG fallback', { reason })
        }

        map.resize()

        // Handle Map Clicks
        map.on('click', (e) => {
          const target = e.originalEvent.target
          if (target instanceof Element && target.closest('.maplibregl-marker')) return

          const { lng, lat } = e.lngLat
          if (routeEditEnabledRef.current) {
            onRouteWaypointAddRef.current?.({ latitude: lat, longitude: lng })
            return
          }
          if (onMapClickRef.current) {
            onMapClickRef.current({
              latitude: lat,
              longitude: lng,
            })
          }
        })

        map.on('load', () => {
          if (fallbackTimer !== null) window.clearTimeout(fallbackTimer)
          map.resize()
          map.addSource('citizen-route', { type: 'geojson', data: normalizeRouteData(routeRef.current) })
          map.addLayer({
            id: 'citizen-route-line',
            type: 'line',
            source: 'citizen-route',
            paint: {
              'line-color': ['coalesce', ['get', 'route_color'], '#50a8ff'],
              'line-width': ['case', ['boolean', ['get', 'selected'], false], 6, 4],
              'line-opacity': ['case', ['boolean', ['get', 'selected'], false], 0.96, 0.55],
            },
          })
          map.addSource('resq-road-hazard-zones', {
            type: 'geojson',
            data: roadHazardZonesRef.current,
          })
          map.addLayer({
            id: 'resq-road-hazard-fill',
            type: 'fill',
            source: 'resq-road-hazard-zones',
            paint: {
              'fill-color': ['match', ['get', 'severity'], 'critical', '#b91c1c', 'high', '#ef4444', 'medium', '#f97316', '#fbbf24'],
              'fill-opacity': 0.23,
            },
          }, 'citizen-route-line')
          map.addLayer({
            id: 'resq-road-hazard-outline',
            type: 'line',
            source: 'resq-road-hazard-zones',
            paint: { 'line-color': '#ea580c', 'line-width': 2, 'line-opacity': 0.85 },
          }, 'citizen-route-line')
          map.addSource('resq-pending-road-hazards', {
            type: 'geojson',
            data: pendingRoadHazardZonesRef.current,
          })
          map.addLayer({
            id: 'resq-pending-road-hazard-fill',
            type: 'fill',
            source: 'resq-pending-road-hazards',
            paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.16 },
          }, 'citizen-route-line')
          map.addLayer({
            id: 'resq-pending-road-hazard-outline',
            type: 'line',
            source: 'resq-pending-road-hazards',
            paint: { 'line-color': '#f59e0b', 'line-width': 2, 'line-dasharray': [2, 2] },
          }, 'citizen-route-line')
          map.addSource('resq-hazard-layers', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          })
          const firstLabelLayer = map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id
          baseLabelPaintRef.current = map.getStyle().layers
            .filter((layer) => layer.type === 'symbol' && layer.layout?.['text-field'])
            .map((layer) => ({
              id: layer.id,
              color: map.getPaintProperty(layer.id, 'text-color'),
              haloColor: map.getPaintProperty(layer.id, 'text-halo-color'),
            }))
          map.addLayer({
            id: 'resq-basemap-dim',
            type: 'background',
            paint: { 'background-color': '#0b1220', 'background-opacity': 0 },
          }, firstLabelLayer)
          map.addLayer({
            id: 'resq-hazard-fill',
            type: 'fill',
            source: 'resq-hazard-layers',
            paint: {
              'fill-color': [
                'match',
                ['get', 'hazard_level'],
                'high', '#e94f59',
                'medium', '#f59045',
                'low', '#f7c948',
                '#94a3b8',
              ],
              'fill-opacity': 0.65,
            },
          }, firstLabelLayer)
          updateFloodBasemapTheme(map, darkFloodBasemapRef.current)
          updateHazardLayers(map, hazardLayersRef.current)
          map.moveLayer('resq-pending-road-hazard-fill')
          map.moveLayer('resq-pending-road-hazard-outline')
          map.moveLayer('resq-road-hazard-fill')
          map.moveLayer('resq-road-hazard-outline')
          map.moveLayer('citizen-route-line')
          renderMarkers(map, markersRef.current)
          syncPinnedMarker(map, pinnedLocationRef.current)
          syncDeviceMarker(map, devicePositionRef.current)
          if (routeRef.current) updateRoute(map, routeRef.current)
        })

        map.on('idle', () => {
          const vectorSourceLoaded = Object.entries(map.getStyle().sources || {})
            .some(([sourceId, source]) => source.type === 'vector' && map.isSourceLoaded(sourceId))
          if (!vectorSourceLoaded) enableRasterFallback('vector source is not loaded')
        })

        map.on('error', (event) => {
          const resourceUrl = event.error?.url || ''
          if (resourceUrl.includes('.pbf')) enableRasterFallback('PBF request failed')
        })

        map.on('webglcontextlost', (event) => console.error('[RESQ map] WebGL context lost', event))

        fallbackTimer = window.setTimeout(() => {
          const vectorSourceLoaded = Object.entries(map.getStyle().sources || {})
            .some(([sourceId, source]) => source.type === 'vector' && map.isSourceLoaded(sourceId))
          if (!vectorSourceLoaded) enableRasterFallback('vector source startup timeout')
        }, 5000)

        if (trackDeviceLocation && 'geolocation' in navigator) {
          watchIdRef.current = navigator.geolocation.watchPosition(
            (position) => {
              const lng = position.coords.longitude
              const lat = position.coords.latitude
              devicePositionRef.current = [lng, lat]
              if (!mapRef.current?.isStyleLoaded()) return
              syncDeviceMarker(mapRef.current, devicePositionRef.current)

              if (!hasCenteredOnDeviceRef.current) {
                if (!centerRef.current) {
                  mapRef.current.flyTo({ center: [lng, lat], zoom: 14, speed: 0.7 })
                }
                hasCenteredOnDeviceRef.current = true
              }
            },
            (error) => console.warn('Geolocation watch failed:', error.message),
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
          )
        }
      } catch (error) {
        console.error('[RESQ map] Map initialization failed', error)
      }
    }

    initializeMap()

    return () => {
      disposed = true
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer)
      if (locationMessageTimeoutRef.current !== null) window.clearTimeout(locationMessageTimeoutRef.current)
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current)
      }
      deviceMarkerRef.current?.remove()
      pinnedMarkerRef.current?.remove()
      markerInstancesRef.current.forEach(({ marker, removalTimer }) => {
        if (removalTimer !== null) window.clearTimeout(removalTimer)
        marker.remove()
      })
      markerInstancesRef.current.clear()
      window.clearTimeout(markerPreviewTimerRef.current)
      markerPreviewRef.current?.popup.remove()
      markerPreviewRef.current = null
      mapRef.current?.remove()
      mapRef.current = null
    }
  }, [trackDeviceLocation])

  useEffect(() => {
    if (!mapContainerRef.current || typeof ResizeObserver === 'undefined') return undefined

    const observer = new ResizeObserver(() => {
      if (mapRef.current) {
        mapRef.current.resize()
      }
    })
    observer.observe(mapContainerRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    markersRef.current = markers
    if (mapRef.current) renderMarkers(mapRef.current, markers)
  }, [markersSignature])

  useEffect(() => {
    focusMarkerIdRef.current = focusMarkerId
    updateAlertMarkerEmphasis()
  }, [focusMarkerId])

  useEffect(() => {
    selectedAlertCategoryRef.current = selectedAlertCategory
    if (mapRef.current) renderMarkers(mapRef.current, markersRef.current)
  }, [selectedAlertCategory])

  useEffect(() => {
    highlightMarkerIdRef.current = highlightMarkerId
    markerInstancesRef.current.forEach(({ marker }) => {
      const element = marker.getElement()
      const isHighlighted = element.dataset.markerId === String(highlightMarkerId)
      element.classList.remove('is-shelter-highlighted')
      if (isHighlighted) {
        void element.offsetWidth
        element.classList.add('is-shelter-highlighted')
      }
    })
  }, [highlightMarkerId])

  useEffect(() => {
    centerRef.current = center
    if (centerRef.current && mapRef.current) {
      const selectedCenterOffset = highlightMarkerId != null
        && window.matchMedia('(max-width: 768px)').matches
        ? [0, -Math.round(mapRef.current.getContainer().clientHeight * 0.22)]
        : [0, 0]
      mapRef.current.flyTo({
        center: normalizeCoordinates(centerRef.current),
        zoom: focusMarkerId == null ? centerZoom : 16,
        offset: selectedCenterOffset,
        speed: 0.7,
      })
    }
  }, [centerSignature, centerRequestKey, centerZoom, focusMarkerId, highlightMarkerId])

  useEffect(() => {
    if (mapRef.current?.isStyleLoaded() && mapRef.current.getSource('citizen-route')) {
      updateRoute(mapRef.current, route)
    } else {
      routeRef.current = route
    }
  }, [route])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return undefined

    routeWaypointMarkersRef.current.forEach((marker) => marker.remove())
    routeWaypointMarkersRef.current = []
    if (!routeEditEnabled) return undefined

    routeWaypoints.forEach((waypoint, index) => {
      const handle = document.createElement('button')
      handle.type = 'button'
      handle.className = 'route-waypoint-handle'
      handle.setAttribute('aria-label', `Route waypoint ${index + 1}; drag to reroute`)
      handle.title = `Drag waypoint ${index + 1} to reroute`
      const marker = new maplibregl.Marker({ element: handle, anchor: 'center', draggable: true })
        .setLngLat([waypoint.longitude, waypoint.latitude])
        .addTo(map)
      marker.on('dragend', () => {
        const { lng, lat } = marker.getLngLat()
        onRouteWaypointMoveRef.current?.(index, { latitude: lat, longitude: lng })
      })
      routeWaypointMarkersRef.current.push(marker)
    })

    return () => {
      routeWaypointMarkersRef.current.forEach((marker) => marker.remove())
      routeWaypointMarkersRef.current = []
    }
  }, [mapReady, routeEditEnabled, routeWaypointsSignature])

  useEffect(() => {
    hazardLayersRef.current = hazardLayers
    if (mapRef.current?.isStyleLoaded()) updateHazardLayers(mapRef.current, hazardLayers)
  }, [hazardLayersSignature])

  useEffect(() => {
    roadHazardZonesRef.current = roadHazardZones
    mapRef.current?.getSource('resq-road-hazard-zones')?.setData(roadHazardZones)
  }, [roadHazardZonesSignature])

  useEffect(() => {
    pendingRoadHazardZonesRef.current = pendingRoadHazardZones
    mapRef.current?.getSource('resq-pending-road-hazards')?.setData(pendingRoadHazardZones)
  }, [pendingRoadHazardZonesSignature])

  return (
    <div className="map-container" style={{ height: '100%', width: '100%', position: 'relative' }}>
      <div ref={mapContainerRef} style={{ height: '100%', width: '100%' }} />
      <div className="citizen-map-actions" onClickCapture={(event) => {
        const summary = event.target.closest('summary')
        const selected = summary?.parentElement
        if (!selected?.matches('.citizen-camera-controls, .citizen-map-layer-controls') || selected.open) return
        event.currentTarget.querySelectorAll('.citizen-camera-controls[open], .citizen-map-layer-controls[open]').forEach((control) => {
          if (control !== selected) control.open = false
        })
      }}>
        {locationMessage && <span className="citizen-location-message" role="status">{locationMessage}</span>}
        <button
          type="button"
          ref={locationButtonRef}
          className="citizen-my-location"
          onClick={handleMyLocation}
          aria-label="My location: center map on your current position"
          aria-busy={isLocating}
          disabled={isLocating}
          title="My location (L when map is focused)"
        >
          <LocateFixed size={19} aria-hidden="true" />
          <span>{isLocating ? 'Locating…' : 'My location'}</span>
        </button>
        {enableViewToggle && (
          <button
            type="button"
            className="citizen-my-location citizen-map-view-toggle"
            onClick={toggleMapView}
            aria-label="3D map view"
            aria-pressed={is3DView}
            disabled={!mapReady}
            title="Toggle 3D map view (V when map is focused)"
          >
            <b className="citizen-map-view-icon" aria-hidden="true">{is3DView ? '3D' : '2D'}</b>
          </button>
        )}
        {enableViewToggle && (
          <details className="citizen-camera-controls">
            <summary aria-label={`Map angle and orientation, bearing ${mapBearing} degrees`} title="Map angle and orientation">
              <span className="citizen-compass" style={{ transform: `rotate(${-mapBearing}deg)` }} aria-hidden="true">
                <span className="compass-north">N</span>
                <span className="compass-east">E</span>
                <span className="compass-south">S</span>
                <span className="compass-west">W</span>
              </span>
            </summary>
            <div className="citizen-camera-panel">
              <label htmlFor="citizen-map-pitch">Map angle <output>{mapPitch}°</output></label>
              <input id="citizen-map-pitch" type="range" min="0" max="60" step="1" value={mapPitch} disabled={!mapReady} aria-valuetext={`${mapPitch} degrees`} onChange={(event) => mapRef.current?.setPitch(Number(event.target.value))} />
              <label htmlFor="citizen-map-bearing">Orientation <output>{mapBearing}°</output></label>
              <input id="citizen-map-bearing" type="range" min="0" max="359" step="1" value={mapBearing} disabled={!mapReady} aria-valuetext={`${mapBearing} degrees clockwise from north`} onChange={(event) => mapRef.current?.setBearing(Number(event.target.value))} />
              <button type="button" disabled={!mapReady} onClick={resetMapNorth}>Reset north</button>
              <p className="citizen-camera-shortcuts">On the map, use Shift + arrow keys to rotate or tilt, and N to reset north.</p>
            </div>
          </details>
        )}
        <VoiceCommandButton currentLocation={voiceLocation} onAction={onVoiceCommandAction} />
        {children}
      </div>
      <div className="map-source-credit" aria-label="Hazard data attribution">
        Hazard data: <a href={NOAH_DATASET_URL} target="_blank" rel="noreferrer" title="University of the Philippines Nationwide Operational Assessment of Hazards">UP NOAH</a>
      </div>
    </div>
  )
}

export default MapContainer
