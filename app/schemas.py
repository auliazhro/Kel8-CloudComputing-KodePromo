from datetime import datetime
from decimal import Decimal

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


class CampaignFields(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    description: str | None = None
    start_date: datetime
    end_date: datetime
    status: str = Field(default="draft", min_length=1, max_length=20)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date >= self.end_date:
            raise ValueError("start_date harus sebelum end_date")
        return self


class CampaignCreate(CampaignFields):
    pass


class CampaignUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    status: str | None = Field(default=None, min_length=1, max_length=20)


class CampaignResponse(CampaignFields):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class VoucherFields(BaseModel):
    campaign_id: int = Field(gt=0)
    code: str = Field(min_length=1, max_length=50)
    discount_type: str = Field(min_length=1, max_length=20)
    discount_value: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    minimum_purchase: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=2)
    maximum_discount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    quota: int = Field(default=0, ge=0)
    used_quota: int = Field(default=0, ge=0)
    valid_from: datetime
    valid_until: datetime
    is_active: bool = True

    @model_validator(mode="after")
    def validate_voucher(self):
        if self.valid_until <= self.valid_from:
            raise ValueError("valid_until harus setelah valid_from")
        if self.used_quota > self.quota:
            raise ValueError("used_quota tidak boleh melebihi quota")
        return self


class VoucherCreate(VoucherFields):
    pass


class VoucherUpdate(BaseModel):
    campaign_id: int | None = Field(default=None, gt=0)
    code: str | None = Field(default=None, min_length=1, max_length=50)
    discount_type: str | None = Field(default=None, min_length=1, max_length=20)
    discount_value: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    minimum_purchase: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    maximum_discount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    quota: int | None = Field(default=None, ge=0)
    used_quota: int | None = Field(default=None, ge=0)
    valid_from: datetime | None = None
    valid_until: datetime | None = None
    is_active: bool | None = None


class VoucherResponse(VoucherFields):
    model_config = ConfigDict(from_attributes=True)

    id: int


class VoucherValidationRequest(BaseModel):
    code: str = Field(min_length=1, max_length=50)
    order_amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class VoucherValidationResponse(BaseModel):
    valid: bool = True
    code: str
    order_amount: Decimal
    discount_amount: Decimal
    message: str = "Voucher valid"


class RedemptionRequest(VoucherValidationRequest):
    user_id: str = Field(min_length=1, max_length=100)
    order_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class RedemptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    voucher_id: int
    user_id: str
    order_id: str | None
    order_amount: Decimal
    discount_amount: Decimal
    redeemed_at: datetime


class VoucherUsageReport(BaseModel):
    voucher_id: int
    code: str
    redemption_count: int
    total_discount: Decimal


class CampaignUsageReport(BaseModel):
    campaign_id: int
    voucher_count: int
    redemption_count: int
    total_discount: Decimal
    vouchers: list[VoucherUsageReport]
