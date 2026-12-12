const EARTH_RADIUS_METERS = 6371008.8

export const routeLengthMeters = (coordinates) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return 0

  return coordinates.slice(1).reduce((total, point, index) => {
    const [longitude1, latitude1] = coordinates[index]
    const [longitude2, latitude2] = point
    const latitudeDelta = (latitude2 - latitude1) * Math.PI / 180
    const longitudeDelta = (longitude2 - longitude1) * Math.PI / 180
    const haversine = Math.sin(latitudeDelta / 2) ** 2
      + Math.cos(latitude1 * Math.PI / 180)
      * Math.cos(latitude2 * Math.PI / 180)
      * Math.sin(longitudeDelta / 2) ** 2
    return total + EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  }, 0)
}

export const formatNoahRouteWarning = (overlap, routeDescription = 'selected route') => {
  if (!overlap?.intersects) return null
  const categories = [...new Set((overlap.hazardLevels || [])
    .map((level) => String(level).toLowerCase())
    .filter((level) => ['low', 'medium', 'high'].includes(level)))]
  if (!categories.length) {
    return `The ${routeDescription} intersects the UP NOAH 100-year flood map, but the hazard category is unavailable. Review or adjust the route before travel.`
  }
  const categoryText = categories.length === 1
    ? categories[0]
    : `${categories.slice(0, -1).join(', ')} and ${categories[categories.length - 1]}`
  const categoryWord = categories.length === 1 ? 'category' : 'categories'
  return `The ${routeDescription} intersects UP NOAH 100-year flood areas in the ${categoryText} hazard ${categoryWord}. Review or adjust the route before travel.`
}

const pointOnSegment = ([x, y], [x1, y1], [x2, y2]) => {
  const cross = (x - x1) * (y2 - y1) - (y - y1) * (x2 - x1)
  if (Math.abs(cross) > 1e-10) return false
  return x >= Math.min(x1, x2) - 1e-10 && x <= Math.max(x1, x2) + 1e-10
    && y >= Math.min(y1, y2) - 1e-10 && y <= Math.max(y1, y2) + 1e-10
}

const segmentsIntersect = (firstStart, firstEnd, secondStart, secondEnd) => {
  const orientation = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const first = orientation(firstStart, firstEnd, secondStart)
  const second = orientation(firstStart, firstEnd, secondEnd)
  const third = orientation(secondStart, secondEnd, firstStart)
  const fourth = orientation(secondStart, secondEnd, firstEnd)

  if (((first > 0 && second < 0) || (first < 0 && second > 0))
    && ((third > 0 && fourth < 0) || (third < 0 && fourth > 0))) return true
  return (Math.abs(first) <= 1e-10 && pointOnSegment(secondStart, firstStart, firstEnd))
    || (Math.abs(second) <= 1e-10 && pointOnSegment(secondEnd, firstStart, firstEnd))
    || (Math.abs(third) <= 1e-10 && pointOnSegment(firstStart, secondStart, secondEnd))
    || (Math.abs(fourth) <= 1e-10 && pointOnSegment(firstEnd, secondStart, secondEnd))
}

const pointInRing = ([longitude, latitude], ring) => {
  let inside = false
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const [currentLongitude, currentLatitude] = ring[index]
    const [previousLongitude, previousLatitude] = ring[previous]
    const crossesLatitude = (currentLatitude > latitude) !== (previousLatitude > latitude)
    if (crossesLatitude
      && longitude < ((previousLongitude - currentLongitude) * (latitude - currentLatitude))
        / (previousLatitude - currentLatitude) + currentLongitude) {
      inside = !inside
    }
  }
  return inside
}

const ringBounds = (ring) => ring.reduce((bounds, [longitude, latitude]) => ({
  minLongitude: Math.min(bounds.minLongitude, longitude),
  maxLongitude: Math.max(bounds.maxLongitude, longitude),
  minLatitude: Math.min(bounds.minLatitude, latitude),
  maxLatitude: Math.max(bounds.maxLatitude, latitude),
}), {
  minLongitude: Infinity,
  maxLongitude: -Infinity,
  minLatitude: Infinity,
  maxLatitude: -Infinity,
})

const boundsOverlap = (first, second) => first.minLongitude <= second.maxLongitude
  && first.maxLongitude >= second.minLongitude
  && first.minLatitude <= second.maxLatitude
  && first.maxLatitude >= second.minLatitude

const lineIntersectsPolygon = (line, rings, lineBounds) => {
  if (!Array.isArray(rings) || !rings.length) return false
  const bounds = rings.map(ringBounds)
  if (!boundsOverlap(lineBounds, bounds[0])) return false

  const pointInsidePolygon = (point) => pointInRing(point, rings[0])
    && !rings.slice(1).some((ring) => pointInRing(point, ring))
  if (line.some(pointInsidePolygon)) return true

  return line.slice(1).some((end, index) => {
    const start = line[index]
    return rings.some((ring, ringIndex) => {
      if (!boundsOverlap({
        minLongitude: Math.min(start[0], end[0]),
        maxLongitude: Math.max(start[0], end[0]),
        minLatitude: Math.min(start[1], end[1]),
        maxLatitude: Math.max(start[1], end[1]),
      }, bounds[ringIndex])) return false

      return ring.slice(1).some((point, edgeIndex) =>
        segmentsIntersect(start, end, ring[edgeIndex], point))
    })
  })
}

export const getNoahRouteOverlap = (coordinates, features = []) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return { intersects: false, ids: [], hazardLevels: [] }
  }

  const routeBounds = ringBounds(coordinates)
  const overlappingIds = new Set()
  const hazardLevels = new Set()
  let intersects = false
  for (const feature of features) {
    const geometry = feature?.geometry || feature
    if (!geometry?.coordinates) continue
    const polygons = geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : []
    if (polygons.some((polygon) => lineIntersectsPolygon(coordinates, polygon, routeBounds))) {
      intersects = true
      const id = feature?.properties?.source_grid_id ?? feature?.id
      if (id !== undefined && id !== null) overlappingIds.add(String(id))
      const hazardLevel = String(feature?.properties?.hazard_level || '').toLowerCase()
      if (['low', 'medium', 'high'].includes(hazardLevel)) hazardLevels.add(hazardLevel)
    }
  }
  return { intersects, ids: [...overlappingIds], hazardLevels: [...hazardLevels] }
}
