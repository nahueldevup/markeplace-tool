from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import (
    OptionalLongText,
    OptionalMediumText,
    OptionalShortText,
    PositiveId,
    ReasonedModel,
    RequiredName,
    RequiredReason,
)

SellerName = RequiredName
GroupName = RequiredName
LocationLabel = RequiredName
EmailText = OptionalShortText
PhoneText = OptionalShortText


class LocationCreate(ReasonedModel):
    label: LocationLabel
    address_line: OptionalShortText = None
    city: OptionalMediumText = None
    region: OptionalMediumText = None
    country: OptionalMediumText = None
    postal_code: OptionalShortText = None
    notes: OptionalLongText = None


class LocationUpdate(ReasonedModel):
    label: LocationLabel | None = None
    address_line: OptionalShortText = None
    city: OptionalMediumText = None
    region: OptionalMediumText = None
    country: OptionalMediumText = None
    postal_code: OptionalShortText = None
    notes: OptionalLongText = None
    is_active: bool | None = None


class LocationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    seller_id: int
    label: str
    address_line: str | None
    city: str | None
    region: str | None
    country: str | None
    postal_code: str | None
    notes: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class GroupBrief(BaseModel):
    id: int
    name: str


class SellerBrief(BaseModel):
    id: int
    name: str
    is_active: bool


class SellerGroupCreate(ReasonedModel):
    name: GroupName
    description: OptionalMediumText = None
    seller_ids: list[PositiveId] = Field(default_factory=list)

    @field_validator("seller_ids")
    @classmethod
    def dedupe_seller_ids(cls, value: list[int]) -> list[int]:
        return list(dict.fromkeys(value))


class SellerGroupUpdate(ReasonedModel):
    name: GroupName | None = None
    description: OptionalMediumText = None
    seller_ids: list[PositiveId] | None = None

    @field_validator("seller_ids")
    @classmethod
    def dedupe_seller_ids(cls, value: list[int] | None) -> list[int] | None:
        if value is None:
            return None
        return list(dict.fromkeys(value))


class SellerGroupRead(BaseModel):
    id: int
    name: str
    description: str | None
    sellers: list[SellerBrief]
    created_at: datetime
    updated_at: datetime


class SellerCreate(ReasonedModel):
    name: SellerName
    contact_name: OptionalShortText = None
    phone: OptionalShortText = None
    email: EmailText = None
    notes: OptionalLongText = None
    group_ids: list[PositiveId] = Field(default_factory=list)

    @field_validator("group_ids")
    @classmethod
    def dedupe_group_ids(cls, value: list[int]) -> list[int]:
        return list(dict.fromkeys(value))


class SellerUpdate(ReasonedModel):
    name: SellerName | None = None
    contact_name: OptionalShortText = None
    phone: OptionalShortText = None
    email: OptionalShortText = None
    notes: OptionalLongText = None
    group_ids: list[PositiveId] | None = None

    @field_validator("group_ids")
    @classmethod
    def dedupe_group_ids(cls, value: list[int] | None) -> list[int] | None:
        if value is None:
            return None
        return list(dict.fromkeys(value))


class SellerRead(BaseModel):
    id: int
    name: str
    contact_name: str | None
    phone: str | None
    email: str | None
    notes: str | None
    is_active: bool
    groups: list[GroupBrief]
    locations: list[LocationRead]
    stock_record_count: int
    confirmed_units: int
    created_at: datetime
    updated_at: datetime


class StockUpsertRequest(BaseModel):
    seller_id: PositiveId
    variant_id: PositiveId
    quantity: int = Field(ge=0, le=1_000_000)
    reason: RequiredReason


class StockRead(BaseModel):
    id: int
    seller_id: int
    seller_name: str
    seller_active: bool
    variant_id: int
    variant_sku: str | None
    variant_attributes: dict[str, Any]
    variant_active: bool
    product_id: int
    product_name: str
    product_active: bool
    quantity: int
    created_at: datetime
    updated_at: datetime
