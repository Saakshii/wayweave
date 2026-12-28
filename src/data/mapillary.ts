const MAX_PANORAMA_DISTANCE_METERS = 50

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = Math.PI / 180
  const deltaLat = (lat2 - lat1) * radians
  const deltaLon = (lon2 - lon1) * radians
  const value = Math.sin(deltaLat / 2) ** 2
    + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(deltaLon / 2) ** 2
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))
}

export async function findNearbyPanorama(
  latitude: number,
  longitude: number,
  accessToken: string,
): Promise<{ id: string; distanceMeters: number } | undefined> {
  const params = new URLSearchParams({
    fields: 'id,is_pano,geometry',
    lat: String(latitude),
    lng: String(longitude),
    radius: '50',
    limit: '50',
  })
  const response = await fetch(`https://graph.mapillary.com/images?${params}`, {
    headers: { Authorization: `OAuth ${accessToken}` },
  })
  if (!response.ok) throw new Error(`Mapillary panorama search failed (${response.status}).`)

  const payload = await response.json() as {
    data?: Array<{
      id?: string
      is_pano?: boolean
      geometry?: { coordinates?: [number, number] }
    }>
  }
  const candidates = (payload.data ?? [])
    .map((image) => {
      const coordinates = image.geometry?.coordinates
      if (!image.is_pano || !image.id || !coordinates || coordinates.length !== 2) return undefined
      return {
        id: image.id,
        distanceMeters: distanceMeters(latitude, longitude, coordinates[1], coordinates[0]),
      }
    })
    .filter((image): image is { id: string; distanceMeters: number } =>
      image !== undefined && Number.isFinite(image.distanceMeters))
    .sort((left, right) => left.distanceMeters - right.distanceMeters)
  const nearest = candidates[0]
  return nearest && nearest.distanceMeters <= MAX_PANORAMA_DISTANCE_METERS ? nearest : undefined
}
