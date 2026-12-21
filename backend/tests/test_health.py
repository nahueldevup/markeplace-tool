from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.main import create_app
from tests.conftest import FakeSession


def test_health_ok(client: TestClient) -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "Kova Manager API"
    assert body["version"] == "0.1.0"
    assert body["database"]["status"] == "ok"
    assert body["exiftool"]["status"] in {"ok", "unavailable"}


def test_health_degraded_when_database_fails(test_settings: Settings) -> None:
    app = create_app(test_settings)
    error = OperationalError("SELECT 1", {}, Exception("sin conexión"))
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_db] = lambda: FakeSession(error)

    with TestClient(app) as test_client:
        response = test_client.get("/api/v1/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "degraded"
    assert body["database"]["status"] == "error"
    assert body["database"]["detail"] == "OperationalError"
