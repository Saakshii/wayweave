import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react'
import { useParams } from 'react-router-dom'
import { Circle, Globe2, Map as MapIcon, MapPin, Pencil, Plus, RefreshCw, RotateCcw, RotateCw, Route, SlidersHorizontal, Trash2, Users, X, ZoomIn, ZoomOut } from 'lucide-react'
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import { DndContext, DragEndEvent, closestCenter } from '@dnd-kit/core'
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Activity, DayPlan, demoDays, getSavedTrip, PlannedTrip, saveTrip } from '../data/demo'
import { findNearbyPanorama } from '../data/mapillary'
import { findPlacePhoto } from '../data/placePhoto'
import { useI18n } from '../i18n'

const TripMap = lazy(() => import('../components/TripMap'))

const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'
const mapTilerKey = import.meta.env.VITE_MAPTILER_KEY?.trim()
const mapillaryToken = import.meta.env.VITE_MAPILLARY_TOKEN?.trim()

type PlaceSearchResult = {
  id?: string
  name_variants?: string[]
  name: string
  display_name: string
  lat: number
  lon: number
  category: string
  distance_km: number
  original_name?: string | null
  localized_names?: Record<string, string>
  image_url?: string | null
  image_source?: string | null
}

const PLACE_SEARCH_RADIUS_KM = 25

function distanceBetweenKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = Math.PI / 180
  const deltaLat = (lat2 - lat1) * radians
  const deltaLon = (lon2 - lon1) * radians
  const haversine = Math.sin(deltaLat / 2) ** 2
    + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(deltaLon / 2) ** 2
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
}

function fallbackPlaceScore(category: string) {
  const value = category.toLowerCase()
  if (/attraction/.test(value)) return 35
  if (/museum|viewpoint|zoo/.test(value)) return 22
  if (/monument|memorial|archaeological|castle|fort|ruins|historic|temple/.test(value)) return 28
  if (/park|garden|nature reserve/.test(value)) return 14
  if (/place of worship/.test(value)) return 12
  return 0
}

function formatDistance(distanceKm: number) {
  return distanceKm < 1
    ? `${Math.round(distanceKm * 1000)} m away`
    : `${distanceKm.toFixed(1)} km away`
}

const markerIcon = L.divIcon({
  className: 'way-marker',
  html: '<span></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
})

const destinationIcon = L.divIcon({
  className: 'destination-marker',
  html: '<span>W</span>',
  iconSize: [36, 36],
  iconAnchor: [18, 18],
})

function FitMap({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [45, 45], maxZoom: 13 })
  }, [map, points])
  return null
}

function ActivityCard({
  activity,
  selected,
  destinationDistanceKm,
  onSelect,
  onEdit,
  onViewImage,
  onViewPanorama,
  onRemove,
}: {
  activity: Activity
  selected: boolean
  destinationDistanceKm?: number
  onSelect: () => void
  onEdit: () => void
  onViewImage: (image: string) => void
  onViewPanorama: (image?: string) => void
  onRemove: () => void
}) {
  const { t } = useI18n()
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: activity.id, disabled: activity.locked })
  const [photo, setPhoto] = useState(activity.image)
  const [photoLookupStarted, setPhotoLookupStarted] = useState(false)
  const [photoHovered, setPhotoHovered] = useState(false)
  const style = { transform: CSS.Transform.toString(transform), transition }
  const loadPhoto = useCallback(async () => {
    if (photo || photoLookupStarted) return
    setPhotoLookupStarted(true)
    try {
      setPhoto(await findPlacePhoto(activity.knownTitles ?? [activity.title]))
    } catch (error) {
      console.error('Could not load place photo:', error)
      setPhoto(undefined)
    }
  }, [activity.image, activity.knownTitles, activity.title, photo, photoLookupStarted])
  useEffect(() => { void loadPhoto() }, [loadPhoto])
  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`activity-card ${selected ? 'selected' : ''} ${activity.optional ? 'optional-activity' : ''}`}
      onClick={onSelect}
      onMouseEnter={() => { setPhotoHovered(true); void loadPhoto() }}
      onMouseLeave={() => setPhotoHovered(false)}
    >
      <button className="drag-handle" {...attributes} {...listeners} aria-label={`${t('Drag')} ${t(activity.title)}`} disabled={activity.locked}>⠿</button>
      {photo
        ? <button className="activity-photo" type="button" aria-label={`${t('View photo of')} ${t(activity.title)}`} onClick={(event) => { event.stopPropagation(); onViewImage(photo) }}>
            <img src={photo} alt="" />
          </button>
        : <div className={`activity-placeholder ${activity.kind.toLowerCase()}`}><MapPin size={20} /></div>}
      {photoHovered && photo && <div className="activity-hover-preview" aria-hidden="true"><img src={photo} alt="" /><span>{t(activity.title)}</span></div>}
      <div className="activity-info">
        <div className="activity-time">{t(activity.time)}<span>{t(activity.duration)}</span></div>
        <h3>{t(activity.title)}</h3>
        <p>{activity.place.split(' · ').map((part) => t(part)).join(' · ')}</p>
        {destinationDistanceKm !== undefined && destinationDistanceKm > PLACE_SEARCH_RADIUS_KM && (
          <p className="activity-distance-warning" role="note">
            {formatDistance(destinationDistanceKm)} {t('from trip destination')}
          </p>
        )}
        <div className="activity-meta">
          <span>{t(activity.kind)}</span>
          {activity.highlight && <span className="highlight-badge">{t(activity.highlight)}</span>}
          {activity.optional && <span className="optional-badge">{t('Optional stop')}</span>}
          {activity.locked && <span>{t('Locked')}</span>}
        </div>
      </div>
      <div className="activity-actions">
        <button
          className="icon-button"
          aria-label={`${t('Edit')} ${t(activity.title)}`}
          disabled={activity.locked}
          onClick={(event) => { event.stopPropagation(); onEdit() }}
        >
          <Pencil size={15} />
        </button>
        <button
          className="icon-button"
          aria-label={`${t('Explore 360° view')} ${t(activity.title)}`}
          onClick={(event) => { event.stopPropagation(); onViewPanorama(photo) }}
        >
          <Globe2 size={16} />
        </button>
        <button
          className="icon-button"
          aria-label={`${t('Remove')} ${t(activity.title)}`}
          disabled={activity.locked}
          onClick={(event) => { event.stopPropagation(); onRemove() }}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </article>
  )
}

