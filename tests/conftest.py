import os

# Avoid loading a developer's .env when importing the app in tests.
os.environ["PYTHON_DOTENV_DISABLED"] = "1"
os.environ.setdefault("DB_USER", "test_user")
os.environ.setdefault("DB_PASSWORD", "test_password")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app import models  # noqa: F401 - register SQLAlchemy models


@pytest.fixture
def test_engine():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    yield engine
    engine.dispose()


@pytest.fixture
def client(test_engine):
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)

    def override_get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def campaign_payload():
    return {
        "name": "Promo Uji",
        "description": "Campaign untuk pengujian",
        "start_date": "2026-01-01T00:00:00",
        "end_date": "2026-12-31T23:59:59",
        "status": "draft",
    }


@pytest.fixture
def voucher_payload():
    return {
        "code": "UJIHEMAT",
        "discount_type": "percentage",
        "discount_value": "15.25",
        "minimum_purchase": "10000.00",
        "maximum_discount": "50000.00",
        "quota": 10,
        "used_quota": 0,
        "valid_from": "2026-01-01T00:00:00",
        "valid_until": "2026-12-31T23:59:59",
        "is_active": True,
    }


@pytest.fixture
def make_campaign(client, campaign_payload):
    def create(**overrides):
        return client.post("/campaigns/", json={**campaign_payload, **overrides})

    return create
