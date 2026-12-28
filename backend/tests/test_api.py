import json
from urllib.parse import parse_qs

from fastapi.testclient import TestClient
from httpx import AsyncClient, MockTransport, Response

from app import main
from app.main import app

client = TestClient(app)


async def passthrough_localization(names, _language):
    return names


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_route_requires_real_points_shape():
    response = client.post("/api/routes/calculate", json={"points": []})
    assert response.status_code == 200
    assert response.json()["verified"] is False
    assert response.json()["distance_km"] == 0


def test_place_search_rejects_blank_query():
    response = client.get("/api/places/search", params={"q": "   "})
    assert response.status_code == 422


def test_place_search_returns_and_caches_provider_results(monkeypatch):
    requests = []

    def handle_request(request):
        requests.append(request)
        return Response(
            200,
            json=[{
                "name": "Nagpur",
                "display_name": "Nagpur, Maharashtra, India",
                "lat": "21.1498",
                "lon": "79.0821",
                "type": "city",
                "address": {"state": "Maharashtra", "country": "India"},
            }],
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.get("/api/places/search", params={"q": "Nagpur"})
    cached_response = client.get("/api/places/search", params={"q": "nagpur"})

    assert response.status_code == 200
    assert response.json()[0]["name"] == "Nagpur"
    assert response.json()[0]["lat"] == 21.1498
    assert response.json()[0]["source"] == "OpenStreetMap / Nominatim"
    assert cached_response.json() == response.json()
    assert len(requests) == 1
    assert "WayWeave/" in requests[0].headers["user-agent"]
    params = parse_qs(requests[0].url.query.decode())
    assert params["accept-language"] == ["en"]
    assert params["namedetails"] == ["1"]


def test_place_search_prefers_english_name_details(monkeypatch):
    def handle_request(_request):
        return Response(
            200,
            json=[{
                "name": "京都市",
                "display_name": "京都市, 京都府, 日本",
                "lat": "35.0116",
                "lon": "135.7681",
                "type": "city",
                "namedetails": {"name:en": "Kyoto City"},
                "address": {"state": "Kyoto Prefecture", "country": "Japan"},
            }],
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.get("/api/places/search", params={"q": "Kyoto"})

    assert response.status_code == 200
    assert response.json()[0]["name"] == "Kyoto City"
    assert response.json()[0]["display_name"] == "Kyoto City, Kyoto Prefecture, Japan"


def test_place_search_prefers_selected_language_name(monkeypatch):
    requests = []

    def handle_request(request):
        requests.append(request)
        return Response(
            200,
            json=[{
                "name": "京都市",
                "display_name": "京都市, 京都府, 日本",
                "lat": "35.0116",
                "lon": "135.7681",
                "type": "city",
                "namedetails": {"name:en": "Kyoto City", "name:hi": "क्योटो शहर"},
                "address": {"state": "क्योटो", "country": "जापान"},
            }],
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )
    monkeypatch.setattr(main, "localize_place_names", passthrough_localization)

    response = client.get("/api/places/search", params={"q": "Kyoto", "language": "hi"})

    assert response.status_code == 200
    assert response.json()[0]["name"] == "क्योटो शहर"
    assert response.json()[0]["display_name"] == "क्योटो शहर, क्योटो, जापान"
    assert parse_qs(requests[0].url.query.decode())["accept-language"] == ["hi"]


def test_place_search_translates_names_into_selected_language(monkeypatch):
    requests = []
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")

    def handle_request(request):
        requests.append(request)
        if request.url.host == "nominatim.openstreetmap.org":
            return Response(
                200,
                json=[{
                    "name": "京都タワー",
                    "display_name": "京都タワー, 京都府, 日本",
                    "lat": "35.0116",
                    "lon": "135.7681",
                    "type": "tower",
                    "namedetails": {"name:en": "Kyoto Tower"},
                    "address": {"state": "Kyoto", "country": "Japan"},
                }],
            )

        body = json.loads(request.content)
        input_data = json.loads(body["messages"][1]["content"])
        translations = [
            "क्योटो टॉवर",
            "क्योटो टॉवर, क्योटो, जापान",
        ]
        assert input_data["place_names"] == ["Kyoto Tower", "Kyoto Tower, Kyoto, Japan"]
        return Response(
            200,
            json={
                "choices": [{
                    "message": {
                        "content": json.dumps({"translations": translations}, ensure_ascii=False),
                    },
                }],
            },
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.get(
        "/api/places/search",
        params={"q": "localized Kyoto Tower test", "language": "hi"},
    )

    assert response.status_code == 200
    assert response.json()[0]["name"] == "क्योटो टॉवर"
    assert response.json()[0]["display_name"] == "क्योटो टॉवर, क्योटो, जापान"
    assert requests[-1].url.host == "api.openai.com"
    assert requests[-1].headers["authorization"] == "Bearer test-key"


def test_place_search_does_not_fall_back_to_foreign_names_without_translation_key(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    def handle_request(_request):
        return Response(
            200,
            json=[{
                "name": "京都タワー",
                "display_name": "京都タワー, 京都府, 日本",
                "lat": "35.0116",
                "lon": "135.7681",
                "type": "tower",
            }],
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.get(
        "/api/places/search",
        params={"q": "missing key Kyoto Tower test", "language": "hi"},
    )

    assert response.status_code == 503
    assert "OPENAI_API_KEY" in response.json()["detail"]


def test_place_search_keeps_names_already_in_hindi_without_translation_key(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    def handle_request(_request):
        return Response(
            200,
            json=[{
                "name": "क्योटो टॉवर",
                "display_name": "क्योटो टॉवर, क्योटो, जापान",
                "lat": "35.0116",
                "lon": "135.7681",
                "type": "tower",
                "namedetails": {"name:hi": "क्योटो टॉवर"},
                "address": {"state": "क्योटो", "country": "जापान"},
            }],
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.get(
        "/api/places/search",
        params={"q": "already Hindi Kyoto Tower test", "language": "hi"},
    )

    assert response.status_code == 200
    assert response.json()[0]["name"] == "क्योटो टॉवर"
    assert response.json()[0]["display_name"] == "क्योटो टॉवर, क्योटो, जापान"


def test_place_search_can_be_scoped_to_trip_destination(monkeypatch):
    requests = []

    def handle_request(request):
        requests.append(request)
        return Response(
            200,
            json=[
                {
                    "name": "Nearby Museum",
                    "display_name": "Nearby Museum, Nagpur",
                    "lat": "21.16",
                    "lon": "79.08",
                    "type": "museum",
                },
                {
                    "name": "Distant Museum",
                    "display_name": "Distant Museum, Crete",
                    "lat": "35.36",
                    "lon": "24.47",
                    "type": "museum",
                },
            ],
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.get(
        "/api/places/search",
        params={"q": "local museum test", "near_lat": 21.15, "near_lon": 79.08},
    )

    assert response.status_code == 200
    assert [place["name"] for place in response.json()] == ["Nearby Museum"]
    assert response.json()[0]["distance_km"] == 1.1
    query = parse_qs(requests[0].url.query.decode())
    assert query["bounded"] == ["1"]
    assert "viewbox" in query


def test_place_search_requires_both_anchor_coordinates():
    response = client.get("/api/places/search", params={"q": "museum", "near_lat": 21.15})
    assert response.status_code == 422


def test_nearby_places_uses_named_openstreetmap_features(monkeypatch):
    requests = []

    def handle_request(request):
        requests.append(request)
        return Response(
            200,
            json={
                "elements": [
                    {
                        "type": "node",
                        "id": 42,
                        "lat": 21.15,
                        "lon": 79.08,
                        "tags": {"name": "Example Museum", "tourism": "museum"},
                    },
                    {
                        "type": "node",
                        "id": 43,
                        "lat": 21.16,
                        "lon": 79.09,
                        "tags": {"tourism": "attraction"},
                    },
                ],
            },
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.post("/api/places/nearby", json={"lat": 21.15, "lon": 79.08})

    assert response.status_code == 200
    assert response.json() == [{
        "id": "node/42",
        "name": "Example Museum",
        "original_name": "Example Museum",
        "localized_names": {},
        "name_variants": ["Example Museum"],
        "lat": 21.15,
        "lon": 79.08,
        "category": "Museum",
        "importance_score": 22,
        "notability_reasons": ["Visitor destination (museum)"],
        "image_url": None,
        "image_source": None,
        "source": "OpenStreetMap",
    }]
    query = parse_qs(requests[0].content.decode())["data"][0]
    assert "around:6000,21.15,79.08" in query
    assert "out center tags 200" in query


def test_nearby_places_retries_backup_provider_after_primary_failure(monkeypatch):
    requests = []

    def handle_request(request):
        requests.append(request)
        if str(request.url) == "https://primary.example/interpreter":
            return Response(503)
        return Response(200, json={"elements": []})

    monkeypatch.setattr(main, "OVERPASS_URL", "https://primary.example/interpreter")
    monkeypatch.setattr(main, "OVERPASS_FALLBACK_URLS", ("https://backup.example/interpreter",))
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=MockTransport(handle_request), **kwargs),
    )

    response = client.post("/api/places/nearby", json={"lat": 8.123, "lon": 9.123})

    assert response.status_code == 200
    assert response.json() == []
    assert [str(request.url) for request in requests] == [
        "https://primary.example/interpreter",
        "https://backup.example/interpreter",
    ]


def test_nearby_places_without_translation_key_returns_only_existing_hindi_names(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    def handle_request(_request):
        return Response(
            200,
            json={
                "elements": [
                    {
                        "type": "node",
                        "id": 801,
                        "lat": 22.0,
                        "lon": 79.0,
                        "tags": {"name": "English Museum", "name:hi": "संग्रहालय", "tourism": "museum"},
                    },
                    {
                        "type": "node",
                        "id": 802,
                        "lat": 22.01,
                        "lon": 79.01,
                        "tags": {"name": "Untranslated Museum", "tourism": "museum"},
                    },
                    {
                        "type": "node",
                        "id": 803,
                        "lat": 22.02,
                        "lon": 79.02,
                        "tags": {
                            "name": "伏見稲荷大社",
                            "name:en": "Fushimi Inari Taisha",
                            "tourism": "attraction",
                        },
                    },
                ],
            },
        )

    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=MockTransport(handle_request), **kwargs),
    )

    response = client.post(
        "/api/places/nearby",
        json={"lat": 22.0, "lon": 79.0, "language": "hi"},
    )

    assert response.status_code == 200
    names = {place["name"] for place in response.json()}
    assert len(names) == 3
    assert {"संग्रहालय", "फुशिमी इनारी ताइशा"} <= names
    assert all(not any(character.isascii() and character.isalpha() for character in name) for name in names)


def test_nearby_places_prefers_localized_names_then_english_then_original(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")

    def handle_request(_request):
        return Response(
            200,
            json={
                "elements": [
                    {
                        "type": "node",
                        "id": 101,
                        "lat": 35.01,
                        "lon": 135.76,
                        "tags": {
                            "name": "藤井斉成会有鄰館",
                            "name:en": "Yurinkan Museum",
                            "name:hi": "यूरिनकान संग्रहालय",
                            "tourism": "museum",
                        },
                    },
                    {
                        "type": "node",
                        "id": 102,
                        "lat": 35.01,
                        "lon": 135.76,
                        "tags": {
                            "name": "六道珍皇寺",
                            "name:en": "Rokudo Chinnoji Temple",
                            "tourism": "museum",
                        },
                    },
                    {
                        "type": "node",
                        "id": 103,
                        "lat": 35.01,
                        "lon": 135.76,
                        "tags": {"name": "平等寺", "tourism": "museum"},
                    },
                ],
            },
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )
    monkeypatch.setattr(main, "localize_place_names", passthrough_localization)

    response = client.post(
        "/api/places/nearby",
        json={"lat": 35.01, "lon": 135.76, "language": "hi"},
    )

    assert response.status_code == 200
    assert [place["name"] for place in response.json()] == [
        "यूरिनकान संग्रहालय",
        "Rokudo Chinnoji Temple",
        "平等寺",
    ]
    assert response.json()[0]["original_name"] == "藤井斉成会有鄰館"
    assert response.json()[0]["localized_names"] == {
        "en": "Yurinkan Museum",
        "hi": "यूरिनकान संग्रहालय",
    }
    assert set(response.json()[0]["name_variants"]) == {
        "藤井斉成会有鄰館",
        "Yurinkan Museum",
        "यूरिनकान संग्रहालय",
    }


def test_nearby_places_translates_japanese_only_name_into_hindi(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")

    def handle_request(request):
        if request.url.host == "overpass-api.de":
            return Response(
                200,
                json={
                    "elements": [{
                        "type": "node",
                        "id": 777,
                        "lat": 35.02,
                        "lon": 135.75,
                        "tags": {
                            "name": "風俗博物館",
                            "tourism": "museum",
                        },
                    }],
                },
            )

        body = json.loads(request.content)
        place_names = json.loads(body["messages"][1]["content"])["place_names"]
        assert place_names == ["風俗博物館"]
        return Response(
            200,
            json={
                "choices": [{
                    "message": {
                        "content": json.dumps({"translations": ["लोक संस्कृति संग्रहालय"]}, ensure_ascii=False),
                    },
                }],
            },
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.post(
        "/api/places/nearby",
        json={"lat": 35.02, "lon": 135.75, "language": "hi"},
    )

    assert response.status_code == 200
    assert response.json()[0]["name"] == "लोक संस्कृति संग्रहालय"
    assert "風俗博物館" in response.json()[0]["name_variants"]


def test_nearby_places_prioritizes_notable_features_over_businesses(monkeypatch):
    def handle_request(_request):
        return Response(
            200,
            json={
                "elements": [
                    {
                        "type": "node",
                        "id": 101,
                        "lat": 12.0,
                        "lon": 13.0,
                        "tags": {"name": "Popular Landmark", "tourism": "attraction", "wikidata": "Q123"},
                    },
                    {
                        "type": "node",
                        "id": 102,
                        "lat": 12.001,
                        "lon": 13.001,
                        "tags": {"name": "Historic Monument", "historic": "monument"},
                    },
                    {
                        "type": "node",
                        "id": 103,
                        "lat": 12.0,
                        "lon": 13.0,
                        "tags": {"name": "Nearby Restaurant", "amenity": "restaurant"},
                    },
                    {
                        "type": "node",
                        "id": 104,
                        "lat": 12.0,
                        "lon": 13.0,
                        "tags": {"name": "Unmarked Place of Worship", "amenity": "place_of_worship"},
                    },
                ],
            },
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.post("/api/places/nearby", json={"lat": 12, "lon": 13})

    assert response.status_code == 200
    results = response.json()
    assert [item["name"] for item in results] == [
        "Popular Landmark",
        "Historic Monument",
        "Unmarked Place of Worship",
    ]
    assert results[0]["importance_score"] == 70
    assert results[0]["notability_reasons"] == [
        "Wikidata-linked",
        "Tagged as a tourist attraction",
    ]
    assert results[2]["importance_score"] == 12


def test_nearby_places_returns_only_wikimedia_image_urls(monkeypatch):
    def handle_request(_request):
        return Response(
            200,
            json={
                "elements": [
                    {
                        "type": "node",
                        "id": 201,
                        "lat": 14,
                        "lon": 15,
                        "tags": {
                            "name": "Landmark with photo",
                            "tourism": "attraction",
                            "wikimedia_commons": "File:Landmark.jpg",
                        },
                    },
                    {
                        "type": "node",
                        "id": 202,
                        "lat": 14,
                        "lon": 15,
                        "tags": {
                            "name": "Untrusted image",
                            "tourism": "attraction",
                            "image": "https://untrusted.example/photo.jpg",
                        },
                    },
                ],
            },
        )

    transport = MockTransport(handle_request)
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: AsyncClient(transport=transport, **kwargs),
    )

    response = client.post("/api/places/nearby", json={"lat": 14, "lon": 15})

    assert response.status_code == 200
    places = {place["name"]: place for place in response.json()}
    assert places["Landmark with photo"]["image_url"] == (
        "https://commons.wikimedia.org/wiki/Special:FilePath/Landmark.jpg"
    )
    assert places["Landmark with photo"]["image_source"] == "Wikimedia Commons"
    assert places["Untrusted image"]["image_url"] is None
