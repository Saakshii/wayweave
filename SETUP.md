# WayWeave setup

This guide covers local development and Docker. For feature status and known limitations, see [README.md](./README.md).

## Prerequisites

For local development:

- Git
- Node.js 22 (includes npm)
- Python 3.12 and the Python launcher (`py`) on Windows

Alternatively, use Docker Desktop with Docker Compose.

## Local development on Windows

Run these commands from the repository root in PowerShell:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd install
py -3.12 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd run dev
```

The development launcher starts both services. It selects a free local port for the API and passes that address to Vite; use the frontend and API URLs printed in the terminal. The API health check is at `/api/health`, and interactive API documentation is at `/docs` on the printed API URL.

To stop both services, press `Ctrl+C` in the terminal running `npm.cmd run dev`.

## Local development on macOS or Linux

Run from the repository root:

```sh
if [ ! -f .env ]; then cp .env.example .env; fi
npm install
python3.12 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
npm run dev
```

The launcher prints the frontend and API URLs. Open the frontend URL; the API documentation is available at `/docs` on the API URL.

## Docker

With Docker Desktop running, from the repository root:

```sh
docker compose up --build
```

By default, the frontend is at <http://localhost:5173>, and the API is at <http://localhost:8002>. The API health endpoint is <http://localhost:8002/api/health>, and its interactive documentation is at <http://localhost:8002/docs>.

To use a different host API port, set both `WAYWEAVE_API_PORT` and `VITE_API_URL` in `.env` before building. For example, for API port 8003:

```dotenv
WAYWEAVE_API_PORT=8003
VITE_API_URL=http://localhost:8003
```

Then rebuild/restart with `docker compose up --build`. The frontend's `VITE_API_URL` is compiled into the image at build time.

Stop the containers with `Ctrl+C`, or run `docker compose down` from another terminal.

## Environment variables

Start with `.env.example` and edit `.env`. Never commit `.env` or put private credentials in frontend variables.

| Variable | Used by | Purpose |
| --- | --- | --- |
| `VITE_MAP_TILE_URL` | Local frontend | Optional Leaflet tile URL; defaults to OpenStreetMap tiles. Docker builds currently use the default OpenStreetMap URL. |
| `VITE_API_URL` | Frontend / Docker | API base URL. The local development launcher overrides this with its automatically selected API port. Docker uses `http://localhost:8002` by default. |
| `WAYWEAVE_API_PORT` | Docker Compose | Host port published for the API; defaults to `8002`. |
| `VITE_MAPTILER_KEY` | Frontend | Optional MapTiler key for map labels in the selected language. Restrict the key to the domains where the app runs. |
| `VITE_MAPILLARY_TOKEN` | Frontend | Optional read-only Mapillary token for 360° imagery. It is included in browser code, so treat it as public and restrict its scope. |
| `NOMINATIM_URL` | Backend | Nominatim base URL; defaults to the public Nominatim service. |
| `OVERPASS_URL` | Backend | Primary Overpass API endpoint; defaults to `overpass-api.de`. Fallback endpoints are built into the backend. |
| `WAYWEAVE_CONTACT` | Backend | Contact/project URL included in provider request headers. |
| `OPENAI_API_KEY` | Backend only | Optional key for translating place names. It is not sent to the browser. |
| `OPENAI_MODEL` | Backend only | OpenAI model name; defaults to `gpt-4o-mini`. |

The Docker Compose file passes the frontend variables at image build time and the backend variables to the API container. Changes to frontend variables require rebuilding the image.

## Checks

Frontend production build and TypeScript check:

```sh
npm run build
```

Backend tests, from the repository root:

```powershell
backend\.venv\Scripts\python.exe -m pytest backend\tests
```

On macOS/Linux, use `backend/.venv/bin/python -m pytest backend/tests`.

## Troubleshooting

- **`npm run dev` says the API environment is missing:** Create `backend/.venv` and install `backend/requirements.txt` using the commands above.
- **Port 5173 is already in use:** Stop the other local Vite process or start the frontend with another available port. If changing the frontend port, the backend CORS configuration may also need an update.
- **Place search returns provider errors or few results:** Nominatim and Overpass are public services; they can be rate-limited, temporarily unavailable, or have incomplete map data. Retry later and check the API `/docs` or terminal output.
- **Map labels are not in the selected language:** Configure `VITE_MAPTILER_KEY`; standard OpenStreetMap tiles are the fallback.
- **No 360° imagery appears:** Configure a read-only `VITE_MAPILLARY_TOKEN` and try a place with Mapillary coverage. The app does not substitute a panorama from farther away than its 50-meter search radius.
- **Non-English place names are missing or incomplete:** Add `OPENAI_API_KEY` to the backend environment for translation. Without it, local fallbacks do not translate every name.
- **Docker cannot reach the API after changing ports:** Keep `WAYWEAVE_API_PORT` and `VITE_API_URL` in sync, then rebuild with `docker compose up --build`.

## Data and privacy notes

Trips and journal entries are stored in browser local storage, not in the API or a database. The local development launcher loads `.env` for backend settings. The Docker Compose configuration passes `OPENAI_API_KEY` only to the backend service; `VITE_` variables are bundled into frontend code and must not contain secrets.
