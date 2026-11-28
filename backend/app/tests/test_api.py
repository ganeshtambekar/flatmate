import os
import tempfile
import pytest
from fastapi.testclient import TestClient

db_fd, db_path = tempfile.mkstemp(suffix=".db")
os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"
os.environ["FLATMATE_SECRET_KEY"] = "flatmate-test-secret-key-32-bytes-long"
os.environ["GOOGLE_CLIENT_ID"] = ""
os.environ["GOOGLE_CLIENT_SECRET"] = ""
os.environ["GITHUB_CLIENT_ID"] = ""
os.environ["GITHUB_CLIENT_SECRET"] = ""

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    os.close(db_fd)
    if os.path.exists(db_path):
        os.remove(db_path)


def test_health_and_demo_login(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["pilot_city"] == "Pune"
    assert "X-Request-ID" in res.headers
    assert "X-Process-Time-Ms" in res.headers

    demo = client.post("/api/auth/demo-login", json={"email": "aarav@flatmate.in"})
    assert demo.status_code == 200
    data = demo.json()
    assert data["access_token"]
    assert data["refresh_token"]
    assert data["user"]["profile"]["name"] == "Aarav Deshmukh"


def test_oauth2_flow_and_refresh_token_rotation(client: TestClient):
    authz = client.get("/api/auth/oauth/google/authorize?redirect_uri=http://localhost:3000")
    assert authz.status_code == 200
    state = authz.json()["state"]

    exch = client.post(
        "/api/auth/oauth/google/exchange",
        json={"code": "pilot_code_123", "state": state, "email": "oauth.user@flatmate.in", "name": "OAuth User"},
    )
    assert exch.status_code == 200
    tokens = exch.json()
    assert "google" in tokens["user"]["oauth_providers"]
    old_refresh = tokens["refresh_token"]

    # Rotate refresh token
    rot = client.post("/api/auth/refresh", json={"refresh_token": old_refresh})
    assert rot.status_code == 200
    new_refresh = rot.json()["refresh_token"]
    assert new_refresh != old_refresh

    # Reusing rotated refresh token must be rejected
    reuse = client.post("/api/auth/refresh", json={"refresh_token": old_refresh})
    assert reuse.status_code == 401


def test_register_onboarding_and_matching_engine_with_cache(client: TestClient):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "newpune@example.com",
            "password": "password123",
            "name": "Priya Sharma",
            "age": 24,
            "journey_type": "looking_for_room",
            "occupation_type": "Working Professional",
        },
    )
    assert reg.status_code == 200
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    client.put(
        "/api/profiles/me",
        headers=headers,
        json={"preferred_localities": ["Hinjawadi", "Wakad"], "budget_min": 10000, "budget_max": 15000, "hobbies": ["Gaming", "Gym"]},
    )
    client.put(
        "/api/profiles/me/preferences",
        headers=headers,
        json={"sleep_schedule": "night_owl", "cleanliness": "very_tidy", "smoking": "non_smoker", "strict_non_smoker": True},
    )

    first = client.get("/api/discovery/candidates", headers=headers)
    assert first.status_code == 200
    assert first.headers["X-Cache"] == "MISS"

    second = client.get("/api/discovery/candidates", headers=headers)
    assert second.status_code == 200
    assert second.headers["X-Cache"] == "HIT"
    assert len(second.json()["candidates"]) >= 3


def test_mutual_match_idempotency_cursor_listings_and_system_metrics(client: TestClient):
    aarav_token = client.post("/api/auth/demo-login", json={"email": "aarav@flatmate.in"}).json()["access_token"]
    siddharth_token = client.post("/api/auth/demo-login", json={"email": "siddharth@flatmate.in"}).json()["access_token"]
    siddharth_me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {siddharth_token}"}).json()

    idem_headers = {"Authorization": f"Bearer {aarav_token}", "Idempotency-Key": "swipe-sid-001"}
    swipe1 = client.post("/api/discovery/swipe", headers=idem_headers, json={"target_user_id": siddharth_me["id"], "action": "like"})
    swipe2 = client.post("/api/discovery/swipe", headers=idem_headers, json={"target_user_id": siddharth_me["id"], "action": "like"})
    assert swipe1.status_code == 200
    assert swipe1.json() == swipe2.json()
    assert swipe1.json()["is_mutual_match"] is True

    # Cursor pagination on listings + cache
    lst1 = client.get("/api/listings?limit=3", headers={"Authorization": f"Bearer {aarav_token}"})
    assert lst1.status_code == 200
    assert len(lst1.json()["listings"]) == 3
    assert lst1.json()["has_more"] is True
    next_cur = lst1.json()["next_cursor"]
    lst2 = client.get(f"/api/listings?limit=3&cursor={next_cur}", headers={"Authorization": f"Bearer {aarav_token}"})
    assert lst2.status_code == 200
    assert len(lst2.json()["listings"]) >= 1

    # System metrics & partitions
    sys_m = client.get("/api/system/metrics")
    assert sys_m.status_code == 200
    assert sys_m.json()["cache"]["hits"] >= 1
    assert sys_m.json()["telemetry"]["replica_reads"] >= 1

    sys_p = client.get("/api/system/partitions")
    assert sys_p.status_code == 200
    assert any(p["city"] == "Pune" and p["record_count"] > 0 for p in sys_p.json()["city_partitions"])
    assert "PARTITION BY LIST (city)" in sys_p.json()["postgres_ddl"]
