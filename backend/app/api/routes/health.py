from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.schemas.health import ComponentStatus, HealthResponse
from app.services.exiftool import get_exiftool_version

router = APIRouter(tags=["sistema"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Estado de la API y sus dependencias",
)
def get_health(
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> HealthResponse:
    try:
        db.execute(text("SELECT 1"))
        database = ComponentStatus(status="ok", detail="PostgreSQL operativa")
    except SQLAlchemyError as exc:
        database = ComponentStatus(status="error", detail=type(exc).__name__)

    exiftool_version = get_exiftool_version(settings.exiftool_path)
    if exiftool_version:
        exiftool = ComponentStatus(status="ok", detail=f"ExifTool {exiftool_version}")
    else:
        exiftool = ComponentStatus(
            status="unavailable",
            detail="ExifTool no disponible en este entorno",
        )

    overall = "ok" if database.status == "ok" else "degraded"
    return HealthResponse(
        status=overall,
        service=settings.app_name,
        version=settings.app_version,
        database=database,
        exiftool=exiftool,
    )
