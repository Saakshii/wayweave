# WayWeave

**Every journey has a story.** WayWeave is an open-source, map-first travel planning experience for discovering places, building day-wise itineraries, and turning journeys into stories.

## Phase 1 status

This repository currently includes:

- Responsive React + TypeScript + Vite foundation
- Editorial forest, coral and warm-cream design system
- Desktop sidebar and mobile bottom navigation
- Discovery homepage with search, destination cards and travel themes
- First-use language choice with locally bundled English, Hindi, Japanese, Spanish, and French interface translations; change it later from Settings
- Prompt-based trip drafting with destination geocoding and nearby OpenStreetMap places
- Interactive Leaflet Kyoto trip workspace
- Editable day plans, add/remove places, travel-pace settings and route preview
- Locked-place-aware drag-and-drop itinerary cards
- Clearly labelled synthetic demo data
- FastAPI destination search, health and route-estimate endpoints
- Docker and local development configuration

## Run locally

### Install and start

```powershell
npm.cmd install
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd ..
npm.cmd run dev
```

`npm run dev` starts both WayWeave services. It automatically assigns the API a free port, so it won't accidentally call another app already using port 8000. The terminal prints the frontend and API URLs; the API docs are at its printed `/docs` URL.

Destination lookup uses a cached, rate-limited Nominatim proxy; nearby named places come from OpenStreetMap's Overpass API. The trip workspace suggests nearby mapped places and limits manual place searches to within 25 km of the trip destination, displaying each result's distance. Place photos appear only when a Wikimedia Commons image is mapped. A read-only Mapillary client token in `VITE_MAPILLARY_TOKEN` enables nearby 360-degree panorama previews when coverage exists; this browser-exposed token should have read scope only. New itineraries schedule up to two, three, or four stops per day for relaxed, balanced, or busy pace; overflow in an existing plan is kept as optional rather than deleted. Map data can be incomplete or outdated, so verify a place before traveling. OpenAI is used only to translate place names into the selected non-English language; the API key stays on the backend. Add `OPENAI_API_KEY` to `.env` to translate names that are not already in the selected writing system. To render basemap labels in the selected language, add a domain-restricted MapTiler key as `VITE_MAPTILER_KEY` in `.env`; without it, the planner keeps the OpenStreetMap raster map and explains the missing configuration. The planner does not make opening-hour, price, or route-time claims. Configure `NOMINATIM_URL`, `OVERPASS_URL`, and `WAYWEAVE_CONTACT` in the backend environment when using alternative providers. Public services require respectful usage; results never invent place coordinates.

The interface asks for a preferred language on first use and saves the choice in that browser. English, Hindi, Japanese, Spanish, and French are available; trip prompts and examples are supported in those languages. Place names are translated or transliterated into the selected language instead of silently falling back to English or the source script. MapTiler vector map labels also switch to the selected language when its key is configured.

### Docker

```powershell
docker compose up --build
```

The frontend is served on http://localhost:5173 and the API on http://localhost:8002 by default. Set `WAYWEAVE_API_PORT` and `VITE_API_URL` in `.env` together if port 8002 is occupied.

## Demo data and accuracy

The Kyoto trip, place labels, route line and distance shown in the UI are demonstration data. Map locations should be verified against a provider before production use. OpenStreetMap attribution is displayed on the map and live search results link to their OSM map locations. Configure tile, geocoding and routing endpoints through `.env.example`; public services require respectful usage and caching.

## Remaining roadmap

Trip creation, persistent SQLite/PostgreSQL storage, route provider adapters, journal and budget views, share/export, LangGraph agents, and complete automated test coverage.

## Repository structure

```text
src/
  components/
  data/
  pages/
backend/
  app/
  tests/
docs/
sample-data/
```
