# WayWeave Architecture

The Phase 1 application separates an interactive React frontend from a FastAPI backend.

```text
React UI -> REST API -> provider adapters -> SQLite/PostgreSQL
          -> Leaflet/OpenStreetMap
```

## Frontend

- React Router manages discovery and trip workspace routes.
- Leaflet renders OSM tiles, demo markers and route polylines.
- dnd-kit provides locked-position-aware itinerary reordering.
- Demo data is isolated in `src/data/demo.ts`.
- Prompt-created trips are saved in browser local storage and use geocoded destinations and named OSM nearby places.

## Backend

- FastAPI provides documented REST endpoints.
- Pydantic validates API request and response shapes.
- Nominatim geocodes explicit destination searches; Overpass supplies named nearby features for prompt-generated drafts.
- SQLAlchemy and SQLite/PostgreSQL will be introduced behind repository services in later phases.

## Provider policy

Tile, geocoding and routing endpoints must remain configurable. The application must not fabricate coordinates, routes or opening hours. Provider status and verification should be shown in the UI.
