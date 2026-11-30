
from fastapi.testclient import TestClient
from app.main import app
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

client = TestClient(app)


def test_home():
    response = client.get("/")
    assert response.status_code == 200


def test_health(monkeypatch):
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    monkeypatch.setattr("app.main.engine", test_engine)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"
    test_engine.dispose()


def test_frontend_origin_is_allowed_for_api_requests():
    response = client.options(
        "/campaigns/",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
