/**
 * Validates and parses a numeric coordinate within [minimum, maximum].
 * Rejects null, undefined, empty/whitespace strings, booleans, objects, NaN, and Infinity.
 */
export function parseCoordinate(value, minimum, maximum) {
  if (value === null || value === undefined) return null
  if (typeof value === 'boolean' || typeof value === 'object') return null
  if (typeof value === 'string' && value.trim() === '') return null

  const coordinate = Number(value)
  if (!Number.isFinite(coordinate) || coordinate < minimum || coordinate > maximum) {
    return null
  }
  return coordinate
}

export function isValidCoordinate(lat, lng) {
  return parseCoordinate(lat, -90, 90) !== null && parseCoordinate(lng, -180, 180) !== null
}

export function getValidCoordinates(source) {
  if (!source || typeof source !== 'object') return null
  const lat = parseCoordinate(source.lat ?? source.latitude, -90, 90)
  const lng = parseCoordinate(source.lng ?? source.longitude, -180, 180)
  if (lat === null || lng === null) return null
  return { lat, lng }
}

/**
 * Builds a Google Maps driving directions URL.
 * Uses origin + destination when a valid origin is provided, or destination-only otherwise.
 */
export function buildDirectionsUrl(origin, destination) {
  const validDestination = getValidCoordinates(destination)
  if (!validDestination) return null

  const validOrigin = getValidCoordinates(origin)
  const params = new URLSearchParams({
    api: '1',
    ...(validOrigin ? { origin: `${validOrigin.lat},${validOrigin.lng}` } : {}),
    destination: `${validDestination.lat},${validDestination.lng}`,
    travelmode: 'driving',
  })

  // Keep coordinate commas unencoded for clean Google Maps intent/deep-link compatibility.
  return `https://www.google.com/maps/dir/?${params.toString().replace(/%2C/g, ',')}`
}
