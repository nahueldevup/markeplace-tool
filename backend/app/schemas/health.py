from typing import Literal

from pydantic import BaseModel, Field

ComponentState = Literal["ok", "error", "unavailable"]


class ComponentStatus(BaseModel):
    """Estado de una dependencia de la API."""

    status: ComponentState = Field(description="Estado de la dependencia")
    detail: str | None = Field(default=None, description="Detalle legible para el operador")


class HealthResponse(BaseModel):
    """Respuesta del endpoint de salud."""

    status: Literal["ok", "degraded"] = Field(description="Estado general de la API")
    service: str = Field(description="Nombre del servicio")
    version: str = Field(description="Versión del backend")
    database: ComponentStatus = Field(description="Estado de PostgreSQL")
    exiftool: ComponentStatus = Field(description="Disponibilidad de ExifTool para imágenes")
