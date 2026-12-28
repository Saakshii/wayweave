import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, Compass, MapPin, Sparkles } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { DayPlan, PlannedTrip, saveTrip } from '../data/demo'
import type { Activity } from '../data/demo'
import { parseTripPrompt } from '../utils/tripPrompt'
import { useI18n } from '../i18n'

type SearchResult = {
  name: string
  display_name: string
  lat: number
  lon: number
}

type NearbyResult = {
  id: string
  name: string
  name_variants: string[]
  lat: number
  lon: number
  category: string
  importance_score: number
  notability_reasons: string[]
  image_url?: string | null
  image_source?: string | null
}

const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

const promptExamples = [
  'A relaxed 3-day trip to Kyoto for food, temples, and gardens',
  'A family-friendly weekend in Nagpur with history and local food',
]

const themePrompts: Record<string, string> = {
  slow: 'A relaxed 3-day trip to Kyoto with gardens, nature, and scenic places',
  food: 'A 3-day trip to Kyoto focused on food, cafes, and local markets',
  history: 'A 3-day trip to Kyoto focused on history, temples, and culture',
  wild: 'A relaxed 3-day trip to Kyoto focused on nature, parks, and outdoor places',
}

const localizedDestinationNames: Record<'en' | 'hi' | 'ja' | 'es' | 'fr', Record<string, string>> = {
  en: {},
  hi: { Kyoto: 'क्योटो', Mallorca: 'मालोर्का', Patagonia: 'पैटागोनिया', Paris: 'पेरिस', Rome: 'रोम', Marrakech: 'माराकेच', Nagpur: 'नागपुर' },
  ja: { Kyoto: '京都', Mallorca: 'マヨルカ', Patagonia: 'パタゴニア', Paris: 'パリ', Rome: 'ローマ', Marrakech: 'マラケシュ', Nagpur: 'ナーグプル' },
  es: { Kyoto: 'Kioto', Mallorca: 'Mallorca', Patagonia: 'Patagonia', Paris: 'París', Rome: 'Roma', Marrakech: 'Marrakech', Nagpur: 'Nagpur' },
  fr: { Kyoto: 'Kyoto', Mallorca: 'Majorque', Patagonia: 'Patagonie', Paris: 'Paris', Rome: 'Rome', Marrakech: 'Marrakech', Nagpur: 'Nagpur' },
}

function getPlaceKind(category: string): Activity['kind'] {
  const value = category.toLowerCase()
  if (/restaurant|cafe|market/.test(value)) return 'Food'
  if (/park|garden|nature|viewpoint/.test(value)) return 'Nature'
  if (/museum|historic|attraction|worship|gallery|artwork/.test(value)) return 'Culture'
  return 'Place'
}

function getLegacyNotability(category: string): { score: number; reason: string } | null {
  const value = category.toLowerCase()
  if (/attraction/.test(value)) return { score: 35, reason: 'Mapped as an attraction' }
  if (/museum|viewpoint|zoo/.test(value)) return { score: 22, reason: `Mapped visitor destination (${value})` }
  if (/monument|memorial|archaeological|castle|fort|ruins|historic|temple/.test(value)) {
    return { score: 28, reason: 'Mapped historic landmark' }
  }
  if (/park|garden|nature reserve/.test(value)) return { score: 14, reason: 'Mapped park or nature area' }
  if (/place of worship/.test(value)) return { score: 12, reason: 'Mapped place of worship' }
  return null
}

function destinationPrompt(destination: string, language: 'en' | 'hi' | 'ja' | 'es' | 'fr') {
  const localizedDestination = localizedDestinationNames[language][destination] ?? destination
  switch (language) {
    case 'hi': return `${localizedDestination} में 3 दिन की आरामदायक यात्रा`
    case 'ja': return `${localizedDestination}の3日間のゆったり旅行`
    case 'es': return `Un viaje tranquilo de 3 días a ${localizedDestination}`
    case 'fr': return `Un séjour tranquille de 3 jours à ${localizedDestination}`
    default: return `A relaxed 3-day trip to ${localizedDestination}`
  }
}

