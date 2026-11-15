
from datetime import datetime, timedelta
from decimal import Decimal

from sqlalchemy import select

from app.database import SessionLocal
from app.models import Campaign, Voucher


def seed_database():
    db = SessionLocal()

    try:
        now = datetime.now()

        # Membuat campaign jika belum tersedia
        campaign = db.scalar(
            select(Campaign).where(
                Campaign.name == "Promo Pembukaan KodePromo"
            )
        )

        if campaign is None:
            campaign = Campaign(
                name="Promo Pembukaan KodePromo",
                description="Kampanye promo awal KodePromo",
                start_date=now - timedelta(days=1),
                end_date=now + timedelta(days=30),
                status="active"
            )

            db.add(campaign)
            db.flush()

        # Membuat voucher jika belum tersedia
        voucher = db.scalar(
            select(Voucher).where(
                Voucher.code == "HEMAT20"
            )
        )

        if voucher is None:
            voucher = Voucher(
                campaign_id=campaign.id,
                code="HEMAT20",
                discount_type="percentage",
                discount_value=Decimal("20.00"),
                minimum_purchase=Decimal("100000.00"),
                maximum_discount=Decimal("50000.00"),
                quota=100,
                used_quota=0,
                valid_from=now - timedelta(days=1),
                valid_until=now + timedelta(days=30),
                is_active=True
            )

            db.add(voucher)

        db.commit()

        print("Seeder berhasil dijalankan!")
        print("Campaign: Promo Pembukaan KodePromo")
        print("Voucher: HEMAT20")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
