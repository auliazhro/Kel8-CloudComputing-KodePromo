from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Redemption, Voucher


def create_active_voucher(
    client, campaign_payload, voucher_payload, *, campaign_status="active", **overrides
):
    now = datetime.now()
    campaign = client.post(
        "/campaigns/",
        json={
            **campaign_payload,
            "status": campaign_status,
            "start_date": (now - timedelta(days=2)).isoformat(),
            "end_date": (now + timedelta(days=2)).isoformat(),
        },
    )
    assert campaign.status_code == 201
    voucher = client.post(
        "/vouchers/",
        json={
            **voucher_payload,
            "campaign_id": campaign.json()["id"],
            "discount_type": "percentage",
            "discount_value": "15.25",
            "minimum_purchase": "100.00",
            "maximum_discount": "50.00",
            "quota": 3,
            "used_quota": 0,
            "valid_from": (now - timedelta(days=1)).isoformat(),
            "valid_until": (now + timedelta(days=1)).isoformat(),
            **overrides,
        },
    )
    assert voucher.status_code == 201
    return voucher.json()


def test_validate_voucher_valid_and_applies_maximum_discount(
    client, campaign_payload, voucher_payload
):
    voucher = create_active_voucher(client, campaign_payload, voucher_payload)
    response = client.post(
        "/vouchers/validate",
        json={"code": voucher["code"], "order_amount": "1000.00"},
    )

    assert response.status_code == 200
    assert response.json()["valid"] is True
    assert response.json()["discount_amount"] == "50.00"


@pytest.mark.parametrize(
    ("case", "payload", "expected_status"),
    [
        ("missing", {}, 404),
        ("inactive", {"is_active": False}, 409),
        (
            "expired",
            {
                "valid_from": (datetime.now() - timedelta(days=3)).isoformat(),
                "valid_until": (datetime.now() - timedelta(days=2)).isoformat(),
            },
            409,
        ),
        ("minimum", {}, 422),
        ("quota", {"quota": 1, "used_quota": 1}, 409),
        ("campaign_status", {}, 409),
    ],
)
def test_validation_rejects_invalid_vouchers(
    client, campaign_payload, voucher_payload, case, payload, expected_status
):
    if case == "missing":
        code = "DOES-NOT-EXIST"
    else:
        voucher = create_active_voucher(
            client,
            campaign_payload,
            voucher_payload,
            campaign_status="draft" if case == "campaign_status" else "active",
            **payload,
        )
        code = voucher["code"]

    order_amount = "50.00" if case == "minimum" else "100.00"
    response = client.post(
        "/vouchers/validate", json={"code": code, "order_amount": order_amount}
    )
    assert response.status_code == expected_status


def test_campaign_outside_period_is_rejected(client, campaign_payload, voucher_payload):
    now = datetime.now()
    campaign = client.post(
        "/campaigns/",
        json={
            **campaign_payload,
            "status": "active",
            "start_date": (now - timedelta(days=5)).isoformat(),
            "end_date": (now - timedelta(days=2)).isoformat(),
        },
    ).json()
    voucher = client.post(
        "/vouchers/",
        json={
            **voucher_payload,
            "campaign_id": campaign["id"],
            "valid_from": (now - timedelta(days=1)).isoformat(),
            "valid_until": (now + timedelta(days=1)).isoformat(),
        },
    ).json()
    response = client.post(
        "/vouchers/validate",
        json={"code": voucher["code"], "order_amount": "100.00"},
    )
    assert response.status_code == 409


def test_redeem_voucher_persists_redemption_and_increments_used_quota(
    client, test_engine, campaign_payload, voucher_payload
):
    voucher = create_active_voucher(client, campaign_payload, voucher_payload)
    response = client.post(
        "/vouchers/redeem",
        json={"code": voucher["code"], "user_id": "user-123", "order_amount": "100.00"},
    )

    assert response.status_code == 201
    assert response.json()["discount_amount"] == "15.25"
    with Session(test_engine) as db:
        stored_voucher = db.get(Voucher, voucher["id"])
        assert stored_voucher.used_quota == 1
        assert db.scalar(select(func.count(Redemption.id))) == 1
        redemption = db.scalar(select(Redemption))
        assert redemption.user_id == "user-123"
        assert redemption.discount_amount == Decimal("15.25")


def test_failed_redemption_does_not_change_quota_or_create_history(
    client, test_engine, campaign_payload, voucher_payload
):
    voucher = create_active_voucher(client, campaign_payload, voucher_payload)
    response = client.post(
        "/vouchers/redeem",
        json={"code": voucher["code"], "user_id": "user-123", "order_amount": "1.00"},
    )

    assert response.status_code == 422
    with Session(test_engine) as db:
        assert db.get(Voucher, voucher["id"]).used_quota == 0
        assert db.scalar(select(func.count(Redemption.id))) == 0


def test_redemption_endpoints_are_in_openapi(client):
    schema = client.get("/openapi.json").json()
    assert "/vouchers/validate" in schema["paths"]
    assert "/vouchers/redeem" in schema["paths"]
