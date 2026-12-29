# WayWeave

**Every journey has a story.** WayWeave is an open-source travel-planning prototype for discovering places, building day-by-day itineraries, and exploring destinations on a map.

## What works today

- React, TypeScript, and Vite web application with desktop and mobile layouts.
- Discovery, trip creation, itinerary editing, saved trips, and a journal interface.
- English, Hindi, Japanese, Spanish, and French interface translations.
- FastAPI endpoints for destination search, nearby OpenStreetMap places, health checks, and route estimates.
- OpenStreetMap-based maps and place lookup. MapTiler can provide map labels in the selected language when configured.
- Wikimedia/Wikipedia place-photo lookup and optional nearby Mapillary 360° panoramas.

## Important limitations

- Saved trips, language choice, and journal entries are stored in the current browser's local storage; there is no account or server-side trip database.
- The built-in Kyoto itinerary and its route/distance are sample data. The route API currently returns a synthetic estimate, not a verified route.
- Place and photo coverage depends on external providers and can be missing, inaccurate, or unavailable. Verify details before traveling.
- A Mapillary panorama is shown only when coverage is found within 50 meters; a nearby panorama may still not show the exact building or interior.
- OpenAI translation is optional. Without `OPENAI_API_KEY`, some non-English place-name searches rely on existing map names and local fallbacks and may return fewer results.

## Quick start

See [SETUP.md](./SETUP.md) for prerequisites, local development, Docker, environment variables, and troubleshooting.

## Technology

- Frontend: React 18, TypeScript, Vite, React Router, and Leaflet.
- Backend: Python 3.12, FastAPI, Pydantic, and Uvicorn.
- Map data: OpenStreetMap tiles by default; Nominatim for destination search and Overpass for nearby places.
- Optional integrations: MapTiler SDK for localized map labels, OpenAI for place-name translation, and Mapillary for nearby 360° panoramas.

## Repository layout

```text
src/                 Frontend application
  components/
  data/
  pages/
backend/             FastAPI service and tests
  app/
  tests/
scripts/             Local development launcher
Dockerfile           Frontend production image
docker-compose.yml   Frontend and API services
SETUP.md             Installation and configuration guide
```
