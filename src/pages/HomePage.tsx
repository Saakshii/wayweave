import { useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, ChevronRight, MapPin, Search, Sparkles, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { destinations } from '../data/demo'
import { useI18n } from '../i18n'

const themes = [
  { title: 'Slow & scenic', count: '86 journeys', icon: '🌿', key: 'slow' },
  { title: 'Food stories', count: '124 journeys', icon: '🍜', key: 'food' },
  { title: 'Hidden history', count: '93 journeys', icon: '🏛️', key: 'history' },
  { title: 'Wild places', count: '71 journeys', icon: '⛰️', key: 'wild' },
]

type PlaceSearchResult = {
  name: string
  display_name: string
  lat: number
  lon: number
  category: string
  source: string
}

export default function HomePage() {
  const navigate = useNavigate()
  const { t, language } = useI18n()
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [placeResults, setPlaceResults] = useState<PlaceSearchResult[]>([])
  const [searchingPlaces, setSearchingPlaces] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [showAllDestinations, setShowAllDestinations] = useState(false)
  const activeSearch = useRef<AbortController | null>(null)
  const filteredDestinations = useMemo(() => {
    const searchTerm = submittedQuery.trim().toLocaleLowerCase()
    if (!searchTerm) return destinations
    return destinations.filter(({ name, country, tag }) =>
      `${name} ${country} ${tag} ${t(name)} ${t(country)} ${t(tag)}`
        .toLocaleLowerCase()
        .includes(searchTerm),
    )
  }, [submittedQuery, t])

  const clearSearch = () => {
    activeSearch.current?.abort()
    activeSearch.current = null
    setQuery('')
    setSubmittedQuery('')
    setPlaceResults([])
    setSearchError('')
    setSearchingPlaces(false)
  }

  const submitSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const searchTerm = query.trim()
    setSubmittedQuery(searchTerm)
    setPlaceResults([])
    setSearchError('')
    activeSearch.current?.abort()
    if (searchTerm.length < 2) {
      setSearchingPlaces(false)
      return
    }

    const controller = new AbortController()
    activeSearch.current = controller
    setSearchingPlaces(true)
    try {
      const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'
      const response = await fetch(
        `${apiUrl}/api/places/search?q=${encodeURIComponent(searchTerm)}&language=${language ?? 'en'}`,
        { signal: controller.signal },
      )
      if (!response.ok) {
        throw new Error(`Place search returned an error (${response.status}).`)
      }
      const payload: unknown = await response.json()
      if (!Array.isArray(payload)) {
        throw new Error('Place search returned an unexpected response.')
      }
      const results = payload.filter((item): item is PlaceSearchResult =>
        typeof item === 'object'
        && item !== null
        && typeof item.name === 'string'
        && typeof item.display_name === 'string'
        && typeof item.lat === 'number'
        && Number.isFinite(item.lat)
        && typeof item.lon === 'number'
        && Number.isFinite(item.lon)
        && typeof item.category === 'string'
        && typeof item.source === 'string',
      )
      setPlaceResults(results)
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      setSearchError(error instanceof Error ? error.message : 'Place search failed.')
    } finally {
      if (activeSearch.current === controller) {
        activeSearch.current = null
        setSearchingPlaces(false)
      }
    }
  }

  return (
    <div className="home-page">
      <header className="home-header">
        <div>
          <p className="eyebrow">{t('Your next adventure')}</p>
          <h1>{t('Where will your story begin?')}</h1>
        </div>
        <button className="primary-button" onClick={() => navigate('/trip/new')}><Sparkles size={18} /> {t('Create trip')}</button>
      </header>

      <form className="search-panel" aria-label={t('Destination search')} onSubmit={submitSearch}>
        <Search size={20} />
        <input
          aria-label={t('Search destinations')}
          placeholder={t('Search for a place, city or feeling')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button className="clear-search" type="button" aria-label={t('Clear search')} onClick={clearSearch}>
            <X size={16} />
          </button>
        )}
        <button type="submit">{t('Explore')} <ArrowRight size={17} /></button>
      </form>

      <section className="featured-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{submittedQuery ? `${t('Search results')} · ${filteredDestinations.length}` : t('Curated for you')}</p>
            <h2>{submittedQuery ? `${t('Places matching')} “${submittedQuery}”` : t('Places worth lingering')}</h2>
          </div>
          {submittedQuery
            ? <button className="text-button" onClick={clearSearch}>{t('Clear search')} <X size={15} /></button>
            : <button
              className="text-button"
              aria-expanded={showAllDestinations}
              onClick={() => setShowAllDestinations((showAll) => !showAll)}
            >
              {showAllDestinations ? t('Show less') : t('View all')}
              <ChevronRight className={showAllDestinations ? 'rotate-chevron' : ''} size={16} />
            </button>}
        </div>
        {submittedQuery && (
          <div className="place-search-results" aria-live="polite">
            <div className="place-results-heading">
              <strong>{t('Places around the world')}</strong>
              <span>{t('Search by OpenStreetMap')}</span>
            </div>
            {searchingPlaces && <p className="search-message">{t('Searching places…')}</p>}
            {!searchingPlaces && searchError && <p className="search-message search-error">{t(searchError)} {t('Local demo matches are still shown below.')}</p>}
            {!searchingPlaces && !searchError && placeResults.length === 0 && <p className="search-message">{t('No live places found for')} “{submittedQuery}”.</p>}
            {placeResults.map((place) => (
              <article className="place-result" key={`${place.lat},${place.lon}`}>
                <span className="place-result-pin"><MapPin size={17} /></span>
                <div>
                  <strong>{place.name}</strong>
                  <p>{place.display_name}</p>
                </div>
                <div className="place-result-actions">
                  <button type="button" onClick={() => navigate(`/trip/new?destination=${encodeURIComponent(place.name)}`)}>{t('Plan trip')}</button>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lon}#map=14/${place.lat}/${place.lon}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t('View map')} <ArrowRight size={15} />
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="destination-grid">
          {(showAllDestinations ? filteredDestinations : filteredDestinations.slice(0, 3)).map((destination) => {
            const index = destinations.indexOf(destination)
            return (
            <button className={`destination-card card-${index}`} key={destination.name} onClick={() => navigate(`/trip/new?destination=${encodeURIComponent(destination.name)}`)}>
              <img src={destination.image} alt="" />
              <div className="card-shade" />
              <span className="destination-tag">{t(destination.tag)}</span>
              <div className="destination-copy">
                <h3>{t(destination.name)}</h3>
                <p><MapPin size={14} /> {t(destination.country)}</p>
              </div>
            </button>
            )
          })}
        </div>
        {submittedQuery && filteredDestinations.length === 0 && (
          <div className="search-empty" role="status">
            <strong>{t('No curated destinations found for')} “{submittedQuery}”.</strong>
            <span>{placeResults.length ? t('See live place results above, or try Kyoto, Mallorca, Patagonia, Japan, or Spain.') : t('Try Kyoto, Mallorca, Patagonia, Japan, Spain, or a travel theme.')}</span>
            <button type="button" onClick={clearSearch}>{t('Show all destinations')}</button>
          </div>
        )}
      </section>

      <section className="lower-grid">
        <div className="story-section">
          <div className="section-heading">
            <div><p className="eyebrow">{t('Start with a feeling')}</p><h2>{t('Travel themes')}</h2></div>
          </div>
          <div className="theme-row">
            {themes.map(({ title, count, icon, key }) => (
              <button className="theme-card" key={title} onClick={() => navigate(`/trip/new?theme=${key}`)}>
                <span className="theme-icon">{icon}</span>
                <div><strong>{t(title)}</strong><span>{t(count)}</span></div>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        </div>
        <aside className="recent-card">
          <div className="recent-art">
            <img src="https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=500&q=80" alt="Kyoto street" />
            <span>{t('3 days')}</span>
          </div>
          <div className="recent-copy">
            <p className="eyebrow">{t('Recently viewed')}</p>
            <h3>{t('Kyoto in spring')}</h3>
            <p>{t('Apr 18–20 · 4 places today')}</p>
            <button onClick={() => navigate('/trip')}>{t('Continue planning')} <ArrowRight size={16} /></button>
          </div>
        </aside>
      </section>
    </div>
  )
}
