export type Activity = {
  id: string
  placeId?: string
  title: string
  knownTitles?: string[]
  place: string
  time: string
  duration: string
  kind: 'Culture' | 'Food' | 'Nature' | 'Stay' | 'Place'
  lat: number
  lng: number
  locked?: boolean
  image?: string
  imageSource?: string
  highlight?: string
  optional?: boolean
}

export type DayPlan = {
  id: string
  label: string
  date: string
  intensity: 'Relaxed' | 'Balanced' | 'Busy'
  activities: Activity[]
}

export const demoDays: DayPlan[] = [
  {
    id: 'day-1',
    label: 'Day 1',
    date: 'Sat, 18 Apr',
    intensity: 'Balanced',
    activities: [
      { id: 'a1', title: 'Check in at the Machiya', place: 'Nishijin District', time: '09:30', duration: '1 hr', kind: 'Stay', lat: 35.0297, lng: 135.7481, locked: true, image: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=300&q=80' },
      { id: 'a2', title: 'Tea under the cherry trees', place: 'Maruyama Park', time: '11:15', duration: '1 hr 30 min', kind: 'Nature', lat: 35.0034, lng: 135.7818, image: 'https://images.unsplash.com/photo-1526481280695-3c687fd643ed?auto=format&fit=crop&w=300&q=80' },
      { id: 'a3', title: 'Gion lanes & old teahouses', place: 'Gion', time: '14:00', duration: '2 hr', kind: 'Culture', lat: 35.0037, lng: 135.7788, image: 'https://images.unsplash.com/photo-1493780474015-ba834fd0ce2f?auto=format&fit=crop&w=300&q=80' },
      { id: 'a4', title: 'Kaiseki dinner', place: 'Pontocho Alley', time: '18:30', duration: '1 hr 45 min', kind: 'Food', lat: 35.0047, lng: 135.7711, image: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=300&q=80' },
    ],
  },
  {
    id: 'day-2',
    label: 'Day 2',
    date: 'Sun, 19 Apr',
    intensity: 'Relaxed',
    activities: [
      { id: 'b1', title: 'Thousand red gates', place: 'Fushimi Inari', time: '07:45', duration: '2 hr', kind: 'Culture', lat: 34.9671, lng: 135.7727, image: 'https://images.unsplash.com/photo-1478436127897-769e1b3f0f36?auto=format&fit=crop&w=300&q=80' },
      { id: 'b2', title: 'Quiet temple gardens', place: 'Tofuku-ji', time: '10:30', duration: '1 hr 30 min', kind: 'Nature', lat: 34.9759, lng: 135.7747, image: 'https://images.unsplash.com/photo-1528360983277-13d401cdc186?auto=format&fit=crop&w=300&q=80' },
      { id: 'b3', title: 'Coffee & vintage finds', place: 'Shimogamo', time: '13:00', duration: '2 hr', kind: 'Food', lat: 35.0615, lng: 135.773, image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=300&q=80' },
    ],
  },
  {
    id: 'day-3',
    label: 'Day 3',
    date: 'Mon, 20 Apr',
    intensity: 'Busy',
    activities: [
      { id: 'c1', title: 'Golden pavilion', place: 'Kinkaku-ji', time: '08:30', duration: '1 hr', kind: 'Culture', lat: 35.0394, lng: 135.7292, image: 'https://images.unsplash.com/photo-1493997187974-87fdeb1e1a8b?auto=format&fit=crop&w=300&q=80' },
      { id: 'c2', title: 'Arashiyama bamboo walk', place: 'Arashiyama', time: '12:00', duration: '2 hr', kind: 'Nature', lat: 35.017, lng: 135.671, image: 'https://images.unsplash.com/photo-1497671954146-59a89ff626ff?auto=format&fit=crop&w=300&q=80' },
      { id: 'c3', title: 'Sunset from Kiyomizu', place: 'Higashiyama', time: '16:30', duration: '2 hr', kind: 'Culture', lat: 34.9948, lng: 135.785, image: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=300&q=80' },
    ],
  },
]

export const destinations = [
  { name: 'Kyoto', country: 'Japan', tag: 'Culture & craft', image: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=900&q=85' },
  { name: 'Mallorca', country: 'Spain', tag: 'Island escape', image: 'https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=900&q=85' },
  { name: 'Patagonia', country: 'Argentina', tag: 'Wild horizons', image: 'https://images.unsplash.com/photo-1531761535209-180857e963b9?auto=format&fit=crop&w=900&q=85' },
  { name: 'Paris', country: 'France', tag: 'Art & city strolls', image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=900&q=85' },
  { name: 'Rome', country: 'Italy', tag: 'Ancient wonders', image: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=900&q=85' },
  { name: 'Marrakech', country: 'Morocco', tag: 'Markets & medinas', image: 'https://images.unsplash.com/photo-1539020140153-e479b8c22e70?auto=format&fit=crop&w=900&q=85' },
]

export type PlannedTrip = {
  id: string
  prompt: string
  travellers?: number
  destination: {
    name: string
    displayName: string
    lat: number
    lon: number
  }
  interests: string[]
  days: DayPlan[]
  createdAt: string
}

export type JournalEntry = {
  id: string
  title: string
  story: string
  tripId: string
  createdAt: string
}

const tripsStorageKey = 'wayweave.savedTrips'
const journalStorageKey = 'wayweave.journalEntries'

export function getSavedTrips(): PlannedTrip[] {
  const stored = localStorage.getItem(tripsStorageKey)
  if (!stored) return []
  const parsed: unknown = JSON.parse(stored)
  if (!Array.isArray(parsed)) throw new Error('Saved trips have an invalid format.')
  return parsed as PlannedTrip[]
}

export function saveTrip(trip: PlannedTrip): void {
  const trips = getSavedTrips().filter((savedTrip) => savedTrip.id !== trip.id)
  localStorage.setItem(tripsStorageKey, JSON.stringify([trip, ...trips]))
}

export function getSavedTrip(id: string): PlannedTrip | undefined {
  return getSavedTrips().find((trip) => trip.id === id)
}

export function deleteSavedTrip(id: string): void {
  localStorage.setItem(tripsStorageKey, JSON.stringify(getSavedTrips().filter((trip) => trip.id !== id)))
}

export function getJournalEntries(): JournalEntry[] {
  const stored = localStorage.getItem(journalStorageKey)
  if (!stored) return []
  const parsed: unknown = JSON.parse(stored)
  if (!Array.isArray(parsed)) throw new Error('Journal entries have an invalid format.')
  return parsed as JournalEntry[]
}

export function saveJournalEntry(entry: JournalEntry): void {
  const entries = getJournalEntries().filter((savedEntry) => savedEntry.id !== entry.id)
  localStorage.setItem(journalStorageKey, JSON.stringify([entry, ...entries]))
}

export function deleteJournalEntry(id: string): void {
  localStorage.setItem(journalStorageKey, JSON.stringify(getJournalEntries().filter((entry) => entry.id !== id)))
}
