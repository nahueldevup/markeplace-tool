from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class ChangeLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entity_type: str
    entity_id: int
    field: str
    old_value: Any | None
    new_value: Any | None
    author: str
    changed_at: datetime
    reason: str | None


class ChangeLogPage(BaseModel):
    items: list[ChangeLogRead]
    total: int


class AuditEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_type: str
    entity_type: str
    entity_id: int
    actor: str
    occurred_at: datetime
    payload: dict[str, Any] | None


class AuditEventPage(BaseModel):
    items: list[AuditEventRead]
    total: int


class OverviewRead(BaseModel):
    categories: int
    products_total: int
    products_active: int
    variants_total: int
    variants_active: int
    variants_without_confirmed_stock: int
    sellers_total: int
    sellers_active: int
    groups: int
    locations_total: int
    locations_active: int
    stock_records: int
    confirmed_units: int
    images_total: int
    images_active: int
    images_with_warnings: int
    publications_total: int
    publications_ready: int
