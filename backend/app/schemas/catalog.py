from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.common import (
    OptionalLongText,
    OptionalMediumText,
    OptionalShortText,
    PositiveId,
    ReasonedModel,
    RequiredName,
    RequiredProductName,
    SkuInput,
)

AttributeType = Literal["text", "number", "select", "boolean"]


class AttributeDefinition(BaseModel):
    """Definición de un atributo dinámico de categoría."""

    key: Annotated[
        str,
        Field(
            min_length=1,
            max_length=60,
            pattern=r"^[a-z][a-z0-9_]*$",
            description="Identificador en minúsculas (letras, números y guion bajo)",
        ),
    ]
    label: Annotated[str, Field(min_length=1, max_length=80)]
    type: AttributeType = "text"
    required: bool = False
    options: list[str] = Field(default_factory=list, max_length=100)

    @field_validator("key", "label", mode="before")
    @classmethod
    def strip_strings(cls, value: Any) -> Any:
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("options", mode="before")
    @classmethod
    def normalize_options(cls, value: Any) -> Any:
        if not isinstance(value, list):
            return value
        cleaned: list[str] = []
        for item in value:
            if not isinstance(item, str):
                return value
            text = item.strip()
            if text and text not in cleaned:
                cleaned.append(text)
        return cleaned

    @model_validator(mode="after")
    def validate_options(self) -> Self:
        if self.type == "select":
            if not self.options:
                raise ValueError("Un atributo de tipo select requiere al menos una opción")
        elif self.options:
            raise ValueError("Solo los atributos de tipo select admiten opciones")
        return self


def _validate_unique_keys(definitions: list[AttributeDefinition]) -> list[AttributeDefinition]:
    seen: set[str] = set()
    for definition in definitions:
        if definition.key in seen:
            raise ValueError(f"La clave de atributo '{definition.key}' está repetida")
        seen.add(definition.key)
    return definitions


class CategoryCreate(ReasonedModel):
    name: RequiredName
    description: OptionalMediumText = None
    attributes: list[AttributeDefinition] = Field(default_factory=list, max_length=100)

    @field_validator("attributes")
    @classmethod
    def unique_attributes(cls, value: list[AttributeDefinition]) -> list[AttributeDefinition]:
        return _validate_unique_keys(value)


class CategoryUpdate(ReasonedModel):
    name: RequiredName | None = None
    description: OptionalMediumText = None
    attributes: list[AttributeDefinition] | None = Field(default=None, max_length=100)

    @field_validator("attributes")
    @classmethod
    def unique_attributes(
        cls, value: list[AttributeDefinition] | None
    ) -> list[AttributeDefinition] | None:
        if value is None:
            return None
        return _validate_unique_keys(value)


class CategoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    attributes: list[AttributeDefinition]
    product_count: int
    created_at: datetime
    updated_at: datetime


class VariantCreate(BaseModel):
    sku: SkuInput = None
    attributes: dict[str, Any] = Field(default_factory=dict)
    price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)


class VariantUpdate(ReasonedModel):
    sku: SkuInput = None
    attributes: dict[str, Any] | None = None
    price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    is_active: bool | None = None


class VariantStockRead(BaseModel):
    seller_id: int
    seller_name: str
    seller_active: bool
    quantity: int


class VariantRead(BaseModel):
    id: int
    product_id: int
    sku: str | None
    attributes: dict[str, Any]
    price: Decimal | None
    is_active: bool
    stock: list[VariantStockRead]
    total_stock: int
    created_at: datetime
    updated_at: datetime


class ProductCreate(ReasonedModel):
    category_id: PositiveId
    name: RequiredProductName
    description: OptionalLongText = None
    brand: OptionalShortText = None
    notes: OptionalLongText = None


class ProductUpdate(ReasonedModel):
    category_id: PositiveId | None = None
    name: RequiredProductName | None = None
    description: OptionalLongText = None
    brand: OptionalShortText = None
    notes: OptionalLongText = None


class ProductRead(BaseModel):
    id: int
    category_id: int
    category_name: str
    name: str
    description: str | None
    brand: str | None
    notes: str | None
    is_active: bool
    variants: list[VariantRead]
    created_at: datetime
    updated_at: datetime


class StateChangeRequest(ReasonedModel):
    """Cambio de estado (archivar / reactivar)."""
