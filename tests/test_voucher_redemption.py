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
        json={"code": voucher["code"], "user_id": "user-123", "order_id": "order-1", "order_amount": "100.00"},
    )

    assert response.status_code == 201
    assert response.json()["discount_amount"] == "15.25"
    assert response.json()["order_id"] == "order-1"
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
        json={"code": voucher["code"], "user_id": "user-123", "order_id": "order-1", "order_amount": "1.00"},
    )

    assert response.status_code == 422
    with Session(test_engine) as db:
        assert db.get(Voucher, voucher["id"]).used_quota == 0
        assert db.scalar(select(func.count(Redemption.id))) == 0


def test_redemption_endpoints_are_in_openapi(client):
    schema = client.get("/openapi.json").json()
    assert "/vouchers/validate" in schema["paths"]
    assert "/vouchers/redeem" in schema["paths"]


@pytest.mark.parametrize("bypass_precheck", [False, True])
def test_redemption_conflicts_and_report(
    client, test_engine, campaign_payload, voucher_payload, monkeypatch, bypass_precheck
):
    first = create_active_voucher(client, campaign_payload, voucher_payload)
    second_response = client.post("/vouchers/", json={
        **voucher_payload,
        "code": "SECOND",
        "campaign_id": first["campaign_id"],
        "valid_from": first["valid_from"],
        "valid_until": first["valid_until"],
        "minimum_purchase": "100.00",
    })
    assert second_response.status_code == 201
    second = second_response.json()
    outside = create_active_voucher(client, campaign_payload, voucher_payload, code="OUTSIDE")

    def redeem(voucher, user, order):
        return client.post("/vouchers/redeem", json={
            "code": voucher["code"], "user_id": user, "order_id": order, "order_amount": "100.00",
        })

    assert redeem(first, "user-1", "order-1").status_code == 201
    original_scalar = Session.scalar

    def expect_conflict(voucher, user, order):
        with monkeypatch.context() as patch:
            if bypass_precheck:
                def miss_initial_conflict(session, statement, *args, **kwargs):
                    if "redemptions.order_id" in str(statement):
                        patch.setattr(Session, "scalar", original_scalar)
                        return None
                    return original_scalar(session, statement, *args, **kwargs)

                patch.setattr(Session, "scalar", miss_initial_conflict)
            response = redeem(voucher, user, order)
        assert response.status_code == 409

    expect_conflict(first, "user-1", "order-2")
    expect_conflict(second, "user-2", "order-1")

    with Session(test_engine) as db:
        assert db.get(Voucher, first["id"]).used_quota == 1
        assert db.get(Voucher, second["id"]).used_quota == 0
        assert db.scalar(select(func.count(Redemption.id))) == 1

    assert redeem(first, "user-2", "order-2").status_code == 201
    assert redeem(outside, "user-1", "order-3").status_code == 201
    response = client.get(f"/campaigns/{first['campaign_id']}/report")
    assert response.status_code == 200
    assert response.json() == {
        "campaign_id": first["campaign_id"],
        "voucher_count": 2,
        "redemption_count": 2,
        "total_discount": "30.50",
        "vouchers": [
            {"voucher_id": first["id"], "code": first["code"],
             "redemption_count": 2, "total_discount": "30.50"},
            {"voucher_id": second["id"], "code": second["code"],
             "redemption_count": 0, "total_discount": "0.00"},
        ],
    }


def test_empty_and_missing_campaign_reports(client, make_campaign):
    campaign = make_campaign().json()
    response = client.get(f"/campaigns/{campaign['id']}/report")
    assert response.status_code == 200
    assert response.json() == {
        "campaign_id": campaign["id"], "voucher_count": 0,
        "redemption_count": 0, "total_discount": "0.00", "vouchers": [],
    }
    assert client.get("/campaigns/999/report").status_code == 404


@pytest.mark.parametrize("order_fields", [{}, {"order_id": "  "}])
def test_redeem_requires_nonblank_order_id(client, order_fields):
    response = client.post("/vouchers/redeem", json={
        "code": "UJIHEMAT", "user_id": "user-1", "order_amount": "100.00", **order_fields,
    })
    assert response.status_code == 422
