from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Campaign, Voucher

CENT = Decimal("0.01")


def calculate_discount(voucher: Voucher, order_amount: Decimal) -> Decimal:
    """Calculate a percentage discount using exact decimal arithmetic."""
    if voucher.discount_type.casefold() != "percentage":
        raise HTTPException(
            status_code=422,
            detail=f"Tipe diskon '{voucher.discount_type}' belum didukung",
        )

    discount = (order_amount * voucher.discount_value / Decimal("100")).quantize(
        CENT, rounding=ROUND_HALF_UP
    )
    if voucher.maximum_discount is not None:
        discount = min(discount, Decimal(voucher.maximum_discount))
    return discount.quantize(CENT, rounding=ROUND_HALF_UP)


def validate_voucher(
    db: Session,
    code: str,
    order_amount: Decimal,
    *,
    lock_rows: bool = False,
    now: datetime | None = None,
) -> tuple[Voucher, Decimal]:
    """Load and validate a voucher and its campaign; optionally lock both rows."""
    query = select(Voucher).where(Voucher.code == code)
    if lock_rows:
        query = query.with_for_update()
    voucher = db.scalar(query)
    if voucher is None:
        raise HTTPException(status_code=404, detail="Kode voucher tidak ditemukan")

    if lock_rows:
        campaign_query = select(Campaign).where(Campaign.id == voucher.campaign_id).with_for_update()
    else:
        campaign_query = select(Campaign).where(Campaign.id == voucher.campaign_id)
    campaign = db.scalar(campaign_query)
    if campaign is None:
        # This should be prevented by the existing foreign key, but handle inconsistent data safely.
        raise HTTPException(status_code=409, detail="Campaign voucher tidak tersedia")

    current_time = now or datetime.now()
    if not voucher.is_active:
        raise HTTPException(status_code=409, detail="Voucher tidak aktif")
    if current_time < voucher.valid_from or current_time > voucher.valid_until:
        raise HTTPException(status_code=409, detail="Voucher berada di luar periode berlaku")
    if campaign.status != "active":
        raise HTTPException(status_code=409, detail="Campaign tidak aktif")
    if current_time < campaign.start_date or current_time > campaign.end_date:
        raise HTTPException(status_code=409, detail="Campaign berada di luar periode berlaku")
    if order_amount < Decimal(voucher.minimum_purchase):
        raise HTTPException(status_code=422, detail="Minimum pembelian belum terpenuhi")
    if voucher.used_quota >= voucher.quota:
        raise HTTPException(status_code=409, detail="Kuota voucher habis")

    return voucher, calculate_discount(voucher, order_amount)