function activityKind(category: string): Activity['kind'] {
  const value = category.toLowerCase()
  if (/restaurant|cafe|market/.test(value)) return 'Food'
  if (/park|garden|nature|viewpoint/.test(value)) return 'Nature'
  if (/museum|historic|attraction|worship|gallery|artwork/.test(value)) return 'Culture'
  return 'Place'
}

function scheduleForPace(pace: DayPlan['intensity']) {
  return {
    Relaxed: { capacity: 2, slots: ['10:00', '15:00'] },
    Balanced: { capacity: 3, slots: ['09:00', '12:30', '16:00'] },
    Busy: { capacity: 4, slots: ['08:00', '10:30', '13:30', '16:00'] },
  }[pace]
}

function scheduleActivities(activities: Activity[], pace: DayPlan['intensity']): Activity[] {
  const schedule = scheduleForPace(pace)
  return activities.map((activity, index) => {
    const optional = index >= schedule.capacity
    return {
      ...activity,
      optional,
      time: optional ? 'Optional' : schedule.slots[index] ?? 'Flexible',
    }
  })
}

function applyPaceToDays(days: DayPlan[], pace: DayPlan['intensity']): DayPlan[] {
  return days.map((day) => ({
    ...day,
    intensity: pace,
    activities: scheduleActivities(day.activities, pace),
  }))
}

function updateSavedTrip(trip: PlannedTrip | undefined, updates: Partial<PlannedTrip>) {
  if (trip) saveTrip({ ...trip, ...updates })
}

