from datetime import datetime
from decimal import Decimal

from app.models import Redemption


def test_voucher_crud(client, make_campaign, voucher_payload):
    campaign_id = make_campaign().json()["id"]
    payload = {**voucher_payload, "campaign_id": campaign_id}
    created = client.post("/vouchers/", json=payload)
    assert created.status_code == 201
    assert created.json()["discount_value"] == "15.25"
    voucher_id = created.json()["id"]

    listing = client.get("/vouchers/")
    assert listing.status_code == 200
    assert len(listing.json()) == 1
    assert client.get(f"/vouchers/{voucher_id}").json()["code"] == "UJIHEMAT"

    updated = client.patch(f"/vouchers/{voucher_id}", json={"code": "KODEBARU"})
    assert updated.status_code == 200
    assert updated.json()["code"] == "KODEBARU"

    deleted = client.delete(f"/vouchers/{voucher_id}")
    assert deleted.status_code == 204
    assert client.get(f"/vouchers/{voucher_id}").status_code == 404


def test_voucher_not_found(client):
    assert client.get("/vouchers/999").status_code == 404
    assert client.patch("/vouchers/999", json={"code": "MISSING"}).status_code == 404
    assert client.delete("/vouchers/999").status_code == 404


def test_duplicate_code_and_missing_campaign(client, make_campaign, voucher_payload):
    campaign_id = make_campaign().json()["id"]
    payload = {**voucher_payload, "campaign_id": campaign_id}
    assert client.post("/vouchers/", json=payload).status_code == 201
    assert client.post("/vouchers/", json=payload).status_code == 409
    assert client.post("/vouchers/", json={**payload, "code": "OTHER", "campaign_id": 999}).status_code == 404


def test_voucher_validation(client, make_campaign, voucher_payload):
    campaign_id = make_campaign().json()["id"]
    base = {**voucher_payload, "campaign_id": campaign_id}
    invalid_payloads = [
        {**base, "code": ""},
        {**base, "discount_value": "0"},
        {**base, "minimum_purchase": "-1"},
        {**base, "maximum_discount": "0"},
        {**base, "quota": -1},
        {**base, "quota": 1, "used_quota": 2},
        {**base, "valid_until": "2025-12-31T23:59:59"},
    ]
    for payload in invalid_payloads:
        assert client.post("/vouchers/", json=payload).status_code == 422

    created = client.post("/vouchers/", json={**base, "used_quota": 1}).json()
    assert client.patch(
        f"/vouchers/{created['id']}", json={"quota": 0}
    ).status_code == 422


def test_voucher_with_redemption_cannot_be_deleted(client, test_engine, make_campaign, voucher_payload):
    campaign_id = make_campaign().json()["id"]
    payload = {**voucher_payload, "campaign_id": campaign_id}
    voucher_id = client.post("/vouchers/", json=payload).json()["id"]

    # Seed a historical redemption directly in the isolated test database.
    from sqlalchemy.orm import Session

    with Session(test_engine) as db:
        db.add(Redemption(
            voucher_id=voucher_id,
            user_id="test-user",
            order_amount=Decimal("100000.00"),
            discount_amount=Decimal("15250.00"),
            redeemed_at=datetime(2026, 5, 1),
        ))
        db.commit()

    assert client.delete(f"/vouchers/{voucher_id}").status_code == 409
