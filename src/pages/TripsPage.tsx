import { useEffect, useState } from 'react'
import { ArrowRight, MapPin, Plus, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { deleteSavedTrip, getSavedTrips, PlannedTrip } from '../data/demo'
import { useI18n } from '../i18n'

export default function TripsPage() {
  const navigate = useNavigate()
  const { t, language } = useI18n()
  const [trips, setTrips] = useState<PlannedTrip[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    try {
      setTrips(getSavedTrips())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read saved trips.')
    }
  }, [])

  const removeTrip = (id: string) => {
    try {
      deleteSavedTrip(id)
      setTrips((current) => current.filter((trip) => trip.id !== id))
      setError('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete that trip.')
    }
  }

  return (
    <div className="trips-page">
      <header className="trips-heading">
        <div><p className="eyebrow">{t('Your travel stories')}</p><h1>{t('My trips')}</h1><p>{t('Pick up where you left off, or dream up somewhere new.')}</p></div>
        <button className="primary-button" onClick={() => navigate('/trip/new')}><Plus size={17} /> {t('Create trip')}</button>
      </header>
      {error && <p className="form-error" role="alert">{t(error)}</p>}
      {trips.length === 0 ? (
        <section className="trips-empty">
          <div className="trips-empty-mark"><MapPin size={25} /></div>
          <h2>{t('Your next story starts here.')}</h2>
          <p>{t('Describe a place and a pace. WayWeave will find real mapped places and save an editable draft here.')}</p>
          <button className="primary-button" onClick={() => navigate('/trip/new')}><Plus size={17} /> {t('Plan your first trip')}</button>
        </section>
      ) : (
        <div className="saved-trip-grid">
          {trips.map((trip) => (
            <article className="saved-trip-card" key={trip.id}>
              <button className="saved-trip-open" onClick={() => navigate(`/trip/${trip.id}`)}>
                <div className="saved-trip-art"><MapPin size={22} /><span>{trip.days.length}{language === 'ja' ? '' : ' '}{t('days')}</span></div>
                <div className="saved-trip-copy">
                  <p className="eyebrow">{t('Prompt-built trip')}</p>
                  <h2>{t(trip.destination.name)}</h2>
                  <p>{trip.destination.displayName.split(',').map((part) => t(part.trim())).join(', ')}</p>
                  <span>{trip.days.reduce((count, day) => count + day.activities.length, 0)} {t('mapped places')} · {trip.interests.length ? trip.interests.map((interest) => t(interest)).join(' · ') : t('Your own pace')}</span>
                </div>
              </button>
              <div className="saved-trip-footer">
                <span>{t('Created')} {new Date(trip.createdAt).toLocaleDateString(language ?? 'en')}</span>
                <button aria-label={`${t('Delete')} ${t(trip.destination.name)} ${t('trip')}`} onClick={() => removeTrip(trip.id)}><Trash2 size={16} /></button>
                <button className="continue-trip" onClick={() => navigate(`/trip/${trip.id}`)}>{t('Open trip')} <ArrowRight size={15} /></button>
              </div>
            </article>
          ))}
        </div>
      )}
      <section className="demo-trip-link">
        <div><p className="eyebrow">{t('Explore the sample')}</p><strong>{t('Kyoto in spring')}</strong><span>{t('Three-day demo itinerary with a sample route.')}</span></div>
        <button onClick={() => navigate('/trip')}>{t('Open demo')} <ArrowRight size={15} /></button>
      </section>
    </div>
  )
}
