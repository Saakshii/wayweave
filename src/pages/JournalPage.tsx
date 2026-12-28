import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, BookOpen, MapPin, PenLine, Plus, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  deleteJournalEntry,
  getJournalEntries,
  getSavedTrips,
  JournalEntry,
  PlannedTrip,
  saveJournalEntry,
} from '../data/demo'
import { useI18n } from '../i18n'

export default function JournalPage() {
  const navigate = useNavigate()
  const { t, language } = useI18n()
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [trips, setTrips] = useState<PlannedTrip[]>([])
  const [title, setTitle] = useState('')
  const [story, setStory] = useState('')
  const [tripId, setTripId] = useState('')
  const [composing, setComposing] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    try {
      setEntries(getJournalEntries())
      setTrips(getSavedTrips())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load your journal.')
    }
  }, [])

  const saveEntry = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const entry: JournalEntry = {
      id: crypto.randomUUID(),
      title: title.trim(),
      story: story.trim(),
      tripId,
      createdAt: new Date().toISOString(),
    }
    try {
      saveJournalEntry(entry)
      setEntries((current) => [entry, ...current])
      setTitle('')
      setStory('')
      setTripId('')
      setComposing(false)
      setError('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save your journal entry.')
    }
  }

  const removeEntry = (id: string) => {
    try {
      deleteJournalEntry(id)
      setEntries((current) => current.filter((entry) => entry.id !== id))
      setError('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete that entry.')
    }
  }

  return (
    <div className="journal-page">
      <header className="journal-hero">
        <div className="journal-hero-copy">
          <p className="eyebrow">{t('Little moments, kept close')}</p>
          <h1>{t('Your travel journal')}</h1>
          <p>{t('Save the places, little surprises, and stories you want to remember.')}</p>
        </div>
        <div className="journal-hero-art" aria-hidden="true">
          <span className="journal-sun" />
          <BookOpen size={62} strokeWidth={1.2} />
          <span className="journal-sparkle">✳</span>
        </div>
      </header>

      <div className="journal-toolbar">
        <div>
          <p className="eyebrow">{t('Your memories')}</p>
          <h2>{entries.length ? `${entries.length} ${t(entries.length === 1 ? 'story' : 'stories')}` : t('A page waiting for you')}</h2>
        </div>
        <button className="primary-button" onClick={() => setComposing((current) => !current)}>
          {composing ? <BookOpen size={17} /> : <Plus size={17} />}
          {composing ? t('Close note') : t('Write a note')}
        </button>
      </div>

      {error && <p className="form-error" role="alert">{t(error)}</p>}

      {composing && (
        <form className="journal-compose" onSubmit={saveEntry}>
          <label htmlFor="journal-title">{t('Give this memory a title')}</label>
          <input id="journal-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('The little cafe we found…')} maxLength={100} required />
          <label htmlFor="journal-trip">{t('Connect it to a trip')} <span>{t('(optional)')}</span></label>
          <select id="journal-trip" value={tripId} onChange={(event) => setTripId(event.target.value)}>
            <option value="">{t('A daydream or an unplanned adventure')}</option>
            {trips.map((trip) => <option key={trip.id} value={trip.id}>{t(trip.destination.name)}</option>)}
          </select>
          <label htmlFor="journal-story">{t('What do you want to remember?')}</label>
          <textarea id="journal-story" value={story} onChange={(event) => setStory(event.target.value)} placeholder={t('The sounds, the people, the tiny detail that made you smile…')} rows={5} maxLength={3000} required />
          <div className="journal-compose-footer"><span>{story.length}/3000</span><button className="primary-button" type="submit"><PenLine size={16} /> {t('Save memory')}</button></div>
        </form>
      )}

      {entries.length === 0 ? (
        <section className="journal-empty">
          <div className="journal-empty-icon"><PenLine size={22} /></div>
          <h2>{t('Your stories belong here.')}</h2>
          <p>{t('Keep a favorite moment, a place you loved, or a tiny detail from the road. Your notes stay in this browser.')}</p>
          <button className="secondary-button" onClick={() => setComposing(true)}>{t('Write your first note')} <ArrowRight size={16} /></button>
        </section>
      ) : (
        <section className="journal-entry-grid" aria-label={t('Journal entries')}>
          {entries.map((entry, index) => {
            const trip = trips.find((item) => item.id === entry.tripId)
            return (
              <article className={`journal-entry-card journal-entry-tone-${index % 3}`} key={entry.id}>
                <div className="journal-entry-top">
                  <span className="journal-entry-mark"><BookOpen size={17} /></span>
                  <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleDateString(language ?? 'en', { month: 'short', day: 'numeric', year: 'numeric' })}</time>
                  <button className="icon-button" aria-label={`${t('Delete')} ${entry.title}`} onClick={() => removeEntry(entry.id)}><Trash2 size={15} /></button>
                </div>
                <h3>{entry.title}</h3>
                {trip && <button className="journal-trip-link" onClick={() => navigate(`/trip/${trip.id}`)}><MapPin size={14} /> {t(trip.destination.name)} <ArrowRight size={13} /></button>}
                <p>{entry.story}</p>
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}
