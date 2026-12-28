import { useEffect, useRef, useState } from 'react'
import { Language as MapTilerLanguage, LngLatBounds, Map as MapTilerMap, MapStyle, Marker, NavigationControl, Popup } from '@maptiler/sdk'
import type { Activity } from '../data/demo'
import { findPlacePhoto } from '../data/placePhoto'
import type { Language } from '../i18n'

type TripMapProps = {
  apiKey: string
  language: Language
  center: [number, number]
  fitPoints: [number, number][]
  activities: Activity[]
  selectedActivityId: string
  destinationName: string
  isSavedTrip: boolean
  onSelectActivity: (id: string) => void
  t: (text: string) => string
}

const mapLanguages: Record<Language, (typeof MapTilerLanguage)[keyof typeof MapTilerLanguage]> = {
  en: MapTilerLanguage.ENGLISH,
  hi: MapTilerLanguage.HINDI,
  ja: MapTilerLanguage.JAPANESE,
  es: MapTilerLanguage.SPANISH,
  fr: MapTilerLanguage.FRENCH,
}

function makePopupContent(activity: Activity, isSavedTrip: boolean, t: (text: string) => string, photoUrl = activity.image) {
  const content = document.createElement('div')
  const title = document.createElement('strong')
  title.textContent = t(activity.title)
  content.append(title, document.createElement('br'))

  const place = document.createElement('span')
  place.textContent = activity.place.split(' · ').map((part) => t(part)).join(' · ')
  content.append(place, document.createElement('br'))

  const source = document.createElement('small')
  source.textContent = isSavedTrip ? t('OpenStreetMap place') : t('Demo location')
  content.append(source)

  if (photoUrl) {
    const image = document.createElement('img')
    image.className = 'map-popup-image'
    image.src = photoUrl
    image.alt = ''
    content.append(image)
  }
  return content
}

export default function TripMap({
  apiKey,
  language,
  center,
  fitPoints,
  activities,
  selectedActivityId,
  destinationName,
  isSavedTrip,
  onSelectActivity,
  t,
}: TripMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapTilerMap | null>(null)
  const markersRef = useRef<Marker[]>([])
  const routeDataRef = useRef<GeoJSON.Feature<GeoJSON.LineString> | null>(null)
  const [mapError, setMapError] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = new MapTilerMap({
      container,
      apiKey,
      style: MapStyle.STREETS,
      language: mapLanguages[language],
      center: [center[1], center[0]],
      zoom: 12,
      navigationControl: false,
      attributionControl: { compact: 'auto' },
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.on('error', () => setMapError(true))
    map.on('load', () => {
      map.setLanguage(mapLanguages[language])
      setMapError(false)
      map.addSource('wayweave-route', {
        type: 'geojson',
        data: routeDataRef.current ?? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } },
      })
      map.addLayer({
        id: 'wayweave-route-line',
        type: 'line',
        source: 'wayweave-route',
        paint: { 'line-color': '#e16c54', 'line-width': 4, 'line-opacity': 0.9, 'line-dasharray': [2, 2] },
      })
    })
    mapRef.current = map

    return () => {
      markersRef.current.forEach((marker) => marker.remove())
      markersRef.current = []
      map.remove()
      mapRef.current = null
    }
  }, [apiKey])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const applyLanguage = () => map.setLanguage(mapLanguages[language])
    if (map.isStyleLoaded()) applyLanguage()
    else map.once('load', applyLanguage)
    return () => {
      map.off('load', applyLanguage)
    }
  }, [language])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const coordinates = !isSavedTrip && activities.length > 1
      ? activities.map((activity) => [activity.lng, activity.lat] as [number, number])
      : []
    routeDataRef.current = coordinates.length > 1
      ? {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates },
        }
      : null
    const routeSource = map.getSource('wayweave-route') as GeoJSONSource | undefined
    routeSource?.setData(routeDataRef.current ?? {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: [] },
    })
  }, [activities, isSavedTrip])

  useEffect(() => {
    const map = mapRef.current
    if (!map || fitPoints.length === 0) return

    const bounds = new LngLatBounds()
    fitPoints.forEach(([lat, lon]) => bounds.extend([lon, lat]))
    map.fitBounds(bounds, { padding: 45, maxZoom: 13, duration: 0 })
  }, [fitPoints])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markersRef.current.forEach((marker) => marker.remove())
    markersRef.current = []

    if (isSavedTrip) {
      const destinationElement = document.createElement('div')
      destinationElement.className = 'destination-marker'
      destinationElement.textContent = 'W'
      destinationElement.setAttribute('aria-label', destinationName)
      markersRef.current.push(
        new Marker({ element: destinationElement, anchor: 'center' })
          .setLngLat([center[1], center[0]])
          .setPopup(new Popup({ offset: 22 }).setHTML(
            `<strong>${escapeHtml(destinationName)}</strong><br>${escapeHtml(t('Trip destination'))} · OpenStreetMap`,
          ))
          .addTo(map),
      )
    }

    for (const activity of activities) {
      const markerElement = document.createElement('button')
      markerElement.type = 'button'
      markerElement.className = 'way-marker'
      markerElement.setAttribute('aria-label', t(activity.title))
      markerElement.setAttribute('aria-pressed', String(activity.id === selectedActivityId))
      markerElement.append(document.createElement('span'))
      markerElement.addEventListener('click', () => onSelectActivity(activity.id))
      let photo = activity.image
      let photoLookupStarted = false
      const marker = new Marker({ element: markerElement, anchor: 'center' })
        .setLngLat([activity.lng, activity.lat])
        .setPopup(new Popup({ offset: 22 }).setDOMContent(makePopupContent(activity, isSavedTrip, t, photo)))
        .addTo(map)
      markerElement.addEventListener('mouseenter', () => {
        onSelectActivity(activity.id)
        if (!marker.getPopup()?.isOpen()) marker.togglePopup()
        if (!photo && !photoLookupStarted) {
          photoLookupStarted = true
          void findPlacePhoto(activity.knownTitles ?? [activity.title]).then((foundPhoto) => {
            if (!foundPhoto) return
            photo = foundPhoto
            marker.getPopup()?.setDOMContent(makePopupContent(activity, isSavedTrip, t, photo))
          }).catch((error: unknown) => console.error('Could not load map place photo:', error))
        }
      })
      markerElement.addEventListener('mouseleave', () => {
        if (marker.getPopup()?.isOpen()) marker.togglePopup()
      })
      markersRef.current.push(marker)
    }
  }, [activities, center, destinationName, isSavedTrip, onSelectActivity, selectedActivityId, t])

  return (
    <div className="maptiler-map-container">
      <div ref={containerRef} className="trip-map-canvas" />
      {mapError && <div className="map-language-notice" role="alert">{t('The map could not load. Check your MapTiler key and connection.')}</div>}
    </div>
  )
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character)
}

type GeoJSONSource = {
  setData(data: GeoJSON.Feature<GeoJSON.LineString> | GeoJSON.FeatureCollection): void
}
