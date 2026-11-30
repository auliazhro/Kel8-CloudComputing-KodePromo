from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.encoders import jsonable_encoder
from pydantic import ValidationError
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Campaign, Redemption, Voucher
from app.schemas import (
    RedemptionRequest,
    RedemptionResponse,
    VoucherCreate,
    VoucherResponse,
    VoucherUpdate,
    VoucherValidationRequest,
    VoucherValidationResponse,
)
from app.services.vouchers import validate_voucher

router = APIRouter(prefix="/vouchers", tags=["Vouchers"])


def _ensure_campaign(db: Session, campaign_id: int) -> None:
    if db.get(Campaign, campaign_id) is None:
        raise HTTPException(status_code=404, detail="Campaign tidak ditemukan")


@router.post("/validate", response_model=VoucherValidationResponse)
def validate_voucher_code(payload: VoucherValidationRequest, db: Session = Depends(get_db)):
    voucher, discount_amount = validate_voucher(db, payload.code, payload.order_amount)
    return VoucherValidationResponse(
        code=voucher.code,
        order_amount=payload.order_amount,
        discount_amount=discount_amount,
    )


@router.post("/redeem", response_model=RedemptionResponse, status_code=status.HTTP_201_CREATED)
def redeem_voucher(payload: RedemptionRequest, db: Session = Depends(get_db)):
    try:
        # On MySQL/InnoDB these row locks serialize concurrent redemptions of the same
        # voucher. The quota update and redemption insert commit as one transaction.
        voucher, discount_amount = validate_voucher(
            db,
            payload.code,
            payload.order_amount,
            lock_rows=True,
        )
        conflict_query = select(Redemption.id).where(
            or_(
                (Redemption.voucher_id == voucher.id) & (Redemption.user_id == payload.user_id),
                Redemption.order_id == payload.order_id,
            )
        ).limit(1)
        if db.scalar(conflict_query) is not None:
            raise HTTPException(status_code=409, detail="Voucher sudah dipakai pengguna atau pesanan")

        voucher.used_quota += 1
        redemption = Redemption(
            voucher_id=voucher.id,
            user_id=payload.user_id,
            order_id=payload.order_id,
            order_amount=payload.order_amount,
            discount_amount=discount_amount,
        )
        db.add(redemption)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            if db.scalar(conflict_query) is not None:
                raise HTTPException(
                    status_code=409, detail="Voucher sudah dipakai pengguna atau pesanan"
                ) from exc
            raise
        db.refresh(redemption)
        return redemption
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Redemption gagal diproses")


@router.post("/", response_model=VoucherResponse, status_code=status.HTTP_201_CREATED)
def create_voucher(payload: VoucherCreate, db: Session = Depends(get_db)):
    _ensure_campaign(db, payload.campaign_id)
    voucher = Voucher(**payload.model_dump())
    db.add(voucher)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Kode voucher sudah digunakan")
    db.refresh(voucher)
    return voucher


@router.get("/", response_model=list[VoucherResponse])
def list_vouchers(db: Session = Depends(get_db)):
    return db.scalars(select(Voucher).order_by(Voucher.id)).all()


@router.get("/{voucher_id}", response_model=VoucherResponse)
def get_voucher(voucher_id: int, db: Session = Depends(get_db)):
    voucher = db.get(Voucher, voucher_id)
    if voucher is None:
        raise HTTPException(status_code=404, detail="Voucher tidak ditemukan")
    return voucher


@router.patch("/{voucher_id}", response_model=VoucherResponse)
def update_voucher(voucher_id: int, payload: VoucherUpdate, db: Session = Depends(get_db)):
    voucher = db.get(Voucher, voucher_id)
    if voucher is None:
        raise HTTPException(status_code=404, detail="Voucher tidak ditemukan")
    changes = payload.model_dump(exclude_unset=True)
    merged = {
        "campaign_id": voucher.campaign_id,
        "code": voucher.code,
        "discount_type": voucher.discount_type,
        "discount_value": voucher.discount_value,
        "minimum_purchase": voucher.minimum_purchase,
        "maximum_discount": voucher.maximum_discount,
        "quota": voucher.quota,
        "used_quota": voucher.used_quota,
        "valid_from": voucher.valid_from,
        "valid_until": voucher.valid_until,
        "is_active": voucher.is_active,
        **changes,
    }
    try:
        validated = VoucherCreate.model_validate(merged)
    except ValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=jsonable_encoder(exc.errors(include_context=False)),
        ) from exc
    _ensure_campaign(db, validated.campaign_id)
    for key, value in validated.model_dump().items():
        setattr(voucher, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Kode voucher sudah digunakan")
    db.refresh(voucher)
    return voucher


@router.delete("/{voucher_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_voucher(voucher_id: int, db: Session = Depends(get_db)):
    voucher = db.get(Voucher, voucher_id)
    if voucher is None:
        raise HTTPException(status_code=404, detail="Voucher tidak ditemukan")
    has_redemptions = db.scalar(
        select(Redemption.id).where(Redemption.voucher_id == voucher_id).limit(1)
    )
    if has_redemptions is not None:
        raise HTTPException(status_code=409, detail="Voucher memiliki histori redemption")
    db.delete(voucher)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
