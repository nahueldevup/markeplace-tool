"""Esquemas de API de publicaciones, versiones y asignación de imágenes."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

from app.schemas.common import (
    OptionalLongText,
    OptionalMediumText,
    OptionalShortText,
    PositiveId,
    ReasonedModel,
    RequiredProductName,
)

PublicationStatus = Literal[
    "borrador",
    "en_revision",
    "lista_para_publicar",
    "publicada",
    "pausada",
    "vendida",
    "vencida",
    "archivada",
]


class PublicationCreate(ReasonedModel):
    name: RequiredProductName
    description: OptionalMediumText = None
    notes: OptionalLongText = None


class PublicationUpdate(ReasonedModel):
    name: RequiredProductName | None = None
    description: OptionalMediumText | None = None
    notes: OptionalLongText | None = None
    category_id: PositiveId | None = None
    product_id: PositiveId | None = None
    condition: OptionalShortText | None = None
    delivery: OptionalShortText | None = None
    pickup: OptionalShortText | None = None
    payment: OptionalShortText | None = None
    tags: list[str] | None = None
    seller_ids: list[PositiveId] | None = None


class PublicationStatusRequest(ReasonedModel):
    status: PublicationStatus


class PublicationVersionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    version_number: int
    data: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class PublicationImageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    image_id: int
    image_filename: str
    image_width: int
    image_height: int


class PublicationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    notes: str | None
    status: str
    category_id: int | None
    product_id: int | None
    condition: str | None
    delivery: str | None
    pickup: str | None
    payment: str | None
    tags: list[str]
    seller_ids: list[int]
    versions: list[PublicationVersionRead]
    images: list[PublicationImageRead]
    created_at: datetime
    updated_at: datetime


class PublicationImageAssignment(ReasonedModel):
    image_ids: list[PositiveId]