export default function WorkspacePage() {
  const { tripId } = useParams()
  const { t, language } = useI18n()
  const savedTrip = useMemo(() => tripId ? getSavedTrip(tripId) : undefined, [tripId])
  const [dayId, setDayId] = useState(() => savedTrip?.days[0]?.id ?? demoDays[0].id)
  const [selectedId, setSelectedId] = useState(() => savedTrip?.days[0]?.activities[0]?.id ?? demoDays[0].activities[0].id)
  const [days, setDays] = useState<DayPlan[]>(() => savedTrip?.days ?? demoDays)
  const [travellers, setTravellers] = useState(savedTrip?.travellers ?? 3)
  const [partyOpen, setPartyOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null)
  const [imagePreview, setImagePreview] = useState<Activity | null>(null)
  const [panorama, setPanorama] = useState<{ id: string; distanceMeters: number } | null>(null)
  const [panoramaBusy, setPanoramaBusy] = useState(false)
  const [panoramaError, setPanoramaError] = useState('')
  const [photoView, setPhotoView] = useState({ scale: 1, rotation: 0, x: 0, y: 0 })
  const photoDrag = useRef<{ startX: number; startY: number; x: number; y: number } | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editPlace, setEditPlace] = useState('')
  const [editTime, setEditTime] = useState('')
  const [editDuration, setEditDuration] = useState('')
  const [showAddPlace, setShowAddPlace] = useState(false)
  const [placeQuery, setPlaceQuery] = useState('')
  const [placeResults, setPlaceResults] = useState<PlaceSearchResult[]>([])
  const [placeBusy, setPlaceBusy] = useState(false)
  const [placeError, setPlaceError] = useState('')
  const [nearbySuggestions, setNearbySuggestions] = useState<PlaceSearchResult[]>([])
  const [suggestionsBusy, setSuggestionsBusy] = useState(false)
  const [suggestionsError, setSuggestionsError] = useState('')
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    setPhotoView({ scale: 1, rotation: 0, x: 0, y: 0 })
    setPanorama(null)
    setPanoramaError('')
  }, [imagePreview?.id])

  const loadPanorama = async () => {
    if (!imagePreview) return
    if (!mapillaryToken) {
      setPanoramaError(t('Add VITE_MAPILLARY_TOKEN to .env to enable 360° views.'))
      return
    }
    setPanoramaBusy(true)
    setPanoramaError('')
    try {
      const match = await findNearbyPanorama(imagePreview.lat, imagePreview.lng, mapillaryToken)
      if (match) setPanorama(match)
      else setPanoramaError(t('No 360° panorama was found within 50 meters of this place.'))
    } catch (error) {
      console.error('Could not load Mapillary panorama:', error)
      setPanoramaError(t('Could not load Mapillary 360° view. Check your token and connection.'))
    } finally {
      setPanoramaBusy(false)
    }
  }

  const startPhotoDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('button')) return
    photoDrag.current = { startX: event.clientX, startY: event.clientY, x: photoView.x, y: photoView.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const movePhoto = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = photoDrag.current
    if (!drag) return
    setPhotoView((current) => ({
      ...current,
      x: drag.x + event.clientX - drag.startX,
      y: drag.y + event.clientY - drag.startY,
    }))
  }
  const zoomPhoto = (event: ReactWheelEvent<HTMLDivElement>) => {
    event.preventDefault()
    setPhotoView((current) => ({
      ...current,
      scale: Math.max(1, Math.min(3, current.scale + (event.deltaY < 0 ? 0.15 : -0.15))),
    }))
  }

  const day = days.find((item) => item.id === dayId) ?? days[0]
  const dayNumber = day?.label.match(/\d+/)?.[0] ?? '1'
  const formatDay = (number: number) => language === 'ja' ? `${number}日目` : `${t('Day')} ${number}`
  const points = useMemo(() => day?.activities.map((activity) => [activity.lat, activity.lng] as [number, number]) ?? [], [day])
  const selected = day?.activities.find((activity) => activity.id === selectedId)
  const scheduledActivityCount = day?.activities.filter((activity) => !activity.optional).length ?? 0
  const optionalActivityCount = day ? day.activities.length - scheduledActivityCount : 0
  const destinationName = savedTrip ? t(savedTrip.destination.name) : t('Kyoto')
  const destinationDisplayName = savedTrip
    ? savedTrip.destination.displayName.split(',').map((part) => t(part.trim())).join(', ')
    : t('Japan')
  const destinationPosition = useMemo<[number, number]>(() => savedTrip
    ? [savedTrip.destination.lat, savedTrip.destination.lon]
    : [35.0116, 135.7681], [savedTrip?.destination.lat, savedTrip?.destination.lon])
  const mapPoints = useMemo(
    () => savedTrip ? (points.length ? [destinationPosition, ...points] : [destinationPosition]) : points,
    [destinationPosition, points, savedTrip],
  )

  useEffect(() => {
    if (!savedTrip || !language || language === 'en') return
    const hasMappedPlaces = savedTrip.days.some((item) =>
      item.activities.some((activity) => /^(node|way|relation)\/\d+$/.test(activity.placeId ?? activity.id)),
    )
    if (!hasMappedPlaces) return

    const controller = new AbortController()
    void (async () => {
      try {
        const response = await fetch(`${apiUrl}/api/places/nearby`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lat: savedTrip.destination.lat,
            lon: savedTrip.destination.lon,
            language,
          }),
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`Place name localization failed (${response.status}).`)
        const payload: unknown = await response.json()
        if (!Array.isArray(payload)) throw new Error('Place name localization returned an invalid response.')

        const namesById = new Map<string, { name: string; knownNames: Set<string> }>()
        for (const item of payload) {
          if (typeof item !== 'object' || item === null || Array.isArray(item)) continue
          const record = item as Record<string, unknown>
          if (typeof record.id !== 'string' || typeof record.name !== 'string') continue
          const knownNames = new Set<string>([record.name])
          if (Array.isArray(record.name_variants)) {
            for (const value of record.name_variants) {
              if (typeof value === 'string') knownNames.add(value)
            }
          }
          if (typeof record.original_name === 'string') knownNames.add(record.original_name)
          if (typeof record.localized_names === 'object' && record.localized_names !== null && !Array.isArray(record.localized_names)) {
            for (const value of Object.values(record.localized_names)) {
              if (typeof value === 'string') knownNames.add(value)
            }
          }
          namesById.set(record.id, { name: record.name, knownNames })
        }

        const currentTrip = getSavedTrip(savedTrip.id) ?? savedTrip
        let changed = false
        const localizedDays = currentTrip.days.map((item) => ({
          ...item,
          activities: item.activities.map((activity) => {
            const placeNames = namesById.get(activity.placeId ?? activity.id)
            for (const value of activity.knownTitles ?? []) placeNames?.knownNames.add(value)
            if (!placeNames?.knownNames.has(activity.title) || placeNames.name === activity.title) return activity
            changed = true
            return {
              ...activity,
              title: placeNames.name,
              knownTitles: [...new Set([...(activity.knownTitles ?? []), ...placeNames.knownNames])],
            }
          }),
        }))
        if (changed) {
          saveTrip({ ...currentTrip, days: localizedDays })
          setDays(localizedDays)
        }
      } catch (error) {
        if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) return
        setSaveError(t('Could not update place names for your selected language.'))
      }
    })()

    return () => controller.abort()
  }, [language, savedTrip?.id, t])

  const updateDays = (nextDays: DayPlan[]) => {
    setDays(nextDays)
    setSaveError('')
    try {
      updateSavedTrip(savedTrip, { days: nextDays, travellers })
    } catch (error) {
      setSaveError(error instanceof Error ? t(error.message) : t('Could not save your latest changes.'))
    }
  }

  const updatePace = (pace: DayPlan['intensity']) => updateDays(applyPaceToDays(days, pace))

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id || !day) return
    const oldIndex = day.activities.findIndex((activity) => activity.id === active.id)
    const newIndex = day.activities.findIndex((activity) => activity.id === over.id)
    const moving = day.activities[oldIndex]
    if (!moving || moving.locked || day.activities[newIndex]?.locked) return
    updateDays(days.map((item) => item.id === dayId
      ? { ...item, activities: scheduleActivities(arrayMove(item.activities, oldIndex, newIndex), item.intensity) }
      : item))
  }

  const addDay = () => {
    const nextDay: DayPlan = {
      id: `day-${crypto.randomUUID()}`,
      label: `Day ${days.length + 1}`,
      date: 'Choose a date',
      intensity: 'Balanced',
      activities: [],
    }
    updateDays([...days, nextDay])
    setDayId(nextDay.id)
    setSelectedId('')
  }

  const editActivity = (activity: Activity) => {
    setEditingActivity(activity)
    setEditTitle(t(activity.title))
    setEditPlace(activity.place)
    setEditTime(/^\d{2}:\d{2}$/.test(activity.time) ? activity.time : '')
    setEditDuration(activity.duration)
  }

  const saveActivityEdit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingActivity) return
    const nextDays = days.map((item) => ({
      ...item,
      activities: item.activities.map((activity) => activity.id === editingActivity.id
        ? {
            ...activity,
            title: editTitle.trim(),
            place: editPlace.trim(),
            time: editTime || 'Flexible',
            duration: editDuration.trim(),
          }
        : activity),
    }))
    updateDays(nextDays)
    setSelectedId(editingActivity.id)
    setEditingActivity(null)
  }

  const searchPlaces = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const query = placeQuery.trim()
    if (query.length < 2) {
      setPlaceError(t('Enter at least two characters to search.'))
      return
    }
    setPlaceBusy(true)
    setPlaceError('')
    try {
      const [nearLat, nearLon] = destinationPosition
      const response = await fetch(
        `${apiUrl}/api/places/search?q=${encodeURIComponent(query)}&near_lat=${nearLat}&near_lon=${nearLon}&language=${language ?? 'en'}`,
      )
      if (!response.ok) throw new Error(`Place search failed (${response.status}).`)
      const payload: unknown = await response.json()
      if (!Array.isArray(payload)) throw new Error('Place search returned an invalid response.')
      const localResults: PlaceSearchResult[] = []
      for (const item of payload) {
        if (typeof item !== 'object' || item === null || Array.isArray(item)) continue
        const record = item as Record<string, unknown>
        if (
          typeof record.name !== 'string'
          || typeof record.display_name !== 'string'
          || typeof record.lat !== 'number'
          || !Number.isFinite(record.lat)
          || typeof record.lon !== 'number'
          || !Number.isFinite(record.lon)
          || typeof record.category !== 'string'
        ) continue
        const distance = distanceBetweenKm(nearLat, nearLon, record.lat, record.lon)
        if (distance <= PLACE_SEARCH_RADIUS_KM) {
          localResults.push({
            name: record.name,
            display_name: record.display_name,
            id: typeof record.id === 'string' ? record.id : undefined,
            name_variants: Array.isArray(record.name_variants)
              ? record.name_variants.filter((name): name is string => typeof name === 'string')
              : [record.name],
            lat: record.lat,
            lon: record.lon,
            category: record.category,
            distance_km: distance,
          })
        }
      }
      setPlaceResults(localResults)
      if (!localResults.length) {
        setPlaceError(`No results for “${query}” within 25 km of ${savedTrip?.destination.name ?? 'your trip destination'}. Try a nearby landmark or search the suggestions below.`)
      }
    } catch (error) {
      setPlaceError(error instanceof Error ? t(error.message) : t('Place search failed.'))
    } finally {
      setPlaceBusy(false)
    }
  }

  const loadNearbySuggestions = async () => {
    const [lat, lon] = destinationPosition
    setSuggestionsBusy(true)
    setSuggestionsError('')
    setNearbySuggestions([])
    try {
      const response = await fetch(`${apiUrl}/api/places/nearby`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lon, language: language ?? 'en' }),
      })
      if (!response.ok) throw new Error(`Nearby suggestions failed (${response.status}).`)
      const payload: unknown = await response.json()
      if (!Array.isArray(payload)) throw new Error('Nearby suggestions returned an invalid response.')
      const suggestions: Array<PlaceSearchResult & { score: number }> = []
      for (const item of payload) {
        if (typeof item !== 'object' || item === null || Array.isArray(item)) continue
        const record = item as Record<string, unknown>
        if (
          typeof record.name !== 'string'
          || typeof record.lat !== 'number'
          || !Number.isFinite(record.lat)
          || typeof record.lon !== 'number'
          || !Number.isFinite(record.lon)
          || typeof record.category !== 'string'
        ) continue
        const distance = distanceBetweenKm(lat, lon, record.lat, record.lon)
        const score = typeof record.importance_score === 'number'
          ? record.importance_score
          : fallbackPlaceScore(record.category)
        if (score < 12 || distance > PLACE_SEARCH_RADIUS_KM) continue
        const reasons = Array.isArray(record.notability_reasons)
          ? record.notability_reasons.filter((reason): reason is string => typeof reason === 'string')
          : []
        suggestions.push({
          name: record.name,
          id: typeof record.id === 'string' ? record.id : undefined,
          display_name: `${record.category}${reasons.length ? ` · ${reasons[0]}` : ''}`,
          lat: record.lat,
          lon: record.lon,
          category: record.category,
          distance_km: distance,
          image_url: typeof record.image_url === 'string' ? record.image_url : null,
          image_source: typeof record.image_source === 'string' ? record.image_source : null,
          name_variants: Array.isArray(record.name_variants)
            ? record.name_variants.filter((name): name is string => typeof name === 'string')
            : [record.name],
          score,
        })
      }
      suggestions.sort((left, right) => right.score - left.score || left.distance_km - right.distance_km)
      setNearbySuggestions(suggestions.slice(0, 6))
      if (!suggestions.length) setSuggestionsError('No mapped visitor places found nearby. Try searching for a specific place name.')
    } catch (error) {
      setSuggestionsError(error instanceof Error ? t(error.message) : t('Could not load nearby suggestions.'))
    } finally {
      setSuggestionsBusy(false)
    }
  }

  const addPlace = (place: PlaceSearchResult) => {
    if (!day) return
    if (place.distance_km > PLACE_SEARCH_RADIUS_KM) {
      setPlaceError(`${t('That place is')} ${formatDistance(place.distance_km)}. ${t('Add a place within 25 km of your trip destination.')}`)
      return
    }
    const activity: Activity = {
      id: `manual-${crypto.randomUUID()}`,
      placeId: place.id,
      title: place.name,
      knownTitles: place.name_variants ?? [place.name],
      place: place.display_name,
      time: 'Flexible',
      duration: 'Set duration',
      kind: activityKind(place.category),
      lat: place.lat,
      lng: place.lon,
      image: place.image_url ?? undefined,
      imageSource: place.image_source ?? undefined,
    }
    const activities = [
      ...day.activities.filter((item) => !item.optional),
      activity,
      ...day.activities.filter((item) => item.optional),
    ]
    const nextDays = days.map((item) => item.id === day.id
      ? { ...item, activities: scheduleActivities(activities, item.intensity) }
      : item)
    updateDays(nextDays)
    setSelectedId(activity.id)
    setPlaceResults([])
    setPlaceQuery('')
    setShowAddPlace(false)
  }

  const removeActivity = (activityId: string) => {
    if (!day) return
    const nextDays = days.map((item) => item.id === day.id
      ? { ...item, activities: scheduleActivities(item.activities.filter((activity) => activity.id !== activityId), item.intensity) }
      : item)
    updateDays(nextDays)
    if (selectedId === activityId) setSelectedId('')
  }

  if (tripId && !savedTrip) {
    return (
      <div className="trip-not-found">
        <h1>{t('We couldn’t find that trip.')}</h1>
        <p>{t('It may have been cleared from this browser.')}</p>
        <a href="/trip/new">{t('Create a new trip')}</a>
      </div>
    )
  }
  if (!day) return null

  return (
    <div className="workspace">
      <section className="itinerary-panel">
        <header className="trip-header">
          <div>
            <p className="eyebrow">{savedTrip ? t('Your prompt-built trip') : t('Spring in Japan')}</p>
            <h1>{destinationName}</h1>
            <p className="trip-dates">
              {savedTrip
                ? `${days.length}${language === 'ja' ? '' : ' '}${t('days')} · ${destinationDisplayName}`
                : `${t('Apr 18–20')} · ${travellers}${language === 'ja' ? '' : ' '}${t('travellers')}`}
            </p>
          </div>
          <div className="header-actions">
            <button className="icon-button" aria-label={t('Trip people')} onClick={() => setPartyOpen(true)}><Users size={18} /></button>
            <button className="icon-button" aria-label={t('Trip settings')} onClick={() => setSettingsOpen(true)}><SlidersHorizontal size={18} /></button>
          </div>
        </header>

        <div className="day-tabs" role="tablist" aria-label={t('Trip days')}>
          {days.map((item, index) => (
            <button key={item.id} role="tab" aria-selected={item.id === dayId} className={item.id === dayId ? 'active' : ''} onClick={() => {
              setDayId(item.id)
              setSelectedId(item.activities[0]?.id ?? '')
            }}>
              <strong>{formatDay(index + 1)}</strong><span>{t(item.date)}</span>
            </button>
          ))}
          <button className="add-day" aria-label={t('Add day')} title={t('Add a day')} onClick={addDay}><Plus size={16} /></button>
        </div>

        <div className="day-summary">
          <span className={`pulse ${day.intensity.toLowerCase()}`}>{t(day.intensity)}</span>
          {savedTrip
            ? <div><MapPin size={15} /> {t('OpenStreetMap places')}</div>
            : <div><Route size={15} /> <strong>3.8 km</strong> {t('estimated')}</div>}
          <div>
            <Circle size={13} /> <strong>{scheduledActivityCount}</strong> {t('scheduled')}
            {optionalActivityCount > 0 && <span>· {optionalActivityCount} {t('optional')}</span>}
          </div>
        </div>

        <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={day.activities.map((activity) => activity.id)} strategy={verticalListSortingStrategy}>
            <div className="activity-list">
              {day.activities.map((activity) => (
                <ActivityCard
                  key={activity.id}
                  activity={activity}
                  selected={activity.id === selectedId}
                  destinationDistanceKm={savedTrip
                    ? distanceBetweenKm(
                      savedTrip.destination.lat,
                      savedTrip.destination.lon,
                      activity.lat,
                      activity.lng,
                    )
                    : undefined}
                  onSelect={() => setSelectedId(activity.id)}
                  onEdit={() => editActivity(activity)}
                  onViewImage={(image) => setImagePreview({ ...activity, image })}
                  onViewPanorama={(image) => { setImagePreview({ ...activity, image: image ?? activity.image }); setPanorama(null); setPanoramaError('') }}
                  onRemove={() => removeActivity(activity.id)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
        {day.activities.length === 0 && (
          <div className="empty-day"><MapPin size={19} /><strong>{t('A little room to explore')}</strong><span>{t('Add real places to start shaping this day.')}</span></div>
        )}
        {saveError && <p className="form-error" role="alert">{t(saveError)}</p>}
        <button className="add-place" onClick={() => {
          const opening = !showAddPlace
          setShowAddPlace(opening)
          setPlaceError('')
          setPlaceResults([])
          if (opening) void loadNearbySuggestions()
        }}>
          {showAddPlace ? <X size={16} /> : <Plus size={16} />} {showAddPlace ? t('Close place search') : t('Add a place')}
        </button>
        {showAddPlace && (
          <div className="add-place-panel">
            <form onSubmit={searchPlaces}>
              <label htmlFor="add-place-query">{t('Find places near')} {destinationName}</label>
              <div className="add-place-search">
                <input id="add-place-query" value={placeQuery} onChange={(event) => setPlaceQuery(event.target.value)} placeholder={t('Temple, museum, park…')} />
                <button type="submit" disabled={placeBusy}>{placeBusy ? t('Searching…') : t('Search')}</button>
              </div>
            </form>
            {placeError && <p className="form-error" role="alert">{t(placeError)}</p>}
            <div className="nearby-suggestions">
              <strong>{t('Suggested nearby places')}</strong>
              {suggestionsBusy && <p className="modal-note">{t('Finding places close to your destination…')}</p>}
              {suggestionsError && <p className="modal-note">{t(suggestionsError)}</p>}
              {nearbySuggestions.map((place) => (
                <button className="add-place-result" type="button" key={`suggestion-${place.name}-${place.lat}-${place.lon}`} onClick={() => addPlace(place)}>
                  <MapPin size={16} /><span><strong>{place.name}</strong><small>{place.display_name} · {formatDistance(place.distance_km)}</small></span><Plus size={16} />
                </button>
              ))}
            </div>
            {placeResults.map((place) => (
              <button className="add-place-result" type="button" key={`${place.lat},${place.lon}`} onClick={() => addPlace(place)}>
                <MapPin size={16} /><span><strong>{place.name}</strong><small>{place.display_name} · {formatDistance(place.distance_km)}</small></span><Plus size={16} />
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="map-panel" aria-label={t('Trip map')}>
        {mapTilerKey
          ? <Suspense fallback={<div className="trip-map-canvas map-loading" role="status">{t('Loading map…')}</div>}>
              <TripMap
                apiKey={mapTilerKey}
                language={language ?? 'en'}
                center={destinationPosition}
                fitPoints={mapPoints}
                activities={day.activities}
                selectedActivityId={selectedId}
                destinationName={destinationName}
                isSavedTrip={Boolean(savedTrip)}
                onSelectActivity={setSelectedId}
                t={t}
              />
            </Suspense>
          : <>
              <MapContainer center={destinationPosition} zoom={12} scrollWheelZoom className="leaflet-map">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url={import.meta.env.VITE_MAP_TILE_URL ?? 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'}
                />
                {!savedTrip && points.length > 1 && <Polyline positions={points} pathOptions={{ color: '#e16c54', weight: 4, opacity: 0.9, dashArray: '8 8' }} />}
                {savedTrip && (
                  <Marker position={destinationPosition} icon={destinationIcon}>
                    <Popup><strong>{destinationName}</strong><br />{t('Trip destination')} · OpenStreetMap</Popup>
                  </Marker>
                )}
                {day.activities.map((activity) => (
                  <Marker key={activity.id} position={[activity.lat, activity.lng]} icon={markerIcon} eventHandlers={{ click: () => setSelectedId(activity.id) }}>
                    <Popup>
                      <strong>{t(activity.title)}</strong><br />{activity.place}<br /><small>{savedTrip ? t('OpenStreetMap place') : t('Demo location')}</small>
                      {activity.image && <img className="map-popup-image" src={activity.image} alt="" />}
                    </Popup>
                  </Marker>
                ))}
                <FitMap points={mapPoints} />
              </MapContainer>
              <div className="map-language-notice" role="note">
                {t('Add a MapTiler API key to .env as VITE_MAPTILER_KEY to see map labels in the selected language.')}
              </div>
            </>}
        <div className="map-label"><MapIcon size={15} /> {savedTrip ? t('OpenStreetMap places') : `${formatDay(Number(dayNumber))} · ${t('sample route')}`}</div>
        <div className="selected-place">
          {selected?.image
            ? <img src={selected.image} alt="" />
            : <div className="selected-place-pin"><MapPin size={20} /></div>}
          <div>
            <p>{selected ? t('Selected place') : t('Trip destination')}</p>
            <strong>{selected ? t(selected.title) : destinationName}</strong>
            <span>{selected?.place ?? destinationDisplayName}</span>
          </div>
        </div>
      </section>

      {partyOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setPartyOpen(false)}>
          <section className="trip-modal" role="dialog" aria-modal="true" aria-labelledby="party-title" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" aria-label={t('Close')} onClick={() => setPartyOpen(false)}><X size={18} /></button>
            <p className="eyebrow">{t('The people coming along')}</p>
            <h2 id="party-title">{t('Travel party')}</h2>
            <label htmlFor="traveller-count">{t('Number of travellers')}</label>
            <input id="traveller-count" type="number" min="1" max="20" value={travellers} onChange={(event) => setTravellers(Math.min(20, Math.max(1, Number(event.target.value))))} />
            <button className="primary-button" onClick={() => {
              try {
                updateSavedTrip(savedTrip, { travellers })
                setPartyOpen(false)
                setSaveError('')
              } catch (error) {
                setSaveError(error instanceof Error ? t(error.message) : t('Could not save traveller count.'))
              }
            }}>{t('Save travellers')}</button>
            <p className="modal-note">{t('Collaboration invites are not enabled yet; this sets the party size for your plan.')}</p>
          </section>
        </div>
      )}

      {settingsOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setSettingsOpen(false)}>
          <section className="trip-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" aria-label={t('Close')} onClick={() => setSettingsOpen(false)}><X size={18} /></button>
            <p className="eyebrow">{t('Make the days feel right')}</p>
            <h2 id="settings-title">{t('Trip settings')}</h2>
            <label htmlFor="trip-pace">{t('Daily pace')}</label>
            <select
              id="trip-pace"
              value={day.intensity}
              onChange={(event) => {
                const pace = event.target.value
                if (pace === 'Relaxed' || pace === 'Balanced' || pace === 'Busy') updatePace(pace)
              }}
            >
              <option value="Relaxed">{t('Relaxed')}</option><option value="Balanced">{t('Balanced')}</option><option value="Busy">{t('Busy')}</option>
            </select>
            <p className="modal-note">{t('Changing pace updates the times. Stops over the daily limit stay in your plan as optional; nothing is deleted.')}</p>
            <button className="primary-button" onClick={() => { updatePace(day.intensity); setSettingsOpen(false) }}>{t('Apply pace to itinerary')}</button>
          </section>
        </div>
      )}

      {editingActivity && (
        <div className="modal-backdrop" role="presentation" onClick={() => setEditingActivity(null)}>
          <section className="trip-modal activity-edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-activity-title" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" aria-label={t('Close')} onClick={() => setEditingActivity(null)}><X size={18} /></button>
            <p className="eyebrow">{t('Make this stop your own')}</p>
            <h2 id="edit-activity-title">{t('Edit activity')}</h2>
            <form onSubmit={saveActivityEdit}>
              <label htmlFor="edit-activity-name">{t('Activity name')}</label>
              <input id="edit-activity-name" value={editTitle} onChange={(event) => setEditTitle(event.target.value)} maxLength={100} required />
              <label htmlFor="edit-activity-place">{t('Place or note')}</label>
              <input id="edit-activity-place" value={editPlace} onChange={(event) => setEditPlace(event.target.value)} maxLength={200} required />
              <div className="activity-edit-grid">
                <div>
                  <label htmlFor="edit-activity-time">{t('Start time')}</label>
                  <input id="edit-activity-time" type="time" value={editTime} onChange={(event) => setEditTime(event.target.value)} />
                </div>
                <div>
                  <label htmlFor="edit-activity-duration">{t('Duration')}</label>
                  <input id="edit-activity-duration" value={editDuration} onChange={(event) => setEditDuration(event.target.value)} maxLength={50} required />
                </div>
              </div>
              <p className="modal-note">{t('Changing the text won’t move the map pin. To choose a different place, remove this stop and add a nearby place.')}</p>
              <button className="primary-button" type="submit">{t('Save activity')}</button>
            </form>
          </section>
        </div>
      )}

      {imagePreview && (
        <div className="modal-backdrop photo-backdrop" role="presentation" onClick={() => setImagePreview(null)}>
          <section className="place-photo-modal" role="dialog" aria-modal="true" aria-labelledby="place-photo-title" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" aria-label={t('Close photo preview')} onClick={() => setImagePreview(null)}><X size={18} /></button>
            {panorama
              ? <iframe
                  className="photo-panorama"
                  title={`${t('360° view of')} ${t(imagePreview.title)}`}
                  src={`https://www.mapillary.com/embed?image_key=${encodeURIComponent(panorama.id)}&style=photo&map_style=Mapillary%20streets`}
                  allow="fullscreen; gyroscope; accelerometer"
                  allowFullScreen
                />
              : imagePreview.image ? <div
                  className="photo-viewer"
                  onPointerDown={startPhotoDrag}
                  onPointerMove={movePhoto}
                  onPointerUp={() => { photoDrag.current = null }}
                  onPointerCancel={() => { photoDrag.current = null }}
                  onWheel={zoomPhoto}
                >
                  <img
                    src={imagePreview.image}
                    alt={`${t('Photo preview')} ${t(imagePreview.title)}`}
                    draggable={false}
                    style={{ transform: `translate(${photoView.x}px, ${photoView.y}px) scale(${photoView.scale}) rotate(${photoView.rotation}deg)` }}
                  />
                  <div className="photo-view-controls">
                    <button type="button" aria-label={t('Zoom in')} title={t('Zoom in')} onClick={() => setPhotoView((current) => ({ ...current, scale: Math.min(3, current.scale + 0.25) }))}><ZoomIn size={17} /></button>
                    <button type="button" aria-label={t('Zoom out')} title={t('Zoom out')} onClick={() => setPhotoView((current) => ({ ...current, scale: Math.max(1, current.scale - 0.25) }))}><ZoomOut size={17} /></button>
                    <span>{Math.round(photoView.scale * 100)}%</span>
                    <button type="button" aria-label={t('Rotate left')} title={t('Rotate left')} onClick={() => setPhotoView((current) => ({ ...current, rotation: current.rotation - 90 }))}><RotateCcw size={17} /></button>
                    <button type="button" aria-label={t('Rotate right')} title={t('Rotate right')} onClick={() => setPhotoView((current) => ({ ...current, rotation: current.rotation + 90 }))}><RotateCw size={17} /></button>
                    <button type="button" aria-label={t('Reset view')} title={t('Reset view')} onClick={() => setPhotoView({ scale: 1, rotation: 0, x: 0, y: 0 })}><RefreshCw size={17} /></button>
                  </div>
                </div> : <div className="photo-viewer photo-no-image"><MapPin size={28} /><span>{t('No verified photo found')}</span></div>}
            <div className="panorama-actions">
              <button type="button" className="secondary-button" disabled={panoramaBusy} onClick={() => {
                if (panorama) setPanorama(null)
                else void loadPanorama()
              }}>
                {panorama ? t('Back to photo') : panoramaBusy ? t('Searching for 360° imagery…') : t('Explore 360° view')}
              </button>
              {panorama && <p className="panorama-attribution">{t('Mapillary panorama')} · {Math.round(panorama.distanceMeters)} m {t('from the place pin')}</p>}
              {panoramaError && <p className="form-error" role="alert">{panoramaError}</p>}
            </div>
            <div className="place-photo-caption">
              <p className="eyebrow">{imagePreview.imageSource ?? t('Photo preview')}</p>
              <h2 id="place-photo-title">{t(imagePreview.title)}</h2>
              <p>{imagePreview.place}</p>
              <a href={`https://www.openstreetmap.org/?mlat=${imagePreview.lat}&mlon=${imagePreview.lng}#map=16/${imagePreview.lat}/${imagePreview.lng}`} target="_blank" rel="noreferrer">
                {t('Check this place on OpenStreetMap')} <MapPin size={15} />
              </a>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