function distanceBetweenPlaces(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = Math.PI / 180
  const deltaLat = (lat2 - lat1) * radians
  const deltaLon = (lon2 - lon1) * radians
  const haversine = Math.sin(deltaLat / 2) ** 2
    + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(deltaLon / 2) ** 2
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
}

function createDayPlans(
  places: NearbyResult[],
  dayCount: number,
  interests: string[],
  pace: DayPlan['intensity'],
  origin: { lat: number; lon: number },
): DayPlan[] {
  const pacePlan = {
    Relaxed: { capacity: 2, slots: ['10:00', '15:00'] },
    Balanced: { capacity: 3, slots: ['09:00', '12:30', '16:00'] },
    Busy: { capacity: 4, slots: ['08:00', '10:30', '13:30', '16:00'] },
  }[pace]
  const rank = (place: NearbyResult) => {
    const category = place.category.toLowerCase()
    return interests.reduce((score, interest) => {
      const match = interest === 'Food'
        ? /restaurant|cafe|market/.test(category)
        : interest === 'Nature'
          ? /park|garden|nature|viewpoint/.test(category)
          : interest === 'Culture' || interest === 'Architecture'
            ? /museum|historic|attraction|worship|gallery|artwork/.test(category)
            : interest === 'Shopping'
              ? /market|shop/.test(category)
              : false
      return score + Number(match)
    }, 0)
  }
  const selectedPlaces = [...places]
    .sort((left, right) =>
      right.importance_score - left.importance_score
      || rank(right) - rank(left)
      || distanceBetweenPlaces(origin.lat, origin.lon, left.lat, left.lon)
        - distanceBetweenPlaces(origin.lat, origin.lon, right.lat, right.lon),
    )
    .slice(0, dayCount * pacePlan.capacity)

  const days = Array.from({ length: dayCount }, (_, index): DayPlan => ({
    id: `day-${index + 1}`,
    label: `Day ${index + 1}`,
    date: 'Choose a date',
    intensity: pace,
    activities: [],
  }))

  let remaining = [...selectedPlaces]
  days.forEach((day, dayIndex) => {
    const daysLeft = days.length - dayIndex
    const stopsToday = Math.min(
      pacePlan.capacity,
      Math.ceil(remaining.length / daysLeft),
    )
    const ordered: NearbyResult[] = []
    const first = stopsToday > 0 ? remaining.shift() : undefined
    if (first) ordered.push(first)
    while (ordered.length < stopsToday && remaining.length > 0) {
      const previous = ordered[ordered.length - 1]
      let nearestIndex = 0
      let nearestDistance = Number.POSITIVE_INFINITY
      remaining.forEach((place, index) => {
        const distance = distanceBetweenPlaces(previous.lat, previous.lon, place.lat, place.lon)
        if (
          distance < nearestDistance
          || (distance === nearestDistance && place.importance_score > remaining[nearestIndex].importance_score)
        ) {
          nearestDistance = distance
          nearestIndex = index
        }
      })
      const next = remaining.splice(nearestIndex, 1)[0]
      if (next) ordered.push(next)
    }

    day.activities = ordered.map((place, index): Activity => ({
      id: place.id,
      placeId: place.id,
      title: place.name,
      knownTitles: place.name_variants,
      place: `${place.category} · ${place.notability_reasons[0] ?? 'OpenStreetMap'}`,
      time: pacePlan.slots[index],
      duration: 'Suggested · edit anytime',
      kind: getPlaceKind(place.category),
      lat: place.lat,
      lng: place.lon,
      image: place.image_url ?? undefined,
      imageSource: place.image_source ?? undefined,
      highlight: place.importance_score >= 60
        ? 'Top highlight'
        : place.importance_score >= 35
          ? 'Worth visiting'
          : place.importance_score >= 20
            ? 'Visitor destination'
            : undefined,
    }))
  })
  return days
}

