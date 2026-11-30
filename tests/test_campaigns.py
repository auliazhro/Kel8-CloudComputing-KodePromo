def test_campaign_crud(client, campaign_payload):
    created = client.post("/campaigns/", json=campaign_payload)
    assert created.status_code == 201
    campaign_id = created.json()["id"]

    listing = client.get("/campaigns/")
    assert listing.status_code == 200
    assert len(listing.json()) == 1
    assert client.get(f"/campaigns/{campaign_id}").json()["name"] == "Promo Uji"

    updated = client.patch(f"/campaigns/{campaign_id}", json={"name": "Promo Baru"})
    assert updated.status_code == 200
    assert updated.json()["name"] == "Promo Baru"

    deleted = client.delete(f"/campaigns/{campaign_id}")
    assert deleted.status_code == 204
    assert client.get(f"/campaigns/{campaign_id}").status_code == 404


def test_campaign_not_found(client):
    assert client.get("/campaigns/999").status_code == 404
    assert client.patch("/campaigns/999", json={"name": "Missing"}).status_code == 404
    assert client.delete("/campaigns/999").status_code == 404


def test_campaign_with_voucher_cannot_be_deleted(client, make_campaign, voucher_payload):
    campaign_id = make_campaign().json()["id"]
    client.post("/vouchers/", json={**voucher_payload, "campaign_id": campaign_id})
    assert client.delete(f"/campaigns/{campaign_id}").status_code == 409


def test_campaign_input_validation(client, campaign_payload):
    invalid_name = {**campaign_payload, "name": ""}
    assert client.post("/campaigns/", json=invalid_name).status_code == 422

    long_name = {**campaign_payload, "name": "x" * 151}
    assert client.post("/campaigns/", json=long_name).status_code == 422

    invalid_dates = {**campaign_payload, "start_date": "2027-01-01T00:00:00"}
    assert client.post("/campaigns/", json=invalid_dates).status_code == 422

    created = client.post("/campaigns/", json=campaign_payload).json()
    assert client.patch(
        f"/campaigns/{created['id']}", json={"end_date": "2025-12-01T00:00:00"}
    ).status_code == 422
