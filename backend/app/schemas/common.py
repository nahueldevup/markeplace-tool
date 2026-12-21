from typing import Annotated

from pydantic import BaseModel, BeforeValidator, Field, StringConstraints


def empty_to_none(value: object) -> object:
    """Normaliza textos opcionales vacíos a ``None``."""
    if isinstance(value, str):
        cleaned = value.strip()
        return cleaned or None
    return value


RequiredName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
RequiredProductName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
]
SkuInput = Annotated[
    str | None,
    BeforeValidator(empty_to_none),
    Field(max_length=64),
]
OptionalShortText = Annotated[str | None, BeforeValidator(empty_to_none), Field(max_length=255)]
OptionalMediumText = Annotated[str | None, BeforeValidator(empty_to_none), Field(max_length=4000)]
OptionalLongText = Annotated[str | None, BeforeValidator(empty_to_none), Field(max_length=8000)]
OptionalReason = Annotated[str | None, BeforeValidator(empty_to_none), Field(max_length=500)]
RequiredReason = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]
PositiveId = Annotated[int, Field(gt=0)]


class ReasonedModel(BaseModel):
    """Base para mutaciones que pueden registrar un motivo legible."""

    reason: OptionalReason = Field(
        default=None,
        description="Motivo o hipótesis del cambio; queda registrado en la bitácora",
    )
