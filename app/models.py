
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Campaign(Base):
    __tablename__ = "campaigns"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, index=True
    )
    name: Mapped[str] = mapped_column(
        String(150), nullable=False
    )
    description: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )
    start_date: Mapped[datetime] = mapped_column(
        DateTime, nullable=False
    )
    end_date: Mapped[datetime] = mapped_column(
        DateTime, nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(20), default="draft", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now()
    )

    vouchers: Mapped[list["Voucher"]] = relationship(
        back_populates="campaign",
        cascade="all, delete-orphan"
    )


class Voucher(Base):
    __tablename__ = "vouchers"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, index=True
    )
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id"), nullable=False, index=True
    )
    code: Mapped[str] = mapped_column(
        String(50), unique=True, nullable=False, index=True
    )
    discount_type: Mapped[str] = mapped_column(
        String(20), nullable=False
    )
    discount_value: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False
    )
    minimum_purchase: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=0, nullable=False
    )
    maximum_discount: Mapped[Decimal | None] = mapped_column(
        Numeric(12, 2), nullable=True
    )
    quota: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    used_quota: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    valid_from: Mapped[datetime] = mapped_column(
        DateTime, nullable=False
    )
    valid_until: Mapped[datetime] = mapped_column(
        DateTime, nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False
    )

    campaign: Mapped["Campaign"] = relationship(
        back_populates="vouchers"
    )
    redemptions: Mapped[list["Redemption"]] = relationship(
        back_populates="voucher"
    )


class Redemption(Base):
    __tablename__ = "redemptions"
    __table_args__ = (
        UniqueConstraint("voucher_id", "user_id", name="uq_redemptions_voucher_user"),
        UniqueConstraint("order_id", name="uq_redemptions_order_id"),
    )

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, index=True
    )
    voucher_id: Mapped[int] = mapped_column(
        ForeignKey("vouchers.id"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(100), nullable=False
    )
    order_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    order_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False
    )
    discount_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False
    )
    redeemed_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now()
    )

    voucher: Mapped["Voucher"] = relationship(
        back_populates="redemptions"
    )
