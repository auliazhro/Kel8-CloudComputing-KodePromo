from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.encoders import jsonable_encoder
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Campaign, Redemption, Voucher
from app.schemas import (
    CampaignCreate,
    CampaignResponse,
    CampaignUpdate,
    CampaignUsageReport,
    VoucherUsageReport,
)

router = APIRouter(prefix="/campaigns", tags=["Campaigns"])


@router.post("/", response_model=CampaignResponse, status_code=status.HTTP_201_CREATED)
def create_campaign(payload: CampaignCreate, db: Session = Depends(get_db)):
    campaign = Campaign(**payload.model_dump())
    db.add(campaign)
    db.commit()
    db.refresh(campaign)
    return campaign


@router.get("/", response_model=list[CampaignResponse])
def list_campaigns(db: Session = Depends(get_db)):
    return db.scalars(select(Campaign).order_by(Campaign.id)).all()


@router.get("/{campaign_id}", response_model=CampaignResponse)
def get_campaign(campaign_id: int, db: Session = Depends(get_db)):
    campaign = db.get(Campaign, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign tidak ditemukan")
    return campaign


@router.get("/{campaign_id}/report", response_model=CampaignUsageReport)
def get_campaign_report(campaign_id: int, db: Session = Depends(get_db)):
    get_campaign(campaign_id, db)
    rows = db.execute(
        select(
            Voucher.id.label("voucher_id"),
            Voucher.code,
            func.count(Redemption.id).label("redemption_count"),
            func.coalesce(func.sum(Redemption.discount_amount), Decimal("0.00")).label(
                "total_discount"
            ),
        )
        .outerjoin(Redemption, Redemption.voucher_id == Voucher.id)
        .where(Voucher.campaign_id == campaign_id)
        .group_by(Voucher.id, Voucher.code)
        .order_by(Voucher.id)
    ).mappings()
    vouchers = [VoucherUsageReport.model_validate(row) for row in rows]
    return CampaignUsageReport(
        campaign_id=campaign_id,
        voucher_count=len(vouchers),
        redemption_count=sum(voucher.redemption_count for voucher in vouchers),
        total_discount=sum((voucher.total_discount for voucher in vouchers), Decimal("0.00")),
        vouchers=vouchers,
    )


@router.patch("/{campaign_id}", response_model=CampaignResponse)
def update_campaign(campaign_id: int, payload: CampaignUpdate, db: Session = Depends(get_db)):
    campaign = db.get(Campaign, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign tidak ditemukan")
    changes = payload.model_dump(exclude_unset=True)
    merged = {
        "name": campaign.name,
        "description": campaign.description,
        "start_date": campaign.start_date,
        "end_date": campaign.end_date,
        "status": campaign.status,
        **changes,
    }
    try:
        validated = CampaignCreate.model_validate(merged)
    except ValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=jsonable_encoder(exc.errors(include_context=False)),
        ) from exc
    for key, value in validated.model_dump().items():
        setattr(campaign, key, value)
    db.commit()
    db.refresh(campaign)
    return campaign


@router.delete("/{campaign_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_campaign(campaign_id: int, db: Session = Depends(get_db)):
    campaign = db.get(Campaign, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign tidak ditemukan")
    has_vouchers = db.scalar(select(Voucher.id).where(Voucher.campaign_id == campaign_id).limit(1))
    if has_vouchers is not None:
        raise HTTPException(status_code=409, detail="Campaign masih memiliki voucher")
    db.delete(campaign)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