export default function CreateTripPage() {
  const navigate = useNavigate()
  const { t, language } = useI18n()
  const [searchParams] = useSearchParams()
  const destinationPrefill = searchParams.get('destination')
  const themePrefill = searchParams.get('theme')
  const [prompt, setPrompt] = useState('')
  const [paceOverride, setPaceOverride] = useState<DayPlan['intensity'] | null>(null)
  const [candidatePlaces, setCandidatePlaces] = useState<SearchResult[]>([])
  const [selectedPlaceIndex, setSelectedPlaceIndex] = useState(0)
  const [parsedDayCount, setParsedDayCount] = useState(3)
  const [interests, setInterests] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [nearbyResults, setNearbyResults] = useState<NearbyResult[]>([])
  useEffect(() => {
    if (!language) return
    const localizedThemePrompt = themePrefill && themePrompts[themePrefill]
      ? t(themePrompts[themePrefill])
      : ''
    const localizedDestinationPrompt = destinationPrefill
      ? destinationPrompt(destinationPrefill, language)
      : ''
    const generatedPrompts = [
      ...Object.values(themePrompts),
      ...(destinationPrefill
        ? (['en', 'hi', 'ja', 'es', 'fr'] as const).map((locale) => destinationPrompt(destinationPrefill, locale))
        : []),
    ]
    setPrompt((current) => {
      if (localizedThemePrompt && (!current || Object.values(themePrompts).some((example) => current === example || current === t(example)))) {
        return localizedThemePrompt
      }
      if (localizedDestinationPrompt && (!current || generatedPrompts.includes(current))) {
        return localizedDestinationPrompt
      }
      return current
    })
  }, [destinationPrefill, language, t, themePrefill])
  const pace: DayPlan['intensity'] = paceOverride ?? (
    /\b(busy|packed|intensive)\b|व्यस्त|तेज़|忙しい|充実|intenso|intensa|animé|intense/i.test(prompt)
      ? 'Busy'
      : /\b(relaxed|slow|easygoing)\b|आरामदायक|धीमी|ゆったり|のんびり|tranquilo|tranquila|détendu|détendue|tranquille/i.test(prompt)
        ? 'Relaxed'
        : 'Balanced'
  )

  const findDestination = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsed = parseTripPrompt(prompt, language ?? 'en')
    if (!parsed) {
      setError(t('Add a destination in your prompt, for example: “A relaxed 3-day trip to Kyoto for food and culture.”'))
      return
    }
    if (parsed.dayCount < 1) {
      setError(t('Your trip needs to be at least one day long.'))
      return
    }
    if (parsed.dayCount > 14) {
      setError(t('Please keep a prompt-generated trip to 14 days or fewer.'))
      return
    }

    setBusy(true)
    setError('')
    setStatus(t('Finding your destination…'))
    setCandidatePlaces([])
    setNearbyResults([])
    try {
      const response = await fetch(
        `${apiUrl}/api/places/search?q=${encodeURIComponent(parsed.destination)}&language=${language ?? 'en'}`,
      )
      if (!response.ok) throw new Error(`Destination search failed (${response.status}).`)
      const payload: unknown = await response.json()
      if (!Array.isArray(payload)) throw new Error('Destination search returned an invalid response.')
      const results = payload.filter((item): item is SearchResult =>
        typeof item === 'object'
        && item !== null
        && typeof item.name === 'string'
        && typeof item.display_name === 'string'
        && typeof item.lat === 'number'
        && Number.isFinite(item.lat)
        && typeof item.lon === 'number'
        && Number.isFinite(item.lon),
      )
      if (!results.length) {
        setError(`${t('No mapped destination found for')} “${parsed.destination}”. ${t('Try a nearby city or a more specific place name.')}`)
        return
      }
      setCandidatePlaces(results)
      setSelectedPlaceIndex(0)
      setParsedDayCount(parsed.dayCount)
      setInterests(parsed.interests)
      setStatus('')
    } catch (caught) {
      setError(caught instanceof Error ? t(caught.message) : t('Could not find that destination.'))
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  const createDraft = (places: NearbyResult[]) => {
    const destination = candidatePlaces[selectedPlaceIndex]
    const trip: PlannedTrip = {
      id: crypto.randomUUID(),
      prompt: prompt.trim(),
      destination: {
        name: destination.name,
        displayName: destination.display_name,
        lat: destination.lat,
        lon: destination.lon,
      },
      interests,
      days: createDayPlans(places, parsedDayCount, interests, pace, {
        lat: destination.lat,
        lon: destination.lon,
      }),
      createdAt: new Date().toISOString(),
    }
    try {
      saveTrip(trip)
      navigate(`/trip/${trip.id}`)
    } catch (caught) {
      setError(caught instanceof Error ? t(caught.message) : t('Could not save this trip in this browser.'))
    }
  }

  const buildItinerary = async () => {
    const destination = candidatePlaces[selectedPlaceIndex]
    if (!destination) return
    setBusy(true)
    setError('')
    setStatus(t('Finding real places on OpenStreetMap…'))
    try {
      const response = await fetch(`${apiUrl}/api/places/nearby`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: destination.lat, lon: destination.lon, language: language ?? 'en' }),
      })
      if (!response.ok) throw new Error(`Nearby place discovery failed (${response.status}).`)
      const payload: unknown = await response.json()
      if (!Array.isArray(payload)) throw new Error('Nearby place discovery returned an invalid response.')
      const places: NearbyResult[] = []
      for (const item of payload) {
        if (typeof item !== 'object' || item === null || Array.isArray(item)) continue
        const record = item as Record<string, unknown>
        if (
          typeof record.id !== 'string'
          || typeof record.name !== 'string'
          || typeof record.lat !== 'number'
          || !Number.isFinite(record.lat)
          || typeof record.lon !== 'number'
          || !Number.isFinite(record.lon)
          || typeof record.category !== 'string'
        ) continue

        const fallback = getLegacyNotability(record.category)
        const importanceScore = typeof record.importance_score === 'number'
          && Number.isFinite(record.importance_score)
          ? record.importance_score
          : fallback?.score ?? 0
        const reasons = Array.isArray(record.notability_reasons)
          && record.notability_reasons.every((reason: unknown) => typeof reason === 'string')
          ? record.notability_reasons
          : fallback ? [fallback.reason] : []
        if (importanceScore < 12) continue
        places.push({
          id: record.id,
          name: record.name,
          name_variants: Array.isArray(record.name_variants)
            ? record.name_variants.filter((name): name is string => typeof name === 'string')
            : [record.name],
          lat: record.lat,
          lon: record.lon,
          category: record.category,
          importance_score: importanceScore,
          notability_reasons: reasons,
          image_url: typeof record.image_url === 'string' ? record.image_url : null,
          image_source: typeof record.image_source === 'string' ? record.image_source : null,
        })
      }
      if (places.length === 0) {
        setError(t('No mapped visitor highlights were found nearby. You can still create an empty trip and add places yourself.'))
        return
      }
      setNearbyResults(places)
      createDraft(places)
    } catch (caught) {
      setError(caught instanceof Error ? t(caught.message) : t('Could not build this itinerary.'))
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  return (
    <div className="create-trip-page">
      <header className="create-trip-topbar">
        <Link className="back-link" to="/"><ArrowLeft size={17} /> {t('Back to discover')}</Link>
        <span className="planner-badge"><Sparkles size={15} /> {t('Prompt planner')}</span>
      </header>
      <div className="create-trip-layout">
        <main className="prompt-card">
          <div className="planner-steps" aria-label={t('Trip creation steps')}>
            <span className={!candidatePlaces.length ? 'current' : 'complete'}><b>01</b> {t('Describe')}</span>
            <span className={candidatePlaces.length ? 'current' : ''}><b>02</b> {t('Choose a place')}</span>
            <span><b>03</b> {t('Your story')}</span>
          </div>
          <p className="eyebrow">{t('A little inspiration goes a long way')}</p>
          <h1>{t('Tell us what your trip feels like.')}</h1>
          <p className="prompt-intro">{t('Describe the destination, how long you have, and what you love. We’ll find mapped places and shape a draft you can edit.')}</p>

          {!candidatePlaces.length ? (
            <form onSubmit={findDestination}>
              <label className="prompt-label" htmlFor="trip-prompt">{t('Your trip idea')}</label>
              <textarea
                id="trip-prompt"
                value={prompt}
                onChange={(event) => { setPrompt(event.target.value); setPaceOverride(null) }}
                placeholder={t('A relaxed 3-day trip to Kyoto for food, temples, and gardens')}
                rows={5}
                required
              />
              <div className="pace-picker" aria-label={t('Choose a trip pace')}>
                <span>{t('Trip pace')}</span>
                {(['Relaxed', 'Balanced', 'Busy'] as const).map((option) => (
                  <button
                    type="button"
                    key={option}
                    aria-pressed={pace === option}
                    className={pace === option ? 'selected' : ''}
                    onClick={() => setPaceOverride(option)}
                  >
                    {t(option)}
                  </button>
                ))}
              </div>
              <div className="prompt-examples">
                <span>{t('Try a prompt')}</span>
                {promptExamples.map((example) => (
                  <button type="button" key={example} onClick={() => { setPrompt(t(example)); setPaceOverride(null) }}>{t(example)}</button>
                ))}
              </div>
              {error && <p className="form-error" role="alert">{t(error)}</p>}
              <button className="primary-button planner-submit" type="submit" disabled={busy || !prompt.trim()}>
                <Compass size={18} /> {busy ? t('Finding destination…') : t('Find my destination')} <ArrowRight size={17} />
              </button>
              {status && <p className="form-status" role="status">{t(status)}</p>}
            </form>
          ) : (
            <div className="destination-confirm">
              <div className="confirmed-prompt"><Sparkles size={17} /><span>{prompt}</span></div>
              <h2>{t('Which place did you mean?')}</h2>
              <p className="prompt-intro">{t('We found these OpenStreetMap locations. Choose the destination for your')} {parsedDayCount}-{t('day draft')}.</p>
              <div className="destination-options">
                {candidatePlaces.map((place, index) => (
                  <button
                    className={`destination-option ${selectedPlaceIndex === index ? 'selected' : ''}`}
                    type="button"
                    key={`${place.lat},${place.lon}`}
                    aria-pressed={selectedPlaceIndex === index}
                    onClick={() => setSelectedPlaceIndex(index)}
                  >
                    <MapPin size={18} />
                    <span><strong>{place.name}</strong><small>{place.display_name}</small></span>
                    {selectedPlaceIndex === index && <Check size={18} />}
                  </button>
                ))}
              </div>
              {interests.length > 0 && <p className="interest-summary">{t('Interests found')}: {interests.map((interest) => t(interest)).join(' · ')}</p>}
              {error && <p className="form-error" role="alert">{t(error)}</p>}
              <div className="planner-actions">
                <button className="secondary-button" type="button" onClick={() => { setCandidatePlaces([]); setError('') }}>{t('Edit prompt')}</button>
                <button className="primary-button planner-submit" type="button" onClick={buildItinerary} disabled={busy}>
                  {busy ? t('Building your draft…') : t('Build my itinerary')} <ArrowRight size={17} />
                </button>
              </div>
              {status && <p className="form-status" role="status">{t(status)}</p>}
              {error && (
                <button className="blank-trip-button" type="button" onClick={() => createDraft(nearbyResults)}>
                  {t('Create trip with empty days instead')}
                </button>
              )}
            </div>
          )}
        </main>

        <aside className="planner-aside">
          <div className="aside-icon"><Sparkles size={20} /></div>
          <h2>{t('Your prompt, your plan.')}</h2>
          <p>{t('WayWeave reads your trip length and interests, then ranks mapped visitor highlights above ordinary nearby businesses.')}</p>
          <ul>
            <li><Check size={15} /> {t('Visitor attractions and heritage signals')}</li>
            <li><Check size={15} /> {t('Up to 2, 3, or 4 stops per day based on your pace')}</li>
            <li><Check size={15} /> {t('Edit, move, or remove anything')}</li>
          </ul>
          <p className="aside-note">{t('Place data comes from OpenStreetMap. Suggested order and times are editable estimates—not opening-hour or travel-time guarantees.')}</p>
        </aside>
      </div>
    </div>
  )
}
